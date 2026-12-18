-- Gaza Lagos. Run this entire file in the SQL Editor of the Gaza Supabase project.
-- Safe to run again. The last result contains a private visitor-server token.
begin;

create schema if not exists gaza_private;
revoke all on schema gaza_private from public, anon, authenticated;
create table if not exists gaza_private.site (
  singleton boolean primary key default true check(singleton),
  token text not null default (replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''))
);
insert into gaza_private.site(singleton) values(true) on conflict do nothing;
create table if not exists gaza_private.limits (
  key_hash text primary key, hits int not null, expires timestamptz not null
);
revoke all on all tables in schema gaza_private from public, anon, authenticated;

create table if not exists public.gaza_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.gaza_admins enable row level security;
revoke all on public.gaza_admins from public, anon, authenticated;

create or replace function public.gaza_is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.gaza_admins where user_id = auth.uid())
$$;
revoke all on function public.gaza_is_admin() from public, anon, authenticated;
grant execute on function public.gaza_is_admin() to authenticated;

create table if not exists public.gaza_entries (
  id uuid primary key, ref text not null unique,
  kind text not null check(kind in ('table','guest','rsvp')),
  name text not null check(length(name) between 2 and 150),
  phone text not null check(phone ~ '^\+[1-9][0-9]{6,14}$'),
  night text not null check(night ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'),
  arrival text not null, party integer not null check(party between 1 and 60),
  preference text not null, table_no integer check(table_no between 1 and 25),
  host text not null, occasion text not null, notes text not null, birthday text not null,
  consent_at text not null, marketing integer not null check(marketing in (0,1)),
  response text not null, state text not null check(state in ('pending','confirmed','checked_in','declined','revoked')),
  created text not null, updated text not null, checked_at text not null,
  revision integer not null default 1 check(revision>0),
  delivery text not null default '' check(delivery in ('','sending','sent','unconfirmed')),
  imported integer not null default 0 check(imported in (0,1)),
  check ((kind='rsvp' and response in ('Attending','Declined') and party=1)
      or (kind<>'rsvp' and response='' and consent_at<>'')),
  check (kind='table' or table_no is null),
  unique(kind,phone,night)
);
create unique index if not exists gaza_one_table on public.gaza_entries(night,table_no)
  where table_no is not null and state in ('confirmed','checked_in');
create index if not exists gaza_night on public.gaza_entries(night,kind,state);
create index if not exists gaza_newest on public.gaza_entries(created desc,id);
alter table public.gaza_entries enable row level security;
revoke all on public.gaza_entries from public, anon, authenticated;
grant select,insert on public.gaza_entries to authenticated;
grant update(state,updated,checked_at,revision) on public.gaza_entries to authenticated;
drop policy if exists gaza_staff on public.gaza_entries;
create policy gaza_staff on public.gaza_entries for all to authenticated
  using ((select public.gaza_is_admin())) with check ((select public.gaza_is_admin()));

-- All counters and the requested page come from a single snapshot.
-- A NULL limit is used for CSV exports so PostgREST's row cap cannot truncate a list.
create or replace function public.gaza_list_entries(
  p_kind text, p_state text, p_night text, p_search text, p_offset int, p_limit int
) returns jsonb language sql stable security invoker set search_path = '' as $$
  with matched as materialized (
    select * from public.gaza_entries
     where (p_kind='' or kind=p_kind) and (p_state='' or state=p_state)
       and (p_night='' or night=p_night)
       and (p_search='' or strpos(lower(name),lower(p_search))>0
         or strpos(lower(ref),lower(p_search))>0 or strpos(phone,p_search)>0)
  ), page_rows as (
    select * from matched order by created desc,id limit p_limit offset p_offset
  )
  select jsonb_build_object(
    'entries',coalesce((select jsonb_agg(to_jsonb(r) order by r.created desc,r.id) from page_rows r),'[]'::jsonb),
    'total',count(*),
    'pending',count(*) filter(where state='pending'),
    'confirmed',count(*) filter(where state='confirmed'),
    'checked',count(*) filter(where state='checked_in'),
    'guests',coalesce(sum(party) filter(where state not in ('declined','revoked')),0)
  ) from matched
$$;
revoke all on function public.gaza_list_entries(text,text,text,text,int,int) from public, anon, authenticated;
grant execute on function public.gaza_list_entries(text,text,text,text,int,int) to authenticated;

-- Only occupied table numbers leave this function.
create or replace function public.gaza_reserved(p_night text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(table_no order by table_no),'[]'::jsonb) from public.gaza_entries
   where night=p_night and table_no is not null and state in ('confirmed','checked_in')
$$;
revoke all on function public.gaza_reserved(text) from public, anon, authenticated;
grant execute on function public.gaza_reserved(text) to anon;

-- Visitors post to Next.js. The server validates the form, hashes the client IP
-- and supplies its scoped token. The publishable key alone cannot create a guest.
create or replace function public.gaza_submit(p_entry jsonb,p_ip_hash text,p_token text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  e public.gaza_entries;
  n integer;
begin
  if not exists(select 1 from gaza_private.site where token=p_token)
     or p_ip_hash is null or p_ip_hash !~ '^[a-f0-9]{64}$' then
    raise exception 'Invalid site credentials' using errcode='42501';
  end if;
  e:=jsonb_populate_record(null::public.gaza_entries,p_entry);
  if random()<0.03 then delete from gaza_private.limits where expires<=now(); end if;
  insert into gaza_private.limits as c(key_hash,hits,expires) values(p_ip_hash,1,now()+interval '10 minutes')
  on conflict(key_hash) do update set
    hits=case when c.expires<=now() then 1 else c.hits+1 end,
    expires=case when c.expires<=now() then excluded.expires else c.expires end
  returning hits into n;
  if n > (case when e.kind='rsvp' then 50 else 40 end) then return 'limited'; end if;
  if e.table_no is not null and exists(
    select 1 from public.gaza_entries
    where night=e.night and table_no=e.table_no and state in ('confirmed','checked_in')
  ) then return 'taken'; end if;
  e.state:=case when e.kind<>'rsvp' then 'pending' when e.response='Attending' then 'confirmed' else 'declined' end;
  e.revision:=1;
  e.imported:=0;
  e.checked_at:='';
  e.delivery:=case when e.kind='rsvp' and e.delivery='sending' then 'sending' else '' end;
  insert into public.gaza_entries select (e).* on conflict(kind,phone,night) do nothing;
  if not found then return 'duplicate'; end if;
  return 'ok';
end
$$;
create or replace function public.gaza_delivery(p_token text,p_id uuid,p_state text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists(select 1 from gaza_private.site where token=p_token) then
    raise exception 'Invalid site credentials' using errcode='42501';
  end if;
  update public.gaza_entries set delivery=p_state
   where id=p_id and kind='rsvp' and delivery='sending' and p_state in ('sent','unconfirmed');
end
$$;
revoke all on function public.gaza_submit(jsonb,text,text),public.gaza_delivery(text,uuid,text) from public, anon, authenticated;
grant execute on function public.gaza_submit(jsonb,text,text),public.gaza_delivery(text,uuid,text) to anon;

create table if not exists public.gaza_content (
  id uuid primary key, kind text not null check(kind in ('gallery','menu','event','item')),
  title text not null check(length(title) between 1 and 120),
  description text not null, starts text not null,
  category text not null, price integer check(price>=0), size text not null,
  published integer not null default 0 check(published in (0,1)),
  created text not null, updated text not null,
  mime text not null default '', asset_path text not null default '',
  revision integer not null default 1 check(revision>0),
  check ((kind='item' and mime='' and asset_path='') or
         (kind<>'item' and asset_path<>'' and (mime='image/webp' or (kind='menu' and mime='application/pdf'))))
);
create unique index if not exists gaza_file on public.gaza_content(asset_path) where asset_path<>'';
alter table public.gaza_content enable row level security;
revoke all on public.gaza_content from public, anon, authenticated;
grant select on public.gaza_content to anon;
grant select,insert,update,delete on public.gaza_content to authenticated;
drop policy if exists gaza_visible on public.gaza_content;
create policy gaza_visible on public.gaza_content for select to anon,authenticated using(published=1);
drop policy if exists gaza_staff on public.gaza_content;
create policy gaza_staff on public.gaza_content for all to authenticated
  using((select public.gaza_is_admin())) with check((select public.gaza_is_admin()));

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
  values ('gaza-media','gaza-media',false,4000000,array['image/webp','application/pdf'])
  on conflict(id) do update set public=false, file_size_limit=excluded.file_size_limit,
                                  allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists gaza_published_files on storage.objects;
create policy gaza_published_files on storage.objects for select to anon,authenticated
  using(bucket_id='gaza-media' and exists(
    select 1 from public.gaza_content c where c.asset_path=storage.objects.name and c.published=1
  ));
drop policy if exists gaza_staff_files on storage.objects;
create policy gaza_staff_files on storage.objects for select to authenticated
  using(bucket_id='gaza-media' and (select public.gaza_is_admin()));
drop policy if exists gaza_upload on storage.objects;
create policy gaza_upload on storage.objects for insert to authenticated
  with check(bucket_id='gaza-media' and (select public.gaza_is_admin()));
drop policy if exists gaza_remove on storage.objects;
create policy gaza_remove on storage.objects for delete to authenticated
  using(bucket_id='gaza-media' and (select public.gaza_is_admin()));

-- A public revision counter lets open visitor pages refresh without broadcasting
-- any unpublished content or filenames.
create table if not exists public.gaza_updates (
  id integer primary key check(id=1), revision bigint not null
);
insert into public.gaza_updates values(1,1) on conflict do nothing;
alter table public.gaza_updates enable row level security;
revoke all on public.gaza_updates from public, anon, authenticated;
grant select on public.gaza_updates to anon, authenticated;
drop policy if exists gaza_read_version on public.gaza_updates;
create policy gaza_read_version on public.gaza_updates for select to anon,authenticated using(true);
create or replace function gaza_private.notify_publication()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (tg_op<>'INSERT' and old.published=1) or (tg_op<>'DELETE' and new.published=1) then
    update public.gaza_updates set revision=revision+1 where id=1;
  end if;
  return null;
end
$$;
drop trigger if exists gaza_publication_changed on public.gaza_content;
create trigger gaza_publication_changed after insert or update or delete on public.gaza_content
  for each row execute function gaza_private.notify_publication();

do $$
declare t text;
begin
  if exists(select from pg_publication where pubname='supabase_realtime' and not puballtables) then
    foreach t in array array['gaza_entries','gaza_updates'] loop
      if not exists(select from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=t) then
        execute format('alter publication supabase_realtime add table public.%I',t);
      end if;
    end loop;
  end if;
end
$$;
commit;
-- Only copy this into the visitor project. Never expose it in browser settings.
select token as "GAZA_SITE_TOKEN" from gaza_private.site;
