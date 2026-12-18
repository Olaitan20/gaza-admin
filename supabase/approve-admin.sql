-- Create a confirmed user in Supabase Authentication first.
-- Replace the placeholder with that staff user's UUID, then run in SQL Editor.
insert into public.gaza_admins(user_id)
values ('PASTE-STAFF-USER-UUID-HERE'::uuid)
on conflict (user_id) do nothing;
