#!/usr/bin/env node
// Pulls headlines from the sources in scripts/feeds.json and writes public/data/news.json.
// Node 20+, no dependencies. Run: node scripts/fetch-feeds.mjs
// Headlines only: each item keeps its title, link and source — never the article body.

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const CONFIG = resolve(here, 'feeds.json');
const OUT = resolve(here, '..', 'public', 'data', 'news.json');
const UA = 'onesandzeroes.io news aggregator (+https://onesandzeroes.io)';

const decode = (s) => s
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/<[^>]+>/g, '')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&amp;/g, '&')
  .replace(/\s+/g, ' ').trim();

const tag = (block, name) => {
  const m = block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i'));
  return m ? decode(m[1]) : '';
};

export function parseFeed(xml) {
  const items = [];
  const blocks = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || xml.match(/<entry[\s>][\s\S]*?<\/entry>/gi) || [];
  for (const b of blocks) {
    const title = tag(b, 'title');
    let link = tag(b, 'link');
    if (!link) {
      const alt = b.match(/<link[^>]*rel=["']alternate["'][^>]*href=["']([^"']+)["']/i) || b.match(/<link[^>]*href=["']([^"']+)["']/i);
      link = alt ? alt[1] : '';
    }
    const date = tag(b, 'pubDate') || tag(b, 'published') || tag(b, 'updated') || tag(b, 'dc:date');
    if (title && /^https?:\/\//.test(link)) items.push({ title, url: link, published: date ? new Date(date).toISOString() : null });
  }
  return items;
}

export function parseKev(json) {
  const vulns = (json && json.vulnerabilities) || [];
  return vulns
    .slice()
    .sort((a, b) => String(b.dateAdded).localeCompare(String(a.dateAdded)))
    .map((v) => ({
      title: `Actively exploited: ${v.vulnerabilityName || `${v.vendorProject} ${v.product} vulnerability`} (${v.cveID})`,
      url: `https://nvd.nist.gov/vuln/detail/${v.cveID}`,
      published: v.dateAdded ? new Date(v.dateAdded + 'T12:00:00Z').toISOString() : null,
      ransomware: v.knownRansomwareCampaignUse === 'Known'
    }));
}

export function parseNas(xml) {
  const updated = (xml.match(/<Update_Time>([^<]+)<\/Update_Time>/) || [])[1];
  const when = updated ? new Date(updated.replace(' GMT', ' UTC')).toISOString() : null;
  const out = [];
  const grab = (block, t) => { const m = block.match(new RegExp(`<${t}>([\\s\\S]*?)</${t}>`)); return m ? decode(m[1]) : ''; };
  for (const p of xml.match(/<Program>[\s\S]*?<\/Program>/g) || []) {
    const a = grab(p, 'ARPT'), r = grab(p, 'Reason'), e = grab(p, 'End_Time');
    if (a) out.push({ title: `Ground stop at ${a}${r ? ' — ' + r : ''}${e ? ' (until ' + e + ')' : ''}`, url: 'https://nasstatus.faa.gov/', published: when, live: true });
  }
  for (const d of xml.match(/<Ground_Delay>[\s\S]*?<\/Ground_Delay>/g) || []) {
    const a = grab(d, 'ARPT'), r = grab(d, 'Reason'), avg = grab(d, 'Avg');
    if (a) out.push({ title: `Ground delay at ${a}${r ? ' — ' + r : ''}${avg ? ' (avg ' + avg + ')' : ''}`, url: 'https://nasstatus.faa.gov/', published: when, live: true });
  }
  for (const c of xml.match(/<Airport>[\s\S]*?<\/Airport>/g) || []) {
    const a = grab(c, 'ARPT'), r = grab(c, 'Reason');
    // Skip routine NOTAM closures (raw "!SNA 12/004 ..." text) — they aren't news.
    if (a && !r.trim().startsWith('!') && /clos/i.test(r + ' closure')) out.push({ title: `Airport closure at ${a}${r ? ' — ' + r.slice(0, 80) : ''}`, url: 'https://nasstatus.faa.gov/', published: when, live: true });
  }
  return out;
}

async function get(url, type) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 20000);
  try {
    const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: type === 'kev' ? 'application/json' : 'application/rss+xml, application/atom+xml, application/xml, text/xml' }, signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return type === 'kev' ? res.json() : res.text();
  } finally { clearTimeout(t); }
}

async function pull(src) {
  let lastErr;
  for (const url of src.urls) {
    try {
      const body = await get(url, src.type);
      return src.type === 'kev' ? parseKev(body) : src.type === 'nas' ? parseNas(body) : parseFeed(body);
    } catch (e) { lastErr = `${url} → ${e.message}`; }
  }
  throw new Error(lastErr || 'no urls');
}

export async function build(config, fetcher = pull, now = Date.now()) {
  const cutoff = now - (config.maxAgeDays || 14) * 864e5;
  const all = [];
  const report = [];
  for (const own of config.own || []) all.push({ ...own, source: 'onesandzeroes' });
  const results = await Promise.allSettled(config.sources.filter((s) => s.enabled !== false).map(async (s) => [s, await fetcher(s)]));
  results.forEach((r, i) => {
    const src = config.sources.filter((s) => s.enabled !== false)[i];
    if (r.status === 'rejected') { report.push(`✗ ${src.name}: ${r.reason.message}`); return; }
    const kw = src.keywords ? new RegExp(src.keywords, 'i') : null;
    const items = r.value[1]
      .filter((it) => !it.published || Date.parse(it.published) >= cutoff)
      .filter((it) => !kw || kw.test(it.title))
      .filter((it) => !it.published || Date.parse(it.published) <= now + 36e5)
      .slice(0, src.max || config.maxPerSource || 8)
      .map((it) => ({ title: ((src.prefix && !it.title.startsWith(src.prefix)) ? src.prefix : '') + it.title.slice(0, 220), url: it.url, source: src.name, category: src.category, published: it.published, ...(it.ransomware ? { ransomware: true } : {}), ...(it.live ? { live: true } : {}) }));
    report.push(`✓ ${src.name}: ${items.length} items`);
    all.push(...items);
  });
  const seen = new Set();
  const items = all
    .filter((it) => { const k = it.live ? it.title : it.url.replace(/[?#].*$/, ''); const t = it.source + '|' + it.title.toLowerCase(); if (seen.has(k) || seen.has(t)) return false; seen.add(k); seen.add(t); return true; })
    .sort((a, b) => (Date.parse(b.published) || 0) - (Date.parse(a.published) || 0))
    .slice(0, config.maxItems || 60);
  return { data: { updated: new Date(now).toISOString(), count: items.length, items }, report };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const config = JSON.parse(await readFile(CONFIG, 'utf8'));
  const { data, report } = await build(config);
  console.log(report.join('\n'));
  const external = data.items.filter((i) => i.source !== 'onesandzeroes').length;
  if (external === 0) {
    console.error('No external items fetched — keeping the existing news.json.');
    process.exit(0);
  }
  await mkdir(dirname(OUT), { recursive: true });
  await writeFile(OUT, JSON.stringify(data, null, 2) + '\n');
  console.log(`Wrote ${data.count} items to public/data/news.json`);
}
