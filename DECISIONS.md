# DECISIONS.md — Key Architectural & Engineering Decisions

1. **Centralized Brand Configuration (`shared/brand.json`)**:
   - Stores `shortName` (`K.R.U.S.H.I`) and `fullName` in one JSON file imported by Vite client and Node backend. Updating that single file renames the application everywhere.
2. **Pure JS `bcryptjs` over native `bcrypt`**:
   - Avoids Windows `node-gyp` native build failures on Node 24 while using standard bcrypt hashes (`$2b$`/`$2a$`) in MySQL `users.password_hash`.
3. **Custom MySQL Session Store over third-party store wrappers**:
   - Uses `mysql2/promise` directly against the `sessions` table (`express-session` Store subclass), ensuring parameterised queries, InnoDB persistence, and zero legacy mysql-driver incompatibilities.
4. **Integer Paise Money Representation**:
   - All monetary values in MySQL (`BIGINT`) and calculations are integer paise (`1 INR = 100 paise`) to prevent IEEE-754 floating-point drift during ledger reconciliation, deductions, and projections.
5. **Single Source of Truth Relational Schema + Isolated F.I.V.E.S. Tables**:
   - Numbered SQL migrations (`001` through `008`) add domain tables referencing `users`, `farms`, `plots`, `farm_plans`, `plan_versions`, and `ledger_transactions`, plus user-scoped `simulation_sessions` / `versions` / `events` / `snapshots` / `results` so F.I.V.E.S. reads real farm memory without corrupting live history.
6. **Groq-Only AI Provider Boundary**:
   - Consolidates optional AI text (`llama-3.3-70b-versatile` via `/openai/v1/chat/completions`) and STT (`whisper-large-v3-turbo` via `/openai/v1/audio/transcriptions`) under `GROQ_API_KEY` + `GROQ_TEXT_MODEL` / `GROQ_MODEL` / `GROQ_STT_MODEL` (with browser `speechSynthesis` fallback for multilingual TTS) so no second AI provider or key is introduced. All deterministic agronomy, simulation ticks, water balance checks, inventory, and money math execute purely in Node.js without AI tokens.
7. **Honest External Service Adapters (IMD & AGMARKNET OGD)**:
   - IMD weather (`IMD_API_KEY`) preserves location coverage/validity windows and labels missing credentials honestly; AGMARKNET supports official `api.data.gov.in/resource/${AGMARKNET_RESOURCE_ID}` filtering by state/district/commodity and preferred mandi (`Udgir APMC` demo preference) with clear offline fixture labels.
8. **Deterministic Core + Strictly Gated ML**:
   - Agronomic eligibility and financial arithmetic are deterministic. ML (`ml-random-forest` or isolated JS fallback) is strictly tagged (`demo_synthetic` vs `live_farmer`) and gated by chronological split checks.
9. **MySQL Non-Root Application User**:
   - `server/db/sql/000_create_app_user_and_db.sql` provisions `krushi_db` and least-privilege user `krushi_app` so the application never connects as MySQL `root`.
