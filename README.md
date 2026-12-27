# K.R.U.S.H.I — Kisaan Real Time Update & Smart Harvesting Intelligence

Farmer-first, multilingual (**Marathi**, **Hindi**, **English**), JavaScript full-stack agricultural decision support and farm-memory platform built for farmers in Maharashtra.

- **Primary Competition Theme**: Farmer Empowerment
- **Measurable Outcome**: Green Growth (strictly grounded in measured farm records)
- **Central Display Name Config**: Edit [`shared/brand.json`](shared/brand.json) once to rename the application everywhere across frontend and backend.

---

## Core Design Principles

1. **Person vs. Land Separation**: A farmer account identifies a person; plots identify cultivated land under `owned`, `leased`, `sharecropped`, `family_managed`, or `other` arrangements. Aadhaar, government Farmer ID, land titles, and email are **not required** for ordinary farm workflows.
2. **Data Origin & Provenance**: Every record preserves and displays whether it is `farmer_reported`, `verified` (ICAR-CRIDA / Maharashtra agricultural university rule), `estimated`, `demo_synthetic`, or `simulated`, leaving missing fields honestly as **Unknown** instead of inventing numbers.
3. **Deterministic Calculations Over AI Guesses**: Area conversions, rupee/integer-paise accounting, harvest stock bounds, rule-based crop suitability, and weather-to-plot impact mapping run in deterministic Node.js services. Optional AI (Groq Whisper STT / Groq assistant) assists only with language transcription and grounded explanation — never inventing diagnoses, dosages, prices, or eligibility.
4. **Honest Risk & Probabilities**: Scenario outputs strictly separate **Target Achievement Probability**, **Financial Loss Probability**, and **Model & Data Confidence (Evidence Only)** — falling back to transparent risk bands (`Lower` / `Moderate` / `Elevated` / `Unknown`) when cost/yield distributions are incomplete.
5. **Real Time vs. Simulation Time**: Live system time (`Asia/Kolkata` display, UTC MySQL storage) and real/farmer observations never mix with Scenario Lab simulations (`is_simulated = 1`), and farmer plan changes always require explicit confirmation to create a new immutable plan version.

---

## End-to-End Project Flow (Start to Finish)

```mermaid
flowchart TD
    A["1. Landing & Auth (/) — Marathi / Hindi / English + Display Controls"] --> B{"Choose Entry"}
    B -->|"Blank Account (From Zero)"| C["2. 7-Step Progressive Onboarding (/onboarding)"]
    B -->|"Filled Latur Sample / Sign In"| D["3. Home Dashboard (/) — IST Clock, Farm KPIs, Start F.I.V.E.S."]
    C --> D
    D --> E["4. My Farm Profile (/profile) — Plots, Arrangements, Blocks, PIN, Water, Power"]
    E --> F["5. Plan My Season (/planner) — ICAR-CRIDA / Agri Univ Rules & Immutable Approval"]
    F --> G["6. Weather & Water (/weather) — IMD Coverage Boundary & 6-Question Plot Alerts"]
    G --> H["7. Scenario Lab (/simulator) & F.I.V.E.S. (/fives) — 1-Screen Risk & 2D Virtual Farm Simulation"]
    H --> I["8. Diary & Ledger (/diary) — Groq/Browser Voice Diary, Paise Ledger, Crop Health, Assistant"]
    I --> J["9. Harvest & Review (/harvest) — Lots, Partial Sales, OGD AGMARKNET, Crop Loss, Next-Season Draft"]
    J -.->|"Farmer confirms carry-forward"| F
```

### Step-by-Step User Journey

