const env = require('./config/env');
const sequelize = require('./database/sequelize');
const { importFromRss } = require('./services/rssImporter');
const {
  runCatchUpDailySummaries,
  resendPendingSummaries,
  scheduleDailySummaryJob
} = require('./services/dailySummaryService');
const { initializeBot } = require('./services/telegramClient');

const runSync = async () => {
  const result = await importFromRss(env.rssUrl);
  console.log(
    `[RSS] total=${result.total} imported_or_updated=${result.insertedOrUpdated} skipped=${result.skipped}`
  );
};

const start = async () => {
  await sequelize.authenticate();
  console.log('[DB] Connection OK');

  await initializeBot();

  await runSync();

  const catchUp = await runCatchUpDailySummaries();
  console.log(`[DAILY] catch-up processed days=${catchUp.length}`);

  const resend = await resendPendingSummaries();
  console.log(`[TELEGRAM] resent=${resend.resent} failed=${resend.failed}`);

  if (process.argv.includes('--once')) {
    await sequelize.close();
    return;
  }

  const intervalMs = Math.max(1, env.syncIntervalMinutes) * 60 * 1000;
  setInterval(async () => {
    try {
      await runSync();
    } catch (error) {
      console.error('[RSS] Sync error:', error.message);
    }
  }, intervalMs);

  scheduleDailySummaryJob();
  console.log('[DAILY] Job scheduled for start of day');
};

start().catch(async (error) => {
  console.error('[APP] Fatal error:', error.message);
  try {
    await sequelize.close();
  } catch (_) {
    // ignore close error on startup failure
  }
  process.exit(1);
});
