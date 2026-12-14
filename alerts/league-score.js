// Paper League scorer, Node version. The scoring itself lives in supabase/functions/league-score/scoring.mjs
// (the same file Supabase runs every hour). Use this to score by hand, or from the GitHub "Run workflow" button:
//   SUPABASE_URL=https://<project>.supabase.co SUPABASE_SERVICE_KEY=<secret key> node alerts/league-score.js
// Needs Node 22+ (it loads the shared ES module with require).
const S = require("../supabase/functions/league-score/scoring.mjs");
module.exports = S;
if (require.main === module) {
  S.main({ url: process.env.SUPABASE_URL || "", key: process.env.SUPABASE_SERVICE_KEY || "", log: console.log })
    .catch((e) => { console.error(e); process.exit(1); });
}
