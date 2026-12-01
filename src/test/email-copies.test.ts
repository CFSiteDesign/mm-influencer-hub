import { describe, expect, it } from 'vitest';
import { emailCopies, locationInbox } from '@/lib/emailCopies';

describe('emailCopies', () => {
  it('rebuilds an older confirmation: GM and hostel inbox on CC', () => {
    expect(emailCopies({
      recipient_email: 'creator@example.com',
      template_name: 'booking-confirmed',
      metadata: { property: 'Siem Reap', gmCc: 'gm@example.com', referenceCode: '123' },
    })).toEqual({ cc: ['gm@example.com', locationInbox('Siem Reap')], bcc: [] });
    expect(locationInbox('Test Hostel 2')).toBe('testhostel2@madmonkeyhostels.com');
  });

  it('splits a comma list of GMs and adds finance + always-copied people', () => {
    expect(emailCopies({
      recipient_email: 'creator@example.com',
      template_name: 'booking-confirmed',
      metadata: {
        property: 'Manila', gmCc: 'gm1@example.com, gm2@example.com',
        financeBcc: { country: 'Philippines', to: ['fin@example.com'] },
        alwaysCopied: { cc: [], bcc: ['boss@example.com'] },
      },
    })).toEqual({ cc: ['gm1@example.com', 'gm2@example.com', locationInbox('Manila')], bcc: ['fin@example.com', 'boss@example.com'] });
  });

  it('still shows the hostel inbox when no GM was on file', () => {
    expect(emailCopies({ recipient_email: 'c@example.com', template_name: 'booking-confirmed-reminder', metadata: { property: 'Bangkok', gmCc: null } }))
      .toEqual({ cc: [locationInbox('Bangkok')], bcc: [] });
  });

  it('uses the exact recorded lists when the log has them', () => {
    expect(emailCopies({
      recipient_email: 'c@example.com',
      template_name: 'booking-confirmed',
      metadata: { property: 'Manila', gmCc: 'old@example.com', cc: ['gm@example.com'], bcc: ['fin@example.com'] },
    })).toEqual({ cc: ['gm@example.com'], bcc: ['fin@example.com'] });
  });

  it('reads a cancellation cc (array or null)', () => {
    expect(emailCopies({ recipient_email: 'c@example.com', template_name: 'booking-cancelled-creator', metadata: { cc: ['gm@example.com'] } }))
      .toEqual({ cc: ['gm@example.com'], bcc: [] });
    expect(emailCopies({ recipient_email: 'c@example.com', template_name: 'booking-cancelled-creator', metadata: { cc: null } }))
      .toEqual({ cc: [], bcc: [] });
  });

  it('shows nothing for creator-only emails', () => {
    expect(emailCopies({ recipient_email: 'c@example.com', template_name: 'stay-thank-you', metadata: { property: 'Manila' } })).toEqual({ cc: [], bcc: [] });
    expect(emailCopies({ recipient_email: 'c@example.com', template_name: 'stay-reminder-48h', metadata: null })).toEqual({ cc: [], bcc: [] });
    expect(emailCopies(null)).toEqual({ cc: [], bcc: [] });
  });

  it('lists each address once and never the creator', () => {
    expect(emailCopies({
      recipient_email: 'Creator@Example.com',
      template_name: 'booking-confirmed',
      metadata: { cc: ['gm@example.com', 'GM@example.com', 'creator@example.com'], bcc: ['gm@example.com', 'fin@example.com'] },
    })).toEqual({ cc: ['gm@example.com'], bcc: ['fin@example.com'] });
  });
});
