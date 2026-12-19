import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from 'sonner';
import type { TablesInsert } from '@/integrations/supabase/types';
import { AlertTriangle, Search, X } from 'lucide-react';
import {
  addDays, collabCreators, collabError, collabRow, collabWarnings, nightsBetween, searchCreators,
  type CollabCreator, type CollabForm, type ExistingStay,
} from '@/lib/manualCollab';

// Manual collabs (19 Dec 2026): "option to manually add any collabs into the
// calendar / system". See src/lib/manualCollab.ts for the rules.

type Activity = { id: string; title: string; category: string };
type ActivityList = { loading: boolean; configured: boolean; activities: Activity[]; error?: string };
type ActivityReply = { ok?: boolean; configured?: boolean; activities?: Activity[]; error?: string } | null;
type SendReply = { ok?: boolean } | null;

const blank = (defaults?: { property?: string; checkIn?: string }): CollabForm => ({
  creator: null,
  property: defaults?.property || '',
  checkIn: defaults?.checkIn || '',
  checkOut: defaults?.checkIn ? addDays(defaults.checkIn, 1) : '',
  roomType: 'dorm',
  roomQuantity: 1,
  fnbPerk: '',
  fnbAmount: '',
  activity: null,
  notes: '',
  stage: 'confirmed',
  reference: '',
  emailCreator: true,
  notifyCs: true,
});

const label = 'text-xs font-semibold text-muted-foreground';

