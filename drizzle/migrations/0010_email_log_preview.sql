-- Email previews in the dashboard (Hayley, 15 Dec 2026): keep the subject and
-- the exact HTML of each email we send, so staff can open it from the Email
-- Send Log. Additive and nullable: emails sent before this have neither.
ALTER TABLE public.email_send_log
  ADD COLUMN IF NOT EXISTS subject text,
  ADD COLUMN IF NOT EXISTS html text;
