import { EMAIL_LOG_LIST_COLUMNS } from '@/lib/emailLog';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { format } from 'date-fns';
import { supabase } from '@/lib/supabase';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { toast } from 'sonner';
import { relativeTime } from '@/lib/utils';
import { ArrowLeft, RefreshCw, CalendarDays, MapPin, Search, X, ChevronDown, ChevronUp, Plus } from 'lucide-react';
import BookingCalendar from '@/components/BookingCalendar';
import AddCollabDialog from '@/components/AddCollabDialog';
import { Checkbox } from '@/components/ui/checkbox';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';

type Booking = {
  id: string;
  applicant_id: string;
  creator_id: string | null;
  creator_name: string | null;
  creator_email: string | null;
  property: string;
  check_in: string;
  check_out: string;
  nights: number;
  other_requests: string | null;
  type: string;
  status: string;
  reference_code: string | null;
  room_type?: string | null;
  room_quantity?: number | null;
  // Perks marketing chooses at approval (Creatorhub Updates, Nov 2026).
  fnb_perk?: string | null;
  fnb_amount?: string | null;
  activity_perk?: string | null;
  activity_product_id?: string | null;
  parent_booking_id: string | null;
  gm_email: string | null;
  review_note: string | null;
  submitted_at: string;
  // Manual collabs: the staff email that added the stay; null = the creator booked it.
  added_by?: string | null;
  applicants?: { whatsapp_number?: string | null; primary_social_link?: string | null; booking_token?: string | null } | null;
};

const STATUS_STYLES: Record<string, string> = {
  submitted: 'bg-orange-100 text-orange-800',
  approved: 'bg-blue-100 text-blue-800',
  confirmed: 'bg-green-100 text-green-800',
  declined: 'bg-destructive/10 text-destructive',
  cancelled: 'bg-muted text-muted-foreground line-through',
};
const STATUS_LABELS: Record<string, string> = {
  submitted: 'Needs review', approved: 'Awaiting reference', confirmed: 'Confirmed', declined: 'Declined', cancelled: 'Cancelled',
};
const LIST_PAGE = 25;

type Activity = { id: string; title: string; category: string };
type ActivityList = { loading: boolean; configured: boolean; activities: Activity[]; error?: string };
type ActivityPick = { id: string | null; title: string } | null;

/** "50% off F&B", "$20 off F&B", plus the activity, for the cards and the table. */
const perkSummary = (b: Pick<Booking, 'fnb_perk' | 'fnb_amount' | 'activity_perk'>) =>
  [
    b.fnb_perk === 'half_off' ? '50% off F&B' : b.fnb_perk === 'fixed' ? `${(b.fnb_amount || '').trim() || 'Fixed amount'} off F&B` : null,
    b.activity_perk || null,
  ].filter(Boolean).join(' · ');

