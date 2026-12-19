// Manual collabs (19 Dec 2026): staff add a stay on the Bookings page for a
// collab arranged outside the creator's booking link (by email, DM, in person).
// It goes into the same bookings table, so it shows on the stay calendar, the
// bookings list and the creator's page like any other stay.
//
// Two ways in:
//   'confirmed' already booked in Cloudbeds: saved as confirmed with its
//               reference; the confirmation email (GM + hostel CC'd) is optional.
//   'needs_cs'  Customer Services still has to book it: saved as approved and
//               CS is emailed, then it follows the usual "Awaiting reference" step.
//
// The creator booking page's rules (5 nights, 2 days' notice, Christmas and
// New Year) are for creators booking themselves; staff can override them, so
// here they are warnings, not errors.

export type CollabStage = 'confirmed' | 'needs_cs';

export type CollabCreator = {
  id: string;
  full_name: string | null;
  email: string | null;
  creator_id: string | null;
  creator_code?: string | null;
  status?: string | null;
  creator_type?: string | null;
  booking_token?: string | null;
  whatsapp_number?: string | null;
};

export type CollabForm = {
  creator: CollabCreator | null;
  property: string;
  checkIn: string;
  checkOut: string;
  roomType: 'dorm' | 'private';
  roomQuantity: number;
  fnbPerk: '' | 'half_off' | 'fixed';
  fnbAmount: string;
  activity: { id: string | null; title: string } | null;
  notes: string;
  stage: CollabStage;
  reference: string;
  emailCreator: boolean;
  notifyCs: boolean;
};

export type ExistingStay = {
  id: string;
  applicant_id: string;
  property: string;
  check_in: string;
  check_out: string;
  status: string;
};

const DAY = 86400000;
const toUtc = (ymd: string) => Date.parse(`${ymd}T00:00:00Z`);

/** Nights between two yyyy-mm-dd dates; NaN if either is missing. */
export const nightsBetween = (checkIn: string, checkOut: string) => Math.round((toUtc(checkOut) - toUtc(checkIn)) / DAY);

/** yyyy-mm-dd plus n days. */
export const addDays = (ymd: string, n: number) => new Date(toUtc(ymd) + n * DAY).toISOString().slice(0, 10);

/** Today as yyyy-mm-dd in the browser's own timezone. */
export const todayYmd = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** What stops the form from saving, or null when it can be saved. */
export function collabError(f: CollabForm): string | null {
  if (!f.creator) return 'Choose the creator';
  if (!f.property) return 'Choose the hostel';
  if (!f.checkIn || !f.checkOut) return 'Choose the check-in and check-out dates';
  if (!(nightsBetween(f.checkIn, f.checkOut) >= 1)) return 'Check-out must be after check-in';
  if (!f.fnbPerk) return 'Choose the food & beverage perk';
  if (f.fnbPerk === 'fixed' && !f.fnbAmount.trim()) return 'Type the fixed food & beverage amount';
  if (f.stage === 'confirmed' && f.emailCreator && !f.reference.trim()) {
    return 'Add the Cloudbeds reference, or untick the confirmation email';
  }
  return null;
}

/** Things worth a second look that don't stop the save. */
export function collabWarnings(f: CollabForm, existing: ExistingStay[], today = todayYmd()): string[] {
  const out: string[] = [];
  if (!f.checkIn || !f.checkOut) return out;
  const nights = nightsBetween(f.checkIn, f.checkOut);
  if (nights > 5) out.push(`${nights} nights is longer than the usual 5-night creator stay.`);
  if (f.checkIn < today) out.push('Check-in is in the past, so this is logged as a stay that already started.');
  if (f.creator) {
    const clash = existing.find((b) =>
      b.applicant_id === f.creator!.id
      && b.status !== 'declined' && b.status !== 'cancelled'
      && b.check_in < f.checkOut && f.checkIn < b.check_out);
    if (clash) out.push(`${f.creator.full_name || 'This creator'} already has a stay at ${clash.property} from ${clash.check_in} to ${clash.check_out}.`);
  }
  return out;
}

/** The bookings row to insert. */
export function collabRow(f: CollabForm, opts: { addedBy: string; gmEmail: string | null; now?: string }) {
  const c = f.creator!;
  const now = opts.now ?? new Date().toISOString();
  const confirmed = f.stage === 'confirmed';
  return {
    applicant_id: c.id,
    creator_id: c.creator_id,
    creator_name: c.full_name,
    creator_email: c.email,
    property: f.property,
    check_in: f.checkIn,
    check_out: f.checkOut,
    nights: nightsBetween(f.checkIn, f.checkOut),
    other_requests: f.notes.trim() || null,
    type: 'new',
    status: confirmed ? 'confirmed' : 'approved',
    reference_code: f.reference.trim() || null,
    room_type: f.roomType,
    room_quantity: f.roomQuantity,
    fnb_perk: f.fnbPerk,
    fnb_amount: f.fnbPerk === 'fixed' ? f.fnbAmount.trim() : null,
    activity_perk: f.activity?.title || null,
    activity_product_id: f.activity?.id || null,
    gm_email: confirmed ? opts.gmEmail : null,
    approved_at: now,
    cs_notified_at: !confirmed && f.notifyCs ? now : null,
    confirmed_at: confirmed ? now : null,
    added_by: opts.addedBy,
  };
}

/** Creators a collab can be added for: approved, not deleted, not test, not partners. */
export function collabCreators<T extends CollabCreator & { flow?: string | null; deleted_at?: string | null }>(rows: T[]): T[] {
  return rows.filter((r) =>
    ['approved', 'code_generated', 'done'].includes(String(r.status))
    && !r.deleted_at && r.flow !== 'test' && r.creator_type !== 'Partner');
}

/** Creators whose name, email, creator ID or code contains every typed word. */
export function searchCreators<T extends CollabCreator>(rows: T[], query: string, limit = 8): T[] {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return rows
    .filter((r) => {
      const hay = [r.full_name, r.email, r.creator_id, r.creator_code].filter(Boolean).join(' ').toLowerCase();
      return words.every((w) => hay.includes(w));
    })
    .slice(0, limit);
}
