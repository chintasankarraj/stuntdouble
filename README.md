# StuntDouble — 2-Way Zero-Trust AI Privacy Airlock

> **Send a stunt double to ChatGPT, Claude, or Gemini — snap your real secrets back locally in one click.**

StuntDouble is a **100% client-side, RAM-only** web application built for developers, analysts, and enterprise teams working on locked-down corporate laptops where browser extensions are blocked.

## Why StuntDouble?
- **Zero Install / Corporate-Laptop Friendly:** Runs in any browser tab with zero Chrome extensions, zero backend servers, and zero `localStorage` persistence.
- **2-Way Reversible Tokenization:** Automatically replaces sensitive entities with context-preserving tokens (`[API_KEY_1]`, `[DB_URI_1]`, `[EMAIL_1]`, `[TABLE_1]`, `[ORG_1]`) and snaps real values back when you paste the AI's reply.
- **Multi-Format Detection Engine:**
  - **Credentials & Secrets:** AWS, OpenAI/Anthropic/Stripe, GitHub, Slack, JWTs, PEM Private Keys, DB URIs, `.env` assignments, plus **base-2 Shannon entropy** scanning.
  - **PII & Financial:** Emails, global phone numbers, **Luhn-validated payment cards**, SSN/PAN tax IDs, IPv4, internal URLs, and monetary amounts.
  - **Code & SQL Aware:** Detects SQL table identifiers (`FROM`, `JOIN`, `INTO`, `UPDATE`) and sensitive JSON fields without breaking syntax.
  - **Highlight-to-Mask:** Select any company, person, or project name in your prompt to mask every occurrence in one click.
- **Instant Panic Wipe (`Esc`):** Clears all inputs, outputs, and volatile RAM mappings immediately.

## Local Development

```bash
npm install
npm run dev
```

## Verification & Benchmark

```bash
npm test
npm run build
npm run lint
```

Includes a labeled 20-case multi-domain benchmark ([benchmark.test.ts](src/engine/__tests__/benchmark.test.ts)) measuring entity Precision, Recall, F1, and 100% bijective round-trip restoration across `.env` files, SQL queries, JSON webhooks, business emails, and benign negative controls.

