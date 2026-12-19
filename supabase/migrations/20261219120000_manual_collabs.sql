-- Manual collabs (19 Dec 2026): staff can add a stay on the Bookings page for a
-- collab arranged outside the creator's booking link. added_by is the email of
-- the staff member who added it; NULL means the creator booked it themselves.
-- Admins already insert bookings under the existing RLS policy.

ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS added_by text;
