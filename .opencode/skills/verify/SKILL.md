---
name: verify
description: Verify the Tokopedia sentimen review dashboard end to end. Use whenever this repo changes: launch the Node server, drive the React dashboard in a browser, check the aggregation APIs against independent recounts, and capture screenshot and JSON evidence. Read features/README.md first, then the matching feature file.
---

# Verify Dashboard Sentimen Review Tokopedia

This skill drives the real stack (MongoDB aggregation API plus React dashboard) the way a user does, and proves the numbers on screen are the numbers the API computed. It was written for the OpenCode and bb stack: browser driving uses `bb browser-automation`, API driving uses `curl`. If bb browser automation is unavailable, the curl recipes in each feature file still prove the data path, but the chart rendering claim must be marked unverified, never silently passed.

Facts this skill is grounded in (recheck them on every run with Doctor):

- Server entry: `src/server.js`, port from `PORT` env or `.env`, default 4020.
- Database: MongoDB database `tokopedia_review`, collections `products` and `reviews`. Production dataset manifest: 5410 products, 1.228.798 reviews, latest review 2025-11-28.
- Frontend build: `npm run build` writes `dist/`, served by the same Node process. Dev mode: `npm run dev:frontend` on 5173 proxies `/api` to 4020.
- Health endpoint: `GET /api/health` returns `{ok, products, reviews, latestReviewDate}`.

## Launch

From the repo root, with MongoDB reachable through `MONGODB_URI` in `.env` (or the default local URI):

1. `npm run build` must succeed first, because production serving needs `dist/`.
2. `npm start` starts the server. Ready means the log line `Dashboard berjalan di http://localhost:4020` printed AND `curl -s http://localhost:4020/api/health` returns `ok:true` with the manifest counts above. A listening process alone is not ready: if counts are 0, the database was never imported or was wiped by a sample import. Recover only with an explicit `npm run import` (about 50 seconds, needs the 663 MB dataset file under `data/`), never silently.
3. Leave the server running for the whole verification run. Record its PID (for example by starting it with a pid file) so Cleanup kills exactly what this run started.

Isolation warning: there is exactly one database name compiled into `src/db.js` (`tokopedia_review`). Two verification instances cannot share it safely, and `npm run import:sample` drops both collections. Never run any importer during verification unless the run owns the database and will re-import the full dataset afterwards.

## Doctor

Run this first whenever anything looks off, and at the start of every verification run:

```bash
curl -s http://localhost:4020/api/health
curl -s http://localhost:4020/api/filters | head -c 300
lsof -i :4020
```

Healthy means: health returns `ok:true` with products 5410 and reviews 1228798 (or the manifest counts from the current dataset, if the dataset was deliberately replaced and re-imported), filters lists categories starting with Perawatan Tubuh, and port 4020 is owned by the Node process this run started. If an old server from a previous session owns the port, stop it by PID and relaunch. Never kill by process name.

## Drive

- Browser: open one headless session with `bb browser-automation open --backend local --headless --machine <host-id> --json`, keep its session ID, navigate with `bb browser-automation run <session> --script ...`, and take a fresh snapshot before using element refs after navigation. Page URL is `http://localhost:4020/`. The three selects are labeled `Kategori`, `Tahun review`, and `Tren per` (accessible names), in that order.
- API: `curl` the endpoints listed in README. Every card, chart, table, and panel number must be reproducible from these responses with the same filter parameters.
- Data truth: `python3 scripts/verifikasi-python.py data/tokopedia_products_with_review.json` recounts the source file independently, and `node scripts/validasi-sentimen.js` rechecks stored sentiment labels and collection invariants. Use both when a change touches importer, sentiment, or pipelines.

Close the browser session when done: `bb browser-automation close <session> --json`.

## Evidence

- Save browser screenshots under `artifacts/verify/<feature>/` and copy them out of the browser session temporary directory before closing the session, since closing deletes its temp files.
- Save API proof as JSON files in the same folder (for example the `npm run export-summary` output copied to `artifacts/verify/<feature>/ringkasan.json`).
- Proof standard: capture the user action and the resulting state, not only the final screen. For a filter change, the artifact set is the API response for that filter plus a screenshot showing the changed card values. Verify side effects where they exist (import counts in MongoDB versus the Python recount output).
- Record the feature ID from `features/` with every artifact. Report unreachable paths with the attempted command and the unmet precondition. Never report a skipped entry point as verified through another path.

## Cleanup

- Kill only the server PID this run started. Do not use `pkill node` or name-based kills.
- Close every browser session this run opened.
- Remove scratch files the run created outside `artifacts/` (pid files, temp exports). Never delete `artifacts/` during cleanup: proof must survive teardown, and a cleanup that eats the proof fails verification.
- Never run importers as cleanup. If verification changed data (it should not), re-import deliberately and say so in the report.

## Helpers

- `npm run export-summary`: writes `ringkasan-agregat.json` with every endpoint answer for the unfiltered view. Copy it into the feature artifact folder as API proof.
- `node scripts/validasi-sentimen.js`: determinism check (900 sampled reviews recomputed, expect 0 mismatch), label-by-rating matrix, and conservation invariants over the full collections.
- `python3 scripts/verifikasi-python.py data/tokopedia_products_with_review.json`: independent recount from the source file. Takes a few minutes on the 663 MB file; run it in the background and compare against `/api/summary`, `/api/by-category`, `/api/bad-reasons`, `/api/top-products`, and `/api/trend` peaks.

## Feature map

Read `.opencode/skills/verify/features/README.md` before driving, then follow the matching feature file. Keep the map honest as the app changes, and use the `maintain-verification-skill` skill for periodic audits.
