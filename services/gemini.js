// services/gemini.js - one small helper that talks to Gemini.
// Every AI feature (smart add, receipt scan, analyzer, reports) reuses generate().
// Uses Node's built-in fetch, so there is nothing extra to install.
//
// Gemini sometimes answers "503 high demand" or times out. So generate() retries once on the
// main model, then tries a backup model before giving up.
const MAIN_MODEL = process.env.GEMINI_MODEL || 'gemini-flash-latest';
const BACKUP_MODELS = (process.env.GEMINI_FALLBACK_MODELS || 'gemini-flash-lite-latest').split(',').map(s => s.trim()).filter(Boolean);
const MODELS = [MAIN_MODEL, ...BACKUP_MODELS.filter(m => m !== MAIN_MODEL)];
// Order of attempts: main, main again, then each backup once
const SEQUENCE = [0, 0, ...MODELS.slice(1).map((_, i) => i + 1)];
const TIMEOUT_MS = 30000;

const sleep = ms => new Promise(r => setTimeout(r, ms));

function httpError(status, message, retry = false) {
  const e = new Error(message);
  e.status = status;
  e.retry = retry;   // true = worth trying again or with another model
  return e;
}

// One attempt with one model
async function tryOnce(model, parts, json) {
  const key = process.env.GEMINI_API_KEY;
  console.log(`Asking Gemini (${model})...`);
  let res;
  try {
    res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },   // key stays on the server
      body: JSON.stringify({
        contents: [{ parts }],
        generationConfig: { temperature: 0.1, ...(json && { responseMimeType: 'application/json' }) }
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS)
    });
  } catch (err) {
    console.error('Could not reach Gemini:', err.cause?.code || err.name, err.message);
    throw httpError(504, 'Gemini did not answer in time.', true);
  }
  const data = await res.json().catch(() => ({}));
  console.log('Gemini replied with status', res.status);

  if (!res.ok) {
    const detail = data.error?.message || 'Unknown error';
    console.error('Gemini error', res.status, detail);
    if (res.status === 503 || res.status === 500) throw httpError(503, 'Gemini is busy right now (high demand on Google\u2019s side).', true);
    if (res.status === 429) throw httpError(429, 'Gemini free limit reached. Wait a minute and try again.', true);
    if (res.status === 404) throw httpError(502, `Gemini model "${model}" was not found. Set GEMINI_MODEL in .env to a current model name from Google AI Studio.`, true);
    if (res.status === 400 || res.status === 403) throw httpError(502, `Gemini rejected the request (check your API key): ${detail}`);
    throw httpError(502, `Gemini error: ${detail}`);
  }

  const text = (data.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('');
  if (!text) throw httpError(502, 'Gemini returned an empty answer. Try again.', true);
  return text;
}

// parts = [{ text: '...' }] or [{ inlineData: { mimeType, data } }, { text: '...' }]
async function generate(parts, { json = true } = {}) {
  if (!process.env.GEMINI_API_KEY) throw httpError(500, 'GEMINI_API_KEY is missing in your .env file');

  let lastErr;
  for (let i = 0; i < SEQUENCE.length; i++) {
    const model = MODELS[SEQUENCE[i]];
    try {
      return await tryOnce(model, parts, json);
    } catch (err) {
      lastErr = err;
      if (!err.retry) throw err;                       // a wrong key etc. will not get better by retrying
      if (i < SEQUENCE.length - 1) {
        console.log(`Attempt ${i + 1} failed (${model}): ${err.message} Trying again...`);
        await sleep(1500);
      }
    }
  }
  if (lastErr.status === 503 || lastErr.status === 504) {
    throw httpError(503, 'Google\u2019s Gemini servers are busy right now. Nothing is wrong with your project. Please try again in a minute or two.');
  }
  throw lastErr;
}

// Turns Gemini's text into an object, even if it wrapped it in ```json fences
function parseJson(text) {
  try { return JSON.parse(text.replace(/```json|```/g, '').trim()); }
  catch { throw httpError(502, 'Gemini did not return valid JSON. Try rephrasing.'); }
}

module.exports = { generate, parseJson };