1. **Welcome, Language & Accessibility (`/`, logged out — [`LoginPage.jsx`](client/src/pages/LoginPage.jsx))**
   - Features an ambient muted looping farm video backdrop ([`farmer-seed-to-harvest-bg.mp4`](client/public/media/farmer-seed-to-harvest-bg.mp4)) with a Play/Pause toggle (`Sunlight` / `Low Light` / `prefers-reduced-motion` automatically pause/hide motion).
   - Header controls in [`AppShell.jsx`](client/src/components/AppShell.jsx) provide single-location instant switching across **मराठी**, **हिन्दी**, and **English**, plus **Day**, **Night**, **Sunlight / High Contrast**, **Low Light**, and an in-app **80%–130% contrast slider** ([`DisplayControls.jsx`](client/src/components/DisplayControls.jsx)).
   - Supports **Email Login**, **Mobile Login**, **New Farmer Registration**, an expandable **Demo account credentials** panel, and two quick demo shortcuts (`Enter filled sample` and `Start with blank profile (From zero)`). No OTP, SMS, or email is sent in Demo Mode.

2. **Progressive 7-Step Onboarding (`/onboarding` — [`OnboardingPage.jsx`](client/src/pages/OnboardingPage.jsx))**
   - Opening the **Blank Farmer** shortcut launches onboarding straight from zero with save-and-resume persistence:
     1. Language selection & app introduction
     2. Optional browser GPS or selectable Maharashtra District / Taluka / Village (`Akola`, `Latur`, etc.)
     3. Total cultivated area (no ownership requirement)
     4. Individual plots (`owned`, `leased`, `sharecropped`, `family_managed`, `other`, soil notes optional)
     5. Water sources (`rain`, `open_well`, `borewell`, `farm_pond`, `canal`, etc.; `unknown` allowed)
     6. Agricultural pump electricity pattern (`unknown` / `intermittent` / shift schedules — never assumed 24×7)
     7. Primary farming objective & optional target net income (₹)

3. **Home Dashboard (`/`, logged in — [`DashboardPage.jsx`](client/src/pages/DashboardPage.jsx))**
   - Shows live `Asia/Kolkata` clock, MySQL health status, live-weather provider boundary (`Live Weather Unavailable — No Fabricated Data` unless IMD is configured), and farmer identity.
   - **Blank profile**: Shows a concise onboarding callout and 3 setup highlights.
   - **Filled / Onboarded profile**: Summarizes cultivated acreage, active plots, saved plans, recorded expenditure, proportional Plot & Arrangement bar, **Top Plan-Related Items**, **Missing or Stale Information**, **Activities Due or Planned**, and confirmation-guarded demo reset buttons.

4. **My Farm Profile (`/profile` — [`FarmProfilePage.jsx`](client/src/pages/FarmProfilePage.jsx))**
   - Full CRUD management for farms, individual plots, plot crop blocks (validating block sum against plot area), seasonal crop assignments, water sources, electricity schedule profiles, missing-data prompts, and an optional OpenStreetMap Leaflet view ([`OptionalFarmMap.jsx`](client/src/components/OptionalFarmMap.jsx)) when coordinates exist.

5. **Source-Verified Crop Planner (`/planner` — [`CropPlannerPage.jsx`](client/src/pages/CropPlannerPage.jsx))**
   - Separates curated source rules (`verified` ICAR-CRIDA Latur contingency plans, VNMKV Parbhani, MPKV Rahuri, PDKV Akola, DBSKKV Dapoli) from `illustrative_demo` or `unavailable` entries.
   - **Independent Proposal Evaluator**: Assesses any farmer-suggested crop (including unsuitable or unvalidated proposals like Apple in Maharashtra) against plot district, season, water, and source rules.
   - **Side-by-Side Comparison & Immutable Approval**: Creates editable draft plans (`Kharif Soybean`, `Soybean + Tur 4:2 Intercrop`, `Rabi Gram`) and records farmer confirmation as an immutable approved `plan_version` with full rupee totals in paise.

6. **Weather, Water/Power Context & Alerts (`/weather` — [`WeatherWaterPage.jsx`](client/src/pages/WeatherWaterPage.jsx))**
   - Built around `weatherProvider.js` and `weatherDecisionService.js` (`server/src/services/`): cleanly shows when live IMD access is unavailable and separates farmer-observed rainfall (`farmer_rainfall`), irrigation/power-outage events, and explicitly labelled demo weather fixtures (`Demo weather data — not live`).
   - Maps weather or resource changes onto saved plots/crops as persisted notifications and 6-question action cards (*What changed? Which plot/crop? Why it matters? What can I do now? By when? How reliable?*), without inventing deadlines.

