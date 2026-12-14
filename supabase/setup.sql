-- 在 Supabase SQL Editor 中完整运行。可重复执行，保留现有存档。
-- 仅公开 public 下的两个 RPC。不要将 rift85_private 加入 Exposed schemas。
begin;

create schema if not exists rift85_private;
revoke all on schema rift85_private from public, anon, authenticated;
grant usage on schema rift85_private to authenticated;

create table if not exists rift85_private.saves (
  account_id uuid primary key references auth.users(id) on delete cascade,
  revision integer not null default 1 check (revision > 0),
  updated_at timestamptz not null default now(),
  profile jsonb not null,
  constraint rift85_profile_size check (octet_length(profile::text) <= 65536),
  constraint rift85_profile_shape check ((
    jsonb_typeof(profile) = 'object'
    and jsonb_typeof(profile->'book') = 'object'
    and jsonb_array_length(profile->'gear') = 12
    and jsonb_array_length(profile->'talents') = 3
    and jsonb_typeof(profile->'gold') = 'number' and profile->>'gold' ~ '^[0-9]+$'
    and jsonb_typeof(profile->'shards') = 'number' and profile->>'shards' ~ '^[0-9]+$'
    and jsonb_typeof(profile->'runs') = 'number' and profile->>'runs' ~ '^[0-9]+$'
  ) is true)
);

alter table rift85_private.saves enable row level security;
drop policy if exists rift85_owner on rift85_private.saves;
create policy rift85_owner on rift85_private.saves
  for all to authenticated
  using ((select auth.uid()) = account_id)
  with check ((select auth.uid()) = account_id);

revoke all on rift85_private.saves from public, anon, authenticated;
grant select, insert (account_id, profile), update (profile, revision, updated_at)
  on rift85_private.saves to authenticated;

-- p_account 用于发现切换账号时的过期请求，身份始终来自已验证的会话。
create or replace function public.rift85_read(p_account uuid)
returns jsonb language plpgsql stable security invoker set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
  snapshot jsonb;
begin
  if owner_id is null or owner_id is distinct from p_account then
    raise exception 'Account mismatch' using errcode = '42501';
  end if;
  select to_jsonb(s) - 'account_id' into snapshot
    from rift85_private.saves s where s.account_id = owner_id;
  return coalesce(snapshot, '{"revision":0,"profile":null,"updated_at":null}'::jsonb);
end;
$$;

create or replace function public.rift85_write(p_account uuid, p_expected integer, p_profile jsonb)
returns jsonb language plpgsql volatile security invoker set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
  snapshot jsonb;
begin
  if owner_id is null or owner_id is distinct from p_account then
    raise exception 'Account mismatch' using errcode = '42501';
  end if;
  if p_expected is null or p_expected < 0 then
    raise exception 'Invalid save revision' using errcode = '22023';
  end if;

  -- 版本 0 只能新建。更新由同一条语句检查版本并递增，防止两台设备相互覆盖。
  if p_expected = 0 then
    insert into rift85_private.saves as s (account_id, profile)
      values (owner_id, p_profile)
      on conflict (account_id) do nothing
      returning to_jsonb(s) - 'account_id' into snapshot;
  else
    update rift85_private.saves as s
      set profile = p_profile, revision = s.revision + 1, updated_at = now()
      where s.account_id = owner_id and s.revision = p_expected
      returning to_jsonb(s) - 'account_id' into snapshot;
  end if;
  if not found then
    return public.rift85_read(owner_id) || '{"conflict":true}'::jsonb;
  end if;
  return snapshot;
end;
$$;

revoke execute on function public.rift85_read(uuid), public.rift85_write(uuid, integer, jsonb)
  from public, anon, authenticated, service_role;
grant execute on function public.rift85_read(uuid), public.rift85_write(uuid, integer, jsonb)
  to authenticated;

notify pgrst, 'reload schema';
commit;
