// POST /api/pitch — guest expert pitches from write-for-us.html
import { json, clean, isEmail, readBody, sameOrigin, store } from '../../lib/forms.js';

export async function onRequestPost({ request, env }) {
  if (!sameOrigin(request)) return json({ error: 'Forbidden' }, 403);
  let b;
  try { b = await readBody(request); } catch (e) { return json({ error: 'Invalid request.' }, 400); }

  if (b.website) return json({ ok: true }); // honeypot: bots fill the hidden field

  const record = {
    name: clean(b.name, 120),
    title: clean(b.title, 120),
    email: clean(b.email, 200).toLowerCase(),
    linkedin: clean(b.linkedin, 300),
    areas: [].concat(b.areas || []).map((a) => clean(a, 60)).slice(0, 10),
    type: clean(b.type, 80),
    headline: clean(b.headline, 200),
    pitch: clean(b.pitch, 1500),
    draft: clean(b.draft, 300),
    disclosure: b.disclosure === 'yes',
    received: new Date().toISOString(),
    country: request.cf && request.cf.country
  };

  if (!record.name || !record.title || !record.headline || !record.pitch || !record.type) {
    return json({ error: 'Please fill in all required fields.' }, 400);
  }
  if (!isEmail(record.email)) return json({ error: 'Please enter a valid email address.' }, 400);
  if (!record.disclosure) return json({ error: 'Please confirm the disclosure statement.' }, 400);
  for (const u of [record.linkedin, record.draft]) {
    if (u && !/^https:\/\//i.test(u)) return json({ error: 'Links must start with https://' }, 400);
  }

  try {
    await store(env, 'pitch', record);
  } catch (e) {
    return json({ error: 'Submissions are not set up yet. Please email hello@onesandzeroes.io.' }, 503);
  }
  return json({ ok: true });
}

export const onRequest = () => json({ error: 'Method not allowed' }, 405);
