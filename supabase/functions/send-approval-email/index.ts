import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";
import { pct, rate } from "../_shared/partners.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY');
  if (!RESEND_API_KEY) {
    return new Response(JSON.stringify({ error: 'RESEND_API_KEY not configured' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const supabase = createClient(supabaseUrl, supabaseServiceKey);

  try {
    const {
      applicantName, creatorCode, codeMethod, email, primarySocial, secondarySocial, creatorId, skipWelcome, isPartner,
      // Partner Hub: each partner has its own deal (decision 1), so the codes
      // team needs the guest discount to set up on the code.
      contactName, website, commissionPct, discountPct,
    } = await req.json();
    const partner = !!isPartner;
    const discount = rate(discountPct);
    const commission = rate(commissionPct);
    const esc = (v: unknown) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
    const row = (label: string, value: string, big = false) => `
          <p style="margin: 0 0 8px; color: #666; font-size: 14px;">${label}</p>
          <p style="margin: 0 0 16px; color: #000; font-size: ${big ? 18 : 14}px;${big ? ' font-weight: bold;' : ''}">${value}</p>`;

    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <h1 style="color: #000; font-size: 24px; margin-bottom: 20px;">New ${partner ? 'Partner' : 'Creator'} Code to Create</h1>
        <div style="background: #f5f5f5; border-radius: 8px; padding: 20px; margin-bottom: 20px;">
          ${creatorId ? `
          <p style="margin: 0 0 8px; color: #666; font-size: 14px;">${partner ? 'Partner ID' : 'Creator ID'}</p>
          <p style="margin: 0 0 16px; color: #000; font-size: 18px; font-weight: bold; font-family: monospace;">${creatorId}</p>
          ` : ''}

          <p style="margin: 0 0 8px; color: #666; font-size: 14px;">${partner ? 'Partner' : 'Creator Name'}</p>
          <p style="margin: 0 0 16px; color: #000; font-size: 18px; font-weight: bold;">${applicantName}</p>
          
          <p style="margin: 0 0 8px; color: #666; font-size: 14px;">${partner ? 'Partner Code' : 'Creator Code'}</p>
          <p style="margin: 0 0 16px; color: #000; font-size: 28px; font-weight: bold; font-family: monospace; letter-spacing: 2px;">${creatorCode}</p>
          
          ${partner ? row('Guest discount on this code', discount > 0 ? `${pct(discount)} off` : 'No guest discount (tracking only)', true) + row('Partner commission', pct(commission)) : ''}

          <p style="margin: 0 0 8px; color: #666; font-size: 14px;">Generation Method</p>
          <p style="margin: 0 0 16px; color: #000; font-size: 14px;">${codeMethod}</p>

          <p style="margin: 0 0 8px; color: #666; font-size: 14px;">Email</p>
          <p style="margin: 0 0 16px; color: #000; font-size: 14px;">${email}</p>

          ${partner ? `${contactName ? row('Contact', esc(contactName)) : ''}${website ? `
          <p style="margin: 0 0 8px; color: #666; font-size: 14px;">Website</p>
          <p style="margin: 0 0 16px;"><a href="${esc(website)}" style="color: #2563eb;">${esc(website)}</a></p>` : ''}` : `
          <p style="margin: 0 0 8px; color: #666; font-size: 14px;">Primary Social</p>
          <p style="margin: 0 0 16px;"><a href="${primarySocial}" style="color: #2563eb;">${primarySocial}</a></p>`}

          ${!partner && secondarySocial ? `
          <p style="margin: 0 0 8px; color: #666; font-size: 14px;">Secondary Social</p>
          <p style="margin: 0;"><a href="${secondarySocial}" style="color: #2563eb;">${secondarySocial}</a></p>
          ` : ''}
        </div>
        <p style="color: #999; font-size: 12px;">This is an automated notification from the Mad Monkey ${partner ? 'Partner Hub' : 'Creator Hub'}.</p>
      </div>
    `;

    // Who creates the codes. Normally Reden, Mark and Adel; cover (e.g. while
    // someone is on leave) is set in app_settings 'code_creation_recipients'
    // as { "to": ["a@...", ...] }, no deploy needed. Delete the row to go back.
    const DEFAULT_CODE_TEAM = [
      'reden@madmonkeyhostels.com',
      'mark.tabugo@madmonkeyhostels.com',
      'adel@madmonkeyhostels.com',
    ];
    let codeTeam = DEFAULT_CODE_TEAM;
    try {
      const { data: setting } = await supabase
        .from('app_settings').select('value').eq('key', 'code_creation_recipients').maybeSingle();
      const list = (setting?.value as { to?: unknown } | null)?.to;
      if (Array.isArray(list)) {
        const valid = list.map((x) => String(x).trim().toLowerCase()).filter((x) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x));
        if (valid.length) codeTeam = [...new Set(valid)];
      }
    } catch (e) {
      console.warn('code_creation_recipients unreadable; using the default team', e);
    }

    const subject = `New ${partner ? 'Partner ' : ''}Code to Create: ${creatorCode} for ${applicantName}${creatorId ? ` (${creatorId})` : ''}${partner ? `, ${discount > 0 ? `${pct(discount)} guest discount` : 'no guest discount'}` : ''}`;
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: 'Codes To Create <hello@creatorhub.madmonkeyhostels.com>',
        to: codeTeam,
        cc: ['creatorhub@madmonkeyhostels.com'],
        reply_to: 'creatorhub@madmonkeyhostels.com',
        subject,
        html,
      }),
    });

    const data = await res.json();
    if (!res.ok) {
      await supabase.from('email_send_log').insert({
      subject, html,
        recipient_email: 'internal-team',
        template_name: 'approval-notification',
        status: 'failed',
        error_message: `Resend API error [${res.status}]: ${JSON.stringify(data)}`,
        metadata: { applicantName, creatorCode, creatorId, to: codeTeam },
      });
      throw new Error(`Resend API error [${res.status}]: ${JSON.stringify(data)}`);
    }

    await supabase.from('email_send_log').insert({
      subject, html,
      recipient_email: 'internal-team',
      template_name: 'approval-notification',
      status: 'sent',
      metadata: { applicantName, creatorCode, creatorId, resendId: data?.id, to: codeTeam, ...(partner ? { partner, discountPct: discount, commissionPct: commission } : {}) },
    });

    // Chain the welcome email server-side so it can't be cancelled by the
    // admin's browser closing/navigating after Approve. Direct fetch (not
    // supabase.functions.invoke) so we can read the actual response body.
    // The welcome function always returns HTTP 200 with { ok: true|false }.
    const welcomeUrl = `${supabaseUrl}/functions/v1/send-creator-welcome-email`;
    // The live approval flow sends the booking-flow welcome email itself, so it
    // passes skipWelcome:true and this function only does the internal notice.
    if (!skipWelcome) try {
      const welcomeRes = await fetch(welcomeUrl, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${supabaseServiceKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          creatorName: applicantName,
          creatorCode,
          creatorId,
          email,
          isPartner: partner,
          ...(partner ? { greetingName: contactName || applicantName, commissionPct: commission, discountPct: discount } : {}),
        }),
      });
      const welcomeBody = await welcomeRes.json().catch(() => ({}));

      if (!welcomeRes.ok || welcomeBody?.ok === false) {
        const errMsg = `welcome invoke: HTTP ${welcomeRes.status} body=${JSON.stringify(welcomeBody).slice(0, 500)}`;
        console.error(errMsg);
        await supabase.from('email_send_log').insert({
          recipient_email: email,
          template_name: 'creator-code',
          status: 'failed',
          error_message: errMsg,
          metadata: { creatorName: applicantName, creatorCode, creatorId, source: 'chained-from-approval' },
        });
      } else {
        console.log('Chained welcome email succeeded');
      }
    } catch (err) {
      const errMsg = `welcome invoke threw: ${err instanceof Error ? err.message : String(err)}`;
      console.error(errMsg);
      await supabase.from('email_send_log').insert({
        recipient_email: email,
        template_name: 'creator-code',
        status: 'failed',
        error_message: errMsg,
        metadata: { creatorName: applicantName, creatorCode, creatorId, source: 'chained-from-approval' },
      });
    }

    return new Response(JSON.stringify({ success: true, data }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('Error sending approval email:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return new Response(JSON.stringify({ error: errorMessage }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
