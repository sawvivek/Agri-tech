# DECISIONS.md — Key Architectural & Engineering Decisions

1. **Centralized Brand Configuration (`shared/brand.json`)**:
   - Stores `shortName` (`K.R.U.S.H.I`) and `fullName` (`Kisaan Real Time Update & Smart Harvesting Intelligence`) in one JSON file imported by Vite client and Node backend. Updating that single file renames the application everywhere.
2. **Pure JS `bcryptjs` over native `bcrypt`**:
   - Avoids Windows `node-gyp` native build failures on Node 24 while using standard bcrypt hashes (`$2b$`/`$2a$`) in MySQL `users.password_hash`.
3. **Custom MySQL Session Store over third-party store wrappers**:
   - Uses `mysql2/promise` directly against the `sessions` table (`express-session` Store subclass), ensuring parameterised queries, InnoDB persistence, and zero legacy mysql-driver incompatibilities.
4. **Integer Paise Money Representation**:
   - All monetary values in MySQL (`BIGINT`) and calculations are integer paise (`1 INR = 100 paise`) to prevent IEEE-754 floating-point drift during ledger reconciliation, deductions, and projections.
5. **Single Source of Truth Relational Schema**:
   - Numbered SQL migrations (`001` through `007`) incrementally add domain tables referencing `users`, `farms`, `plots`, `farm_plans`, `plan_versions`, and `ledger_transactions` without duplicate tables.
6. **Honest External Service Adapters**:
   - IMD weather, AGMARKNET market prices, Groq Whisper STT, and optional OpenAI text helpers sit behind strict backend-only adapters. Absent API keys or failed upstream calls never produce fake "live" labels.
7. **Deterministic Core + Strictly Gated ML**:
   - Agronomic eligibility and financial arithmetic are deterministic. ML (`ml-random-forest` or isolated JS fallback) is strictly tagged (`demo_synthetic` vs `live_farmer`) and gated by chronological split checks.
8. **MySQL Non-Root Application User**:
   - `server/db/sql/000_create_app_user_and_db.sql` provisions `krushi_db` and least-privilege user `krushi_app` so the application never connects as MySQL `root`.
