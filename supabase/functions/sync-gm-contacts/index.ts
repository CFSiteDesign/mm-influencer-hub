import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";
import { cleanGmRows, planGmSync, type GmProperty } from "../_shared/gm-sheet.ts";

// GM sheet sync (10 Dec 2026). The "General Managers" tab of the "Regional /
// Global Master List" Google Sheet decides which GM is CC'd on each hostel's
// booking emails. A second file in the sheet's Apps Script, next to the Finance
// sync (docs/gm-sheet-sync.gs), posts the whole tab here every time it changes,
// and once a day.
//
//   POST { rows: [{ country, hostel, full_name, email, job_title }], dryRun? }
//   header x-sync-key: the sheet's key, the same one the Finance sync uses
//   -> { ok, matched, changed, notOnSheet, unknownHostels } or { ok: false, error }
//
// It writes properties.gm_email (sheet GMs + the hand-added gm_cc_extra) and
// never blanks a hostel: one the sheet doesn't mention keeps what it has.

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-sync-key',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

// One key for the whole Master List sheet (it was made for the Finance tab first).
const KEY_NAME = 'finance_sheet_sync';
const STATUS_KEY = 'gm_sheet_sync';

async function sha256(text: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
const sameText = (a: string, b: string) => {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
};

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });
  if (req.method !== 'POST') return json({ ok: false, error: 'POST only' }, 405);

  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  // app_settings can be read by anyone, so the status keeps hostel names and
  // counts only, never an email address.
  const record = async (status: Record<string, unknown>) => {
    await sb.from('app_settings').upsert(
      { key: STATUS_KEY, value: { at: new Date().toISOString(), ...status }, updated_at: new Date().toISOString() },
      { onConflict: 'key' },
    );
  };

  try {
    const given = req.headers.get('x-sync-key') || '';
    const { data: stored } = await sb.from('integration_keys').select('key_sha256').eq('name', KEY_NAME).maybeSingle();
    if (!given || !stored?.key_sha256 || !sameText(await sha256(given), stored.key_sha256)) {
      return json({ ok: false, error: 'Wrong or missing sync key' }, 401);
    }

    const body = await req.json().catch(() => ({}));
    const rows = cleanGmRows(body.rows);
    const { data: props, error: readErr } = await sb.from('properties')
      .select('id, location, gm_name, gm_email, gm_cc_extra, gm_synced_at');
    if (readErr) throw readErr;

    const plan = planGmSync((props ?? []) as GmProperty[], rows);
    if ('error' in plan) {
      if (!body.dryRun) await record({ ok: false, error: plan.error });
      return json({ ok: false, error: plan.error });
    }
    const summary = {
      rows: rows.length,
      matched: plan.matched.length,
      changed: plan.changes.map((c) => c.location),
      notOnSheet: plan.notOnSheet,
      unknownHostels: plan.unknownHostels,
    };
    if (body.dryRun) return json({ ok: true, dryRun: true, ...summary, changes: plan.changes });

    const now = new Date().toISOString();
    for (const c of plan.changes) {
      const { error } = await sb.from('properties')
        .update({ gm_email: c.to, gm_name: c.gm_name, gm_synced_at: now })
        .eq('id', c.id);
      if (error) throw error;
    }
    // Every hostel the sheet lists is marked as following it, changed or not.
    const unchanged = (props ?? [])
      .filter((p: any) => plan.matched.includes(p.location) && !plan.changes.some((c) => c.id === p.id))
      .map((p: any) => p.id);
    if (unchanged.length) {
      const { error } = await sb.from('properties').update({ gm_synced_at: now }).in('id', unchanged);
      if (error) throw error;
    }
    await record({ ok: true, ...summary });
    return json({ ok: true, ...summary, changes: plan.changes });
  } catch (e) {
    console.error('sync-gm-contacts error:', e);
    const error = e instanceof Error ? e.message : 'Unknown error';
    await record({ ok: false, error }).catch(() => {});
    return json({ ok: false, error }, 500);
  }
});
