const http = require('http');
const https = require('https');
const { URL } = require('url');
const env = require('../config/env');

const postJson = (targetUrl, payload, timeoutMs) => {
  const parsed = new URL(targetUrl);
  const transport = parsed.protocol === 'https:' ? https : http;
  const body = JSON.stringify(payload);

  return new Promise((resolve, reject) => {
    const request = transport.request(
      {
        protocol: parsed.protocol,
        hostname: parsed.hostname,
        port: parsed.port,
        path: parsed.pathname + parsed.search,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(body)
        },
        timeout: timeoutMs
      },
      (response) => {
        const chunks = [];
        response.on('data', (chunk) => chunks.push(chunk));
        response.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf-8');

          if (response.statusCode && response.statusCode >= 400) {
            reject(new Error(`Ollama HTTP ${response.statusCode}: ${text}`));
            return;
          }

          try {
            resolve(JSON.parse(text));
          } catch (error) {
            reject(new Error(`Invalid JSON response from Ollama: ${error.message}`));
          }
        });
      }
    );

    request.on('timeout', () => {
      request.destroy(new Error('Ollama request timeout'));
    });

    request.on('error', reject);
    request.write(body);
    request.end();
  });
};

const generateText = async ({ model, prompt }) => {
  const baseUrl = env.ollama.baseUrl.replace(/\/$/, '');
  const url = `${baseUrl}/api/generate`;

  const payload = {
    model,
    prompt,
    stream: false
  };

  const result = await postJson(url, payload, env.ollama.timeoutMs);
  return (result.response || '').trim();
};

module.exports = {
  generateText
};
