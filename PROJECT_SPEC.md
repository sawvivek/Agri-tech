# PROJECT_SPEC.md — Product Architecture & Phase Blueprint

## Overview

**K.R.U.S.H.I** (*Kisaan Real Time Update & Smart Harvesting Intelligence*) is a local-first, full-stack agricultural decision support and farm-memory platform built for farmers in Maharashtra.

- **Primary Competition Theme**: Farmer Empowerment
- **Measurable Outcome**: Green Growth (strictly evidence-grounded; never unmeasured marketing claims)
- **Central Branding Config**: `shared/brand.json`

## Architecture

- **Frontend (`client/`)**: React + Vite + JavaScript, Tailwind CSS, `i18next` (`mr`, `hi`, `en`), `react-router-dom`, `lucide-react`, `chart.js` / `react-chartjs-2`, `leaflet` / `react-leaflet`.
- **Backend (`server/`)**: Node.js 24 LTS + Express (ESM JavaScript), `mysql2/promise`, `bcryptjs`, `express-session` with custom MySQL session store, `multer`, `helmet`, `cors`.
- **Database**: MySQL Community Server 8.0+ (`utf8mb4`, `InnoDB`, parameterised queries, numbered SQL migrations in `server/db/migrations/`).
- **Shared Config (`shared/`)**: `shared/brand.json` imported by frontend and backend.

## Core Boundaries

1. **Authentication Boundary (`server/services/authService.js`)**:
   - Supports email or mobile login tabs resolving through `user_auth_identifiers`.
   - Demo mode authenticates bcrypt-hashed passwords directly without OTP/SMS/email.
   - Isolated `AuthChallengeAdapter` interface allows adding real SMS/Email OTP later without changing farm data or UI flows.
2. **Weather Provider Boundary (`server/services/weatherProvider.js`)**:
   - Adapter interface supporting official IMD endpoints when configured (`IMD_API_KEY` / documented endpoint), falling back honestly to labelled cached fixture data (`Demo weather data — not live`) or unavailable state.
3. **Market Data Provider Boundary (`server/services/marketProvider.js`)**:
   - Adapter interface for AGMARKNET/official market data when available, with honest fixture labelling when offline.
4. **Speech & AI Assistant Boundary (`server/services/voiceService.js`, `server/services/assistantService.js`)**:
   - Optional Groq `whisper-large-v3-turbo` / `whisper-large-v3` on backend only when `GROQ_API_KEY` is configured; deterministic parsing + confirmation modal before saving; browser Web Speech API or manual text fallback when no key is set.
5. **Deterministic Calculation Core (`server/services/`)**:
   - Money stored and summed in integer paise (`BIGINT`).
   - Area stored as entered (`area_value`, `area_unit`) plus normalized acres (`normalized_acres`) for arithmetic.
   - Crop feasibility driven strictly by `crop_rules` + `source_registry` (`verified` vs `conditional` vs `illustrative_demo` vs `unavailable`).
   - Risk & Monte Carlo (`riskEngine.js`) strictly isolates `scenario_runs` (`is_simulated = 1`) from live plans and historical records.
   - Seasonal ML (`mlAdapter.js`) strictly isolates `demo_synthetic` cohorts from real farmer data and gates production training on sample size + chronological holdout validation.

## Visual & Accessibility System

- Warm off-white / light field default palette (`day`), calm dark field palette (`night`), outdoor `sunlight` high-contrast preset, and `low-light` preset after dark.
- In-app brightness/contrast CSS filter & luminance control (`ui_contrast_level`) explicitly scoped to the web app palette (never claiming hardware screen brightness control).
- Responsive layout across `320px`, `360px`, `390px`, `430px`, `768px`, `1024px`, `1366px`, and `1440px` without horizontal overflow.
- Active Scenario Lab (`Phase 5`) designed for zero page-level horizontal or vertical scrolling across tested viewports.
