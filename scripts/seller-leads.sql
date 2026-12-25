-- Apply before deploying /prodat. Existing leads retain a null report status.
BEGIN;
ALTER TYPE public.enum_leads_source ADD VALUE IF NOT EXISTS 'seller-report' BEFORE 'kontakty-form';
ALTER TYPE public.enum_leads_source ADD VALUE IF NOT EXISTS 'seller-review' BEFORE 'kontakty-form';
ALTER TYPE public.enum_leads_source ADD VALUE IF NOT EXISTS 'seller-talk' BEFORE 'kontakty-form';
DO $$ BEGIN
  CREATE TYPE public.enum_leads_report_status AS ENUM ('pending','working','ready','sent','meeting');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS report_status public.enum_leads_report_status;
COMMIT;
