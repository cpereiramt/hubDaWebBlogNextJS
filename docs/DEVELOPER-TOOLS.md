# Developer Tools — ADR 006 / MVP

Routes: /en/tools/, /en/tools/json-formatter/, /en/tools/base64-encoder-decoder/, /en/tools/unix-timestamp-converter/. Static Pages Router paths use lib/tools/catalog.cjs; React state handles interaction after hydration. Pure transforms have no API calls, persistence or new dependencies. The catalog drives sitemap and export checks. Three companion guides live in data/tools/tutorials. Their existing public URLs are preserved; they are excluded from editorial listings and RSS, and validated by the guide validator and static route checks rather than editorial scoring.

## Privacy and deployment

Tool routes omit analytics and AdSense scripts from the initial document and app. CustomLink uses a normal document navigation across the tools boundary, preventing scripts previously loaded on blog pages from being retained in the tools document. No usage events are sent in this MVP; page-level analytics and monetization require separate privacy review. Browser extensions and hosting request logs are outside this guarantee. Never put input in URLs, logs, telemetry or storage. No AWS or credential changes.

## Reproduce locally

Use Node 22: npm ci; node --test tests/tools/transform.test.cjs; npm run dev. Open /en/tools/; test examples, invalid input, mode selection, clear/copy, keyboard and mobile layout. Run npm run build-static and node scripts/check-static-routes.js. Check DevTools Network with synthetic input and navigate from a blog page; verify no ad/analytics scripts run on tools. Do not use real secrets in tests.

## Limitations and next phases

JSON parse/stringify is not lossless. Base64 supports UTF-8 text only. Timestamp units are explicit and ISO dates require offsets. Inputs are bounded. Remaining roadmap: JWT decoder, URL encoder/decoder, cron explainer, worker-isolated regex tester, dialect-aware SQL formatter, Docker Compose and GitHub Actions generators, Java version comparator. Add after MVP review. Do not claim demand or security beyond evidence.

## Phase 2: conversion and diagnostics

Adds JWT decoding (never signature verification), URL component/form conversion, and numeric five-field cron explanation. All remain local. Regex, SQL, Compose, Actions and Java comparison remain pending. Cron output describes allowed field values, not next execution times.

## Phase 3: remaining roadmap

Adds worker-isolated JavaScript regex, conservative PostgreSQL/MySQL SELECT formatting, single-service Compose and Node/Maven CI templates, and curated Java release comparison. These are bounded MVPs, not full parsers or deployment services. Regex uses a same-origin static worker with a one-second timeout. No input telemetry or new dependencies. Review CI and browser behavior before release.
