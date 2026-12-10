import { parseEmailList } from '@/components/FinanceBccCard';

// GM sheet sync (10 Dec 2026): properties.gm_email is the sheet's GMs followed
// by the hand-added extras in properties.gm_cc_extra.

const lower = (list: string[]) => new Set(list.map((e) => e.toLowerCase()));

/** The GMs that came from the sheet: the CC list minus the hand-added extras. */
export function sheetGms(p: { gm_email: string | null; gm_cc_extra: string | null }): string[] {
  const extras = lower(parseEmailList(p.gm_cc_extra || '').emails);
  return parseEmailList(p.gm_email || '').emails.filter((e) => !extras.has(e.toLowerCase()));
}

/** Sheet GMs then extras, each address once: what gm_email should hold. */
export function joinCc(sheet: string[], extras: string[]): string {
  const seen = new Set<string>();
  return [...sheet, ...extras].filter((e) => !seen.has(e.toLowerCase()) && seen.add(e.toLowerCase())).join(', ');
}
