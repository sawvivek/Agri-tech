# PROJECT_SPEC.md — Product Architecture & Phase Blueprint

## Overview

**K.R.U.S.H.I** (*Kisaan Real Time Update & Smart Harvesting Intelligence*) is a local-first, full-stack agricultural decision support and farm-memory platform built for farmers in Maharashtra.

- **Primary Competition Theme**: Farmer Empowerment
- **Measurable Outcome**: Green Growth (strictly evidence-grounded; never unmeasured marketing claims)
- **Central Branding Config**: `shared/brand.json`
- **Virtual Ecosystem Module**: **F.I.V.E.S.** (*Farmer's Interactive Virtual Ecosystem Simulation* — supporting line: *A five-star test of agricultural resourcefulness*)

## Architecture

- **Frontend (`client/`)**: React + Vite + JavaScript, Tailwind CSS, `i18next` (`mr`, `hi`, `en`), `react-router-dom`, `lucide-react`, `chart.js` / `react-chartjs-2`, `leaflet` / `react-leaflet`, plus top-down SVG interactive 2D field visualization (`FivesFieldSvg.jsx`).
- **Backend (`server/`)**: Node.js 24 LTS + Express (ESM JavaScript), `mysql2/promise` (parameterised SQL only), `bcryptjs`, `express-session` with custom MySQL session store, `multer`, `helmet`, `cors`.
- **Database**: MySQL Community Server 8.0+ (`utf8mb4`, `InnoDB`, parameterised queries, numbered SQL migrations `001`–`008` in `server/src/db/migrations/`).
- **Shared Config (`shared/`)**: `shared/brand.json` imported by frontend and backend.

## Core Boundaries

1. **Authentication Boundary (`server/src/services/authService.js`)**:
   - Supports email or mobile login tabs resolving through `user_auth_identifiers`.
   - Demo mode authenticates bcrypt-hashed passwords directly without OTP/SMS/email.
   - Isolated `AuthChallengeAdapter` interface allows adding real SMS/Email OTP later without changing farm data or UI flows.
2. **Weather Provider & Location Boundary (`server/src/services/weatherProvider.js`)**:
   - Adapter interface supporting official IMD endpoints when configured (`IMD_API_KEY` + documented endpoint), preserving district/taluka/PIN location coverage, issued time, retrieval time, and validity period. Falls back honestly to labelled fixtures (`Demo weather data — not live`) or unavailable state.
3. **Market Data Provider Boundary (`server/src/services/marketProvider.js`)**:
   - Adapter interface for AGMARKNET OGD API (`https://api.data.gov.in/resource/${AGMARKNET_RESOURCE_ID}` with `AGMARKNET_API_KEY`) filtering by `state`, `district`, and `commodity` alongside farmer preferred mandi (`Udgir APMC` demo preference), with honest offline fixture labelling.
4. **Groq-Only Voice & Assistant Boundary (`server/src/services/voiceService.js`, `server/src/services/assistantService.js`)**:
   - **Groq is the sole AI provider** on backend only (`GROQ_API_KEY`, `GROQ_TEXT_MODEL`/`GROQ_MODEL`, `GROQ_STT_MODEL`, optional `GROQ_TTS_MODEL`). Never exposed to React or `VITE_`.
   - Handles STT (`/openai/v1/audio/transcriptions`), optional TTS (`/openai/v1/audio/speech`), and grounded explanations (`/openai/v1/chat/completions`); falls back cleanly to browser Web Speech / `speechSynthesis` and manual entry when absent.
5. **Deterministic Calculation Core & F.I.V.E.S. (`server/src/services/simulationEngine.js`, `riskEngine.js`)**:
   - Money stored and summed in integer paise (`BIGINT`).
   - Area stored as entered (`area_value`, `area_unit`) plus normalized acres (`normalized_acres`) for arithmetic.
   - Crop feasibility driven strictly by `crop_rules` + `source_registry` (`verified` vs `conditional` vs `illustrative_demo` vs `unavailable`).
   - **F.I.V.E.S.** reuses saved MySQL farm/plot/plan/weather/resource tables while isolating simulation state in `simulation_sessions`, `simulation_versions`, `simulation_events`, `simulation_snapshots`, and `simulation_results`. Mid-run branches apply forward-only without altering prior snapshots, live observations, or baseline plans unless confirmed.
   - Seasonal ML (`mlAdapter.js`) strictly isolates `demo_synthetic` cohorts from real farmer data and gates production training on sample size + chronological holdout validation.

## Visual & Accessibility System

- Warm off-white / light field default palette (`day`), calm dark field palette (`night`), outdoor `sunlight` high-contrast preset, and `low_light` preset after dark.
- In-app brightness/contrast CSS filter & luminance control (`ui_contrast_level`) explicitly scoped to the web app palette (never claiming hardware screen brightness control).
- Responsive layout across `320px`, `360px`, `390px`, `430px`, `768px`, `1024px`, `1366px`, and `1440px` without horizontal overflow.
- Active Scenario Lab (`/simulator`) and F.I.V.E.S. (`/fives`) enforce zero page-level horizontal or vertical scrolling (`h-dvh max-h-dvh overflow-hidden`) with compact mobile step/tab drawers.
