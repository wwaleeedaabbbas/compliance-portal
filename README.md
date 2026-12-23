# Document & Compliance Portal demo

Interactive workflow demo for the **Document & Compliance Portals** service by [Pixel AI Solutions](https://pixelaisolutions.com).
It is linked from the Services page next to the overview video.

## What it shows

A client document portal for a fictional firm, **Harbor Compliance Partners**, with two client companies, a reviewer and a compliance admin.
The sample date is fixed at 1 Dec 2026 so the expiry maths is always the same.

- **Checklists per request** with a status for every item: missing, in review, accepted, rejected
- **File checks on upload**: allowed types (pdf, png, jpg, jpeg, docx), 10 MB limit, safe file names. Try a file called `setup.exe`
- **Document recognition** from the file name, with flags for a missing issue date, a missing expiry date, a file older than 90 days, a file about to expire, an expired file, and a type that does not match the checklist item
- **Versions**: a new upload replaces the old one, which is kept in the version history
- **Review**: accept, or reject with a reason the client sees. An expired document cannot be accepted
- **Request status**: Complete, In review, Action needed, Overdue
- **Expiry board** ("Which file expires next?") and one-click reminders to the client
- **Role-based access**: a client sees only their own requests and never the internal notes; a reviewer cannot upload; only the admin handles retention
- **Retention rules** per document type, **legal hold**, and deletion of documents past retention (only a record of the deletion remains)
- **Activity record**: every upload, decision, reminder, blocked attempt and deletion, filterable. Staff also see portal-wide events
- **Brand colour** switcher

Five guided walk-throughs play real actions through the same rules as a click.

## What it is not

Fixed rules on invented data. File checks, document recognition and encryption are simulated: no file is stored, scanned or sent.
There is no server, login, database or real email. Nothing leaves the browser.
A live portal uses the client's checklists, review steps, retention rules, storage and brand.

## Run it

```sh
npm test        # engine tests (Node 20+)
npm start       # http://127.0.0.1:5180  (set PORT to change)
```

No dependencies and no build step. The site is the `public/` folder; `vercel.json` tells Vercel to serve it as plain static files.

## Files

| File | Purpose |
| --- | --- |
| `public/engine.js` | File checks, classification, flags, versions, review, status, expiry board, access, retention, audit log, walk-throughs |
| `public/app.js` | Builds the page with safe DOM calls (typed text is never inserted as HTML) |
| `public/index.html`, `public/styles.css` | The page, in the Pixel AI Solutions style |
| `tests/engine.test.mjs` | Checks file rules, flags, versions, review rules, status, expiry, access isolation, retention and every walk-through |
| `scripts/dev-server.mjs` | Local preview server only |

## AI setup

Providers are tried in this order: Claude on AWS Bedrock, then OpenRouter, then Google Gemini. With none configured, the demo runs on its built-in rules.

Set these in Vercel (Project, Settings, Environment Variables), or in a git-ignored `.env.local` for `node scripts/dev-server.mjs` (run `npm install` first):

- `AWS_BEARER_TOKEN_BEDROCK` (a Bedrock API key), or `BEDROCK_AWS_ACCESS_KEY_ID` and `BEDROCK_AWS_SECRET_ACCESS_KEY` (Vercel reserves the plain `AWS_` names)
- optional: `BEDROCK_REGION` (default `us-east-1`), `BEDROCK_MODEL_ID` (default `global.anthropic.claude-opus-5-6`), `BEDROCK_EFFORT` (default `low`)
- `OPENROUTER_API_KEY` (optional `OPENROUTER_MODEL`)
- `GEMINI_API_KEY` (optional `GEMINI_MODEL`)

In the AWS console, enable access to the model. Claude Opus 5.6 also needs Bedrock data retention turned on (30 days); if you need zero retention, set `BEDROCK_MODEL_ID=global.anthropic.claude-opus-5-5`.

`AI_MOCK=1` runs with canned AI answers for testing. Redeploy after changing variables.

