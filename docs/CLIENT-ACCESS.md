# Client database access · PUL-87

Reviewed on 20 December 2026. The migration `20261220110000_limit_client_grants.sql` is a proposal on the work branch. It has only run on disposable Postgres.

## How a visitor becomes a player

A visitor without a session uses the `anon` database role. A guest who signs in anonymously receives a user ID and uses the `authenticated` role, as does a returning signed-in player. A guest must still be able to join and play. The role determines available operations and row-level policies check the player ID.

| Data | Expected client access | Enforcement |
| --- | --- | --- |
| Player profiles | Read public display fields, join with a name, rename own profile | Public fields have column grants. On insert the database fills in the ID from the session. Row policies check the session on insert and both sides of updates. Proposed grant permits only name on insert. |
| Trade ledger | Read own trades after sign-in | Player ID policy. New trades go through place_trade. Proposed migration also removes the redundant signed-out read grant. |
| Autopilot and payment history | Read own rows after sign-in | Player ID policies. Autopilot changes use league_autopilot_set. Pro remains paused. |
| Standings, supported tokens, signal history and daily whale reports | Public read | Keep existing client reads. Server writes. |
| Alert settings and delivery | Device-specific operations | Device credentials are required for private operations. Public metadata includes the notification public key and Telegram bot name. No direct client access to delivery tables. |

Neither client role needs TRUNCATE, TRIGGER or REFERENCES privileges on the seven tables listed in the migration. A database grant alone does not demonstrate that the operation is reachable through the public app. The migration removes the unused privileges without touching existing rows, functions, policies, schedules or service-role grants.

## Functions and advisor follow-up

The December read-only inventory showed 13 public security-definer entry points. These handle device alerts (register, sync, forget, Telegram pairing, public notification metadata, preferences, trade sync and status), shared model submission and summary, public Pro information and health. Seven more require sign-in (League transfer code, claim and sync, Pro status, alert linking, Autopilot settings and trade placement). Keep these signatures under review. A role check alone cannot establish device or account ownership.

The security advisor also flagged pg_net placement and password protection. Review extension support and sign-in settings separately. Check index usage over a representative period before considering any removal. No extension, index, authentication or RPC changes are part of this patch.

## Review and release

1. Run `bash test/league-db.test.sh` against disposable Postgres. It applies later migrations twice, checks the effective client grants, and tests the player ownership policy independently inside a rolled-back transaction.
2. Confirm all supported clients send just the name when joining. The web app uses this request in `js/23-league.js`. An older client that explicitly supplies an ID or creation date would be refused by the narrower grant.
3. After separate owner approval, apply the single grants migration. Verify the effective column and table grants against the test expectations and confirm public boards still load. No function deployment is required.
