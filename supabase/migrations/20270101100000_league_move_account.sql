-- Moving a browser-only League account to a wallet changes the player's id (league_claim). Trades follow since 14 Dec
-- (on update cascade), but the tables added later didn't: a player who had ever switched Autopilot on, accepted or sent
-- a duel, linked phone or Telegram alerts, or paid for Pro could not be moved at all ("still referenced from table ...").
-- Nothing is rewritten here: these four tables now follow the player's id the way trades do.
alter table public.league_autopilot drop constraint if exists league_autopilot_player_fkey;
alter table public.league_autopilot add constraint league_autopilot_player_fkey
  foreign key (player) references public.league_players (id) on delete cascade on update cascade;

alter table public.league_duels drop constraint if exists league_duels_a_fkey;
alter table public.league_duels add constraint league_duels_a_fkey
  foreign key (a) references public.league_players (id) on delete cascade on update cascade;
alter table public.league_duels drop constraint if exists league_duels_b_fkey;
alter table public.league_duels add constraint league_duels_b_fkey
  foreign key (b) references public.league_players (id) on delete cascade on update cascade;

alter table public.alert_devices drop constraint if exists alert_devices_league_player_fkey;
alter table public.alert_devices add constraint alert_devices_league_player_fkey
  foreign key (league_player) references public.league_players (id) on delete set null on update cascade;

alter table public.pro_payments drop constraint if exists pro_payments_player_fkey;
alter table public.pro_payments add constraint pro_payments_player_fkey
  foreign key (player) references public.league_players (id) on delete set null on update cascade;
