// Draft UI translations: English dictionary → Amharic, Afaan Oromo (Addis AI) and Tigrinya (Groq).
// MACHINE DRAFTS — every string must be checked by a native speaker before launch, safety
// text first (danger, 72 hours, emergency, consent). Strings already translated by hand
// are kept. A translation that loses a {placeholder} is dropped (English is shown instead).
//
//   npx tsx --env-file=.env scripts/translate-dictionary.ts am om ti   [--only=section,section] [--rights]
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { glossaryHint, keepsSafetyTerms } from '../lib/glossary';
import { HANDWRITTEN, getDictionary } from '../lib/i18n/dictionaries';
import { LAW_ARTICLES, RIGHTS_TOPICS } from '../lib/rights';

type Lang = 'am' | 'om' | 'ti';
const NAMES: Record<Lang, string> = { am: 'Amharic', om: 'Afaan Oromo', ti: 'Tigrinya' };
const OUT_DIR = path.join(process.cwd(), 'lib/i18n/locales');
const BATCH_SIZE: Record<Lang, number> = { am: 25, om: 25, ti: 8 };

const SYSTEM = (lang: Lang) =>
  `You translate the user interface of SafeHer, a confidential website that helps women and girls in Ethiopia who face gender-based violence reach health care, counselling, legal aid, police and shelters. Translate into natural, simple, respectful everyday ${NAMES[lang]} that a woman with basic schooling understands. Address the reader politely (second person). Keep exactly: anything inside {curly braces}, the name SafeHer, phone numbers like 991, codes, law names' article numbers (e.g. "Art. 564"), and the abbreviations SOS and EWLA. Do not add explanations. Never soften words about violence: translate rape as rape, not as beating or abuse.\n${glossaryHint(lang)}`;

const prompt = (lang: Lang, items: string[]) =>
  `Translate each numbered line into ${NAMES[lang]}. Reply with exactly ${items.length} lines in the same format "<number>. <translation>" and nothing else.\n\n` +
  items.map((s, i) => `${i + 1}. ${s}`).join('\n');

async function addis(lang: 'am' | 'om', items: string[]): Promise<string> {
  const res = await fetch('https://api.addisassistant.com/api/v1/chat_generate', {
    method: 'POST',
    headers: { 'x-api-key': process.env.ADDIS_AI_API_KEY!, 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt: prompt(lang, items), target_language: lang, system: SYSTEM(lang), generation_config: { temperature: 0.1, maxOutputTokens: 4096 } }),
    signal: AbortSignal.timeout(120_000),
  });
  if (!res.ok) throw new Error(`addis ${res.status}`);
  const j = (await res.json()) as { response_text?: string; data?: { response_text?: string } };
  return j.data?.response_text ?? j.response_text ?? '';
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function groq(lang: Lang, items: string[], tries = 6): Promise<string> {
  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: process.env.GROQ_MODEL || 'openai/gpt-oss-120b',
      temperature: 0.1,
      messages: [{ role: 'system', content: SYSTEM(lang) }, { role: 'user', content: prompt(lang, items) }],
    }),
    signal: AbortSignal.timeout(120_000),
  });
  if (res.status === 429 && tries > 0) {
    // Free tier tokens-per-minute limit: wait as told, then try again.
    const wait = Number(res.headers.get('retry-after')) || 20;
    await sleep(Math.min(wait, 60) * 1000 + 500);
    return groq(lang, items, tries - 1);
  }
  if (!res.ok) throw new Error(`groq ${res.status}`);
  const j = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
  return j.choices?.[0]?.message?.content ?? '';
}

/** Rejects output in the wrong script (e.g. a Greek word inside Amharic). */
function looksRight(lang: Lang, src: string, t: string): boolean {
  if (/[\u0370-\u03FF\u0400-\u04FF\u4E00-\u9FFF]/.test(t)) return false;
  if (!keepsSafetyTerms(lang, src, t)) return false;
  if ((lang === 'am' || lang === 'ti') && /[A-Za-z]{4}/.test(src.replace(/\{[a-zA-Z]+\}|SafeHer|EWLA|SOS/g, '')) && !/[\u1200-\u137F]/.test(t)) return false;
  return true;
}

const placeholders = (s: string) => (s.match(/\{[a-zA-Z]+\}/g) ?? []).sort().join();

function parse(lang: Lang, out: string, items: string[]): Array<string | null> {
  const got = new Map<number, string>();
  for (const line of out.split('\n')) {
    const m = line.trim().match(/^\**(\d+)\**[.)]\s*(.+)$/);
    if (m) got.set(Number(m[1]), m[2].trim());
  }
  return items.map((src, i) => {
    const t = got.get(i + 1);
    if (!t || placeholders(t) !== placeholders(src) || !looksRight(lang, src, t)) return null;
    return t;
  });
}