7. **1-Screen What-If Scenario Lab (`/simulator` — [`ScenarioLabPage.jsx`](client/src/pages/ScenarioLabPage.jsx)) & F.I.V.E.S. (`/fives` — [`FivesPage.jsx`](client/src/pages/FivesPage.jsx))**
   - **Scenario Lab (`/simulator`)**: One-screen non-scrolling layout comparing Baseline vs Scenario assumptions, 3 separate measures, seeded Monte Carlo where cost/yield/price inputs exist, and gated `ml-random-forest` inspector.
   - **F.I.V.E.S. (`/fives`)**: *Farmer's Interactive Virtual Ecosystem Simulation — A five-star test of agricultural resourcefulness*. Features a 9-step prefill setup wizard (`seeded_demo`, `my_farm`, `live_input`, `temporary_test`), proportional 2D SVG virtual field ([`FivesFieldSvg.jsx`](client/src/components/FivesFieldSvg.jsx)), daily accelerated stepping (`Play`, `Pause`, `+1d`, `+1wk`, `1x/3x/7x`, timeline scrubber), forward-only mid-run weather/water/power changes, validated plot splits & crop swaps (`UNVALIDATED EXPERIMENT` tagging when outside verified rules), Baseline vs Branch comparison, `Reset simulation`, and confirmation-gated `Apply to My Farm Plan`.

8. **Daily Operations Diary, Groq Voice/TTS, Ledger, Crop Health & Assistant (`/diary` — [`DiaryLedgerPage.jsx`](client/src/pages/DiaryLedgerPage.jsx))**
   - **Voice & Text Diary**: Uses **Groq as the sole AI provider** (`GROQ_API_KEY`, `GROQ_STT_MODEL`, optional `GROQ_TTS_MODEL`) for optional speech transcription and audio playback, falling back to browser Web Speech / `speechSynthesis` or manual entry, plus deterministic Marathi/Hindi/English & Devanagari numeral parsing (`"आज Field A मध्ये दोन तास पाणी दिले आणि खतासाठी बाराशे रुपये खर्च झाले."` -> Plot A, 2h irrigation, ₹1,200 fertiliser). Always requires **farmer confirmation** before saving.
   - **Financial Ledger**: Integer **paise** accounting, row-reconciled totals, receipt upload (`multer`), audited edits, and soft voiding (`is_voided`).
   - **Crop Health & Scoped Assistant**: Logs farmer-observed symptoms with safe KVK guidance (never inventing disease diagnoses or chemical dosages) and answers farmer questions strictly from authenticated farm records using deterministic lookups + optional `GROQ_TEXT_MODEL` / `GROQ_MODEL`.

