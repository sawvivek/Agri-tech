# FEATURE_STATUS.md — Honest Implementation Status

| Feature Area | Status | Notes & Boundaries |
|---|---|---|
| Central brand config (`shared/brand.json`) | **Implemented** | Single JSON file controls `K.R.U.S.H.I` name across UI, API, and title. |
| Auth, MySQL sessions, email + mobile demo login | **Implemented** | bcrypt hashes in MySQL; demo OTP bypass isolated behind `AuthChallengeAdapter`. |
| Real SMS / Email OTP delivery | **Not implemented (Intentional for Round 1)** | Deliberately omitted in offline demo; pluggable adapter boundary in `server/src/services/authService.js`. |
| Multilingual UI (Marathi, Hindi, English) | **Implemented** | Separate locale JSON files (`mr`, `hi`, `en`) via `i18next` with automated key-parity test. |
| Day, Night, Sunlight High-Contrast, Low Light, Contrast Slider | **Implemented** | Persisted locally and in MySQL; slider scoped strictly to website CSS palette. |
| Progressive onboarding, location confirmation, PIN code & multi-plot farm memory | **Implemented** | Supports `owned`, `leased`, `sharecropped`, `family_managed`, `other`, crop blocks, per-plot optional location/PIN, farm-point confirmation, and unknown water/power preservation. |
| Verified regional crop rules & comparative planner | **Implemented** | Cites ICAR-CRIDA Latur & Maharashtra agricultural universities; separates `verified`, `conditional`, `illustrative_demo`, and `unavailable` rules; versioned approvals. |
| Live IMD Weather connector | **Partially implemented (Adapter ready; live requires external IMD registration)** | Requires static public IP + IMD portal registration/JWT (`api.imd.gov.in`). Shows coverage note & falls back honestly to `Live Weather Unavailable` and labelled fixtures. |
| Water/Power context & weather-to-decision alerts | **Implemented** | Maps changes to affected plots/plans with dedupe-safe notifications and 6-part explanations. |
| Dynamic Risk Engine & 1-Screen Scenario Lab | **Implemented** | 3 separate measures (target achievement, financial loss, data confidence); seeded reproducible Monte Carlo only when assumptions exist; 10 presets; mobile 1-step layout. |
| **F.I.V.E.S.** (*Farmer's Interactive Virtual Ecosystem Simulation*) | **Implemented** | 9-step prefill setup wizard, `seeded_demo`/`my_farm`/`live_input`/`temporary_test` modes, top-down proportional 2D SVG field canvas, Play/Pause/+1d/+7d/1x-3x-7x playback, timeline scrubber, forward-only mid-run branch/plot-split/crop-swap checks (`UNVALIDATED EXPERIMENT` guard), `water balance incomplete` honesty, reset to baseline, and zero-scroll 1-screen viewport. |
| Isolated Seasonal ML (`ml-random-forest`) | **Intentionally simulated / gated** | Chronological holdout validation; demo model tagged `SYNTHETIC TRAINING DATA`; live farmer ML gated until minimum seasons/samples met. |
| Farm operations diary & integer-paise financial ledger | **Implemented** | Plot/crop-linked events, edit audit trail, voiding without silent delete, receipt uploads. |
| Groq Voice STT, Assistant & Browser TTS Fallback | **Implemented (Optional `GROQ_API_KEY` enables cloud Whisper STT & grounded phrasing)** | Groq is the **only** AI provider (`GROQ_STT_MODEL`, `GROQ_TEXT_MODEL`/`GROQ_MODEL`, optional `GROQ_TTS_MODEL`). Degrades cleanly to browser speech APIs + manual text + deterministic farm query logic when key is absent. |
| Crop-health observation logging | **Implemented** | Logs symptoms & safe KVK next steps only; intentionally refuses unverified automated disease diagnosis or chemical dosages. |
| Harvest lots, storage movements & partial sales | **Implemented** | Reconciles stock against sales/loss and writes sale proceeds directly to `ledger_transactions`. |
| AGMARKNET OGD Market Price feed & Preferred Mandi | **Partially implemented (Adapter ready; demo fixtures offline)** | Queries `api.data.gov.in/resource/${AGMARKNET_RESOURCE_ID}` filtered by state/district/commodity when configured; supports saved preferred APMC (`Udgir APMC` demo preference) and marks offline fixtures `NOT LIVE`. |
| Crop-loss documentation & PMFBY checklist | **Implemented** | Document/checklist workflow with official `pmfby.gov.in` link; never asserts eligibility or payout approval. |
| End-of-season review & confirmation-gated next-season draft | **Implemented** | Compares planned vs recorded totals, flags missing data, and requires farmer confirmation before carrying crops forward. |
