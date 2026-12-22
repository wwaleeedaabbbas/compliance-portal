// GET /api/ai -> which providers are set up. POST {task, ...} -> see _tasks.js. Keys stay on the server.
import { callLLM, parseJSON, allow, readBody, send, clientIp, sameOrigin, providers } from './_llm.js';
import { TASKS } from './_tasks.js';

export const config = { maxDuration: 30 };

export default async function handler(req, res) {
  if (req.method === 'GET') return send(res, 200, { ok: true, providers: providers() });
  if (req.method !== 'POST') return send(res, 405, { ok: false, reason: 'method' });
  if (!sameOrigin(req)) return send(res, 403, { ok: false, reason: 'origin' });
  const p = providers(); if (!p.gemini && !p.openrouter) return send(res, 503, { ok: false, reason: 'no_key' });
  if (!allow(clientIp(req))) return send(res, 429, { ok: false, reason: 'rate_limited' });
  let b; try { b = await readBody(req); } catch { return send(res, 400, { ok: false, reason: 'bad_body' }); }
  const task = Object.hasOwn(TASKS, b?.task) ? TASKS[b.task] : null; if (!task) return send(res, 400, { ok: false, reason: 'task' });
  let prompt; try { prompt = task.prompt(b); } catch { return send(res, 400, { ok: false, reason: 'input' }); }
  try {
    const out = await callLLM({ ...prompt, json: true, maxTokens: 900, temperature: 0.2, referer: `https://${req.headers.host}`, mock: () => task.mock(b) });
    return send(res, 200, { ok: true, provider: out.provider, result: parseJSON(out.text) });
  } catch { return send(res, 502, { ok: false, reason: 'ai_unavailable' }); }
}
