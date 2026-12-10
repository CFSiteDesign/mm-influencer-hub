/**
 * Mad Monkey Creator Hub: Master List sync
 *
 * Lives in the "Regional / Global Master List" Google Sheet. Every time the
 * sheet changes, it sends two tabs to the Creator Hub:
 *   - Finance: who is BCC'd on booking confirmations (regional finance team).
 *   - General Managers: which GM is CC'd on each hostel's booking emails.
 * It also sends both once a day in case a change was missed.
 *
 * One-time setup (or to update from the Finance-only version), by someone who
 * can edit the sheet:
 *   1. In the sheet: Extensions > Apps Script.
 *   2. Replace everything in Code.gs with this file and press Save.
 *   3. Choose "setUp" in the function list at the top and press Run.
 *   4. Approve the permissions Google asks for (read this sheet, connect to
 *      the Creator Hub, run on a schedule).
 * Done. View > Executions shows each sync.
 *
 * Finance tab: a header row with "Email"; the country is the first column;
 * "Full Name" and "Job Title" are read if present.
 * General Managers tab: a header row with "Hostel" and "Email"; "Location"
 * (the country), "Full Name" and "Job Title" are read if present. A hostel can
 * name more than one property ("PAI & CNX"). A blank country or hostel cell
 * belongs to the row above.
 *
 * The copy in the Creator Hub repository has no key. The copy you paste in
 * has it filled in; keep it out of chats and documents.
 */

const HUB = 'https://ravecomtupiyurjezwji.supabase.co/functions/v1/';
const SYNC_KEY = 'PASTE_THE_SYNC_KEY_HERE';
const TABS = [
  { tab: 'Finance', fn: 'sync-finance-contacts', parse: parseFinanceValues },
  { tab: 'General Managers', fn: 'sync-gm-contacts', parse: parseGmValues },
];

/** Run once: adds the triggers and does a first sync of both tabs. */
function setUp() {
  ScriptApp.getProjectTriggers()
    .filter((t) => ['onSheetChange', 'dailySync'].includes(t.getHandlerFunction()))
    .forEach((t) => ScriptApp.deleteTrigger(t));
  const ss = SpreadsheetApp.getActive();
  ScriptApp.newTrigger('onSheetChange').forSpreadsheet(ss).onChange().create();
  ScriptApp.newTrigger('dailySync').timeBased().everyDays(1).atHour(6).create();
  console.log('Set up. First sync: ' + JSON.stringify(syncAll(true)));
}

/** Any change to the sheet. Only sends a tab that actually changed. */
function onSheetChange() {
  syncAll(false);
}

/** Once a day, sent even if nothing changed. */
function dailySync() {
  syncAll(true);
}

/** Run this by hand to send both tabs now. */
function syncNow() {
  console.log(JSON.stringify(syncAll(true)));
}

function syncAll(force) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return { ok: false, error: 'Another sync is running' };
  try {
    // One tab failing (renamed, emptied) must not stop the other.
    return TABS.map((t) => {
      try {
        return Object.assign({ tab: t.tab }, syncTab(t, force));
      } catch (e) {
        console.error(t.tab + ': ' + e.message);
        return { tab: t.tab, ok: false, error: e.message };
      }
    });
  } finally {
    lock.releaseLock();
  }
}

function syncTab(t, force) {
  const sheet = SpreadsheetApp.getActive().getSheetByName(t.tab);
  if (!sheet) throw new Error('No tab called "' + t.tab + '"');
  const rows = t.parse(sheet.getDataRange().getDisplayValues(), t.tab);
  const payload = JSON.stringify({ rows: rows });

  const digest = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, payload));
  const props = PropertiesService.getScriptProperties();
  const sentKey = 'lastSent:' + t.tab;
  if (!force && props.getProperty(sentKey) === digest) return { ok: true, skipped: t.tab + ' tab unchanged' };

  const res = UrlFetchApp.fetch(HUB + t.fn, {
    method: 'post',
    contentType: 'application/json',
    headers: { 'x-sync-key': SYNC_KEY },
    payload: payload,
    muteHttpExceptions: true,
  });
  let out;
  try { out = JSON.parse(res.getContentText()); } catch (e) { out = { ok: false, error: res.getContentText() }; }
  if (res.getResponseCode() === 200 && out.ok) {
    props.setProperty(sentKey, digest);
    console.log(t.tab + ' synced: ' + JSON.stringify(out));
  } else {
    console.error('The Creator Hub did not take the ' + t.tab + ' update: ' + (out.error || res.getResponseCode()));
  }
  return out;
}

/** The header row (the first one with "Email" in it) and its column names. */
function findHeader(values, tab) {
  const at = values.findIndex((r) => r.some((c) => String(c).trim().toLowerCase() === 'email'));
  if (at < 0) throw new Error('No "Email" header on the ' + tab + ' tab');
  return { at: at, head: values[at].map((c) => String(c).trim().toLowerCase()) };
}

/** The Finance tab as { country, full_name, email, job_title } rows. */
function parseFinanceValues(values, tab) {
  const h = findHeader(values, tab);
  const emailCol = h.head.indexOf('email');
  const nameCol = h.head.indexOf('full name');
  const titleCol = h.head.indexOf('job title');
  const rows = [];
  let country = '';
  values.slice(h.at + 1).forEach((r) => {
    // A blank country cell (merged or left empty) belongs to the country above.
    if (String(r[0]).trim()) country = String(r[0]).trim();
    const email = String(r[emailCol] || '').trim();
    if (!email || email.indexOf('@') < 0 || !country) return;
    rows.push({
      country: country,
      full_name: nameCol >= 0 ? String(r[nameCol]).trim() : '',
      email: email,
      job_title: titleCol >= 0 ? String(r[titleCol]).trim() : '',
    });
  });
  return rows;
}

/** The General Managers tab as { country, hostel, full_name, email, job_title } rows. */
function parseGmValues(values, tab) {
  const h = findHeader(values, tab);
  const emailCol = h.head.indexOf('email');
  const hostelCol = h.head.indexOf('hostel');
  if (hostelCol < 0) throw new Error('No "Hostel" header on the ' + tab + ' tab');
  const countryCol = h.head.indexOf('location') >= 0 ? h.head.indexOf('location') : 0;
  const nameCol = h.head.indexOf('full name');
  const titleCol = h.head.indexOf('job title');
  const rows = [];
  let country = '';
  let hostel = '';
  values.slice(h.at + 1).forEach((r) => {
    // Blank (merged) country or hostel cells belong to the row above.
    if (String(r[countryCol]).trim()) country = String(r[countryCol]).trim();
    if (String(r[hostelCol]).trim()) hostel = String(r[hostelCol]).trim();
    const email = String(r[emailCol] || '').trim();
    if (!email || email.indexOf('@') < 0 || !hostel) return;
    rows.push({
      country: country,
      hostel: hostel,
      full_name: nameCol >= 0 ? String(r[nameCol]).trim() : '',
      email: email,
      job_title: titleCol >= 0 ? String(r[titleCol]).trim() : '',
    });
  });
  return rows;
}