export default function BookingsPage() {
  const navigate = useNavigate();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<Record<string, boolean>>({});
  const [messageDrafts, setMessageDrafts] = useState<Record<string, string>>({});
  const [refDrafts, setRefDrafts] = useState<Record<string, string>>({});
  const [roomDrafts, setRoomDrafts] = useState<Record<string, string>>({});
  // How many beds (dorm) or rooms (private) CS should book.
  const [qtyDrafts, setQtyDrafts] = useState<Record<string, number>>({});
  // Perks: food and beverage is required before approving, the activity is optional.
  const [fnbDrafts, setFnbDrafts] = useState<Record<string, string>>({});
  const [fnbAmountDrafts, setFnbAmountDrafts] = useState<Record<string, string>>({});
  const [activityDrafts, setActivityDrafts] = useState<Record<string, ActivityPick>>({});
  // Each hostel's activities from the Experience Dashboard, loaded once per hostel.
  const [activityLists, setActivityLists] = useState<Record<string, ActivityList>>({});
  const [monthFilter, setMonthFilter] = useState('All');
  const [propertyFilter, setPropertyFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  // The full list is long, so it stays folded away until someone searches,
  // filters or asks for it, and then shows a page at a time.
  const [search, setSearch] = useState('');
  const [listOpen, setListOpen] = useState(false);
  const [visibleCount, setVisibleCount] = useState(LIST_PAGE);
  // Phase 3 item 4: creator replies shown against the booking they relate to.
  const [replies, setReplies] = useState<any[]>([]);
  const [sentMail, setSentMail] = useState<any[]>([]);
  const [refreshingReplies, setRefreshingReplies] = useState(false);
  // Manual collabs (19 Dec 2026): a stay arranged outside the booking link.
  const [addOpen, setAddOpen] = useState(false);
  const [addDefaults, setAddDefaults] = useState<{ property?: string; checkIn?: string }>({});
  const openAdd = (checkIn?: string, property?: string) => { setAddDefaults({ checkIn, property }); setAddOpen(true); };

  const fetchBookings = async () => {
    setLoading(true);
    const [bookingsRes, repliesRes, sentRes] = await Promise.all([
      supabase
        .from('bookings')
        .select('*, applicants(whatsapp_number, primary_social_link, booking_token)')
        .order('submitted_at', { ascending: false }),
      // Phase 3 item 4: replies belong next to the booking, not on a separate page.
      (supabase as any).from('inbound_emails').select('*').order('received_at', { ascending: false }),
      (supabase as any).from('email_send_log').select(EMAIL_LOG_LIST_COLUMNS)
        .eq('template_name', 'booking-reply').order('created_at', { ascending: false }),
    ]);
    if (bookingsRes.error) toast.error('Failed to load bookings');
    else setBookings(((bookingsRes.data as unknown) as Booking[]) || []);
    setReplies(repliesRes.data || []);
    setSentMail(sentRes.data || []);
    setLoading(false);
  };

  // Re-check for new replies without reloading the page.
  const refreshReplies = async () => {
    setRefreshingReplies(true);
    const before = replies.length;
    const { data } = await (supabase as any)
      .from('inbound_emails').select('*').order('received_at', { ascending: false });
    setReplies(data || []);
    const fresh = (data?.length ?? 0) - before;
    if (fresh > 0) toast.success(`${fresh} new repl${fresh === 1 ? 'y' : 'ies'} received`);
    else toast.info('Up to date — no new replies');
    setRefreshingReplies(false);
  };

  // The conversation for one creator: what we sent them, and what came back.
  const threadFor = (b: Booking) => {
    const email = (b.creator_email || '').toLowerCase();
    const mine = [
      ...replies
        .filter((r) => r.applicant_id === b.applicant_id || (r.from_email || '').toLowerCase() === email)
        .map((r) => ({ kind: 'reply' as const, id: r.id, at: r.received_at, text: r.body_text, who: r.from_name || r.from_email })),
      ...sentMail
        .filter((s) => (s.recipient_email || '').toLowerCase() === email)
        .map((s) => ({ kind: 'sent' as const, id: s.id, at: s.created_at, text: (s.metadata as any)?.message || 'Message sent to creator', who: 'You' })),
    ];
    return mine.sort((a, z) => new Date(a.at).getTime() - new Date(z.at).getTime());
  };

  useEffect(() => { fetchBookings(); }, []);

  useEffect(() => {
    const props = new Set(bookings.filter((b) => b.status === 'submitted').map((b) => b.property));
    props.forEach((prop) => { if (!activityLists[prop]) loadActivities(prop); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookings]);

  const setRowBusy = (id: string, v: boolean) => setBusy((p) => ({ ...p, [id]: v }));

  // An amendment starts with the perks of the booking it replaces.
  const parentOf = (b: Booking) => (b.parent_booking_id ? bookings.find((x) => x.id === b.parent_booking_id) : undefined);
  const fnbFor = (b: Booking) => fnbDrafts[b.id] ?? parentOf(b)?.fnb_perk ?? '';
  const fnbAmountFor = (b: Booking) => fnbAmountDrafts[b.id] ?? parentOf(b)?.fnb_amount ?? '';
  const activityFor = (b: Booking): ActivityPick => {
    if (b.id in activityDrafts) return activityDrafts[b.id];
    const parent = parentOf(b);
    return parent?.activity_perk ? { id: parent.activity_product_id ?? null, title: parent.activity_perk } : null;
  };
  const perksMissing = (b: Booking) => {
    const fnb = fnbFor(b);
    if (fnb === 'half_off') return null;
    if (fnb === 'fixed') return fnbAmountFor(b).trim() ? null : 'Type the fixed food & beverage amount';
    return 'Choose the food & beverage perk';
  };

  const loadActivities = async (property: string) => {
    setActivityLists((p) => ({ ...p, [property]: { loading: true, configured: true, activities: [] } }));
    const { data, error } = await supabase.functions.invoke('list-hostel-activities', { body: { property } });
    const d = (data as any) || {};
    setActivityLists((p) => ({
      ...p,
      [property]: {
        loading: false,
        configured: d.configured !== false,
        activities: Array.isArray(d.activities) ? d.activities : [],
        error: error ? 'Could not load activities' : d.ok ? undefined : d.error,
      },
    }));
  };

  const handleSendMessage = async (b: Booking) => {
    const message = (messageDrafts[b.id] || '').trim();
    if (!message) { toast.error('Type a message first.'); return; }
    setRowBusy(b.id, true);
    try {
      const { data, error } = await supabase.functions.invoke('send-booking-reply-email', {
        body: { creatorName: b.creator_name, email: b.creator_email, message },
      });
      if (error || !(data as any)?.ok) throw new Error((data as any)?.error || 'Email failed');
      await supabase.from('bookings').update({ review_note: message }).eq('id', b.id);
      toast.success('Message sent to creator');
      setMessageDrafts((p) => ({ ...p, [b.id]: '' }));
      fetchBookings();
    } catch (e: any) {
      toast.error(e?.message || 'Could not send message');
    } finally {
      setRowBusy(b.id, false);
    }
  };

  const handleApprove = async (b: Booking) => {
    const missing = perksMissing(b);
    if (missing) { toast.error(`${missing} before approving.`); return; }
    setRowBusy(b.id, true);
    try {
      const now = new Date().toISOString();
      const roomType = roomDrafts[b.id] || 'dorm';
      const roomQuantity = qtyDrafts[b.id] || 1;
      const isAmend = b.type === 'amended';
      const activity = activityFor(b);
      const perks = {
        fnb_perk: fnbFor(b),
        fnb_amount: fnbFor(b) === 'fixed' ? fnbAmountFor(b).trim() : null,
        activity_perk: activity?.title || null,
        activity_product_id: activity?.id || null,
      };

      if (isAmend) {
        // A2: an amendment keeps its existing reference — CS updates the same
        // Cloudbeds booking. Confirm it here (no separate reference step) and
        // re-notify both CS and the creator with the new dates.
        const { data: prop } = await supabase
          .from('properties').select('gm_email').eq('location', b.property).maybeSingle();
        const gmEmail = prop?.gm_email || null;

        // Brief: "amended email template that clarifies dates booked/changed".
        // Pull the booking being amended so CS sees old dates -> new dates.
        const { data: parent } = b.parent_booking_id
          ? await supabase
              .from('bookings')
              .select('check_in, check_out, property, room_type, room_quantity')
              .eq('id', b.parent_booking_id)
              .maybeSingle()
          : { data: null };

        const { error } = await supabase
          .from('bookings')
          .update({ status: 'confirmed', room_type: roomType, room_quantity: roomQuantity, ...perks, gm_email: gmEmail, approved_at: now, cs_notified_at: now, confirmed_at: now } as any)
          .eq('id', b.id);
        if (error) throw error;

        await supabase.functions.invoke('send-cs-booking-email', {
          body: {
            bookingId: b.id, creatorName: b.creator_name, email: b.creator_email,
            phone: b.applicants?.whatsapp_number || '',
            property: b.property, checkIn: b.check_in, checkOut: b.check_out,
            bookingType: 'amended', roomType, roomQuantity, referenceCode: b.reference_code,
            previousCheckIn: parent?.check_in ?? null,
            previousCheckOut: parent?.check_out ?? null,
            previousProperty: parent?.property ?? null,
            previousRoomType: (parent as any)?.room_type ?? null,
            previousRoomQuantity: (parent as any)?.room_quantity ?? null,
          },
        });
        await supabase.functions.invoke('send-booking-confirmed-email', {
          body: {
            bookingId: b.id,
            creatorName: b.creator_name, email: b.creator_email, gmEmail,
            referenceCode: b.reference_code, property: b.property,
            checkIn: b.check_in, checkOut: b.check_out,
            bookingToken: b.applicants?.booking_token,
          },
        });
        toast.success('Amendment confirmed — CS + creator notified (same reference)');
      } else {
        const { error } = await supabase
          .from('bookings')
          .update({ status: 'approved', room_type: roomType, room_quantity: roomQuantity, ...perks, approved_at: now, cs_notified_at: now } as any)
          .eq('id', b.id);
        if (error) throw error;

        const { data, error: fnErr } = await supabase.functions.invoke('send-cs-booking-email', {
          body: {
            bookingId: b.id, creatorName: b.creator_name, email: b.creator_email,
            phone: b.applicants?.whatsapp_number || '',
            property: b.property, checkIn: b.check_in, checkOut: b.check_out,
            bookingType: 'new', roomType, roomQuantity,
          },
        });
        if (fnErr || !(data as any)?.ok) {
          toast.warning('Approved, but the Customer Services email may not have sent — check the email log.');
        } else {
          toast.success('Approved — Customer Services notified');
        }
      }
      fetchBookings();
    } catch (e: any) {
      toast.error(e?.message || 'Could not approve booking');
    } finally {
      setRowBusy(b.id, false);
    }
  };

  // Cancel an approved/confirmed stay. CS is always told (it may be in
  // Cloudbeds); GM + hostel inbox only if it was confirmed; creator if ticked.
  const [cancelTarget, setCancelTarget] = useState<Booking | null>(null);
  const [cancelNote, setCancelNote] = useState('');
  const [cancelNotify, setCancelNotify] = useState(true);
  const [cancelling, setCancelling] = useState(false);
  const openCancel = (b: Booking) => { setCancelTarget(b); setCancelNote(''); setCancelNotify(true); };

  const handleCancel = async () => {
    const b = cancelTarget;
    if (!b) return;
    setCancelling(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      const { error } = await (supabase as any).from('bookings').update({
        status: 'cancelled',
        cancelled_at: new Date().toISOString(),
        cancelled_by: user?.email || 'admin',
        cancel_reason: cancelNote.trim() || null,
      }).eq('id', b.id);
      if (error) throw error;

      const { data, error: fnErr } = await supabase.functions.invoke('send-booking-cancelled-email', {
        body: { bookingId: b.id, previousStatus: b.status, message: cancelNote.trim(), notifyCreator: cancelNotify },
      });
      if (fnErr || !(data as any)?.ok) {
        toast.warning('Stay cancelled, but some notification emails may not have sent. Check the email log.');
      } else {
        toast.success(`Stay cancelled. CS${b.status === 'confirmed' ? ', the GM' : ''}${cancelNotify ? ' and the creator' : ''} notified.`);
      }
      setCancelTarget(null);
      fetchBookings();
    } catch (e: any) {
      toast.error(e?.message || 'Could not cancel the stay');
    } finally {
      setCancelling(false);
    }
  };

  const handleDecline = async (b: Booking) => {
    setRowBusy(b.id, true);
    try {
      const { error } = await supabase.from('bookings').update({ status: 'declined' }).eq('id', b.id);
      if (error) throw error;
      toast.success('Booking declined');
      fetchBookings();
    } catch (e: any) {
      toast.error(e?.message || 'Could not decline booking');
    } finally {
      setRowBusy(b.id, false);
    }
  };

  const handleConfirm = async (b: Booking) => {
    const ref = (refDrafts[b.id] || '').trim();
    if (!ref) { toast.error('Enter the Cloudbeds reference code first.'); return; }
    setRowBusy(b.id, true);
    try {
      // Resolve the property's GM email for the confirmation CC.
      const { data: prop } = await supabase
        .from('properties').select('gm_email').eq('location', b.property).maybeSingle();
      const gmEmail = prop?.gm_email || null;

      const { error } = await supabase
        .from('bookings')
        .update({ reference_code: ref, gm_email: gmEmail, status: 'confirmed', confirmed_at: new Date().toISOString() })
        .eq('id', b.id);
      if (error) throw error;

      const { data, error: fnErr } = await supabase.functions.invoke('send-booking-confirmed-email', {
        body: {
          bookingId: b.id,
          creatorName: b.creator_name,
          email: b.creator_email,
          gmEmail,
          referenceCode: ref,
          property: b.property,
          checkIn: b.check_in,
          checkOut: b.check_out,
          bookingToken: b.applicants?.booking_token,
        },
      });
      if (fnErr || !(data as any)?.ok) {
        toast.warning('Reference saved, but the confirmation email may not have sent — check the email log.');
      } else {
        toast.success(gmEmail ? 'Confirmed — creator emailed, GM CC’d' : 'Confirmed — creator emailed (no GM email on file yet)');
      }
      setRefDrafts((p) => ({ ...p, [b.id]: '' }));
      fetchBookings();
    } catch (e: any) {
      toast.error(e?.message || 'Could not confirm booking');
    } finally {
      setRowBusy(b.id, false);
    }
  };

  const needsReview = bookings.filter((b) => b.status === 'submitted');
  const awaitingRef = bookings.filter((b) => b.status === 'approved');
  const confirmedBookings = bookings.filter((b) => b.status === 'confirmed');

  // Phase 3 item 3: scroll to a section from the counter cards.
  const jumpTo = (key: string) => {
    if (key === 'confirmed') setStatusFilter('confirmed');
    if (key === 'all') setStatusFilter('All');
    if (key === 'confirmed' || key === 'all') setListOpen(true);
    const targetId = key === 'confirmed' ? 'section-all' : `section-${key}`;
    const el = document.getElementById(targetId);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    // Brief flash so it's obvious where you landed.
    el.classList.add('ring-2', 'ring-primary', 'ring-offset-4', 'rounded-lg');
    setTimeout(() => el.classList.remove('ring-2', 'ring-primary', 'ring-offset-4', 'rounded-lg'), 1200);
  };

  const months = useMemo(() => {
    const set = new Set(bookings.map((b) => b.check_in?.slice(0, 7)).filter(Boolean));
    return Array.from(set).sort().reverse();
  }, [bookings]);

  const propertiesInUse = useMemo(
    () => Array.from(new Set(bookings.map((b) => b.property))).sort(),
    [bookings],
  );

  // Every word has to match somewhere, so "shauna phuket" narrows to one stay.
  const searchWords = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const filtered = bookings.filter((b) => {
    if (monthFilter !== 'All' && !b.check_in?.startsWith(monthFilter)) return false;
    if (propertyFilter !== 'All' && b.property !== propertyFilter) return false;
    if (statusFilter !== 'All' && b.status !== statusFilter) return false;
    if (searchWords.length === 0) return true;
    const haystack = [b.creator_name, b.creator_email, b.creator_id, b.reference_code, b.property]
      .filter(Boolean).join(' ').toLowerCase();
    return searchWords.every((w) => haystack.includes(w));
  });
  const filtersActive = monthFilter !== 'All' || propertyFilter !== 'All' || statusFilter !== 'All';
  const showList = listOpen || searchWords.length > 0 || filtersActive;
  const visibleRows = filtered.slice(0, visibleCount);

  // A new search or filter starts back at the first page.
  useEffect(() => { setVisibleCount(LIST_PAGE); }, [search, monthFilter, propertyFilter, statusFilter]);

  // Report: bookings per month + per location (brief: dashboard report).
  const monthlyCounts = useMemo(() => {
    const map = new Map<string, number>();
    bookings.filter((b) => b.status !== 'cancelled' && b.status !== 'declined').forEach((b) => {
      const m = b.check_in?.slice(0, 7);
      if (m) map.set(m, (map.get(m) || 0) + 1);
    });
    return Array.from(map.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [bookings]);

  const locationCounts = useMemo(() => {
    const map = new Map<string, number>();
    bookings.filter((b) => b.status !== 'cancelled' && b.status !== 'declined').forEach((b) => map.set(b.property, (map.get(b.property) || 0) + 1));
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [bookings]);

  const fmtMonth = (m: string) => format(new Date(`${m}-01T00:00:00`), 'MMMM yyyy');
  const fmtDate = (d: string) => format(new Date(`${d}T00:00:00`), 'd MMM yyyy');

  const statusBadge = (b: Booking) => (
    <Badge className={STATUS_STYLES[b.status] || ''}>{STATUS_LABELS[b.status] || b.status}</Badge>
  );

  // Creatorhub Updates: marketing must pick the food and beverage perk (50% off
  // or a fixed amount) and can add one of the hostel's activities. Both go to
  // CS for the Cloudbeds notes and onto the creator's confirmation.
  const perksPicker = (b: Booking) => {
    const fnb = fnbFor(b);
    const activity = activityFor(b);
    const list = activityLists[b.property];
    const acts = list?.activities || [];
    const groups = [
      { label: 'Tours', items: acts.filter((a) => a.category !== 'nightly_event') },
      { label: 'Nightly events', items: acts.filter((a) => a.category === 'nightly_event') },
    ].filter((g) => g.items.length);
    const pickedMissing = activity && !acts.some((a) => (activity.id ? a.id === activity.id : a.title === activity.title));
    const missing = perksMissing(b);
    return (
      <div className="rounded-md border border-pink-200 bg-pink-50/40 p-3 space-y-2">
        <p className="text-xs font-semibold text-pink-900">Perks <span className="font-normal text-muted-foreground">(go to CS for the Cloudbeds notes and on the creator&rsquo;s confirmation)</span></p>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-muted-foreground whitespace-nowrap">Food &amp; beverage<span className="text-destructive">*</span>:</span>
          <Select value={fnb || undefined} onValueChange={(v) => setFnbDrafts((p) => ({ ...p, [b.id]: v }))}>
            <SelectTrigger className="h-8 w-48 text-sm" aria-label="Food and beverage perk"><SelectValue placeholder="Choose…" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="half_off">50% off food &amp; beverage</SelectItem>
              <SelectItem value="fixed">Fixed amount</SelectItem>
            </SelectContent>
          </Select>
          {fnb === 'fixed' && (
            <Input
              className="h-8 w-32 text-sm"
              placeholder="e.g. $20"
              aria-label="Fixed food and beverage amount"
              value={fnbAmountFor(b)}
              onChange={(e) => setFnbAmountDrafts((p) => ({ ...p, [b.id]: e.target.value }))}
            />
          )}
          {fnb === 'fixed' && <span className="text-xs text-muted-foreground">off food &amp; beverage</span>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-muted-foreground whitespace-nowrap">Activity (optional):</span>
          <Select
            value={activity ? (activity.id || `title:${activity.title}`) : 'none'}
            onValueChange={(v) => {
              if (v === 'none') { setActivityDrafts((p) => ({ ...p, [b.id]: null })); return; }
              const a = acts.find((x) => x.id === v);
              if (a) setActivityDrafts((p) => ({ ...p, [b.id]: { id: a.id, title: a.title } }));
            }}
          >
            <SelectTrigger className="h-8 w-64 max-w-full text-sm" aria-label="Activity perk"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="none">No activity</SelectItem>
              {pickedMissing && activity && (
                <SelectItem value={activity.id || `title:${activity.title}`}>{activity.title}</SelectItem>
              )}
              {groups.map((g) => (
                <SelectGroup key={g.label}>
                  <SelectLabel>{g.label}</SelectLabel>
                  {g.items.map((a) => <SelectItem key={a.id} value={a.id}>{a.title}</SelectItem>)}
                </SelectGroup>
              ))}
            </SelectContent>
          </Select>
          <span className="text-xs text-muted-foreground">
            {!list || list.loading
              ? 'Loading activities…'
              : !list.configured
                ? 'Activity list not connected yet'
                : list.error
                  ? list.error
                  : acts.length === 0
                    ? `No activities listed for ${b.property}`
                    : `${acts.length} from the Experience Dashboard`}
          </span>
        </div>
        {missing && <p className="text-xs text-destructive">{missing} to approve.</p>}
      </div>
    );
  };

  const reviewCard = (b: Booking) => (
    <Card key={b.id} className={b.type === 'amended' ? 'border-red-300 bg-red-50/40' : ''}>
      <CardContent className="p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <p className="font-semibold text-foreground">{b.creator_name || '—'}</p>
              {b.type === 'amended' && <Badge className="bg-red-600 text-white">AMENDED · URGENT</Badge>}
              {b.type === 'new' && <Badge variant="secondary">New booking</Badge>}
            </div>
            <p className="text-xs text-muted-foreground truncate">{b.creator_email}</p>
            {b.type === 'amended' && b.reference_code && (
              <p className="text-xs text-red-700 mt-0.5">Amendment of booking <span className="font-mono font-semibold">{b.reference_code}</span> — keeps the same reference</p>
            )}
          </div>
          <span className="text-xs text-muted-foreground whitespace-nowrap">{relativeTime(b.submitted_at)}</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm">
          <div className="flex items-center gap-1.5"><MapPin className="h-4 w-4 text-primary" />{b.property}</div>
          <div className="flex items-center gap-1.5"><CalendarDays className="h-4 w-4 text-primary" />{fmtDate(b.check_in)} – {fmtDate(b.check_out)} · {b.nights}n</div>
        </div>

        {b.other_requests ? (
          <div className="rounded-md bg-muted p-3 text-sm">
            <p className="text-xs font-semibold text-muted-foreground mb-1">Other requests</p>
            {b.other_requests}
          </div>
        ) : (
          <p className="text-xs text-muted-foreground italic">No additional requests.</p>
        )}

        {/* Phase 3 item 4: the conversation sits with the booking it's about,
            so a reply is visible at the point of deciding. */}
        {(() => {
          const convo = threadFor(b);
          if (convo.length === 0) return null;
          return (
            <div className="rounded-md border bg-background">
              <div className="flex items-center justify-between px-3 py-2 border-b">
                <p className="text-xs font-semibold text-muted-foreground">
                  Conversation ({convo.length})
                </p>
                {convo.some((m) => m.kind === 'reply') && (
                  <Badge className="bg-blue-100 text-blue-800 text-[10px]">
                    {convo.filter((m) => m.kind === 'reply').length} repl{convo.filter((m) => m.kind === 'reply').length === 1 ? 'y' : 'ies'}
                  </Badge>
                )}
              </div>
              <div className="p-3 space-y-2 max-h-64 overflow-y-auto">
                {convo.map((m) => (
                  <div key={`${m.kind}-${m.id}`} className={m.kind === 'reply' ? 'flex justify-start' : 'flex justify-end'}>
                    <div className={`max-w-[85%] rounded-2xl px-3 py-2 ${
                      m.kind === 'reply'
                        ? 'bg-blue-50 border border-blue-200 rounded-tl-sm'
                        : 'bg-muted rounded-tr-sm'
                    }`}>
                      <p className="text-[11px] font-semibold text-muted-foreground mb-0.5">{m.who}</p>
                      <p className="text-sm whitespace-pre-wrap break-words">{(m.text || '').trim() || <span className="italic text-muted-foreground">(no text)</span>}</p>
                      <p className="text-[10px] text-muted-foreground mt-1">{new Date(m.at).toLocaleString()}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })()}

        <Textarea
          placeholder="Message to creator (optional) — e.g. a question about their request…"
          value={messageDrafts[b.id] || ''}
          onChange={(e) => setMessageDrafts((p) => ({ ...p, [b.id]: e.target.value }))}
          className="min-h-[70px] text-sm"
        />
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-muted-foreground whitespace-nowrap">Room type:</span>
          <Select value={roomDrafts[b.id] || 'dorm'} onValueChange={(v) => setRoomDrafts((p) => ({ ...p, [b.id]: v }))}>
            <SelectTrigger className="h-8 w-44 text-sm"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="dorm">Standard dorm</SelectItem>
              <SelectItem value="private">Private room</SelectItem>
            </SelectContent>
          </Select>
          <span className="text-xs font-semibold text-muted-foreground whitespace-nowrap ml-2">Qty:</span>
          <Select value={String(qtyDrafts[b.id] || 1)} onValueChange={(v) => setQtyDrafts((p) => ({ ...p, [b.id]: Number(v) }))}>
            <SelectTrigger className="h-8 w-20 text-sm" aria-label={(roomDrafts[b.id] || 'dorm') === 'private' ? 'Number of rooms' : 'Number of beds'}><SelectValue /></SelectTrigger>
            <SelectContent>
              {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                <SelectItem key={n} value={String(n)}>{n}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <span className="text-xs text-muted-foreground whitespace-nowrap">
            {(roomDrafts[b.id] || 'dorm') === 'private'
              ? ((qtyDrafts[b.id] || 1) === 1 ? 'room' : 'rooms')
              : ((qtyDrafts[b.id] || 1) === 1 ? 'bed' : 'beds')}
          </span>
        </div>
        {perksPicker(b)}
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" disabled={busy[b.id]} onClick={() => handleSendMessage(b)}>Send message</Button>
          <Button size="sm" className="bg-green-600 hover:bg-green-700" disabled={busy[b.id] || Boolean(perksMissing(b))} title={perksMissing(b) || undefined} onClick={() => handleApprove(b)}>{b.type === 'amended' ? 'Approve amendment & notify CS' : 'Approve & notify CS'}</Button>
          <Button size="sm" variant="destructive" disabled={busy[b.id]} onClick={() => handleDecline(b)}>Decline</Button>
        </div>
      </CardContent>
    </Card>
  );

  return (
    <div className="min-h-screen bg-muted p-3 sm:p-6">
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-2">
          <Button variant="ghost" size="sm" onClick={() => navigate('/dashboard')} className="gap-2">
            <ArrowLeft className="h-4 w-4" /> Dashboard
          </Button>
          <div className="flex items-center gap-2">
            <Button size="sm" onClick={() => openAdd()} className="gap-1">
              <Plus className="h-3.5 w-3.5" /> Add a collab
            </Button>
            <Button variant="outline" size="sm" onClick={fetchBookings} className="gap-1">
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </Button>
          </div>
        </div>

        <AddCollabDialog open={addOpen} onOpenChange={setAddOpen} existing={bookings} defaults={addDefaults} onAdded={fetchBookings} />

        <h1 className="text-xl sm:text-3xl font-bold tracking-tight text-foreground">Bookings</h1>

        {/* Phase 3 item 3: the counters are jump buttons — CS clicks "Awaiting
            reference" and lands on that section instead of hunting for it. */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { key: 'all', label: 'Total bookings', count: bookings.length, cls: '', numCls: '', titleCls: 'text-muted-foreground' },
            { key: 'review', label: 'Needs review', count: needsReview.length, cls: 'border-orange-200 bg-orange-50 hover:bg-orange-100', numCls: 'text-orange-800', titleCls: 'text-orange-700' },
            { key: 'awaiting', label: 'Awaiting reference', count: awaitingRef.length, cls: 'border-blue-200 bg-blue-50 hover:bg-blue-100', numCls: 'text-blue-800', titleCls: 'text-blue-700' },
            { key: 'confirmed', label: 'Confirmed', count: confirmedBookings.length, cls: 'border-green-200 bg-green-50 hover:bg-green-100', numCls: 'text-green-800', titleCls: 'text-green-700' },
          ].map((s) => (
            <Card
              key={s.key}
              role="button"
              tabIndex={0}
              onClick={() => jumpTo(s.key)}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); jumpTo(s.key); } }}
              className={`cursor-pointer transition-shadow hover:shadow-md focus:outline-none focus:ring-2 focus:ring-primary/50 ${s.cls}`}
            >
              <CardHeader className="pb-1 p-3 sm:p-4"><CardTitle className={`text-xs ${s.titleCls}`}>{s.label}</CardTitle></CardHeader>
              <CardContent className="p-3 pt-0 sm:p-4 sm:pt-0">
                <div className={`text-2xl font-bold ${s.numCls}`}>{s.count}</div>
                <p className="text-[11px] text-muted-foreground mt-0.5">Jump to section</p>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Needs review */}
        <div className="space-y-3 scroll-mt-6" id="section-review">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <h2 className="text-lg font-bold text-foreground">Needs review ({needsReview.length})</h2>
            <Button variant="outline" size="sm" onClick={refreshReplies} disabled={refreshingReplies}>
              <RefreshCw className={`h-4 w-4 mr-1.5 ${refreshingReplies ? 'animate-spin' : ''}`} />
              {refreshingReplies ? 'Checking…' : 'Check for replies'}
            </Button>
          </div>
          {loading ? (
            <p className="text-muted-foreground text-sm">Loading…</p>
          ) : needsReview.length === 0 ? (
            <Card className="bg-muted border-dashed"><CardContent className="py-8 text-center text-muted-foreground text-sm">All caught up — no bookings waiting for review.</CardContent></Card>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">{needsReview.map(reviewCard)}</div>
          )}
        </div>

        {/* Awaiting reference */}
        {awaitingRef.length > 0 && (
          <div className="space-y-3 scroll-mt-6" id="section-awaiting">
            <h2 className="text-lg font-bold text-foreground">Awaiting Cloudbeds reference ({awaitingRef.length})</h2>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {awaitingRef.map((b) => (
                <Card key={b.id}>
                  <CardContent className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div><p className="font-semibold">{b.creator_name}</p><p className="text-xs text-muted-foreground">{b.property} · {fmtDate(b.check_in)} – {fmtDate(b.check_out)}</p></div>
                      {statusBadge(b)}
                    </div>
                    {perkSummary(b) && <p className="text-xs"><span className="font-semibold">Perks:</span> {perkSummary(b)}</p>}
                    <p className="text-xs text-muted-foreground">Enter the Cloudbeds reference code once the booking is in the system. This confirms the creator and CCs the GM.</p>
                    <div className="flex gap-2">
                      <Input
                        placeholder="Cloudbeds reference code"
                        value={refDrafts[b.id] || ''}
                        onChange={(e) => setRefDrafts((p) => ({ ...p, [b.id]: e.target.value }))}
                      />
                      <Button className="bg-primary hover:bg-primary/90 shrink-0" disabled={busy[b.id]} onClick={() => handleConfirm(b)}>Confirm</Button>
                    </div>
                    <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive hover:bg-destructive/10 px-2 h-7" onClick={() => openCancel(b)}>Cancel stay</Button>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        )}

        {/* All bookings */}
        <Card className="scroll-mt-6" id="section-all">
          <CardHeader className="p-3 sm:p-6">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-base sm:text-lg">All bookings ({bookings.length})</CardTitle>
              <Button variant="ghost" size="sm" className="gap-1 shrink-0" onClick={() => setListOpen((o) => !o)}>
                {listOpen ? <>Hide list <ChevronUp className="h-4 w-4" /></> : <>Show list <ChevronDown className="h-4 w-4" /></>}
              </Button>
            </div>
            <div className="relative mt-3">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search creators by name, email, creator ID or booking ref"
                className="pl-9 pr-9"
                aria-label="Search bookings"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
                  aria-label="Clear search"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
            <div className="flex flex-col sm:flex-row gap-2 mt-2">
              <Select value={monthFilter} onValueChange={setMonthFilter}>
                <SelectTrigger className="sm:w-56"><SelectValue placeholder="Month" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="All">All months</SelectItem>
                  {months.map((m) => <SelectItem key={m} value={m}>{fmtMonth(m)}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={propertyFilter} onValueChange={setPropertyFilter}>
                <SelectTrigger className="sm:w-56"><SelectValue placeholder="Property" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="All">All properties</SelectItem>
                  {propertiesInUse.map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="sm:w-48"><SelectValue placeholder="Status" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="All">All statuses</SelectItem>
                  <SelectItem value="submitted">Needs review</SelectItem>
                  <SelectItem value="approved">Awaiting reference</SelectItem>
                  <SelectItem value="confirmed">Confirmed</SelectItem>
                  <SelectItem value="declined">Declined</SelectItem>
                  <SelectItem value="cancelled">Cancelled</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardHeader>
          <CardContent className="p-3 sm:p-6 pt-0">
            {!showList ? (
              <div className="rounded-md border border-dashed py-6 px-4 text-center text-sm text-muted-foreground">
                Search for a creator above, or{' '}
                <button type="button" className="font-medium text-primary hover:underline" onClick={() => setListOpen(true)}>
                  show all {bookings.length} bookings
                </button>.
              </div>
            ) : (
            <>
            <div className="rounded-md border overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Creator</TableHead>
                    <TableHead>Property</TableHead>
                    <TableHead>Dates</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Reference</TableHead>
                    <TableHead className="text-right"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.length === 0 ? (
                    <TableRow><TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                      {searchWords.length > 0 ? `No bookings match "${search.trim()}".` : 'No bookings.'}
                    </TableCell></TableRow>
                  ) : visibleRows.map((b) => (
                    <TableRow key={b.id} className="cursor-pointer hover:bg-muted/50" onClick={() => navigate(`/applicants/${b.applicant_id}`)}>
                      <TableCell>
                        <div className="font-medium">{b.creator_name}</div>
                        <div className="text-xs text-muted-foreground">{b.creator_id || ''} {b.applicants?.whatsapp_number ? `· ${b.applicants.whatsapp_number}` : ''}</div>
                      </TableCell>
                      <TableCell>{b.property}</TableCell>
                      <TableCell className="text-sm">{fmtDate(b.check_in)} – {fmtDate(b.check_out)}<span className="text-muted-foreground"> · {b.nights}n</span></TableCell>
                      <TableCell>
                        {b.type === 'amended'
                          ? <Badge className="bg-red-600 text-white">Amended</Badge>
                          : b.added_by
                            ? <Badge variant="outline" className="whitespace-nowrap" title={`Added by ${b.added_by}`}>Added manually</Badge>
                            : <Badge variant="secondary">New</Badge>}
                      </TableCell>
                      <TableCell>{statusBadge(b)}</TableCell>
                      <TableCell className="font-mono text-sm">{b.reference_code || '—'}</TableCell>
                      <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                        {(b.status === 'approved' || b.status === 'confirmed') && (
                          <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive hover:bg-destructive/10 h-7 px-2" onClick={() => openCancel(b)}>Cancel stay</Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            {filtered.length > 0 && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mt-3 text-sm text-muted-foreground">
                <span>Showing {visibleRows.length} of {filtered.length}</span>
                {filtered.length > visibleRows.length && (
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" onClick={() => setVisibleCount((n) => n + LIST_PAGE)}>
                      Show {Math.min(LIST_PAGE, filtered.length - visibleRows.length)} more
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => setVisibleCount(filtered.length)}>Show all</Button>
                  </div>
                )}
              </div>
            )}
            </>
            )}
          </CardContent>
        </Card>

        <AlertDialog open={!!cancelTarget} onOpenChange={(o) => { if (!o && !cancelling) setCancelTarget(null); }}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Cancel this stay?</AlertDialogTitle>
              <AlertDialogDescription asChild>
                <div className="space-y-3 text-sm text-muted-foreground">
                  {cancelTarget && (
                    <p>
                      <strong className="text-foreground">{cancelTarget.creator_name}</strong> at {cancelTarget.property},{' '}
                      {fmtDate(cancelTarget.check_in)} to {fmtDate(cancelTarget.check_out)}
                      {cancelTarget.reference_code ? <> (ref <span className="font-mono">{cancelTarget.reference_code}</span>)</> : null}.
                    </p>
                  )}
                  <ul className="list-disc pl-5 space-y-1">
                    <li>Customer Services are emailed to cancel it in Cloudbeds.</li>
                    {cancelTarget?.status === 'confirmed' && <li>The GM and the hostel inbox are told the creator is no longer coming.</li>}
                  </ul>
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-foreground">Message to the creator (optional)</label>
                    <Textarea rows={3} value={cancelNote} onChange={(e) => setCancelNote(e.target.value)}
                      placeholder="e.g. We're fully booked over those dates, happy to help you pick new ones." />
                  </div>
                  <label className="flex items-center gap-2 text-foreground cursor-pointer">
                    <Checkbox checked={cancelNotify} onCheckedChange={(v) => setCancelNotify(v === true)} />
                    Email the creator
                  </label>
                </div>
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={cancelling}>Keep stay</AlertDialogCancel>
              <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                disabled={cancelling} onClick={(e) => { e.preventDefault(); handleCancel(); }}>
                {cancelling ? 'Cancelling…' : 'Cancel stay'}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        {/* Phase 3 item 2: live view of who is staying where and when. */}
        <BookingCalendar bookings={bookings as any} onAdd={openAdd} />

        {/* Report tables */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card>
            <CardHeader className="p-4"><CardTitle className="text-base">Bookings per month</CardTitle></CardHeader>
            <CardContent className="p-4 pt-0">
              {monthlyCounts.length === 0 ? <p className="text-sm text-muted-foreground">No data yet.</p> : (
                <div className="space-y-1.5">
                  {monthlyCounts.map(([m, c]) => (
                    <div key={m} className="flex justify-between text-sm border-b last:border-0 py-1.5">
                      <span>{fmtMonth(m)}</span><span className="font-semibold">{c}</span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="p-4"><CardTitle className="text-base">Bookings per location</CardTitle></CardHeader>
            <CardContent className="p-4 pt-0">
              {locationCounts.length === 0 ? <p className="text-sm text-muted-foreground">No data yet.</p> : (
                <div className="space-y-1.5">
                  {locationCounts.map(([p, c]) => (
                    <div key={p} className="flex justify-between text-sm border-b last:border-0 py-1.5">
                      <span>{p}</span><span className="font-semibold">{c}</span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
