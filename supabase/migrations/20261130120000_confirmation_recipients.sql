-- Extra people copied on every booking confirmation (Kyle, 30 Nov 2026: add
-- a head-office colleague to all creator confirmation emails). One row per
-- address, sent as BCC unless copy_as = 'cc'. Like finance_contacts, it is
-- admins only and the addresses are added directly, never committed: the
-- repository is public.

CREATE TABLE IF NOT EXISTS public.confirmation_recipients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  copy_as text NOT NULL DEFAULT 'bcc' CHECK (copy_as IN ('cc', 'bcc')),
  note text,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS confirmation_recipients_email_key
  ON public.confirmation_recipients (lower(email));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.confirmation_recipients TO authenticated;
GRANT ALL ON public.confirmation_recipients TO service_role;

ALTER TABLE public.confirmation_recipients ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admins manage confirmation recipients" ON public.confirmation_recipients;
CREATE POLICY "Admins manage confirmation recipients"
  ON public.confirmation_recipients FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role)) WITH CHECK (has_role(auth.uid(), 'admin'::app_role));
