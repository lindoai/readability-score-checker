# Readability Score Checker

Estimate readability, sentence complexity, and reading time from a public page.

## API

```
GET /api/check?url=https://example.com
```

Returns word count, sentence count, Flesch Reading Ease score, grade level, and reading time.

## Deploy

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/lindoai/readability-score-checker)

## Environment

- `TURNSTILE_SITE_KEY`
- `TURNSTILE_SECRET_KEY`
