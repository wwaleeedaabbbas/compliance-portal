// Browser side of the AI calls. The page works without it: every caller falls back to the built-in rules.
export async function aiStatus() {
  try {
    const r = await fetch('/api/ai', { cache: 'no-store' }); if (!r.ok) return { live: false };
    const p = (await r.json()).providers || {};
    return { live: Boolean(p.gemini || p.openrouter), label: p.gemini ? 'Gemini' : p.openrouter ? 'OpenRouter' : null };
  } catch { return { live: false }; }
}

export async function aiCall(body) {
  const r = await fetch('/api/ai', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  let j = {}; try { j = await r.json(); } catch { /* not JSON */ }
  if (!r.ok || !j.ok) throw new Error(j.reason || `http_${r.status}`);
  return j;
}
