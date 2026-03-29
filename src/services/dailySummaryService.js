const { Op } = require('sequelize');
const env = require('../config/env');
const News = require('../models/news');
const DailySummary = require('../models/dailySummary');
const { generateText } = require('./ollamaClient');

const parseOffsetToMinutes = (offset) => {
  const normalized = String(offset || '').trim();
  const match = normalized.match(/^([+-])(\d{2}):(\d{2})$/);
  if (!match) {
    throw new Error(`Invalid NEWS_TIMEZONE_OFFSET: ${offset}. Use format +/-HH:MM`);
  }

  const sign = match[1] === '-' ? -1 : 1;
  const hours = Number(match[2]);
  const minutes = Number(match[3]);
  return sign * (hours * 60 + minutes);
};

const offsetMinutes = parseOffsetToMinutes(env.newsTimezoneOffset);

const toDateOnly = (date) => {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const addDaysDateOnly = (dateOnly, days) => {
  const date = new Date(`${dateOnly}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return toDateOnly(date);
};

const toUtcStartFromOffsetDateOnly = (dateOnly) => {
  return new Date(`${dateOnly}T00:00:00${env.newsTimezoneOffset}`);
};

const getDayRange = (dateOnly) => {
  const start = toUtcStartFromOffsetDateOnly(dateOnly);
  const end = toUtcStartFromOffsetDateOnly(addDaysDateOnly(dateOnly, 1));
  return { start, end };
};

const buildDailyPrompt = (dateOnly, newsItems) => {
  const lines = newsItems.map((item, index) => {
    const title = item.title || 'Sem titulo';
    const summary = item.aiSummary || item.description || 'Sem conteudo';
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

const summarizeDay = async (dateOnly) => {
  const { start, end } = getDayRange(dateOnly);

  const newsItems = await News.findAll({
    where: {
      publishedAt: {
        [Op.gte]: start,
        [Op.lt]: end
      },
      aiSummary: {
        [Op.ne]: null
      }
    },
    order: [['publishedAt', 'ASC']]
  });

  if (newsItems.length === 0) {
    return { created: false, reason: 'no-news' };
  }

  const prompt = buildDailyPrompt(dateOnly, newsItems);
  const summary = await generateText({
    model: env.ollama.dailySummaryModel,
    prompt
  });

  if (!summary) {
    return { created: false, reason: 'empty-summary' };
  }

  const existing = await DailySummary.findOne({ where: { summaryDate: dateOnly } });
  if (existing) {
    await existing.update({
      summary,
      newsCount: newsItems.length,
      modelName: env.ollama.dailySummaryModel
    });
    return { created: true, updated: true, date: dateOnly, newsCount: newsItems.length };
  }

  await DailySummary.create({
    summaryDate: dateOnly,
    summary,
    newsCount: newsItems.length,
    modelName: env.ollama.dailySummaryModel
  });

  return { created: true, updated: false, date: dateOnly, newsCount: newsItems.length };
};

const getPreviousDayDateOnly = () => {
  const now = new Date();
  const offsetNow = new Date(now.getTime() + offsetMinutes * 60 * 1000);
  const currentOffsetDate = toDateOnly(offsetNow);
  return addDaysDateOnly(currentOffsetDate, -1);
};

const runDailySummaryForPreviousDay = async () => {
  const targetDate = getPreviousDayDateOnly();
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
  const nowMs = Date.now();
  const shiftedNow = new Date(nowMs + offsetMinutes * 60 * 1000);

  const nextShiftedMs = Date.UTC(
    shiftedNow.getUTCFullYear(),
    shiftedNow.getUTCMonth(),
    shiftedNow.getUTCDate() + 1,
    0,
    0,
    5,
    0
  );

  const nextUtcMs = nextShiftedMs - offsetMinutes * 60 * 1000;
  return nextUtcMs - nowMs;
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
  scheduleDailySummaryJob
};