9. **Harvest, Market/Sales, Crop-Loss Assistance & End-of-Season Review (`/harvest` — [`HarvestReviewPage.jsx`](client/src/pages/HarvestReviewPage.jsx))**
   - **Harvest Lots & Storage**: Tracks harvested qty, storage movements (`loss`, `out`, `retention`), and live remaining stock bars; rejects partial sales exceeding available stock.
   - **Market Intelligence & Sales**: Uses a `MarketDataProvider` adapter (`AGMARKNET` boundary with honest non-live demo fixture marking), a deterministic **Sell Now vs Store** calculator (refuses comparison when costs are missing), and partial sale reconciliation (`gross`, `deductions`, `net`, `received`, `outstanding` in ledger).
   - **Crop-Loss Assistance**: Generates evidence logs, downloadable preparation checklists, honest eligibility labels (`possible_match`, `more_info_needed`), and official [`pmfby.gov.in`](https://pmfby.gov.in/) links without claiming guaranteed compensation.
   - **Season Review & Next-Season Handoff**: Compares planned vs recorded expenditure, lists missing-data flags, summarizes measured facts (*What Changed?*), and drafts next-season plot suggestions requiring explicit farmer confirmation.

10. **Guided 18-Step Presenter Mode (`/demo-guide` — [`DemoGuidePage.jsx`](client/src/pages/DemoGuidePage.jsx))**
    - Built-in repeatable walkthrough covering all 18 verification steps across Filled Sample, F.I.V.E.S. virtual simulation, and Blank Farmer.

---

## Architecture & Directory Structure

```text
Agri-tech/
├── shared/brand.json                 # Single source of truth for K.R.U.S.H.I branding
├── .env.example                      # Backend environment template (no secrets committed)
├── client/                           # React 18 + Vite 6 + Tailwind + i18next frontend
│   ├── public/media/                 # Locally served Farmer Seed-to-Harvest background video & poster
│   ├── src/
│   │   ├── api/client.js             # Authenticated fetch wrapper (/api + /uploads via Vite proxy)
│   │   ├── components/               # AppShell, AmbientBackgroundVideo, CropVisualChip, DisplayControls, drawers/banners
│   │   ├── context/                  # AuthContext, ThemeContext, NotificationContext
│   │   ├── locales/{mr,hi,en}/       # Complete synchronized Marathi, Hindi, English locale files
│   │   └── pages/                    # Login, Dashboard, Onboarding, FarmProfile, CropPlanner, WeatherWater, ScenarioLab, DiaryLedger, HarvestReview, DemoGuide
│   └── tests/                        # Locale key parity & shared brand config tests
└── server/                           # Node.js + Express + mysql2/promise backend
    ├── db/sql/000_create_app_user_and_db.sql   # Least-privilege krushi_app MySQL user & krushi_db creation
    ├── src/
    │   ├── config/                   # Env validation & brand loader
    │   ├── db/                       # Pool, migrations (001–007), idempotent seeds & demo reset CLI
    │   ├── middleware/               # Session auth guard & multer upload config
    │   ├── routes/                   # REST endpoints (/health, /meta, /auth, /notifications, /farm, /planner, /weather, /simulator, /operations, /harvest)
    │   ├── services/                 # Deterministic crop, paise ledger, risk/MC, voice parser, weather, market, harvest & ML services
    │   └── utils/                    # Validation, audit, errors, safe logging, SQL runner
    └── tests/
        ├── unit/                     # 30 unit, arithmetic, safety & static code-audit tests
        └── db/                       # Real MySQL migration/seed/reset & 14-step HTTP end-to-end smoke tests
```

---

## Tech Stack

- **Frontend (`client/`)**: React 18, Vite 6, JavaScript (no TypeScript, no Zod), Tailwind CSS, `i18next`, `react-router-dom`, `lucide-react`, `chart.js`, `leaflet`
- **Backend (`server/`)**: Node.js 24 LTS, Express, `mysql2/promise` (parameterised `?` SQL queries only), `bcryptjs`, `express-session` with MySQL session store, `multer`, `ml-random-forest` (isolated & gated)
- **Database**: MySQL Community Server 8.0+ (`utf8mb4`, `InnoDB`, numbered migrations `001`–`007`)

---

## Prerequisites (Windows)

- Windows 10/11 64-bit
- Node.js 24 LTS & npm
- MySQL Community Server 8.0+ running on `127.0.0.1:3306`
- No Docker, Python, or external API key required for offline local demonstration

---

## Database & Environment Setup (One-Time)

1. **Create database and least-privilege app user (`krushi_app`) using your MySQL root account** (MySQL Shell, Workbench, or `mysql.exe` from `C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe`):
   ```powershell
   Get-Content server\db\sql\000_create_app_user_and_db.sql -Raw | & "C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe" -u root -p
   ```
   *(Review and change the password inside `server/db/sql/000_create_app_user_and_db.sql` before running if desired; never commit credentials.)*

2. **Configure `server/.env`**:
   Copy `.env.example` to `server/.env` and fill in `MYSQL_PASSWORD` and a strong `SESSION_SECRET`. Leave optional API keys blank for offline demo mode:
   ```powershell
   Copy-Item .env.example server\.env
   ```

3. **Install dependencies**:
   ```powershell
   npm --prefix server install
   npm --prefix client install
   ```

4. **Run MySQL migrations and idempotent seed**:
   ```powershell
   npm run migrate
   npm run seed
   ```

---

## Run Commands (Two Separate PowerShell Terminals)

**Terminal 1 — Backend API (`http://localhost:4000`)**:
```powershell
npm run dev:server
```

**Terminal 2 — Frontend UI (`http://localhost:5173`)**:
```powershell
npm run dev:client
```

Open **`http://localhost:5173`** in Chrome or Microsoft Edge.

---

## Local Demo Credentials (`DEMO_MODE=true`)

No real OTP, SMS, or email is sent. Both email and mobile identifiers work on the corresponding login tab.

| Account | Display Name | Email Login | Mobile Login ID | Password | Initial State |
|---|---|---|---|---|---|
| **Filled Sample** | Ganesh Patil *(fictional)* | `latur.filled@demo.test` | `0000000001` | `Demo-Filled@2027!` | 10-acre Latur/Udgir sample farm across 3 plots (`4.0`, `3.5`, `2.5` ac), sample plans, ledger, harvest lot & season review |
| **Blank Farmer** | Blank Farmer | `farmer.blank@demo.test` | `0000000002` | `Demo-Blank@2027!` | Completely empty (0 plots, 0 plans, 0 transactions) — opens onboarding from zero |

---

## Resetting Demo Data

Only available when `DEMO_MODE=true` and `NODE_ENV` is not `production`:
```powershell
npm --prefix server run reset:demo -- --confirm --target=all
```
Or reset individually with `--target=filled` / `--target=blank`, or use the in-app **Reset filled demo** / **Reset blank demo** buttons with confirmation.

---

## Running Tests & Production Build

```powershell
npm test
npm run build
npm run test:db
```
(`npm run test:db` connects to local MySQL once `server/.env` and `000_create_app_user_and_db.sql` are configured; otherwise DB tests skip cleanly with an explicit message.)

---

## Optional External API Keys (Put Only in `server/.env`)

Groq is the **single backend AI provider**. The complete seeded demonstration and F.I.V.E.S. simulation run locally with all keys blank:

- **Groq (Sole AI Provider)**: Set `GROQ_API_KEY` plus configurable `GROQ_STT_MODEL`, `GROQ_TEXT_MODEL` / `GROQ_MODEL`, and optional `GROQ_TTS_MODEL` in `server/.env`. Never expose keys to React or any `VITE_` variable. When unconfigured or unavailable, manual text entry, browser speech fallback, and deterministic farm calculations stay active.
- **India Meteorological Department (IMD)**: Start at `https://api.imd.gov.in/public/` (requires static public IP whitelisting, registration, and token). Configure `IMD_API_KEY` (and endpoint if needed) in `server/.env`. Without them, the Weather panel displays `Live Weather Unavailable` with location coverage provenance and explicitly labels offline fixtures `Demo weather data — not live`.
- **AGMARKNET / Open Government Data (data.gov.in)**: Configure `AGMARKNET_API_KEY` and `AGMARKNET_RESOURCE_ID` (such as `9ef84268-d588-465a-a308-a864a43d0070` verified from `data.gov.in`). Without them, market data is tagged `Demo market fixture — not live AGMARKNET data`.

---

## Troubleshooting

- **MySQL unreachable (`DB_UNAVAILABLE`)**: Ensure the MySQL 8.0 Windows service is running, `server/db/sql/000_create_app_user_and_db.sql` has been executed, and `server/.env` matches `MYSQL_USER`/`MYSQL_PASSWORD`.
- **Vite command path contains `&` on Windows**: [`client/package.json`](client/package.json) invokes `node ./node_modules/vite/bin/vite.js` directly to avoid Windows `cmd.exe` breaking on workspace paths containing `&`.
- **Verify MySQL & API health**: Visit `http://localhost:4000/api/health` (or `http://localhost:5173/api/health`) or run `npm run test:db`.
