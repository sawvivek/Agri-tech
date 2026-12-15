# FEATURE_STATUS.md — Honest Implementation Status

| Feature Area | Status | Notes & Boundaries |
|---|---|---|
| Central brand config (`shared/brand.json`) | **Implemented** | Single JSON file controls `K.R.U.S.H.I` name across UI, API, and title. |
| Auth, MySQL sessions, email + mobile demo login | **Implemented** | bcrypt hashes in MySQL; demo OTP bypass isolated behind `AuthChallengeAdapter`. |
| Real SMS / Email OTP delivery | **Not implemented (Intentional for Round 1)** | Deliberately omitted in offline demo; pluggable adapter boundary in `server/src/services/authService.js`. |
| Multilingual UI (Marathi, Hindi, English) | **Implemented** | Separate locale JSON files (`mr`, `hi`, `en`) via `i18next`. |
| Day, Night, Sunlight High-Contrast, Low Light, Contrast Slider | **Implemented** | Persisted locally and in MySQL; slider scoped strictly to website CSS palette. |
| Progressive onboarding & multi-plot farm memory | **Implemented** | Supports owned, leased, sharecropped, family-managed plots, crop blocks, water/power unknowns, optional GPS & optional Soil Health Card. |
| Verified regional crop rules & comparative planner | **Implemented** | Cites ICAR-CRIDA Latur & Maharashtra agricultural universities; separates `verified`, `conditional`, `illustrative_demo`, and `unavailable` rules; versioned approvals. |
| Live IMD Weather connector | **Partially implemented (Adapter ready; live requires external IMD registration)** | Requires static public IP + IMD portal registration/JWT (`api.imd.gov.in`). Falls back honestly to `Live Weather Unavailable` and labelled fixtures. |
| Water/Power context & weather-to-decision alerts | **Implemented** | Maps changes to affected plots/plans with dedupe-safe notifications and 6-part explanations. |
| Dynamic Risk Engine & 1-Screen Scenario Lab | **Implemented** | 3 separate measures (target achievement, financial loss, data confidence); seeded reproducible Monte Carlo only when assumptions exist; 10 presets; mobile 1-step layout. |
| Isolated Seasonal ML (`ml-random-forest`) | **Intentionally simulated / gated** | Chronological holdout validation; demo model tagged `SYNTHETIC TRAINING DATA`; live farmer ML gated until minimum seasons/samples met. |
| Farm operations diary & integer-paise financial ledger | **Implemented** | Plot/crop-linked events, edit audit trail, voiding without silent delete, receipt uploads. |
| Groq Whisper Voice Transcription | **Partially implemented (Optional key required)** | Calls `whisper-large-v3-turbo` on backend when `GROQ_API_KEY` is set; degrades to browser/manual text + deterministic Marathi/Hindi/English extractor otherwise. |
| Crop-health observation logging | **Implemented** | Logs symptoms & safe KVK next steps only; intentionally refuses unverified automated disease diagnosis or chemical dosages. |
| Harvest lots, storage movements & partial sales | **Implemented** | Reconciles stock against sales/loss and writes sale proceeds directly to `ledger_transactions`. |
| AGMARKNET Market Price feed | **Partially implemented (Adapter ready; demo fixtures offline)** | Live feed requires `AGMARKNET_API_URL` + `AGMARKNET_API_KEY`; offline fixtures clearly marked `NOT LIVE`. |
| Crop-loss documentation & PMFBY checklist | **Implemented** | Document/checklist workflow with official `pmfby.gov.in` link; never asserts eligibility or payout approval. |
| End-of-season review & confirmation-gated next-season draft | **Implemented** | Compares planned vs recorded totals, flags missing data, and requires farmer confirmation before carrying crops forward. |
