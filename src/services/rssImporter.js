const sanitizeHtml = require('sanitize-html');
const { XMLParser } = require('fast-xml-parser');
const https = require('https');
const env = require('../config/env');
const News = require('../models/news');
const { generateText } = require('./ollamaClient');

const initialDateStart = new Date(`${env.dataInicial}T00:00:00`);

const isOnOrAfterInitialDate = (publishedAt) => {
  if (!publishedAt) return false;
  return publishedAt >= initialDateStart;
};

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  removeNSPrefix: true,
  trimValues: true,
  parseTagValue: false
});

const sanitizeXml = (xmlText) => {
  if (!xmlText) return '';
  // Keep only valid XML 1.0 chars to avoid parser failures.
  return xmlText.replace(/[^\x09\x0A\x0D\x20-\uD7FF\uE000-\uFFFD]/g, '');
};

const sanitizeText = (value) => {
  if (!value) return null;

  const clean = sanitizeHtml(String(value), {
    allowedTags: [],
    allowedAttributes: {}
  })
    .replace(/\s+/g, ' ')
    .trim();

  return clean || null;
};

const getNodeText = (value) => {
  if (value == null) return null;
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  if (typeof value === 'object') {
    if (typeof value['#text'] === 'string') return value['#text'];
    if (typeof value.__cdata === 'string') return value.__cdata;
  }
  return null;
};

const getDescriptionImage = (value) => {
  if (!value) return null;
  const match = String(value).match(/<img[^>]+src=["']([^"']+)["']/i);
  return match ? match[1] : null;
};

const asArray = (value) => {
  if (Array.isArray(value)) return value;
  if (!value) return [];
  return [value];
};

const parsePublishedAt = (pubDate) => {
  if (!pubDate) return null;
  const parsed = new Date(pubDate);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

const normalizeItem = (item) => {
  const rawDescription = getNodeText(item.description) || '';
  const mediaContent = item.content;
  const categoryValue = Array.isArray(item.category) ? item.category[0] : item.category;

  const mediaImageUrl =
    mediaContent && typeof mediaContent === 'object' ? mediaContent['@_url'] : null;

  return {
    guid: sanitizeText(getNodeText(item.guid)) || sanitizeText(getNodeText(item.link)),
    title: sanitizeText(getNodeText(item.title)),
    subtitle: sanitizeText(getNodeText(item.subtitle)),
    link: sanitizeText(getNodeText(item.link)),
    description: sanitizeText(rawDescription),
    imageUrl: sanitizeText(mediaImageUrl || getDescriptionImage(rawDescription)),
    category: sanitizeText(getNodeText(categoryValue)),
    source: 'g1',
    publishedAt: parsePublishedAt(getNodeText(item.pubDate))
  };
};

const buildInitialSummaryPrompt = (news) => {
  return [
    'Você é um assistente que resume notícias em português brasileiro de forma estritamente factual.',
    'Siga estas regras rigorosamente:',
    '1. Resumo curto (máximo 4 frases).',
    '2. Identifique claramente quem é a Vítima e quem é o Suspeito.',
    '3. Se houver mais de um caso no texto, foque apenas no principal (conforme o Título).',
    '4. NÃO invente mortes ou desfechos que não estão no texto.',
    '5. Se houver listas de cidades ou valores, foque apenas nos números totais e nas informações principais.',
    '6. Identifique a Vítima e o Suspeito corretamente; não troque os nomes.',
    '7. Se o texto citar dois crimes, foque apenas no primeiro (o do título).',
    '8. Use APENAS as informações presentes no texto fornecido, priorizando o TITULO.',
    '',
    `TITULO: ${news.title || ''}`,
    `SUBTITULO: ${news.subtitle || ''}`,
    `DESCRICAO: ${news.description || ''}`
  ].join('\n');
};

const generateInitialAiSummary = async (news) => {
  const prompt = buildInitialSummaryPrompt(news);
  return generateText({
    model: env.ollama.initialSummaryModel,
    prompt
  });
};

const fetchRssXml = async (rssUrl) => {
  return new Promise((resolve, reject) => {
    const request = https.get(
      rssUrl,
      {
        headers: {
          'User-Agent': 'AiNewsBot/1.0 (+https://g1.globo.com)'
        }
      },
      (response) => {
        const chunks = [];

        if (response.statusCode && response.statusCode >= 400) {
          reject(new Error(`Failed to fetch RSS: HTTP ${response.statusCode}`));
          response.resume();
          return;
        }

        response.on('data', (chunk) => chunks.push(chunk));
        response.on('end', () => resolve(Buffer.concat(chunks).toString('utf-8')));
      }
    );

    request.on('error', reject);
  });
};

const importFromRss = async (rssUrl) => {
  const rawXml = await fetchRssXml(rssUrl);
  const safeXml = sanitizeXml(rawXml);
  const parsed = parser.parse(safeXml);

  const items = asArray(parsed?.rss?.channel?.item);

  let insertedOrUpdated = 0;
  let skipped = 0;

  for (const item of items) {
    const normalized = normalizeItem(item);

    if (!normalized.guid || !normalized.title || !normalized.link) {
      skipped += 1;
      continue;
    }

    // Ignore anything before configured initial date.
    if (!isOnOrAfterInitialDate(normalized.publishedAt)) {
      skipped += 1;
      continue;
    }

    const existing = await News.findOne({ where: { guid: normalized.guid } });
    const shouldGenerateSummary = !existing || !existing.aiSummary;

    if (shouldGenerateSummary && !normalized.aiSummary) {
      try {
        normalized.aiSummary = await generateInitialAiSummary(normalized);
      } catch (error) {
        console.error('[OLLAMA] Initial summary error:', error.message);
      }
    }

    if (existing) {
      if (!normalized.aiSummary) {
        normalized.aiSummary = existing.aiSummary;
      }
      await existing.update(normalized);
    } else {
      await News.create(normalized);
    }
    insertedOrUpdated += 1;
  }

  return {
    total: items.length,
    insertedOrUpdated,
    skipped
  };
};

module.exports = {
  importFromRss
};
