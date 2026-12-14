-- =========================================================================
-- Supporters: a 💎 badge for League players whose wallet has sent a tip to PulseSignal's tip address.
-- Checked on-chain by the hourly scoring job (league-score). Only wallet-signed-in players can get it.
-- =========================================================================
alter table public.league_players add column if not exists wallet text;              -- set at wallet sign-in
alter table public.league_players add column if not exists supporter_since timestamptz;
revoke update (wallet, supporter_since) on public.league_players from authenticated;

-- After any sign-in: mark wallet players verified and remember their wallet address (from the sign-in itself).
create or replace function public.league_sync_me()
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid  uuid := auth.uid();
  anon boolean;
  addr text;
begin
  if uid is null then return null; end if;
  select coalesce(u.is_anonymous, false) into anon from auth.users u where u.id = uid;
  select lower(substring(coalesce(i.provider_id, '') || ' ' || coalesce(i.identity_data::text, '') from '0x[0-9a-fA-F]{40}')) into addr
    from auth.identities i where i.user_id = uid and i.provider = 'web3' limit 1;
  update public.league_players set verified = not coalesce(anon, true), wallet = coalesce(addr, wallet) where id = uid;
  return json_build_object('verified', not coalesce(anon, true));
end;
$$;
revoke all on function public.league_sync_me() from public, anon;
grant execute on function public.league_sync_me() to authenticated;

-- Privacy: a player's wallet address is never public (it would tie a League name to a wallet and its holdings).
-- Everyone can read the other columns, as before.
revoke select on public.league_players from anon, authenticated;
grant select (id, name, created_at, verified, supporter_since) on public.league_players to anon, authenticated;
