const { Op } = require('sequelize');
const dayjs = require('dayjs');
const env = require('../config/env');
const News = require('../models/news');
const DailySummary = require('../models/dailySummary');
const TelegramUser = require('../models/telegramUser');
const { generateText } = require('./ollamaClient');
const { sendSummaryToUsers } = require('./telegramClient');

const initialDateStart = dayjs(env.dataInicial).startOf('day').toDate();

const toDateOnly = (date) => dayjs(date).format('YYYY-MM-DD');

const addDaysDateOnly = (dateOnly, days) => {
  return dayjs(dateOnly).add(days, 'day').format('YYYY-MM-DD');
};

const getDayRange = (dateOnly) => {
  const start = dayjs(dateOnly).startOf('day').toDate();
  const end = dayjs(dateOnly).add(1, 'day').startOf('day').toDate();
  return { start, end };
};

const buildDailyPrompt = (dateOnly, newsItems) => {
  const lines = newsItems.map((item, index) => {
    const title = item.title || 'Sem titulo';
    const summary = item.aiSummary || 'Sem conteudo';
    return `${index + 1}. TITULO: ${title}\nRESUMO: ${summary}`;
  });

  return [
    'Voce e um editor jornalistico em portugues do Brasil.',
    `Crie um resumo diario objetivo das noticias do dia ${dateOnly}.`,
    'Regras:',
    '- Escreva em portugues brasileiro.',
    '- Maximo de 10 linhas.',
    '- Agrupe os principais acontecimentos e contexto regional.',
    '- Nao invente fatos e nao inclua opiniao pessoal.',
    '- Termine com uma frase curta de panorama geral do dia.',
    '',
    'Noticias do dia:',
    ...lines
  ].join('\n');
};

const getCurrentDateOnly = () => {
  return toDateOnly(new Date());
};

const hasValidAiSummary = (text) => {
  return Boolean(text && String(text).trim());
};

const evaluateDayForSummary = async (dateOnly) => {
  if (dateOnly < env.dataInicial) {
    return {
      canGenerate: false,
      reason: 'before-initial-date',
      date: dateOnly,
      initialDate: env.dataInicial
    };
  }

  const todayDateOnly = getCurrentDateOnly();
  if (dateOnly >= todayDateOnly) {
    return {
      canGenerate: false,
      reason: 'day-not-closed',
      date: dateOnly,
      todayDateOnly
    };
  }

  const existing = await DailySummary.findOne({ where: { summaryDate: dateOnly } });
  if (existing) {
    return {
      canGenerate: false,
      reason: 'already-generated',
      date: dateOnly,
      newsCount: existing.newsCount
    };
  }

  const { start, end } = getDayRange(dateOnly);
  const queryStart = start > initialDateStart ? start : initialDateStart;
  const allNewsItems = await News.findAll({
    where: {
      publishedAt: {
        [Op.gte]: queryStart,
        [Op.lt]: end
      }
    },
    order: [['publishedAt', 'ASC']]
  });

  if (allNewsItems.length === 0) {
    return {
      canGenerate: false,
      reason: 'no-news',
      date: dateOnly,
      newsCount: 0
    };
  }

  const readyNewsItems = allNewsItems.filter((item) => hasValidAiSummary(item.aiSummary));
  if (readyNewsItems.length !== allNewsItems.length) {
    return {
      canGenerate: false,
      reason: 'pending-ai-summaries',
      date: dateOnly,
      newsCount: allNewsItems.length,
      readyCount: readyNewsItems.length
    };
  }

  return {
    canGenerate: true,
    date: dateOnly,
    newsCount: allNewsItems.length,
    newsItems: readyNewsItems
  };
};

