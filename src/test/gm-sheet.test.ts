import { describe, expect, it } from 'vitest';
import { cleanGmRows, hostelsIn, planGmSync, tidyName, type GmProperty } from '../../supabase/functions/_shared/gm-sheet.ts';
import { joinCc, sheetGms } from '@/lib/gmCc';

const LOCATIONS = ['Bangkok', 'Chiang Mai', 'Pai', 'Phuket', 'Nusa Lembongan', 'Uluwatu', 'Panglao', 'Siquijor', 'Hoi An', 'Hanoi', 'Gili Trawangan'];
const prop = (location: string, gm_email: string | null, extra: string | null = null, gm_name: string | null = null): GmProperty =>
  ({ id: location, location, gm_email, gm_cc_extra: extra, gm_name });
const row = (hostel: string, email: string, full_name = '') => ({ country: 'X', hostel, full_name, email, job_title: 'General Manager' });

describe('hostelsIn (GM sheet hostel labels)', () => {
  it('reads codes, names and shared hostels', () => {
    expect(hostelsIn('PAI & CNX', LOCATIONS)).toEqual({ locations: ['Pai', 'Chiang Mai'], unknown: [] });
    expect(hostelsIn('NLB & ULU', LOCATIONS)).toEqual({ locations: ['Nusa Lembongan', 'Uluwatu'], unknown: [] });
    expect(hostelsIn('GILI T', LOCATIONS)).toEqual({ locations: ['Gili Trawangan'], unknown: [] });
    expect(hostelsIn('bangkok', LOCATIONS)).toEqual({ locations: ['Bangkok'], unknown: [] });
  });
  it('ignores a dangling "&" and reports names it does not know', () => {
    expect(hostelsIn('HOI AN & ', LOCATIONS)).toEqual({ locations: ['Hoi An'], unknown: [] });
    expect(hostelsIn('BKK / Koh Tao', LOCATIONS)).toEqual({ locations: ['Bangkok'], unknown: ['Koh Tao'] });
  });
});

describe('tidyName', () => {
  it('turns "SURNAME, First" round and title-cases the rest', () => {
    expect(tidyName('ESPOSITO, DANIEL GENNARO ')).toBe('Daniel Esposito');
    expect(tidyName("O'NEIL MICHAEL ANDREW")).toBe("O'Neil Michael Andrew");
    expect(tidyName('Kyle Walters')).toBe('Kyle Walters');
  });
});

describe('planGmSync', () => {
  it('leaves matching hostels alone, ignoring case', () => {
    const plan = planGmSync([prop('Bangkok', 'Connor@x.com')], cleanGmRows([row('BKK', 'connor@x.com')]));
    expect(plan).toMatchObject({ changes: [], matched: ['Bangkok'] });
  });
  it('keeps hand-added extras and the GM name when only the order differs', () => {
    const plan = planGmSync([prop('Siquijor', 'extra@x.com, jay@x.com', 'extra@x.com', 'Jayson')], cleanGmRows([row('PLO & SQR', 'jay@x.com')]));
    expect(plan).toMatchObject({ changes: [] });
  });
  it('a new GM replaces the old one, keeps extras and takes the sheet name', () => {
    const plan = planGmSync([prop('Siquijor', 'old@x.com, extra@x.com', 'extra@x.com', 'Old')], cleanGmRows([row('SQR', 'new@x.com', 'DOE, JANE')]));
    expect('changes' in plan && plan.changes).toEqual([
      { id: 'Siquijor', location: 'Siquijor', from: 'old@x.com, extra@x.com', to: 'new@x.com, extra@x.com', gm_name: 'Jane Doe', gmChanged: true },
    ]);
  });
  it('two rows for one hostel are both CC\'d', () => {
    const plan = planGmSync([prop('Nusa Lembongan', 'b@x.com'), prop('Uluwatu', 'j@x.com')],
      cleanGmRows([row('NLB', 'b@x.com', 'Benji T'), row('NLB & ULU', 'j@x.com', 'Josh G')]));
    expect('changes' in plan && plan.changes.map((c) => [c.location, c.to, c.gm_name])).toEqual([['Nusa Lembongan', 'b@x.com, j@x.com', 'Benji T & Josh G']]);
  });
  it('never touches a hostel the sheet does not list', () => {
    const plan = planGmSync([prop('Bangkok', 'c@x.com'), prop('Hanoi', 'h@x.com')], cleanGmRows([row('BKK', 'c@x.com')]));
    expect(plan).toMatchObject({ changes: [], notOnSheet: ['Hanoi'] });
  });
  it('refuses an empty tab or one where no hostel matches', () => {
    expect(planGmSync([prop('Bangkok', 'c@x.com')], cleanGmRows([row('BKK', 'not an email')]))).toHaveProperty('error');
    expect(planGmSync([prop('Bangkok', 'c@x.com')], cleanGmRows([row('Atlantis', 'c@x.com')]))).toHaveProperty('error');
  });
});

describe('Properties page GM helpers', () => {
  it('splits the sheet GMs from the extras and joins them back', () => {
    const p = { gm_email: 'jay@x.com, extra@x.com', gm_cc_extra: 'extra@x.com' };
    expect(sheetGms(p)).toEqual(['jay@x.com']);
    expect(joinCc(['jay@x.com'], ['extra@x.com', 'JAY@x.com'])).toBe('jay@x.com, extra@x.com');
  });
});
