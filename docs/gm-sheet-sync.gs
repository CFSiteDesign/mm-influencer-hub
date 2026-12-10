/**
 * Mad Monkey Creator Hub: GM sync
 *
 * A second file next to the Finance BCC sync (Code.gs) in the "Regional /
 * Global Master List" sheet's Apps Script. Every time the sheet changes, it
 * sends the General Managers tab to the Creator Hub, so each hostel's booking
 * emails CC its current GM. It also runs once a day in case a change was missed.
 *
 * It leaves Code.gs and the Finance sync alone and uses Code.gs's SYNC_KEY, so
 * this file holds no key and Code.gs must stay in the same project.
 *
 * One-time setup, by someone who can edit the sheet:
 *   1. In the sheet: Extensions > Apps Script.
 *   2. Next to Files, press + > Script, name it "GM Sync", replace what is in
 *      it with this file and press Save.
 *   3. Choose "setUpGmSync" in the function list at the top and press Run.
 *   4. Approve the permissions Google asks for, if it asks.
 * Done. View > Executions shows each sync.
 *
 * The tab needs a header row with "Hostel" and "Email" in it. "Location" (the
 * country), "Full Name" and "Job Title" are read if present. A hostel can name
 * more than one property ("PAI & CNX"). A blank country or hostel cell belongs
 * to the row above.
 */

const GM_HUB_URL = 'https://ravecomtupiyurjezwji.supabase.co/functions/v1/sync-gm-contacts';
const GM_TAB_NAME = 'General Managers';

/** Run once: adds this file's triggers (not Finance's) and does a first sync. */
function setUpGmSync() {
  ScriptApp.getProjectTriggers()
    .filter((t) => ['onGmSheetChange', 'dailyGmSync'].includes(t.getHandlerFunction()))
    .forEach((t) => ScriptApp.deleteTrigger(t));
  const ss = SpreadsheetApp.getActive();
  ScriptApp.newTrigger('onGmSheetChange').forSpreadsheet(ss).onChange().create();
  ScriptApp.newTrigger('dailyGmSync').timeBased().everyDays(1).atHour(6).create();
  console.log('GM sync set up. First sync: ' + JSON.stringify(syncGms(true)));
}

/** Any change to the sheet. Only sends when the General Managers tab changed. */
function onGmSheetChange() {
  syncGms(false);
}

/** Once a day, sent even if nothing changed. */
function dailyGmSync() {
  syncGms(true);
}

/** Run this by hand to send the General Managers tab now. */
function syncGmNow() {
  console.log(JSON.stringify(syncGms(true)));
}

function syncGms(force) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return { ok: false, error: 'Another sync is running' };
  try {
    const sheet = SpreadsheetApp.getActive().getSheetByName(GM_TAB_NAME);
    if (!sheet) throw new Error('No tab called "' + GM_TAB_NAME + '"');
    const rows = parseGmValues(sheet.getDataRange().getDisplayValues());
    const payload = JSON.stringify({ rows: rows });

    const digest = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, payload));
    const props = PropertiesService.getScriptProperties();
    if (!force && props.getProperty('lastSentGm') === digest) return { ok: true, skipped: 'General Managers tab unchanged' };

    const res = UrlFetchApp.fetch(GM_HUB_URL, {
      method: 'post',
      contentType: 'application/json',
      headers: { 'x-sync-key': SYNC_KEY },
      payload: payload,
      muteHttpExceptions: true,
    });
    let out;
    try { out = JSON.parse(res.getContentText()); } catch (e) { out = { ok: false, error: res.getContentText() }; }
    if (res.getResponseCode() === 200 && out.ok) {
      props.setProperty('lastSentGm', digest);
      console.log('Synced GMs for ' + out.matched + ' hostels' + (out.changed && out.changed.length ? ', updated ' + out.changed.join(', ') : ', nothing changed'));
    } else {
      console.error('The Creator Hub did not take the GM update: ' + (out.error || res.getResponseCode()));
    }
    return out;
  } finally {
    lock.releaseLock();
  }
}

/** The General Managers tab as { country, hostel, full_name, email, job_title } rows. */
function parseGmValues(values) {
  const headerAt = values.findIndex((r) => r.some((c) => String(c).trim().toLowerCase() === 'email'));
  if (headerAt < 0) throw new Error('No "Email" header on the ' + GM_TAB_NAME + ' tab');
  const head = values[headerAt].map((c) => String(c).trim().toLowerCase());
  const emailCol = head.indexOf('email');
  const hostelCol = head.indexOf('hostel');
  if (hostelCol < 0) throw new Error('No "Hostel" header on the ' + GM_TAB_NAME + ' tab');
  const countryCol = head.indexOf('location') >= 0 ? head.indexOf('location') : 0;
  const nameCol = head.indexOf('full name');
  const titleCol = head.indexOf('job title');
  const rows = [];
  let country = '';
  let hostel = '';
  values.slice(headerAt + 1).forEach((r) => {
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
