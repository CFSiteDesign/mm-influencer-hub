// GM sheet sync (10 Dec 2026). The "General Managers" tab of the "Regional /
// Global Master List" Google Sheet is the source of truth for which GM is CC'd
// on a hostel's booking confirmations, reminders and cancellations. The sheet
// names hostels by short codes ("BKK", "PAI & CNX", "NLB & ULU"), so this file
// turns those labels into properties and works out what has to change.
//
// properties.gm_email stays the one list every email reads: the sheet's GMs
// plus properties.gm_cc_extra, the extra people added by hand, which a sync
// never removes. Hostels the sheet doesn't mention are left as they are.

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_ROWS = 300;

export type GmRow = { country: string; hostel: string; full_name: string; email: string; job_title: string };
export type GmProperty = {
  id: string;
  location: string;
  gm_name: string | null;
  gm_email: string | null;
  gm_cc_extra: string | null;
  gm_synced_at?: string | null;
};
export type GmChange = {
  id: string;
  location: string;
  from: string | null;
  to: string;
  gm_name: string | null;
  gmChanged: boolean;
};

const clean = (v: unknown, max = 200) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const squash = (s: string) => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '');

/** Short names the sheet uses, squashed (lower case, letters and digits only). */
const ALIASES: Record<string, string> = {
  bkk: 'Bangkok',
  pkt: 'Phuket',
  cnx: 'Chiang Mai',
  cm: 'Chiang Mai',
  gili: 'Gili Trawangan',
  gilit: 'Gili Trawangan',
  klb: 'Kuta Lombok',
  lombok: 'Kuta Lombok',
  kuta: 'Kuta Lombok',
  nlb: 'Nusa Lembongan',
  lembongan: 'Nusa Lembongan',
  ulu: 'Uluwatu',
  mnl: 'Manila',
  ncp: 'Nacpan Beach',
  nacpan: 'Nacpan Beach',
  elnido: 'Nacpan Beach',
  dgt: 'Dumaguete',
  plo: 'Panglao',
  bohol: 'Panglao',
  sqr: 'Siquijor',
  sgo: 'Siargao',
  han: 'Hanoi',
  hg: 'Ha Giang',
  lpb: 'Luang Prabang',
  lp: 'Luang Prabang',
  vv: 'Vang Vieng',
  vvg: 'Vang Vieng',
  pp: 'Phnom Penh',
  pnh: 'Phnom Penh',
  rep: 'Siem Reap',
  sr: 'Siem Reap',
  kr: 'Koh Rong',
  ks: 'Koh Sdach',
  kpt: 'Kampot',
};

/** "pai & CNX" -> the properties it names, plus any part nobody recognised. */
export function hostelsIn(label: string, locations: string[]): { locations: string[]; unknown: string[] } {
  const byName = new Map(locations.map((l) => [squash(l), l]));
  const found: string[] = [];
  const unknown: string[] = [];
  for (const part of clean(label).split(/\s*(?:&|,|\/|\+|\band\b)\s*/i)) {
    const key = squash(part);
    if (!key) continue;
    const alias = ALIASES[key];
    const hit = byName.get(key) ?? (alias ? byName.get(squash(alias)) : undefined);
    if (hit) { if (!found.includes(hit)) found.push(hit); } else unknown.push(clean(part));
  }
  return { locations: found, unknown };
}

/** Comma-separated addresses, valid ones only, first spelling of each kept. */
export function emailList(text: string | null | undefined): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of String(text ?? '').split(/[\s,;]+/)) {
    const e = part.trim();
    if (!e || !EMAIL_RE.test(e) || seen.has(e.toLowerCase())) continue;
    seen.add(e.toLowerCase());
    out.push(e);
  }
  return out;
}

const sameSet = (a: string[], b: string[]) => {
  const x = new Set(a.map((e) => e.toLowerCase()));
  const y = new Set(b.map((e) => e.toLowerCase()));
  return x.size === y.size && [...x].every((e) => y.has(e));
};

/** "ESPOSITO, DANIEL GENNARO" -> "Daniel Esposito"; other names title-cased as written. */
export function tidyName(raw: string): string {
  const s = clean(raw, 120);
  if (!s) return '';
  const title = (t: string) => t.toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (_m, p, c) => p + c.toUpperCase());
  const comma = s.split(',');
  if (comma.length === 2 && comma[0].trim() && comma[1].trim()) {
    const first = comma[1].trim().split(' ')[0];
    return title(`${first} ${comma[0].trim()}`);
  }
  return title(s);
}

/** The tab's rows, cleaned: a valid email and a hostel label are required. */
export function cleanGmRows(input: unknown): GmRow[] {
  const rows: GmRow[] = [];
  for (const r of Array.isArray(input) ? input.slice(0, MAX_ROWS) : []) {
    const email = clean((r as any)?.email);
    const hostel = clean((r as any)?.hostel, 80);
    if (!email || !EMAIL_RE.test(email) || !hostel) continue;
    rows.push({
      country: clean((r as any)?.country, 60),
      hostel,
      full_name: clean((r as any)?.full_name, 120),
      email,
      job_title: clean((r as any)?.job_title, 120),
    });
  }
  return rows;
}

/**
 * What has to change so each hostel on the sheet CCs its sheet GMs plus its
 * hand-added extras, or why nothing should change at all.
 */
export function planGmSync(properties: GmProperty[], rows: GmRow[]) {
  if (!rows.length) return { error: 'The General Managers tab has no rows with an email address. Nothing was changed.' };

  const locations = properties.map((p) => p.location);
  const sheet = new Map<string, { emails: string[]; names: string[] }>();
  const unknownHostels = new Set<string>();
  for (const r of rows) {
    const { locations: hits, unknown } = hostelsIn(r.hostel, locations);
    unknown.forEach((u) => unknownHostels.add(u));
    for (const loc of hits) {
      const s = sheet.get(loc) ?? { emails: [], names: [] };
      if (!s.emails.some((e) => e.toLowerCase() === r.email.toLowerCase())) {
        s.emails.push(r.email);
        const name = tidyName(r.full_name);
        if (name) s.names.push(name);
      }
      sheet.set(loc, s);
    }
  }
  if (!sheet.size) {
    return { error: `None of the hostels on the General Managers tab matched a Creator Hub property (${[...unknownHostels].join(', ') || 'no hostel names'}). Nothing was changed.` };
  }

  const changes: GmChange[] = [];
  const matched: string[] = [];
  for (const p of properties) {
    const s = sheet.get(p.location);
    if (!s) continue;
    matched.push(p.location);
    const extras = emailList(p.gm_cc_extra);
    const current = emailList(p.gm_email);
    const want = emailList([...s.emails, ...extras].join(','));
    if (sameSet(current, want)) continue;
    // The GM name only follows the sheet when the sheet's GMs actually changed,
    // so a nickname typed in the hub ("Johan", "Froggy") isn't replaced daily.
    const currentSheetPart = current.filter((e) => !extras.some((x) => x.toLowerCase() === e.toLowerCase()));
    const gmChanged = !sameSet(currentSheetPart, s.emails);
    changes.push({
      id: p.id,
      location: p.location,
      from: p.gm_email,
      to: want.join(', '),
      gm_name: gmChanged ? (s.names.join(' & ') || p.gm_name) : p.gm_name,
      gmChanged,
    });
  }
  const notOnSheet = properties.map((p) => p.location).filter((l) => !sheet.has(l));
  return { changes, matched, notOnSheet, unknownHostels: [...unknownHostels] };
}
