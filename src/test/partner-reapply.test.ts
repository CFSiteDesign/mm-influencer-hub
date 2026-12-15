import { describe, expect, it } from 'vitest';
import { likeExact, planPartnerApplication } from '../../supabase/functions/submit-partner-application/reapply.ts';

describe('Partner application with an email we have seen before', () => {
  it('a new email is saved as a new application', () => {
    expect(planPartnerApplication([])).toEqual({ action: 'insert' });
    expect(planPartnerApplication(null)).toEqual({ action: 'insert' });
  });

  it('an email with a live application is told it has already applied', () => {
    expect(planPartnerApplication([{ id: 'a', deleted_at: null }])).toEqual({ action: 'reject' });
    expect(planPartnerApplication([
      { id: 'old', deleted_at: '2026-12-09T07:13:51Z' }, { id: 'live', deleted_at: null },
    ])).toEqual({ action: 'reject' });
  });

  it('someone removed in the dashboard can apply again: their removed row is reopened', () => {
    expect(planPartnerApplication([{ id: 'removed', deleted_at: '2026-12-09T07:13:51Z' }]))
      .toEqual({ action: 'reopen', id: 'removed' });
  });

  it('matches the email literally', () => {
    expect(likeExact('jay_b%@tayona.travel')).toBe('jay\\_b\\%@tayona.travel');
  });
});
