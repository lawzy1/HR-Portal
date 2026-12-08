-- Lets the password reset Edge Function find an account by email without
-- generating a recovery link (a new link replaces the one already emailed).
-- Service role only; it must never be reachable from the public API.

create or replace function public.auth_user_id_by_email(p_email text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select id from auth.users
  where lower(email) = lower(p_email) and deleted_at is null
  limit 1
$$;

revoke all on function public.auth_user_id_by_email(text) from public, anon, authenticated;
grant execute on function public.auth_user_id_by_email(text) to service_role;
