// Kyle, 30 Nov 2026: extra people copied on every booking confirmation, kept
// in public.confirmation_recipients (admins only). BCC unless copy_as = 'cc'.

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type Row = { email?: string | null; copy_as?: string | null; active?: boolean | null };

/** Valid, active, de-duplicated addresses split into CC and BCC, leaving out anyone already on the email. */
export function splitCopies(rows: Row[], exclude: string[] = []): { cc: string[]; bcc: string[] } {
  const seen = new Set(exclude.map((e) => String(e ?? '').trim().toLowerCase()).filter(Boolean));
  const out = { cc: [] as string[], bcc: [] as string[] };
  for (const r of rows) {
    const email = String(r.email ?? '').trim();
    if (!email || r.active === false || !EMAIL_RE.test(email)) continue;
    const key = email.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    (r.copy_as === 'cc' ? out.cc : out.bcc).push(email);
  }
  return out;
}

export async function confirmationCopies(sb: any, exclude: string[] = []): Promise<{ cc: string[]; bcc: string[] }> {
  const { data } = await sb.from('confirmation_recipients').select('email, copy_as, active');
  return splitCopies(data ?? [], exclude);
}
