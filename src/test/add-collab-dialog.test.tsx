import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import AddCollabDialog from '@/components/AddCollabDialog';

// Radix pieces call browser APIs jsdom doesn't have.
(globalThis as any).ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
Element.prototype.scrollIntoView ??= () => {};
Element.prototype.hasPointerCapture ??= () => false;
Element.prototype.releasePointerCapture ??= () => {};

const h = vi.hoisted(() => ({ inserted: [] as any[], invoked: [] as [string, any][] }));

vi.mock('@/lib/supabase', () => {
  const chain = (result: unknown) => {
    const c: any = {};
    ['select', 'in', 'order', 'limit', 'eq', 'single'].forEach((k) => { c[k] = () => c; });
    c.maybeSingle = () => c;
    c.then = (resolve: (v: unknown) => unknown) => resolve(result);
    return c;
  };
  return {
    supabase: {
      from: (table: string) => {
        if (table === 'applicants') {
          return chain({ data: [
            { id: 'a1', full_name: 'Sam Test', email: 'sam@x.com', creator_id: 'CH001', creator_code: 'SAM10', status: 'done', creator_type: 'Content Creator', booking_token: 'tok', whatsapp_number: '+1', flow: 'prod', deleted_at: null },
            { id: 'p1', full_name: 'Sam Partner', email: 'p@x.com', creator_id: 'CH002', status: 'done', creator_type: 'Partner', flow: 'prod', deleted_at: null },
          ], error: null });
        }
        if (table === 'properties') {
          const c = chain({ data: [{ location: 'Bangkok', is_active: true, excluded_from_booking: false }], error: null });
          c.maybeSingle = () => chain({ data: { gm_email: 'gm@x.com' }, error: null });
          return c;
        }
        return { insert: (row: unknown) => { h.inserted.push(row); return chain({ data: { id: 'new1' }, error: null }); } };
      },
      functions: {
        invoke: (name: string, opts: { body: unknown }) => {
          h.invoked.push([name, opts.body]);
          return Promise.resolve({ data: name === 'list-hostel-activities' ? { ok: true, activities: [] } : { ok: true }, error: null });
        },
      },
      auth: { getUser: () => Promise.resolve({ data: { user: { email: 'cai@x.com' } } }) },
    },
  };
});

const fillCommon = async () => {
  const search = await screen.findByPlaceholderText(/Search approved creators/);
  fireEvent.change(search, { target: { value: 'sam' } });
  expect(screen.queryByText('Sam Partner')).not.toBeInTheDocument();
  fireEvent.click(screen.getByText('Sam Test'));
  fireEvent.change(screen.getByLabelText('Check-out'), { target: { value: '2027-02-04' } });
  fireEvent.keyDown(screen.getByLabelText('Food and beverage perk'), { key: 'Enter' });
  fireEvent.click(await screen.findByRole('option', { name: /50% off/ }));
};

describe('Add a collab', () => {
  beforeEach(() => { h.inserted.length = 0; h.invoked.length = 0; });

  it('an already-booked stay is saved as confirmed and the confirmation is emailed', async () => {
    const onAdded = vi.fn();
    render(<AddCollabDialog open onOpenChange={() => {}} existing={[]} defaults={{ property: 'Bangkok', checkIn: '2027-02-01' }} onAdded={onAdded} />);
    await fillCommon();
    const add = screen.getByRole('button', { name: 'Add collab' });
    expect(add).toBeDisabled();
    expect(screen.getByText(/Add the Cloudbeds reference/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Cloudbeds reference code'), { target: { value: 'REF9' } });
    expect(add).toBeEnabled();
    await act(async () => { fireEvent.click(add); });

    expect(h.inserted[0]).toMatchObject({
      applicant_id: 'a1', property: 'Bangkok', check_in: '2027-02-01', check_out: '2027-02-04', nights: 3,
      status: 'confirmed', reference_code: 'REF9', fnb_perk: 'half_off', gm_email: 'gm@x.com', added_by: 'cai@x.com',
    });
    const sent = h.invoked.find(([n]) => n === 'send-booking-confirmed-email');
    expect(sent?.[1]).toMatchObject({ bookingId: 'new1', referenceCode: 'REF9', gmEmail: 'gm@x.com', bookingToken: 'tok' });
    expect(h.invoked.some(([n]) => n === 'send-cs-booking-email')).toBe(false);
    expect(onAdded).toHaveBeenCalled();
  });

  it('a stay CS still has to book goes to Customer Services and waits for its reference', async () => {
    render(<AddCollabDialog open onOpenChange={() => {}} existing={[]} defaults={{ property: 'Bangkok', checkIn: '2027-02-01' }} onAdded={() => {}} />);
    await fillCommon();
    fireEvent.click(screen.getByRole('button', { name: /No, CS needs to book it/ }));
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Add collab' })); });

    expect(h.inserted[0]).toMatchObject({ status: 'approved', reference_code: null, gm_email: null, added_by: 'cai@x.com' });
    expect(h.invoked.find(([n]) => n === 'send-cs-booking-email')?.[1]).toMatchObject({ bookingId: 'new1', bookingType: 'new', phone: '+1' });
    expect(h.invoked.some(([n]) => n === 'send-booking-confirmed-email')).toBe(false);
  });

  it('unticking the email saves the stay without sending anything', async () => {
    render(<AddCollabDialog open onOpenChange={() => {}} existing={[]} defaults={{ property: 'Bangkok', checkIn: '2027-02-01' }} onAdded={() => {}} />);
    await fillCommon();
    fireEvent.click(screen.getByRole('checkbox'));
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Add collab' })); });
    expect(h.inserted[0]).toMatchObject({ status: 'confirmed', reference_code: null });
    expect(h.invoked.filter(([n]) => n !== 'list-hostel-activities')).toEqual([]);
  });
});