const summarizeDay = async (dateOnly) => {
  const eligibility = await evaluateDayForSummary(dateOnly);
  if (!eligibility.canGenerate) {
    return { created: false, ...eligibility };
  }

  const newsItems = eligibility.newsItems;

  const prompt = buildDailyPrompt(dateOnly, newsItems);
  const summary = await generateText({
    model: env.ollama.dailySummaryModel,
    prompt
  });

  if (!summary) {
    return { created: false, reason: 'empty-summary' };
  }

  const dailySummary = await DailySummary.create({
    summaryDate: dateOnly,
    summary,
    newsCount: newsItems.length,
    modelName: env.ollama.dailySummaryModel,
    enviado: false
  });

  // Try to send to telegram users
  const telegramUsers = await TelegramUser.findAll({
    where: { ativo: true }
  });

  let telegramSent = 0;
  let telegramFailed = 0;

  if (telegramUsers.length > 0) {
    try {
      const telegramResult = await sendSummaryToUsers(dailySummary, telegramUsers);
      telegramSent = telegramResult.sent;
      telegramFailed = telegramResult.failed;

      if (telegramResult.sent > 0) {
        await dailySummary.update({ enviado: true });
        console.log(`[TELEGRAM] Sent to ${telegramResult.sent} users`);
      }

      if (telegramResult.errors.length > 0) {
        console.error('[TELEGRAM] Errors:', telegramResult.errors);
      }
    } catch (error) {
      console.error('[TELEGRAM] Error sending summary:', error.message);
    }
  }

  return {
    created: true,
    updated: false,
    date: dateOnly,
    newsCount: newsItems.length,
    telegramSent,
    telegramFailed
  };
};

const getPreviousDayDateOnly = () => {
  const currentDateOnly = getCurrentDateOnly();
  return addDaysDateOnly(currentDateOnly, -1);
};

const runDailySummaryForPreviousDay = async () => {
  const targetDate = getPreviousDayDateOnly();
  if (targetDate < env.dataInicial) {
    return {
      created: false,
      reason: 'before-initial-date',
      date: targetDate,
      initialDate: env.dataInicial
    };
  }
  return summarizeDay(targetDate);
};

const runCatchUpDailySummaries = async () => {
  const startDate = env.dataInicial;
  const yesterday = getPreviousDayDateOnly();

  const outcomes = [];

  for (let dateOnly = startDate; dateOnly <= yesterday; dateOnly = addDaysDateOnly(dateOnly, 1)) {
    const result = await summarizeDay(dateOnly);
    outcomes.push({ date: dateOnly, ...result });
  }

  return outcomes;
};

const msUntilNextStartOfDay = () => {
  const now = dayjs();
  const next = now.add(1, 'day').startOf('day').add(5, 'second');
  return Math.max(next.diff(now), 0);
};

const resendPendingSummaries = async () => {
  const pendingSummaries = await DailySummary.findAll({
    where: { enviado: false }
  });

  if (pendingSummaries.length === 0) {
    console.log('[TELEGRAM] No pending summaries to resend');
    return { resent: 0, failed: 0 };
  }

  const telegramUsers = await TelegramUser.findAll({
    where: { ativo: true }
  });

  if (telegramUsers.length === 0) {
    console.log('[TELEGRAM] No active telegram users, skipping resend');
    return { resent: 0, failed: 0 };
  }

  let resent = 0;
  let failed = 0;

  for (const summary of pendingSummaries) {
    try {
      const telegramResult = await sendSummaryToUsers(summary, telegramUsers);

      if (telegramResult.sent > 0) {
        await summary.update({ enviado: true });
        resent += 1;
        console.log(`[TELEGRAM] Resent summary for ${summary.summaryDate}`);
      } else {
        failed += 1;
      }
    } catch (error) {
      failed += 1;
      console.error(`[TELEGRAM] Failed to resend summary for ${summary.summaryDate}:`, error.message);
    }
  }

  return { resent, failed };
};

const scheduleDailySummaryJob = () => {
  const scheduleNext = () => {
    const delay = msUntilNextStartOfDay();
    setTimeout(async () => {
      try {
        const result = await runDailySummaryForPreviousDay();
        console.log('[DAILY] result=', result);
      } catch (error) {
        console.error('[DAILY] job error:', error.message);
      } finally {
        scheduleNext();
      }
    }, delay);
  };

  scheduleNext();
};

module.exports = {
  runDailySummaryForPreviousDay,
  runCatchUpDailySummaries,
  resendPendingSummaries,
  scheduleDailySummaryJob
};
