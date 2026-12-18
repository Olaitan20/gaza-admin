-- Optional read-only check after you run setup.sql and approve the first staff user.
-- Each result should be true. No passwords, tokens or guest information are returned.
select
  exists(select 1 from public.gaza_admins) as staff_account_approved,
  exists(select 1 from gaza_private.site where length(token)=64) as site_token_created,
  exists(select 1 from storage.buckets where id='gaza-media' and not public) as private_media_bucket,
  not has_table_privilege('anon','public.gaza_entries','select') as guest_list_private,
  not has_table_privilege('authenticated','public.gaza_admins','insert') as self_approval_blocked,
  (select count(*)=4 from pg_class c join pg_namespace n on n.oid=c.relnamespace
   where n.nspname='public' and c.relname in ('gaza_entries','gaza_admins','gaza_updates','gaza_content')
     and c.relrowsecurity) as row_security_enabled,
  (select count(*)=2 from pg_publication_tables where pubname='supabase_realtime'
     and schemaname='public' and tablename in ('gaza_entries','gaza_updates')) as realtime_enabled;