export default function AddCollabDialog({ open, onOpenChange, existing, defaults, onAdded }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  existing: ExistingStay[];
  defaults?: { property?: string; checkIn?: string };
  onAdded: () => void;
}) {
  const [form, setForm] = useState<CollabForm>(blank(defaults));
  const [creators, setCreators] = useState<CollabCreator[] | null>(null);
  const [properties, setProperties] = useState<string[]>([]);
  const [query, setQuery] = useState('');
  const [acts, setActs] = useState<Record<string, ActivityList>>({});
  const [saving, setSaving] = useState(false);
  const set = (patch: Partial<CollabForm>) => setForm((f) => ({ ...f, ...patch }));

  // A fresh form each time it opens, starting from the day or hostel clicked.
  useEffect(() => {
    if (!open) return;
    setForm(blank(defaults));
    setQuery('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Creators and hostels are loaded the first time the form opens.
  useEffect(() => {
    if (!open || creators) return;
    (async () => {
      const [{ data: people, error }, { data: props }] = await Promise.all([
        supabase.from('applicants')
          .select('id, full_name, email, creator_id, creator_code, status, creator_type, booking_token, whatsapp_number, flow, deleted_at')
          .in('status', ['approved', 'code_generated', 'done'])
          .order('full_name', { ascending: true })
          .limit(5000),
        supabase.from('properties').select('location, is_active, excluded_from_booking').order('sort_order', { ascending: true }),
      ]);
      if (error) toast.error('Could not load creators');
      setCreators(collabCreators(people ?? []));
      setProperties((props ?? []).filter((p) => p.is_active && !p.excluded_from_booking).map((p) => p.location));
    })();
  }, [open, creators]);

  // The chosen hostel's activities from the Experience Dashboard, once each.
  useEffect(() => {
    const p = form.property;
    if (!open || !p || acts[p]) return;
    setActs((m) => ({ ...m, [p]: { loading: true, configured: true, activities: [] } }));
    supabase.functions.invoke('list-hostel-activities', { body: { property: p } }).then(({ data, error }) => {
      const d = (data as ActivityReply) || {};
      setActs((m) => ({
        ...m,
        [p]: {
          loading: false,
          configured: d.configured !== false,
          activities: Array.isArray(d.activities) ? d.activities : [],
          error: error ? 'Could not load activities' : d.ok ? undefined : d.error,
        },
      }));
    });
  }, [open, form.property, acts]);

  const matches = useMemo(() => searchCreators(creators ?? [], query), [creators, query]);
  const nights = form.checkIn && form.checkOut ? nightsBetween(form.checkIn, form.checkOut) : 0;
  const error = collabError(form);
  const warnings = collabWarnings(form, existing);
  const list = form.property ? acts[form.property] : undefined;
  const activities = list?.activities ?? [];
  const groups = [
    { label: 'Tours', items: activities.filter((a) => a.category !== 'nightly_event') },
    { label: 'Nightly events', items: activities.filter((a) => a.category === 'nightly_event') },
  ].filter((g) => g.items.length);
  const unit = form.roomType === 'private' ? (form.roomQuantity === 1 ? 'room' : 'rooms') : (form.roomQuantity === 1 ? 'bed' : 'beds');

  const save = async () => {
    if (error) { toast.error(error); return; }
    const c = form.creator!;
    setSaving(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      let gmEmail: string | null = null;
      if (form.stage === 'confirmed') {
        const { data: prop } = await supabase.from('properties').select('gm_email').eq('location', form.property).maybeSingle();
        gmEmail = prop?.gm_email || null;
      }
      const row = collabRow(form, { addedBy: user?.email || 'admin', gmEmail });
      // added_by is new (20261219120000_manual_collabs); the cast goes once the types are regenerated.
      const { data: inserted, error: insertErr } = await supabase.from('bookings')
        .insert(row as unknown as TablesInsert<'bookings'>).select('id').single();
      if (insertErr) throw insertErr;
      const name = c.full_name || 'The creator';

      if (form.stage === 'confirmed' && form.emailCreator) {
        const { data, error: fnErr } = await supabase.functions.invoke('send-booking-confirmed-email', {
          body: {
            bookingId: inserted.id, creatorName: c.full_name, email: c.email, gmEmail,
            referenceCode: row.reference_code, property: row.property,
            checkIn: row.check_in, checkOut: row.check_out, bookingToken: c.booking_token,
          },
        });
        if (fnErr || !(data as SendReply)?.ok) toast.warning('Collab added as confirmed, but the confirmation email may not have sent. Check the email log.');
        else toast.success(`Collab added and confirmed. ${name} has been emailed${gmEmail ? ' with the GM copied' : ''}.`);
      } else if (form.stage === 'needs_cs' && form.notifyCs) {
        const { data, error: fnErr } = await supabase.functions.invoke('send-cs-booking-email', {
          body: {
            bookingId: inserted.id, creatorName: c.full_name, email: c.email, phone: c.whatsapp_number || '',
            property: row.property, checkIn: row.check_in, checkOut: row.check_out,
            bookingType: 'new', roomType: row.room_type, roomQuantity: row.room_quantity,
          },
        });
        if (fnErr || !(data as SendReply)?.ok) toast.warning('Collab added, but the Customer Services email may not have sent. Check the email log.');
        else toast.success('Collab added. Customer Services have been asked to book it.');
      } else {
        toast.success(form.stage === 'confirmed'
          ? 'Collab added to the calendar as confirmed. No email was sent.'
          : 'Collab added. It is waiting for the Cloudbeds reference.');
      }
      onAdded();
      onOpenChange(false);
    } catch (e) {
      toast.error((e as { message?: string })?.message || 'Could not add the collab');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!saving) onOpenChange(o); }}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Add a collab</DialogTitle>
          <DialogDescription>
            For a stay arranged outside the creator&rsquo;s booking link. It goes on the stay calendar, the
            bookings list and the creator&rsquo;s page like any other stay.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Creator */}
          <div className="space-y-1.5">
            <p className={label}>Creator<span className="text-destructive">*</span></p>
            {form.creator ? (
              <div className="flex items-center justify-between gap-2 rounded-md border bg-muted/40 px-3 py-2">
                <div className="min-w-0">
                  <p className="text-sm font-medium truncate">{form.creator.full_name}</p>
                  <p className="text-xs text-muted-foreground truncate">
                    {[form.creator.creator_id, form.creator.creator_code, form.creator.email].filter(Boolean).join(' · ')}
                  </p>
                </div>
                <Button variant="ghost" size="sm" onClick={() => { set({ creator: null }); setQuery(''); }}>Change</Button>
              </div>
            ) : (
              <div className="space-y-1.5">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
                  <Input autoFocus className="pl-9 pr-9" value={query} onChange={(e) => setQuery(e.target.value)}
                    placeholder={creators ? 'Search approved creators by name, email, creator ID or code' : 'Loading creators…'}
                    aria-label="Search creators" />
                  {query && (
                    <button type="button" onClick={() => setQuery('')} aria-label="Clear search"
                      className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground">
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
                {query.trim() && (
                  <div className="rounded-md border divide-y">
                    {matches.length === 0 ? (
                      <p className="px-3 py-2 text-xs text-muted-foreground">
                        No approved creator matches. Only approved creators (not partners) can have a stay.
                      </p>
                    ) : matches.map((c) => (
                      <button key={c.id} type="button" onClick={() => set({ creator: c })}
                        className="w-full text-left px-3 py-2 hover:bg-muted focus:bg-muted focus:outline-none">
                        <p className="text-sm font-medium">{c.full_name}</p>
                        <p className="text-xs text-muted-foreground">{[c.creator_id, c.creator_code, c.email].filter(Boolean).join(' · ')}</p>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Where and when */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <p className={label}>Hostel<span className="text-destructive">*</span></p>
              <Select value={form.property} onValueChange={(v) => set({ property: v, activity: null })}>
                <SelectTrigger aria-label="Hostel"><SelectValue placeholder="Choose…" /></SelectTrigger>
                <SelectContent>{properties.map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <p className={label}>Check-in<span className="text-destructive">*</span></p>
              <Input type="date" aria-label="Check-in" value={form.checkIn}
                onChange={(e) => {
                  const checkIn = e.target.value;
                  set({ checkIn, checkOut: form.checkOut && form.checkOut > checkIn ? form.checkOut : (checkIn ? addDays(checkIn, 1) : '') });
                }} />
            </div>
            <div className="space-y-1.5">
              <p className={label}>Check-out<span className="text-destructive">*</span>{nights > 0 && <span className="font-normal"> · {nights} night{nights === 1 ? '' : 's'}</span>}</p>
              <Input type="date" aria-label="Check-out" min={form.checkIn ? addDays(form.checkIn, 1) : undefined}
                value={form.checkOut} onChange={(e) => set({ checkOut: e.target.value })} />
            </div>
          </div>

          {/* Room */}
          <div className="flex flex-wrap items-center gap-2">
            <span className={label}>Room type:</span>
            <Select value={form.roomType} onValueChange={(v) => set({ roomType: v as CollabForm['roomType'] })}>
              <SelectTrigger className="h-8 w-44 text-sm" aria-label="Room type"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="dorm">Standard dorm</SelectItem>
                <SelectItem value="private">Private room</SelectItem>
              </SelectContent>
            </Select>
            <span className={`${label} ml-2`}>Qty:</span>
            <Select value={String(form.roomQuantity)} onValueChange={(v) => set({ roomQuantity: Number(v) })}>
              <SelectTrigger className="h-8 w-20 text-sm" aria-label={form.roomType === 'private' ? 'Number of rooms' : 'Number of beds'}><SelectValue /></SelectTrigger>
              <SelectContent>
                {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => <SelectItem key={n} value={String(n)}>{n}</SelectItem>)}
              </SelectContent>
            </Select>
            <span className="text-xs text-muted-foreground">{unit}</span>
          </div>

          {/* Perks, as on an approval */}
          <div className="rounded-md border border-pink-200 bg-pink-50/40 p-3 space-y-2">
            <p className="text-xs font-semibold text-pink-900">Perks <span className="font-normal text-muted-foreground">(on the creator&rsquo;s confirmation and CS&rsquo;s Cloudbeds notes)</span></p>
            <div className="flex flex-wrap items-center gap-2">
              <span className={`${label} whitespace-nowrap`}>Food &amp; beverage<span className="text-destructive">*</span>:</span>
              <Select value={form.fnbPerk} onValueChange={(v) => set({ fnbPerk: v as CollabForm['fnbPerk'] })}>
                <SelectTrigger className="h-8 w-56 text-sm" aria-label="Food and beverage perk"><SelectValue placeholder="Choose…" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="half_off">50% off food &amp; beverage</SelectItem>
                  <SelectItem value="fixed">Fixed amount</SelectItem>
                </SelectContent>
              </Select>
              {form.fnbPerk === 'fixed' && (
                <>
                  <Input className="h-8 w-32 text-sm" placeholder="e.g. $20" aria-label="Fixed food and beverage amount"
                    value={form.fnbAmount} onChange={(e) => set({ fnbAmount: e.target.value })} />
                  <span className="text-xs text-muted-foreground">off food &amp; beverage</span>
                </>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className={`${label} whitespace-nowrap`}>Activity (optional):</span>
              <Select value={form.activity?.id || 'none'} disabled={!form.property}
                onValueChange={(v) => {
                  const a = activities.find((x) => x.id === v);
                  set({ activity: a ? { id: a.id, title: a.title } : null });
                }}>
                <SelectTrigger className="h-8 w-64 max-w-full text-sm" aria-label="Activity perk"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No activity</SelectItem>
                  {groups.map((g) => (
                    <SelectGroup key={g.label}>
                      <SelectLabel>{g.label}</SelectLabel>
                      {g.items.map((a) => <SelectItem key={a.id} value={a.id}>{a.title}</SelectItem>)}
                    </SelectGroup>
                  ))}
                </SelectContent>
              </Select>
              <span className="text-xs text-muted-foreground">
                {!form.property ? 'Choose the hostel first'
                  : !list || list.loading ? 'Loading activities…'
                    : !list.configured ? 'Activity list not connected yet'
                      : list.error ? list.error
                        : activities.length === 0 ? `No activities listed for ${form.property}`
                          : `${activities.length} from the Experience Dashboard`}
              </span>
            </div>
          </div>

          <div className="space-y-1.5">
            <p className={label}>Notes (optional)</p>
            <Textarea rows={2} value={form.notes} onChange={(e) => set({ notes: e.target.value })}
              placeholder="e.g. Agreed over email: 3 reels and a TikTok" />
          </div>

          {/* Where it stands */}
          <div className="space-y-2">
            <p className={label}>Is it booked in Cloudbeds?</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {([
                { v: 'confirmed', title: 'Yes, already booked', text: 'Saved as confirmed with its reference.' },
                { v: 'needs_cs', title: 'No, CS needs to book it', text: 'Goes to Customer Services, then waits for the reference like any approved stay.' },
              ] as const).map((o) => (
                <button key={o.v} type="button" onClick={() => set({ stage: o.v })} aria-pressed={form.stage === o.v}
                  className={`text-left rounded-md border p-3 transition-colors ${form.stage === o.v ? 'border-primary bg-primary/5 ring-1 ring-primary/40' : 'hover:bg-muted'}`}>
                  <p className="text-sm font-medium">{o.title}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{o.text}</p>
                </button>
              ))}
            </div>
            {form.stage === 'confirmed' ? (
              <div className="space-y-2">
                <Input placeholder="Cloudbeds reference code" aria-label="Cloudbeds reference code"
                  value={form.reference} onChange={(e) => set({ reference: e.target.value })} />
                <label className="flex items-start gap-2 text-sm cursor-pointer">
                  <Checkbox className="mt-0.5" checked={form.emailCreator} onCheckedChange={(v) => set({ emailCreator: v === true })} />
                  <span>
                    Email the creator their confirmation now, with the GM and the hostel inbox copied
                    <span className="block text-xs text-muted-foreground">
                      {form.emailCreator ? 'The same email as confirming a stay on this page.' : 'Nothing is sent now. Reminder and thank-you emails still go out automatically around the stay.'}
                    </span>
                  </span>
                </label>
              </div>
            ) : (
              <label className="flex items-start gap-2 text-sm cursor-pointer">
                <Checkbox className="mt-0.5" checked={form.notifyCs} onCheckedChange={(v) => set({ notifyCs: v === true })} />
                <span>
                  Email Customer Services to book it
                  <span className="block text-xs text-muted-foreground">Once they have, enter the reference under &ldquo;Awaiting Cloudbeds reference&rdquo; to confirm the creator.</span>
                </span>
              </label>
            )}
          </div>

          {warnings.length > 0 && (
            <div className="rounded-md border border-amber-200 bg-amber-50 p-3 space-y-1">
              {warnings.map((w) => (
                <p key={w} className="text-xs text-amber-900 flex gap-1.5"><AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-px" />{w}</p>
              ))}
            </div>
          )}
        </div>

        <DialogFooter className="gap-2 sm:gap-2">
          {error && <p className="text-xs text-muted-foreground sm:mr-auto self-center">{error}</p>}
          <Button variant="outline" disabled={saving} onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button disabled={saving || Boolean(error)} onClick={save}>{saving ? 'Adding…' : 'Add collab'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
