-- PUL-87. Client roles only. Keep existing row policies and server privileges.
-- The app POSTs {name}. The database supplies auth.uid(), created_at and all
-- account status fields. The existing rename grant is already column-scoped.
revoke insert, delete on table public.league_players from authenticated;
grant insert (name) on table public.league_players to authenticated;

-- Guest sign-in has the authenticated role. Unauthenticated visitors only
-- need the public standings and player display columns, never trade rows.
revoke select on table public.league_trades from anon;

-- Neither application role administers these tables. Keep explicit grants
-- for the API, including public read access to reports and signal history.
revoke truncate, references, trigger on table
  public.league_players, public.league_standings, public.league_tokens,
  public.league_trades, public.shield_log, public.trend_score_log, public.whale_reports
from anon, authenticated;
