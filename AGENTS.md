# AGENTS.md — Workspace Engineering & Product Rules

This file holds durable engineering and product rules for **K.R.U.S.H.I** (*Kisaan Real Time Update & Smart Harvesting Intelligence*). All phases must inspect and obey these rules without rewriting working modules.

## Global Product Rules

1. **Ordinary farmers in Maharashtra first**: The interface must be understandable without agricultural or technical vocabulary. Prefer voice/simple flows, icons with text labels, simple choices, progressive questions and clear explanations.
2. **Multilingual support (Marathi, Hindi, English)**: Support Marathi (`mr`), Hindi (`hi`) and English (`en`) everywhere from the beginning. Language can be changed at any point; conversation language may change within a session. Keep translations in separate locale files (`client/src/locales/{mr,hi,en}/translation.json`), never scattered through components.
3. **Separate person from land**: A farmer account identifies a person; a farm/plot record identifies cultivated land. Never assume the account holder owns every plot. Support `owned`, `leased`, `sharecropped`, `family_managed` and `other` arrangements. Do not require Aadhaar, a government Farmer ID, land title or an email address for ordinary use.
4. **Distinguish data origins and preserve unknowns**: Farmer-entered facts (`farmer_reported`), verified source facts (`verified_source`), inferred/estimated values (`estimated`) and simulated data (`demo_synthetic` / `simulated`) must be stored and displayed distinctly. Unknown values stay unknown; never invent them to fill a form.
5. **Deterministic services over LLM guesses**: AI may interpret, extract, explain and converse. Crop rules, financial arithmetic (in integer paise), area normalization, deadlines and risk calculations must be implemented in testable deterministic services using source-labelled data. Never let an LLM invent crop suitability, pesticide dosage, market prices, scheme eligibility or a guarantee of success.
6. **Data provenance everywhere**: Preserve source, timestamp, freshness, location/coverage, version and whether a record is live, forecast, farmer-reported, estimated or simulated.
7. **Honest probabilities and risk bands**: Never show a fabricated success probability. Separate target-achievement probability, financial-loss probability and model confidence. Only calculate probabilities when defensible distributions and calibration data exist; otherwise show a transparent risk category (`Lower` / `Moderate` / `Elevated` / `Unknown`) and say why a probability is unavailable.
8. **Real time vs simulation time**: Keep real system time (`Asia/Kolkata` display, UTC storage) and real observed/forecast weather separate from scenario time and scenario weather. A what-if simulation must never overwrite live or historical farm records.
9. **Farmer agency**: The farmer approves consequential plan changes. Explain alternatives and trade-offs and let the farmer decide. Evaluate a farmer's own proposal honestly; do not automatically agree.
10. **End-to-end backend persistence**: Every feature must be connected end-to-end to Express and MySQL. No dead buttons, fake save messages, hard-coded UI-only records or success alerts before the server confirms success.
11. **JavaScript-first stack**: Use JavaScript (React + Vite + Tailwind CSS + i18next + Chart.js + Leaflet; Node.js + Express + mysql2), NOT TypeScript. Do not introduce Zod. Avoid dependencies unless needed. Pin dependencies through lockfiles.
12. **Security & privacy**: Keep secrets on the backend. Validate inputs, use parameterised SQL (`?` placeholders), hash passwords with bcrypt, protect sessions in MySQL, and keep `.env` out of Git.
13. **No Docker**: Everything must run locally on Windows using ordinary PowerShell / terminal commands.
14. **Verify every phase**: For every phase, run relevant tests and production builds. Fix errors before reporting completion. Never claim a test passed unless it was actually run.

## Central Display Name Rule

- The display name (`K.R.U.S.H.I` / `Kisaan Real Time Update & Smart Harvesting Intelligence`) MUST be read from `shared/brand.json` across both frontend and backend so renaming in one place updates the entire product.

## Demo Access Rules

- Filled sample account: `latur.filled@demo.test` / `0000000001` / `Demo-Filled@2027!` (Ganesh Patil, fictional)
- Blank account: `farmer.blank@demo.test` / `0000000002` / `Demo-Blank@2027!` (Blank Farmer)
- No OTP, email or SMS in demo mode; keep a clear authentication provider boundary (`server/services/authService.js`) so real OTP adapters can be plugged in later.
