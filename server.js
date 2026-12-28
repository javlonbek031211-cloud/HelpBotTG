import 'dotenv/config';
import { Telegraf } from 'telegraf';
import { askGemini } from './gemini.js';
import { formatTelegramMarkdown } from './telegram-format.js';

const TELEGRAM_TOKEN = process.env.TELEGRAM_TOKEN;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const MAX_HISTORY_MESSAGES = 12;

const missingVariables = [
  ['TELEGRAM_TOKEN', TELEGRAM_TOKEN],
  ['GEMINI_API_KEY', GEMINI_API_KEY],
]
  .filter(([, value]) => !value)
  .map(([name]) => name);

if (missingVariables.length > 0) {
  console.error(`Missing required environment variable(s): ${missingVariables.join(', ')}`);
  console.error('Add them to your .env file. See .env.example for the required names.');
  process.exit(1);
}

const bot = new Telegraf(TELEGRAM_TOKEN);
const conversations = new Map();

async function replyFormatted(ctx, text) {
  const chunks = await formatTelegramMarkdown(text);
  for (const chunk of chunks) {
    await ctx.reply(chunk, { parse_mode: 'HTML' });
  }
}

bot.start((ctx) => ctx.reply('Hi! Ask me anything and I’ll do my best to help.'));
bot.help((ctx) => ctx.reply('Send me a text question and I’ll answer using Gemini. Use /reset to clear this chat’s conversation context.'));
bot.command('reset', (ctx) => {
  conversations.delete(ctx.chat.id);
  return ctx.reply('Conversation context cleared.');
});

bot.on('text', async (ctx) => {
  const chatId = ctx.chat.id;
  const history = conversations.get(chatId) || [];
  const contents = [...history, { role: 'user', parts: [{ text: ctx.message.text }] }];

  try {
    const answer = await askGemini(contents);
    conversations.set(chatId, [
      ...contents,
      { role: 'model', parts: [{ text: answer }] },
    ].slice(-MAX_HISTORY_MESSAGES));
    await replyFormatted(ctx, answer);
  } catch (error) {
    console.error('Failed to answer Telegram message:', error.message);
    await ctx.reply('Sorry, I couldn’t get an answer right now. Please try again later.');
  }
});

bot.catch((error) => {
  console.error('Telegram bot error:', error.message);
});

console.log('Connecting to Telegram...');

bot.launch({}, () => {
  console.log('Telegram bot authenticated; starting long polling.');
})
  .catch((error) => {
    console.error('Failed to start Telegram bot:', error.message);
    process.exitCode = 1;
  });

process.once('SIGINT', () => bot.stop('SIGINT'));
process.once('SIGTERM', () => bot.stop('SIGTERM'));