-- Rename the billiards business to "CueX Billiards" (client request).
-- Run once in the Supabase SQL Editor. Safe to re-run.
-- The sidebar / top bar read this value through billiards.me().

update billiards.app_settings
set business_name = 'CueX Billiards'
where id = true;

alter table billiards.app_settings
  alter column business_name set default 'CueX Billiards';

select business_name from billiards.app_settings where id = true;
