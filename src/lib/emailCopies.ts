// Who else got a copy of an email in the Email Chat Log (Kyle, 1 Dec 2026:
// "can you provide evidence that these emails defo went to GM too?").
//
// From 1 Dec 2026 the booking confirmation records exactly what it sent
// (metadata.cc / metadata.bcc), and cancellations always have (metadata.cc).
// Older confirmations only recorded the GM (gmCc), so their copies are rebuilt
// the way send-booking-confirmed-email has always built them: the GM(s) plus
// the hostel's own inbox on CC (every logged confirmation, since 19 Jun 2026),
// then the finance team and always-copied people on BCC.

export type EmailCopies = { cc: string[]; bcc: string[] };

const CONFIRMATIONS = new Set(['booking-confirmed', 'booking-confirmed-reminder']);

const list = (v: unknown): string[] =>
  (Array.isArray(v) ? v : typeof v === 'string' ? v.split(',') : [])
    .map((s) => String(s ?? '').trim())
    .filter(Boolean);

/** The hostel's own inbox (name in lower case, letters and digits only), as the confirmation email builds it. */
export const locationInbox = (property: string) =>
  `${property.toLowerCase().replace(/[^a-z0-9]/g, '')}@madmonkeyhostels.com`;

/** Each address once (any case), leaving out the ones in `skip`. */
function unique(emails: string[], skip: Set<string>): string[] {
  const out: string[] = [];
  for (const e of emails) {
    const k = e.toLowerCase();
    if (skip.has(k)) continue;
    skip.add(k);
    out.push(e);
  }
  return out;
}

export function emailCopies(log: { recipient_email?: string | null; template_name?: string | null; metadata?: any } | null | undefined): EmailCopies {
  const m = log?.metadata && typeof log.metadata === 'object' ? log.metadata : {};
  let cc: string[] = [];
  let bcc: string[] = [];

  if ('cc' in m || 'bcc' in m) {
    cc = list(m.cc);
    bcc = list(m.bcc);
  } else if (CONFIRMATIONS.has(String(log?.template_name ?? '')) && 'gmCc' in m) {
    const property = String(m.property ?? '').trim();
    cc = [...list(m.gmCc), ...(property ? [locationInbox(property)] : []), ...list(m.alwaysCopied?.cc)];
    bcc = [...list(m.financeBcc?.to), ...list(m.alwaysCopied?.bcc)];
  }

  const skip = new Set([String(log?.recipient_email ?? '').trim().toLowerCase()]);
  cc = unique(cc, skip);
  bcc = unique(bcc, skip);
  return { cc, bcc };
}
