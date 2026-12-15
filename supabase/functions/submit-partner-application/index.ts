import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";
import { PARTNER_CATEGORIES } from "../_shared/partners.ts";
import { likeExact, planPartnerApplication } from "./reapply.ts";

// Partner Hub apply page (madmonkeyhostels.com/creatorhub/apply/partners).
// Public since 27 Nov 2026 (Kyle, via Cai): anyone with the link can apply;
// the page just isn't linked from the site. Before that it needed an invite
// token from public.partner_invites; an old invite is now simply ignored.
//
//   { action: 'check' }             -> { ok, valid: true }  (pages cached from the invite days)
//   { action: 'submit', ...fields } -> { ok } or { ok: false, error }
//
// company_fax is a field people never see: a bot that fills it in is told
// "ok" and nothing is saved.
//
// A submitted partner lands in the normal approval queue as a pending
// applicant with creator_type 'Partner'. full_name holds the organisation
// name, so code generation and every existing list keep working.

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (body: unknown) =>
  new Response(JSON.stringify(body), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

export const CHANNELS = ['front_desk', 'newsletter', 'website', 'social', 'group_trips', 'other'];
export const AUDIENCE = ['under_1k', '1k_10k', '10k_50k', '50k_plus'];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const clean = (v: unknown, max = 200) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

/** Normalises and checks the form. Returns the row to insert, or an error a person can act on. */
export function validatePartnerForm(body: any): { row?: Record<string, unknown>; error?: string } {
  const orgName = clean(body.orgName, 120);
  const contactName = clean(body.contactName, 120);
  const email = clean(body.email, 200).toLowerCase();
  const category = clean(body.category, 40);
  let website = clean(body.website, 300);
  const channels = Array.isArray(body.channels)
    ? [...new Set(body.channels.map((c: unknown) => clean(c, 40)).filter((c: string) => CHANNELS.includes(c)))]
    : [];
  const audience = clean(body.audience, 20);

  if (!orgName) return { error: 'Please enter your organisation name.' };
  if (!contactName) return { error: 'Please enter your name.' };
  if (!EMAIL_RE.test(email)) return { error: 'Please enter a valid email address.' };
  if (!(category in PARTNER_CATEGORIES)) return { error: 'Please choose what kind of partner you are.' };
  if (website && !/^https?:\/\//i.test(website)) website = `https://${website}`;
  if (website && !/^https?:\/\/[^\s.]+\.[^\s]+$/i.test(website)) return { error: 'Please check your website address.' };
  if (!channels.length) return { error: 'Please tell us how you will share your code.' };
  if (audience && !AUDIENCE.includes(audience)) return { error: 'Please choose a rough audience size.' };
  if (body.agreed !== true) return { error: 'Please agree to the Commission Agreement.' };

  const regions = clean(body.regions, 200);
  return {
    row: {
      full_name: orgName,
      org_name: orgName,
      email,
      whatsapp_number: clean(body.phone, 40),
      partner_contact_name: contactName,
      partner_contact_role: clean(body.contactRole, 120) || null,
      partner_category: category,
      website: website || null,
      primary_social_link: website || '',
      city_country: regions || null,
      partner_regions: regions || null,
      promotion_channels: channels,
      audience_size: audience || null,
      creator_type: 'Partner',
      visiting_hostel: false,
      flow: 'prod',
      status: 'pending',
    },
  };
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });
  try {
    const body = await req.json().catch(() => ({}));
    if (body.action !== 'submit') return json({ ok: true, valid: true });
    if (clean(body.company_fax)) return json({ ok: true });

    const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

    const { row, error } = validatePartnerForm(body);
    if (error || !row) return json({ ok: false, error });

    const ALREADY = 'This email has already applied. We will be in touch soon.';
    const { data: matches, error: lookupErr } = await sb.from('applicants').select('id, deleted_at')
      .ilike('email', likeExact(row.email as string));
    if (lookupErr) throw lookupErr;

    const plan = planPartnerApplication(matches);
    if (plan.action === 'reject') return json({ ok: false, error: ALREADY });

    // Someone removed in the dashboard keeps their row (and the unique email),
    // so a fresh insert would fail. Reopen that row with the new answers.
    const { error: saveErr } = plan.action === 'reopen'
      ? await sb.from('applicants').update({
          ...row, submitted_at: new Date().toISOString(),
          deleted_at: null, deleted_by: null, deleted_reason: null,
        }).eq('id', plan.id)
      : await sb.from('applicants').insert([row]);
    // 23505: the same email arrived twice at once.
    if (saveErr?.code === '23505') return json({ ok: false, error: ALREADY });
    if (saveErr) throw saveErr;
    return json({ ok: true });
  } catch (e) {
    console.error('submit-partner-application error:', e);
    return json({ ok: false, error: 'Something went wrong. Please try again.' });
  }
});