async function translateAll(lang: Lang, items: string[]): Promise<Array<string | null>> {
  const result: Array<string | null> = [];
  for (let i = 0; i < items.length; i += BATCH_SIZE[lang]) {
    const batch = items.slice(i, i + BATCH_SIZE[lang]);
    let parsed: Array<string | null> = batch.map(() => null);
    for (let attempt = 0; attempt < 2 && parsed.some((x) => x === null); attempt++) {
      try {
        const out = lang === 'ti' ? await groq(lang, batch) : await addis(lang, batch);
        const next = parse(lang, out, batch);
        parsed = parsed.map((p, k) => p ?? next[k]);
      } catch (e) {
        console.error(`  batch ${i / BATCH_SIZE[lang] + 1}: ${(e as Error).message}`);
      }
    }
    result.push(...parsed);
    process.stdout.write(`  ${lang}: ${Math.min(i + BATCH_SIZE[lang], items.length)}/${items.length}\r`);
  }
  process.stdout.write('\n');
  return result;
}

// --- flatten / rebuild ----------------------------------------------------------------
type Leaf = { path: (string | number)[]; text: string };
function leaves(v: unknown, p: (string | number)[] = [], out: Leaf[] = []): Leaf[] {
  if (typeof v === 'string') out.push({ path: p, text: v });
  else if (Array.isArray(v)) v.forEach((x, i) => leaves(x, [...p, i], out));
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) leaves(x, [...p, k], out);
  return out;
}
function setPath(root: Record<string, unknown>, p: (string | number)[], value: string) {
  let cur: Record<string | number, unknown> = root;
  p.forEach((k, i) => {
    if (i === p.length - 1) cur[k] = value;
    else cur = (cur[k] ??= typeof p[i + 1] === 'number' ? [] : {}) as Record<string | number, unknown>;
  });
}
const needsTranslation = (s: string) => /[A-Za-z]{2}/.test(s) && !/^https?:\/\//.test(s);
/** Links and ids, not words: copied as they are, so lists stay complete (e.g. journey links). */
const CODE_KEYS = new Set(['key', 'href', 'id', 'slug']);
const isCode = (l: Leaf) => CODE_KEYS.has(String(l.path[l.path.length - 1])) || /^\/[a-z0-9/_-]*$/i.test(l.text);

async function main() {
  const langs = process.argv.slice(2).filter((a) => !a.startsWith('--')) as Lang[];
  const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7).split(',');
  if (!existsSync(OUT_DIR)) mkdirSync(OUT_DIR, { recursive: true });
  const en = getDictionary('en');

  for (const lang of langs) {
    const file = path.join(OUT_DIR, `${lang}.json`);
    const previous = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
    const human = HANDWRITTEN[lang] ?? {}; // hand-written strings only, never the drafts
    const enText = new Map(leaves(en).map((l) => [l.path.join('.'), l.text]));
    // Earlier drafts that fail the checks are translated again.
    const prevLeaves = new Map(
      leaves(previous)
        .filter((l) => looksRight(lang, enText.get(l.path.join('.')) ?? '', l.text))
        .map((l) => [l.path.join('.'), l.text]),
    );
    const humanLeaves = new Map(leaves(human).map((l) => [l.path.join('.'), l.text]));

    const out: Record<string, unknown> = {};
    const todo: Leaf[] = [];
    for (const l of leaves(en)) {
      const key = l.path.join('.');
      const handWritten = humanLeaves.get(key);
      if (handWritten) continue; // kept in dictionaries.ts
      const inScope = !only || only.includes(String(l.path[0]));
      if (isCode(l)) {
        setPath(out, l.path, l.text);
        continue;
      }
      if (!needsTranslation(l.text)) continue;
      if (prevLeaves.has(key) && !inScope) setPath(out, l.path, prevLeaves.get(key)!);
      else if (prevLeaves.has(key) && !only) setPath(out, l.path, prevLeaves.get(key)!);
      else todo.push(l);
    }
    console.log(`${lang}: ${todo.length} strings to translate`);
    const done = await translateAll(lang, todo.map((l) => l.text));
    let missing = 0;
    todo.forEach((l, i) => (done[i] ? setPath(out, l.path, done[i]!) : missing++));
    // Keep the file's existing line endings (the repo stores these files with CRLF).
    const eol = existsSync(file) && readFileSync(file, 'utf8').includes('\r\n') ? '\r\n' : '\n';
    writeFileSync(file, (JSON.stringify(out, null, 2) + '\n').replace(/\n/g, eol));
    console.log(`${lang}: wrote ${path.relative(process.cwd(), file)} (${missing} left in English)`);

    // Know your rights topics (legal text: draft, needs the legal partner AND a native speaker).
    const rFile = path.join(OUT_DIR, `rights.${lang}.json`);
    if (!existsSync(rFile) || process.argv.includes('--rights')) {
      const src = [
        ...RIGHTS_TOPICS.flatMap((t) => [t.title, ...t.points]),
        ...LAW_ARTICLES.flatMap((a) => [a.title, a.summary]),
      ];
      const tr = await translateAll(lang, src);
      let k = 0;
      const topics = Object.fromEntries(
        RIGHTS_TOPICS.map((t) => [t.id, { title: tr[k++] ?? t.title, points: t.points.map((p) => tr[k++] ?? p) }]),
      );
      const articles = Object.fromEntries(
        LAW_ARTICLES.map((a) => [a.id, { title: tr[k++] ?? a.title, summary: tr[k++] ?? a.summary }]),
      );
      writeFileSync(rFile, JSON.stringify({ topics, articles }, null, 2) + '\n');
      console.log(`${lang}: wrote ${path.relative(process.cwd(), rFile)}`);
    }
  }
}

void main();
