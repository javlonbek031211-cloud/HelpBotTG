import assert from 'node:assert/strict';
import test from 'node:test';

process.env.GEMINI_API_KEY = 'test-key';
process.env.GEMINI_MODEL = 'gemini-2.5-flash-preview-tts';

const { askGemini } = await import('../gemini.js');

test('skips image and TTS models and falls back after a text-model 429', async () => {
  const calls = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input, options = {}) => {
    const url = new URL(input);
    calls.push({ method: options.method || 'GET', model: url.pathname });

    if (url.pathname.endsWith('/models')) {
      return {
        ok: true,
        json: async () => ({
          models: [
            {
              name: 'models/gemini-2.5-flash-image',
              supportedGenerationMethods: ['generateContent'],
            },
            {
              name: 'models/gemini-2.5-flash-preview-tts',
              supportedGenerationMethods: ['generateContent'],
            },
            {
              name: 'models/gemini-2.5-flash',
              supportedGenerationMethods: ['generateContent'],
            },
            {
              name: 'models/gemini-pro',
              supportedGenerationMethods: ['generateContent'],
            },
            {
              name: 'models/gemini-embedding',
              supportedGenerationMethods: ['embedContent'],
            },
          ],
        }),
      };
    }

    if (url.pathname.endsWith('/models/gemini-2.5-flash:generateContent')) {
      return { ok: false, status: 429 };
    }

    if (url.pathname.endsWith('/models/gemini-pro:generateContent')) {
      return {
        ok: true,
        json: async () => ({
          candidates: [{ content: { parts: [{ text: 'Here is an answer.' }] } }],
        }),
      };
    }

    throw new Error(`Unexpected Gemini request: ${url.pathname}`);
  };

  try {
    assert.equal(await askGemini([{ role: 'user', parts: [{ text: 'Hello' }] }]), 'Here is an answer.');
    assert.equal(await askGemini([{ role: 'user', parts: [{ text: 'Again' }] }]), 'Here is an answer.');
    assert.deepEqual(calls, [
      { method: 'GET', model: '/v1beta/models' },
      { method: 'POST', model: '/v1beta/models/gemini-2.5-flash:generateContent' },
      { method: 'POST', model: '/v1beta/models/gemini-pro:generateContent' },
      { method: 'POST', model: '/v1beta/models/gemini-pro:generateContent' },
    ]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
