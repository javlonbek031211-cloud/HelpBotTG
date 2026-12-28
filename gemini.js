import 'dotenv/config';

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const CONFIGURED_MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
const API_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta';
const MAX_MODEL_ATTEMPTS = 3;

let activeModel = normalizeModelName(CONFIGURED_MODEL);

function normalizeModelName(name) {
  return name.replace(/^models\//, '');
}

function isTextChatModel(name) {
  return !/(?:^|[-_])(image|tts|audio|live)(?:$|[-_])/i.test(name);
}

function createApiError(status, model) {
  const error = new Error(`Gemini API returned HTTP ${status} for model ${model}`);
  error.status = status;
  return error;
}

async function generateContent(model, contents) {
  const endpoint = new URL(
    `${API_BASE_URL}/models/${encodeURIComponent(model)}:generateContent`,
  );
  endpoint.searchParams.set('key', GEMINI_API_KEY);

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ contents }),
    signal: AbortSignal.timeout(30000),
  });

  if (!response.ok) {
    throw createApiError(response.status, model);
  }

  const data = await response.json();
  const text = data.candidates?.[0]?.content?.parts
    ?.map((part) => part.text || '')
    .join('')
    .trim();

  if (!text) {
    throw new Error('Gemini returned an empty response');
  }

  return text;
}

async function listAvailableModels() {
  const availableModels = [];
  let pageToken;

  do {
    const endpoint = new URL(`${API_BASE_URL}/models`);
    endpoint.searchParams.set('key', GEMINI_API_KEY);
    if (pageToken) {
      endpoint.searchParams.set('pageToken', pageToken);
    }

    const response = await fetch(endpoint, {
      signal: AbortSignal.timeout(30000),
    });

    if (!response.ok) {
      throw createApiError(response.status, 'model discovery');
    }

    const data = await response.json();
    availableModels.push(
      ...(data.models || [])
        .filter((model) => model.supportedGenerationMethods?.includes('generateContent'))
        .map((model) => normalizeModelName(model.name))
        .filter((name) => name && isTextChatModel(name)),
    );
    pageToken = data.nextPageToken;
  } while (pageToken);

  return [...new Set(availableModels)].sort((left, right) => {
    const rank = (name) => (/flash/i.test(name) ? 0 : /pro/i.test(name) ? 1 : 2);
    return rank(left) - rank(right) || left.localeCompare(right);
  });
}

export async function askGemini(contents) {
  const attemptedModels = new Set();
  let modelsToTry = isTextChatModel(activeModel) ? [activeModel] : [];
  let discoveredModels = false;
  let lastApiError;

  if (modelsToTry.length === 0) {
    modelsToTry = await listAvailableModels();
    discoveredModels = true;
  }

  for (let attempt = 0; attempt < MAX_MODEL_ATTEMPTS; attempt += 1) {
    const model = modelsToTry.shift();
    if (!model) {
      break;
    }
    if (attemptedModels.has(model)) {
      continue;
    }
    attemptedModels.add(model);

    try {
      const answer = await generateContent(model, contents);
      activeModel = model;
      return answer;
    } catch (error) {
      if (error.status !== 404 && error.status !== 429) {
        throw error;
      }
      lastApiError = error;

      if (!discoveredModels) {
        const availableModels = await listAvailableModels();
        modelsToTry.push(
          ...availableModels.filter((availableModel) => !attemptedModels.has(availableModel)),
        );
        discoveredModels = true;
      }
    }
  }

  if (lastApiError) {
    throw new Error(
      `Gemini returned HTTP ${lastApiError.status}; no available text model could answer the request`,
    );
  }
  throw new Error('No available text-generation model was found for this Gemini API key');
}
