const env = require('../config/env');
const TelegramUser = require('../models/telegramUser');

let TelegramBot;
let bot = null;

const initializeBot = async () => {
  if (!env.telegram.botToken) {
    console.warn('[TELEGRAM] Bot token not configured, sending disabled');
    return false;
  }

  try {
    // Será instalado via npm install node-telegram-bot-api
    TelegramBot = require('node-telegram-bot-api');
    bot = new TelegramBot(env.telegram.botToken, { polling: true });
    
    // Handlers de mensagens
    bot.on('message', async (msg) => {
      const chatId = msg.chat.id;
      const text = msg.text;
      const username = msg.from.username || msg.from.first_name || 'Unknown';

      try {
        if (text === '/start') {
          // Auto-register user
          const [user, created] = await TelegramUser.findOrCreate({
            where: { telegramId: chatId },
            defaults: { nome: username, ativo: true }
          });

          if (created) {
            bot.sendMessage(chatId, `✅ Você foi registrado!\nSeu ID: ${chatId}\n\nVocê receberá os resumos diários automaticamente.`);
            console.log(`[TELEGRAM] New user registered: ${username} (${chatId})`);
          } else {
            if (!user.ativo) {
              await user.update({ ativo: true });
              bot.sendMessage(chatId, `✅ Você foi reativado!\nVocê receberá os resumos diários novamente.`);
              console.log(`[TELEGRAM] User reactivated: ${username} (${chatId})`);
            } else {
              bot.sendMessage(chatId, `ℹ️ Você já está registrado e ativo!`);
            }
          }
        } else if (text === '/myid') {
          bot.sendMessage(chatId, `🆔 Seu ID do Telegram é: \`${chatId}\``);
        } else if (text === '/stop') {
          const user = await TelegramUser.findOne({ where: { telegramId: chatId } });
          if (user) {
            await user.update({ ativo: false });
            bot.sendMessage(chatId, `⏹️ Você foi desativado. Mande /start para se reativar.`);
            console.log(`[TELEGRAM] User deactivated: ${username} (${chatId})`);
          }
        }
      } catch (error) {
        console.error(`[TELEGRAM] Error handling message from ${chatId}:`, error.message);
        bot.sendMessage(chatId, `❌ Erro ao processar sua requisição.`);
      }
    });

    bot.on('polling_error', (error) => {
      console.error('[TELEGRAM] Polling error:', error.code, error.message);
    });

    console.log('[TELEGRAM] Bot initialized and listening');
    return true;
  } catch (error) {
    console.error('[TELEGRAM] Failed to initialize bot:', error.message);
    return false;
  }
};

const sendMessage = async (chatId, text) => {
  if (!bot) {
    throw new Error('Telegram bot not initialized');
  }

  try {
    const result = await bot.sendMessage(chatId, text, {
      parse_mode: 'Markdown'
    });
    return { success: true, messageId: result.message_id };
  } catch (error) {
    throw new Error(`Failed to send message: ${error.message}`);
  }
};

const sendSummaryToUsers = async (dailySummary, telegramUsers) => {
  if (!bot) {
    return { sent: 0, failed: 0, errors: [] };
  }

  let sent = 0;
  let failed = 0;
  const errors = [];

  const message = `📰 *Resumo do dia ${dailySummary.summaryDate}*\n\n${dailySummary.summary}`;

  for (const user of telegramUsers) {
    try {
      await sendMessage(user.telegramId, message);
      sent += 1;
    } catch (error) {
      failed += 1;
      errors.push({ userId: user.id, telegramId: user.telegramId, error: error.message });
    }
  }

  return { sent, failed, errors };
};

module.exports = {
  initializeBot,
  sendMessage,
  sendSummaryToUsers
};
