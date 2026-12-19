import { describe, expect, it } from 'vitest';
import {
  addDays, collabCreators, collabError, collabRow, collabWarnings, nightsBetween, searchCreators,
  type CollabForm,
} from '@/lib/manualCollab';

const creator = { id: 'a1', full_name: 'Sam Test', email: 'sam@x.com', creator_id: 'CH001', creator_code: 'SAM10', booking_token: 't' };
const form = (patch: Partial<CollabForm> = {}): CollabForm => ({
  creator, property: 'Bangkok', checkIn: '2027-02-01', checkOut: '2027-02-04',
  roomType: 'dorm', roomQuantity: 1, fnbPerk: 'half_off', fnbAmount: '', activity: null, notes: '',
  stage: 'confirmed', reference: 'REF1', emailCreator: true, notifyCs: true, ...patch,
});

describe('dates', () => {
  it('counts nights and adds days across a month end', () => {
    expect(nightsBetween('2027-01-30', '2027-02-02')).toBe(3);
    expect(addDays('2027-02-28', 1)).toBe('2027-03-01');
  });
});

describe('collabError', () => {
  it('a complete form can be saved', () => expect(collabError(form())).toBeNull());
  it('needs a creator, hostel, dates in order and the F&B perk', () => {
    expect(collabError(form({ creator: null }))).toMatch(/creator/);
    expect(collabError(form({ property: '' }))).toMatch(/hostel/);
    expect(collabError(form({ checkOut: '2027-02-01' }))).toMatch(/after check-in/);
    expect(collabError(form({ fnbPerk: '' }))).toMatch(/food/);
    expect(collabError(form({ fnbPerk: 'fixed', fnbAmount: ' ' }))).toMatch(/fixed/);
  });
  it('a reference is only needed when the confirmation is emailed', () => {
    expect(collabError(form({ reference: '' }))).toMatch(/reference/);
    expect(collabError(form({ reference: '', emailCreator: false }))).toBeNull();
    expect(collabError(form({ reference: '', stage: 'needs_cs' }))).toBeNull();
  });
});

describe('collabWarnings', () => {
  it('flags long stays, past check-ins and clashes with the creator\'s other stays', () => {
    const existing = [
      { id: 'b1', applicant_id: 'a1', property: 'Pai', check_in: '2027-02-03', check_out: '2027-02-05', status: 'confirmed' },
      { id: 'b2', applicant_id: 'a1', property: 'Pai', check_in: '2027-02-01', check_out: '2027-02-03', status: 'cancelled' },
    ];
    const w = collabWarnings(form({ checkOut: '2027-02-08' }), existing, '2027-02-02');
    expect(w).toHaveLength(3);
    expect(w[2]).toMatch(/Pai from 2027-02-03/);
  });
  it('back-to-back stays and cancelled ones are not clashes', () => {
    const existing = [{ id: 'b1', applicant_id: 'a1', property: 'Pai', check_in: '2027-02-04', check_out: '2027-02-06', status: 'confirmed' }];
    expect(collabWarnings(form(), existing, '2027-01-01')).toEqual([]);
  });
});

describe('collabRow', () => {
  const now = '2026-12-19T00:00:00.000Z';
  it('an already-booked stay is confirmed with the GM stored', () => {
    expect(collabRow(form({ activity: { id: 'x', title: 'Boat day' } }), { addedBy: 'cai@x.com', gmEmail: 'gm@x.com', now })).toMatchObject({
      applicant_id: 'a1', creator_id: 'CH001', nights: 3, type: 'new', status: 'confirmed', reference_code: 'REF1',
      fnb_perk: 'half_off', fnb_amount: null, activity_perk: 'Boat day', activity_product_id: 'x',
      gm_email: 'gm@x.com', confirmed_at: now, cs_notified_at: null, added_by: 'cai@x.com',
    });
  });
  it('a stay CS still has to book waits for its reference', () => {
    expect(collabRow(form({ stage: 'needs_cs', reference: '', fnbPerk: 'fixed', fnbAmount: ' $20 ' }), { addedBy: 'cai@x.com', gmEmail: 'gm@x.com', now })).toMatchObject({
      status: 'approved', reference_code: null, gm_email: null, confirmed_at: null, cs_notified_at: now, fnb_amount: '$20',
    });
  });
});

describe('creators', () => {
  const rows = [
    { ...creator, status: 'done', flow: 'prod', deleted_at: null, creator_type: 'Content Creator' },
    { ...creator, id: 'p', full_name: 'Partner Co', status: 'done', flow: 'prod', deleted_at: null, creator_type: 'Partner' },
    { ...creator, id: 'd', status: 'done', flow: 'prod', deleted_at: '2026-01-01', creator_type: null },
    { ...creator, id: 't', status: 'approved', flow: 'test', deleted_at: null, creator_type: null },
    { ...creator, id: 'n', status: 'pending', flow: 'prod', deleted_at: null, creator_type: null },
  ];
  it('only approved, live, non-partner creators can have a stay', () => {
    expect(collabCreators(rows).map((r) => r.id)).toEqual(['a1']);
  });
  it('search matches every word against name, email, ID and code', () => {
    expect(searchCreators(rows, 'sam ch001').map((r) => r.id)).toContain('a1');
    expect(searchCreators(rows, 'partner')).toEqual([rows[1]]);
    expect(searchCreators(rows, '')).toEqual([]);
  });
});
