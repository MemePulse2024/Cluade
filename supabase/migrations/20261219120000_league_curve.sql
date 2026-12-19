-- Paper League (PUL-46): the month chart. league_standings.curve = the account value every 6 hours of the season,
-- [[hour start (seconds), dollars], ...], written hourly by the scorer for every player, the yardstick and the robot
-- (the robot's id is 00000000-0000-0000-0000-0000000b0707: Autopilot's starting settings replayed by the scorer).
-- Public like the rest of the leaderboard (same policy).
alter table public.league_standings add column if not exists curve jsonb;
