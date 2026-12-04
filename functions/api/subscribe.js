// POST /api/subscribe — newsletter sign-ups
import { json, clean, isEmail, readBody, sameOrigin, store } from '../../lib/forms.js';

export async function onRequestPost({ request, env }) {
  if (!sameOrigin(request)) return json({ error: 'Forbidden' }, 403);
  let b;
  try { b = await readBody(request); } catch (e) { return json({ error: 'Invalid request.' }, 400); }
  if (b.website) return json({ ok: true }); // honeypot

  const email = clean(b.email, 200).toLowerCase();
  if (!isEmail(email)) return json({ error: 'Please enter a valid email address.' }, 400);

  try {
    if (!env.SUBMISSIONS) throw new Error('no kv');
    // One key per address, so repeat sign-ups don't create duplicates.
    await env.SUBMISSIONS.put(`subscriber:${email}`, JSON.stringify({ email, subscribed: new Date().toISOString() }));
  } catch (e) {
    return json({ error: 'Sign-ups are not set up yet. Please try again soon.' }, 503);
  }
  return json({ ok: true });
}

export const onRequest = () => json({ error: 'Method not allowed' }, 405);
