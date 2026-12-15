// Who an incoming partner application belongs to, given the applicants that
// already use its email address.
//
// applicants.email is unique in the database, and removing an applicant in
// the dashboard only stamps deleted_at (the row stays). So someone who was
// removed "to reapply through the partner link" cannot be inserted again:
// their removed row is reopened with the new answers instead.

export type EmailMatch = { id: string; deleted_at: string | null };

export type ReapplyPlan =
  | { action: 'reject' }                 // a live application already uses this email
  | { action: 'reopen'; id: string }     // only a removed one does: bring it back
  | { action: 'insert' };                // nobody has used this email

export function planPartnerApplication(matches: EmailMatch[] | null | undefined): ReapplyPlan {
  const rows = matches ?? [];
  if (rows.some((m) => !m.deleted_at)) return { action: 'reject' };
  if (rows.length) return { action: 'reopen', id: rows[0].id };
  return { action: 'insert' };
}

/** Escapes % and _ so an email is matched literally by ilike (case-insensitive equals). */
export const likeExact = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);
