import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";
import { DEFAULT_FNB, PERK_COLUMNS, activityText, fnbText, type PerkFields } from "../_shared/perks.ts";
import { financeBccFor } from "../_shared/finance.ts";
import { confirmationCopies } from "../_shared/confirmation-recipients.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Brief step 11: once Customer Services adds the Cloudbeds reference code, the
// creator gets their confirmation. The location's General Manager is CC'd
// (gm_email resolved from the properties table — skipped until populated).
serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY');
  // A4: creators reply to this address. Defaults to the team inbox exactly as
  // before; set CREATOR_REPLY_TO to the Resend inbound address to route replies
  // into the dashboard chat log (the webhook relays a copy to the team inbox).
  const CREATOR_REPLY_TO = Deno.env.get('CREATOR_REPLY_TO') || 'creatorhub@madmonkeyhostels.com';
  if (!RESEND_API_KEY) {
    return new Response(JSON.stringify({ ok: false, error: 'RESEND_API_KEY not configured' }), {
      status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  );

  // Creator hub base (drives the standards link + the change/amend link).
  // PRE-LAUNCH: Lovable test URL for manual testing — switch to
  // 'https://madmonkeyhostels.com/creatorhub' (or set CREATOR_HUB_URL) at go-live.
  const CREATOR_HUB_URL = Deno.env.get('CREATOR_HUB_URL') || 'https://mm-influencer-hub.lovable.app';

  try {
    // `reminder: true` re-sends this exact email one week before the stay,
    // subject-prefixed REMINDER (see send-stay-reminders).
    const { creatorName, email, gmEmail, referenceCode, property, checkIn, checkOut, uploadUrl, bookingToken, reminder, bookingId } = await req.json();

    if (!email || !referenceCode || !property) {
      return new Response(JSON.stringify({ ok: false, error: 'Missing required fields' }), {
        status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Perks chosen at approval. Found by booking id, or (older callers) by the
    // reference + email; amendments share the reference, so take the latest.
    let perkRow: PerkFields | null = null;
    if (bookingId) {
      const { data } = await supabase.from('bookings').select(PERK_COLUMNS).eq('id', bookingId).maybeSingle();
      perkRow = data as PerkFields | null;
    } else {
      const { data } = await supabase.from('bookings').select(PERK_COLUMNS)
        .eq('reference_code', referenceCode)
        .ilike('creator_email', String(email).trim().replace(/[\\%_]/g, (c) => `\\${c}`))
        .order('confirmed_at', { ascending: false, nullsFirst: false })
        .limit(1).maybeSingle();
      perkRow = data as PerkFields | null;
    }
    const esc = (v: unknown) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
    const fnb = fnbText(perkRow);
    const activity = activityText(perkRow);
    const perksLine = [fnb, activity].filter(Boolean).map(esc).join(', ');
    // Booking Confirmation Updates (27 Nov 2026): the old "You're welcome to
    // get 50% off..." bullet is gone, so the food and drink perk always shows
    // in the booking box, the standard one when none was chosen.
    // Cai, 1 Dec 2026: a chosen tour says, in bold, that the GM books it with
    // the creator at the hostel.
    const boxPerks = [
      esc(fnb || DEFAULT_FNB),
      activity ? `${esc(activity)} <strong>(GM to arrange &amp; book with creator onsite)</strong>` : '',
    ].filter(Boolean).join(', ');

    const firstName = String(creatorName || '').trim().split(/\s+/)[0] || 'there';
    const logoUrl = 'https://ravecomtupiyurjezwji.supabase.co/storage/v1/object/public/email-assets/logo.png';
    // Placement spec (client, Sep 2026): the confirmation carries touchpoint 2
    // (the Creator Toolkit / content brief); touchpoint 1 lives on the
    // application form only.
    const toolkitUrl = 'https://madmonkey-wp.sgp1.cdn.digitaloceanspaces.com/creator-hub-second-touch-point.pdf';
    // Brief "Changes / Booking Amendments": a button to change/amend or request
    // an additional booking, following the same calendar + restrictions.
    const amendUrl = bookingToken ? `${CREATOR_HUB_URL}/book/${bookingToken}?mode=amend` : '';
    // The "upload raw clips & stills HERE" destination — Google Drive folder.
    const rawClipsUrl = uploadUrl || 'https://drive.google.com/drive/folders/1uFNLi7_KtmJ5jL3ulh7kJMRKlcohCdZ0?usp=drive_link';
    // Location inbox, derived from the property name (e.g. "Chiang Mai" ->
    // chiangmai@madmonkeyhostels.com). CC'd on the confirmation alongside the GM.
    const locationEmail = `${property.toLowerCase().replace(/[^a-z0-9]/g, '')}@madmonkeyhostels.com`;

    const html = `
<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" /></head>
<body style="margin:0;padding:0;background-color:#f4f4f5;font-family:'Segoe UI',Arial,sans-serif;">
  <div style="max-width:600px;margin:0 auto;background-color:#ffffff;">
    <div style="background-color:#ffffff;padding:32px 40px;text-align:center;border-bottom:3px solid #e54fcc;">
      <img src="${logoUrl}" alt="Mad Monkey" width="200" style="width:200px;max-width:100%;height:auto;" />
    </div>
    <div style="height:4px;background:linear-gradient(90deg,#e54fcc,#f078db);"></div>
    <div style="padding:40px;">
      <p style="font-size:16px;color:#111827;margin:0 0 20px;line-height:1.6;">Hey ${firstName},</p>

      <p style="font-size:16px;color:#111827;margin:0 0 20px;line-height:1.6;">
        You're all set. Your booking is confirmed! You should receive a confirmation email shortly.
      </p>

      <div style="background:#fdf2fb;border:1px solid #e54fcc;border-radius:10px;padding:18px 20px;margin:0 0 24px;">
        <p style="margin:0;font-size:15px;color:#111827;line-height:1.6;">
          <strong>Your booking reference:</strong> ${referenceCode}<br />
          <strong>Location:</strong> ${property}<br />
          <strong>Dates:</strong> ${checkIn} – ${checkOut}<br />
          <strong>Perks:</strong> ${boxPerks}
        </p>
      </div>

      <p style="font-size:15px;color:#374151;margin:0 0 20px;line-height:1.7;">
        <strong>@GM</strong>, please welcome ${firstName}, who'll be capturing some amazing content for us. Make them feel right at home!
      </p>

      <p style="font-size:15px;color:#374151;margin:0 0 20px;line-height:1.7;">
        <strong>Deliverables:</strong> 2 video deliverables cross-posted on TikTok and Instagram.
      </p>

      <p style="font-size:15px;color:#374151;margin:0 0 20px;line-height:1.7;">
        <strong>The brief:</strong> Please see the
        <a href="${toolkitUrl}" style="color:#e54fcc;font-weight:700;text-decoration:underline;">Creator Toolkit</a>,
        which covers the open creative brief, our standards and expectations and how we'll collaborate with you whilst you stay with us.
      </p>

      <p style="font-size:15px;color:#374151;margin:0 0 8px;line-height:1.7;"><strong>Remember:</strong></p>
      <ul style="font-size:15px;color:#374151;margin:0 0 20px;line-height:1.8;padding-left:20px;">
        <li>Collaborate &amp; mention <strong>@MadMonkeyHostels</strong> &amp; <strong>@MadMonkeyCreators</strong></li>
        <li>Include your discount code in all captions and stories.</li>
        <li>Upload any brand use content (raw / edited)
          <a href="${rawClipsUrl}" style="color:#e54fcc;font-weight:700;text-decoration:underline;">HERE</a>
          &gt; Select region &gt; Select hostel.</li>
      </ul>

      <p style="font-size:16px;color:#111827;margin:0 0 24px;line-height:1.6;">
        We can't wait to host you and see you showcase Mad Monkey! See you soon! 🐒
      </p>

      ${amendUrl ? `
      <div style="border-top:1px solid #e5e7eb;padding-top:20px;margin:0 0 24px;text-align:center;">
        <p style="font-size:13px;color:#6b7280;margin:0 0 10px;line-height:1.6;">Need to change your dates or book an additional stay?</p>
        <a href="${amendUrl}" style="display:inline-block;background-color:#111827;color:#ffffff;text-decoration:none;padding:11px 24px;border-radius:8px;font-size:14px;font-weight:600;">Change / amend booking</a>
      </div>` : ''}

      <p style="font-size:15px;color:#374151;margin:0 0 4px;line-height:1.6;">Best,</p>
      <p style="font-size:16px;color:#000000;margin:0;font-weight:700;">The Mad Monkey Creator Hub Team</p>
    </div>
    <div style="background-color:#f9fafb;padding:24px 40px;text-align:center;border-top:1px solid #e5e7eb;">
      <p style="font-size:11px;color:#6b7280;margin:0 0 14px;line-height:1.5;text-align:left;"><strong>Important:</strong> All commissions must be claimed within 3 months of being awarded via invoice. For the avoidance of doubt, all commissions awarded in January must be invoiced by 11th April. Full terms and conditions <a href="https://madmonkey-wp.sgp1.cdn.digitaloceanspaces.com/creator-hub-commission-agreement.pdf" style="color:#e54fcc;">here</a>.</p>
      <p style="font-size:11px;color:#9ca3af;margin:0;">For questions, contact <a href="mailto:creatorhub@madmonkeyhostels.com" style="color:#e54fcc;">creatorhub@madmonkeyhostels.com</a></p>
    </div>
  </div>
</body></html>`;

    const payload: Record<string, unknown> = {
      from: 'Mad Monkey Creator Hub <hello@creatorhub.madmonkeyhostels.com>',
      to: [email],
      reply_to: CREATOR_REPLY_TO,
      subject: `${reminder ? 'REMINDER: ' : ''}Your Mad Monkey stay is confirmed: ${referenceCode}`,
      html,
    };
    // CC the property's General Manager(s) (if known) and the location inbox.
    // gmEmail may be a comma-separated list of addresses.
    const gmEmails = (gmEmail || '')
      .split(',')
      .map((s: string) => s.trim())
      .filter(Boolean);
    const cc = [...gmEmails, locationEmail].filter(Boolean);
    if (cc.length) payload.cc = cc;

    // Booking Confirmation Updates (27 Nov 2026): BCC the regional finance
    // team for the hostel's country on the confirmation itself, not the
    // one-week reminder. A failed lookup never stops the email.
    let finance: { country: string | null; bcc: string[] } = { country: null, bcc: [] };
    if (!reminder) {
      try {
        finance = await financeBccFor(supabase, property, [email, ...cc]);
      } catch (e) {
        console.error('finance BCC lookup failed:', e);
      }
      if (finance.bcc.length) payload.bcc = finance.bcc;
    }

    // Kyle, 30 Nov 2026: people copied on every confirmation, whatever the
    // hostel (confirmation_recipients; BCC unless set to CC). Not the reminder.
    let copies: { cc: string[]; bcc: string[] } = { cc: [], bcc: [] };
    if (!reminder) {
      try {
        copies = await confirmationCopies(supabase, [email, ...cc, ...finance.bcc]);
      } catch (e) {
        console.error('confirmation recipients lookup failed:', e);
      }
      if (copies.cc.length) payload.cc = [...cc, ...copies.cc];
      if (copies.bcc.length) payload.bcc = [...finance.bcc, ...copies.bcc];
    }

    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const data = await res.json();
    await supabase.from('email_send_log').insert({
      subject: String(payload.subject ?? ''), html,
      recipient_email: email,
      template_name: reminder ? 'booking-confirmed-reminder' : 'booking-confirmed',
      status: res.ok ? 'sent' : 'failed',
      error_message: res.ok ? null : `Resend ${res.status}: ${JSON.stringify(data)}`.slice(0, 500),
      metadata: {
        creatorName, property, referenceCode, gmCc: gmEmail || null, perks: perksLine || null,
        financeBcc: finance.bcc.length ? { country: finance.country, to: finance.bcc } : null,
        alwaysCopied: copies.cc.length || copies.bcc.length ? copies : null,
        // Exactly who was copied, for the Email Chat Log (1 Dec 2026).
        cc: (payload.cc as string[] | undefined) ?? [],
        bcc: (payload.bcc as string[] | undefined) ?? [],
      },
    });

    return new Response(JSON.stringify({ ok: res.ok, data }), {
      status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('send-booking-confirmed-email error:', error);
    return new Response(JSON.stringify({ ok: false, error: error instanceof Error ? error.message : 'Unknown error' }), {
      status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
