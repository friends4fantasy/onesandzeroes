// Shared helpers for the form endpoints (Cloudflare Pages Functions).
// Submissions are stored in a KV namespace bound as SUBMISSIONS
// (Pages project → Settings → Bindings → KV namespace).

export const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
  });

export const clean = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);

export const isEmail = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s) && s.length <= 200;

export async function readBody(request) {
  const type = request.headers.get('Content-Type') || '';
  if (!type.includes('application/json')) throw new Error('Expected JSON');
  const len = Number(request.headers.get('Content-Length') || 0);
  if (len > 20000) throw new Error('Too large');
  return request.json();
}

// Same-origin check: rejects posts from other websites.
export function sameOrigin(request) {
  const origin = request.headers.get('Origin');
  if (!origin) return true;
  return origin === new URL(request.url).origin;
}

export async function store(env, prefix, record) {
  if (!env.SUBMISSIONS) throw new Error('KV binding SUBMISSIONS is not configured');
  const key = `${prefix}:${new Date().toISOString()}:${crypto.randomUUID()}`;
  await env.SUBMISSIONS.put(key, JSON.stringify(record));
  return key;
}
