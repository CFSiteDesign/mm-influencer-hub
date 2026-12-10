-- GM sheet sync (10 Dec 2026): the "General Managers" tab of the "Regional /
-- Global Master List" Google Sheet pushes each hostel's GM to the
-- sync-gm-contacts function (docs/master-list-sync.gs, the sheet's Apps Script).
--
-- gm_email stays the list every booking email CCs. The sync rebuilds it from
-- the sheet's GMs plus gm_cc_extra: people added by hand (say a second
-- manager), which the sheet doesn't list and a sync never removes.
-- gm_synced_at is set while the sheet lists the hostel; NULL means the GM is
-- typed in the hub instead (hostels the sheet doesn't cover).

ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS gm_cc_extra text;
ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS gm_synced_at timestamptz;
