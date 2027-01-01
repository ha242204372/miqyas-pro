# Miqyas Pro

Production-grade Pakistan + GCC exam paper generator and online timed mock exam platform.

Phase 1 rebuilds the PakTestSolutions workflow and adds GCC curricula (Saudi Qudurat, Saudi Tahsili, Cambridge IGCSE / O & A Levels) plus interactive auto-graded mock exams.

Phase 2 adds SLOs, ALP / pairing / GCC blueprint profiles, book-image-text ingestion, and a review queue. Extraction uses `AI_API_KEY` / `AI_BASE_URL` / `AI_MODEL` when configured, otherwise a local structured parser.

## Stack (portable, no vendor lock-in)

- Next.js 15 App Router, React 19, TypeScript, Tailwind CSS v4, KaTeX
- Standard PostgreSQL + Drizzle ORM (`pg` driver, `DATABASE_URL`)
- Email/password auth with bcrypt hashing and HTTP-only session cookies stored in PostgreSQL

Runs on local Windows PostgreSQL 17 and any GCC datacenter that can host Node.js + PostgreSQL.

## Local setup (VS Code / Cursor)

1. Install PostgreSQL 17 and create a database, or use Docker:

```bash
docker compose up -d db
```

2. Copy environment variables:

```bash
cp .env.example .env
```

Default connection string:

```
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/miqyas_pro
```

3. Install, migrate, and seed (idempotent — safe to run twice):

```bash
npm install
python -m pip install -r requirements.txt
npm run db:setup
npm run dev
```

`requirements.txt` installs PyMuPDF, which the PDF MCQ ingest parser uses for table-layout papers and Nastaleeq text. If PyMuPDF is missing, ingest falls back to pdfjs and shows a warning.

Open [http://localhost:3000](http://localhost:3000) for the public business website. The institute console lives at [http://localhost:3000/dashboard](http://localhost:3000/dashboard).

### Demo admin login

After `npm run db:setup`:

- Email: `admin@miqyas.local`
- Password: `MiqyasPro-Admin-2026`

The `/login` page also offers **1-click demo admin sign-in**. After sign-in, the app opens `/dashboard`. The public landing page at `/` stays available while signed in. Console pages and admin APIs require a signed-in session. After pulling question-bank data fixes, apply them to an existing local database with `npm run db:setup`.

### Adnan Class 9 Biology MCQ bank

The source papers are `Biology/ch1.pdf` through `Biology/ch10.pdf`. `npm run db:setup` loads 998 bilingual MCQs into the existing PTB Class 9 Biology chapters and writes each answer to `question_answers`. Existing questions stay in place. A repeated stem in the same chapter is skipped.

On the Windows PC, from the repo root, with `DATABASE_URL` pointing at the existing local database:

```bat
git pull
npm install
npm run db:setup
```

If that database is the Docker Postgres on port 5433:

```bat
set DATABASE_URL=postgresql://postgres:postgres@localhost:5433/miqyas_pro
npm run db:setup
```

`npm run db:setup` is safe to run again. It does not wipe the question bank.

The same command applies `drizzle/0010_question_types_countries.sql` and `drizzle/0011_free_quota_mock_attempts.sql`. That migration adds `question_types`, `subject_question_types`, and `countries`, moves questions and drafts onto `question_type_id`, and points each curriculum at `country_id`. Existing questions stay in place. Already applied migrations are skipped on later runs.

Seeded mock access codes:

- `GAT-QUANT-1` — Saudi Qudurat Quantitative Mock #1
- `PTB-PHY-9` — PTB Class 9 Physics Dual-Medium Test
- `IGCSE-PHY-1` — IGCSE Physics Core Mock
- `BIO9-CH2` — PTB Class 9 Biology Chapter 2 Biodiversity (42 MCQs, 45 minutes)

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run db:setup` | Apply SQL migrations and idempotent seed |
| `npm run dev` | Start the Next.js dev server |
| `npx tsc --noEmit` | Typecheck |
| `npm run build` | Production build |

## Docker

```bash
docker compose up --build
docker compose exec app npm run db:setup
```

PostgreSQL 17 is the compose database image. The app reads only `DATABASE_URL`.

## Tests

```bash
npm test
```

Route tests that call a running app stay skipped unless `MIQYAS_TEST_ORIGIN` is set, for example `http://localhost:3000`.

The login tab-order test also needs the Playwright browser:

```bash
npx playwright install chromium-headless-shell
```

If that browser is missing, the tab-order test skips with that install command.

Password-login route tests create their own `qa-login-*` users. Before those logins, a test-only helper deletes `login_attempts` rows for `::1` and `127.0.0.1` so a manual lock from local QA cannot fail the suite. Production login code does not clear locks and does not exempt any origin.

## Architecture notes

- Schema lives in `src/db/schema.ts` with matching SQL in `drizzle/0000_init.sql` through `drizzle/0011_free_quota_mock_attempts.sql`. White-label branding is stored only in `branding_settings`. Answer keys and explanations are stored in `question_answers`.
- `/ingest` extracts questions from images or pasted text; `/syllabi` manages ALP and blueprint profiles, official Grades 9–12 presets, and the hosted PECTAA PDF library
- `scripts/db-setup.mjs` creates the database if needed, applies migrations, then seeds
- Papers are saved only when you click **Save Paper**
- PDF remains the primary export. Optional editable Word: `POST /api/builder/export/docx`, `GET /api/papers/[id]/export/docx`, `GET /api/public/ready-papers/docx`
- Full Sets A–D bundle: `POST /api/builder/export/bundle`, `GET /api/papers/[id]/export/bundle`, `GET /api/public/ready-papers/bundle`
- Zero-AI Text-to-Paper paste mode: `/text-to-paper`
- Print/PDF view: `/papers/[id]/print` with A4 `@page` CSS
- Urdu/Arabic math is isolated with `<bdi dir="ltr">` so KaTeX and Latin numerals do not break RTL sentences
