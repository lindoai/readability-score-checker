import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { parseHTML } from 'linkedom';
import { readTurnstileTokenFromUrl, verifyTurnstileToken } from '../../_shared/turnstile';
import { renderTextToolPage, turnstileSiteKeyFromEnv } from '../../_shared/tool-page';

type Env = { Bindings: { TURNSTILE_SITE_KEY?: string; TURNSTILE_SECRET_KEY?: string } };

const app = new Hono<Env>();
app.use('/api/*', cors());
app.get('/', (c) =>
  c.html(
    renderTextToolPage({
      title: 'Readability Score Checker',
      description: 'Estimate readability, sentence complexity, and reading time from a public page.',
      endpoint: '/api/check',
      sample: '{ "url": "https://example.com", "fleschReadingEase": 60, "gradeLevel": "8th-9th", "wordCount": 300 }',
      siteKey: turnstileSiteKeyFromEnv(c.env),
      buttonLabel: 'Check',
      toolSlug: 'readability-score-checker',
    })
  )
);
app.get('/health', (c) => c.json({ ok: true }));
app.get('/api/check', async (c) => {
  const captcha = await verifyTurnstileToken(
    c.env,
    readTurnstileTokenFromUrl(c.req.url),
    c.req.header('CF-Connecting-IP')
  );
  if (!captcha.ok) return c.json({ error: captcha.error }, 403);

  const normalized = normalizeUrl(c.req.query('url') ?? '');
  if (!normalized) return c.json({ error: 'A valid http(s) URL is required.' }, 400);

  const html = await fetchHtml(normalized);
  if (!html) return c.json({ error: 'Failed to fetch page.' }, 502);

  const { document } = parseHTML(html);
  const body = document.body ?? document.documentElement;
  body.querySelectorAll('script, style, nav, footer, header, aside, form').forEach((el: any) => el.remove());
  const text = (body.textContent || '').replace(/\s+/g, ' ').trim();
  if (!text) return c.json({ error: 'No readable text found.' }, 400);

  const sentences = splitSentences(text);
  const words = text.split(/\s+/).filter((w: string) => w.length > 0);
  const syllables = words.reduce((sum: number, w: string) => sum + countSyllables(w), 0);
  const wordCount = words.length;
  const sentenceCount = sentences.length || 1;
  const avgSentenceLength = wordCount / sentenceCount;
  const avgSyllablesPerWord = wordCount > 0 ? syllables / wordCount : 0;
  const flesch = 206.835 - 1.015 * avgSentenceLength - 84.6 * avgSyllablesPerWord;
  const fleschReadingEase = Math.max(0, Math.min(100, parseFloat(flesch.toFixed(1))));
  const gradeLevel = fleschToGrade(fleschReadingEase);
  const readingTimeMinutes = Math.ceil(wordCount / 200);

  return c.json({
    url: normalized,
    wordCount,
    sentenceCount,
    avgSentenceLength: parseFloat(avgSentenceLength.toFixed(1)),
    avgSyllablesPerWord: parseFloat(avgSyllablesPerWord.toFixed(2)),
    fleschReadingEase,
    gradeLevel,
    readingTimeMinutes,
  });
});

function splitSentences(text: string): string[] {
  return text.split(/[.!?]+/).map((s) => s.trim()).filter((s) => s.length > 0);
}

function countSyllables(word: string): number {
  const w = word.toLowerCase().replace(/[^a-z]/g, '');
  if (!w) return 0;
  const matches = w.match(/[aeiouy]+/g);
  let count = matches ? matches.length : 0;
  if (w.endsWith('e')) count = Math.max(1, count - 1);
  return Math.max(1, count);
}

function fleschToGrade(score: number): string {
  if (score >= 90) return '5th grade';
  if (score >= 80) return '6th grade';
  if (score >= 70) return '7th grade';
  if (score >= 60) return '8th-9th grade';
  if (score >= 50) return '10th-12th grade';
  if (score >= 30) return 'College';
  return 'College graduate';
}

async function fetchHtml(url: string) {
  const r = await fetch(url, {
    headers: { accept: 'text/html,application/xhtml+xml', 'user-agent': 'Lindo Free Tools/1.0 (+https://lindo.ai/tools)' },
  }).catch(() => null);
  return r?.ok ? r.text() : null;
}

function normalizeUrl(value: string): string | null {
  try {
    return new URL(value.startsWith('http') ? value : `https://${value}`).toString();
  } catch {
    return null;
  }
}

export default app;
