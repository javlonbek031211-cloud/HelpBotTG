# Telegram AI bot

A Telegram bot that answers text messages with Google's Gemini API.

## Setup

1. Create a bot with [@BotFather](https://t.me/BotFather) and copy its token.
2. Get a Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey).
3. Add both values to a `.env` file in the project root:

   ```env
   TELEGRAM_TOKEN=your_telegram_bot_token
   GEMINI_API_KEY=your_gemini_api_key
   ```

   `.env.example` shows the available settings. Keep `.env` private.
4. Start the bot:

   ```sh
   npm start
   ```

Use `/start` to begin, `/help` for usage, and `/reset` to clear the current chat's conversation context. The bot keeps a short in-memory context per chat while it is running.

Set `GEMINI_MODEL` in `.env` to override the default `gemini-2.5-flash` model. Image-, TTS-, audio-, and live-specific models are skipped for text chat. If a selected model is unavailable or rate-limited, the bot discovers other models enabled for your API key that support text generation and retries with one of them.

Gemini Markdown replies are formatted in Telegram, including headings, bold, italic, code, lists, links, and blockquotes.
