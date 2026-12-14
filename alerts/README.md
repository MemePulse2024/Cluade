# Trend Shield alerts on Telegram (free, no server)

Every day at 00:20 UTC, GitHub runs `alerts/shield-telegram.js` (the same Trend Shield maths as the app) and
messages you on Telegram when a token flips between ▲ uptrend and ▼ downtrend.

## Set up (about 5 minutes)

1. **Make a bot.** In Telegram, message **@BotFather**, send `/newbot`, pick a name. It gives you a token.
2. **Say hello to it.** Open your new bot in Telegram and send it any message (or add it to a group and post there).
3. **Add the token to GitHub.** In this repository: **Settings → Secrets and variables → Actions → New repository secret**.
   Name `TELEGRAM_BOT_TOKEN`, value: the token from step 1.
4. **Find your chat id.** Go to **Actions → Trend Shield → Telegram → Run workflow**. When it finishes, open the run and the
   "Check the Trend Shield" step: it lists the chats that messaged your bot, e.g. `123456789 (yourname)`.
5. **Add the chat id.** Another secret: name `TELEGRAM_CHAT_ID`, value: that number.
6. **Test it.** Optional: under **Variables**, add `SHIELD_DAILY` = `1` to get a summary every day (not only on flips).
   Run the workflow again: the message should arrive.

Without `SHIELD_DAILY`, you only hear from it when something flips.
