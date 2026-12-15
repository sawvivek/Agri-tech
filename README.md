# K.R.U.S.H.I — Kisaan Real Time Update & Smart Harvesting Intelligence

Farmer-first, multilingual (Marathi, Hindi, English), JavaScript full-stack agricultural decision support and farm-memory platform built for Maharashtra farmers.

- **Primary Competition Theme**: Farmer Empowerment
- **Measurable Outcome**: Green Growth (strictly grounded in measured evidence)
- **Central Display Name Config**: Edit `shared/brand.json` once to rename the application everywhere across frontend, backend, and page titles.

## Tech Stack

- **Frontend (`client/`)**: React 18, Vite 6, JavaScript (no TypeScript, no Zod), Tailwind CSS, `i18next`, `react-router-dom`, `lucide-react`, `chart.js`, `leaflet`
- **Backend (`server/`)**: Node.js 24 LTS, Express, `mysql2/promise` (parameterised SQL only), `bcryptjs`, `express-session` with custom MySQL session store, `multer`, `ml-random-forest` (isolated & gated)
- **Database**: MySQL Community Server 8.0+ (`utf8mb4`, `InnoDB`, numbered migrations `001`–`007`)

## Prerequisites (Windows)

- Windows 10/11 64-bit
- Node.js 24 LTS & npm
- MySQL Community Server 8.0+ running on `127.0.0.1:3306`
- No Docker, Python, or external API key required for offline local demonstration

## Database & Environment Setup (One-Time)

1. **Create database and least-privilege app user (`krushi_app`) using your MySQL root account** (MySQL Shell, Workbench, or `mysql.exe` from `C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe`):
   ```sql
   SOURCE server/db/sql/000_create_app_user_and_db.sql;
   ```
   *(Review and change `'KrushiLocal@2027!'` inside `000_create_app_user_and_db.sql` before running if desired; never commit credentials.)*

2. **Configure `server/.env`**:
   Copy `.env.example` to `server/.env` and fill in `MYSQL_PASSWORD` and a strong `SESSION_SECRET`. Leave optional API keys blank for offline demo mode:
   ```powershell
   Copy-Item .env.example server\.env
   ```

3. **Install dependencies (already installed if cloned/run locally)**:
   ```powershell
   npm --prefix server install
   npm --prefix client install
   ```

4. **Run MySQL migrations and idempotent seed**:
   ```powershell
   npm run migrate
   npm run seed
   ```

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

## Local Demo Credentials (`DEMO_MODE=true`)

No real OTP, SMS, or email is sent. Both email and mobile identifiers work on the corresponding login tab.

| Account | Display Name | Email Login | Mobile Login ID | Password | Initial State |
|---|---|---|---|---|---|
| **Filled Sample** | Ganesh Patil *(fictional)* | `latur.filled@demo.test` | `0000000001` | `Demo-Filled@2027!` | 10-acre Latur/Udgir sample farm across 3 plots (`4.0`, `3.5`, `2.5` ac), sample plans, ledger, harvest lot & season review |
| **Blank Farmer** | Blank Farmer | `farmer.blank@demo.test` | `0000000002` | `Demo-Blank@2027!` | Completely empty (0 plots, 0 plans, 0 transactions) — starts onboarding from zero |

## Resetting Demo Data

Only available when `DEMO_MODE=true` and `NODE_ENV` is not `production`:
```powershell
npm --prefix server run reset:demo -- --confirm --target=all
```
Or reset `--target=filled` / `--target=blank`, or use the in-app **Reset filled demo** button with confirmation.

## Running Tests & Production Build

```powershell
npm test
npm run build
npm run test:db
```
(`npm run test:db` connects to local MySQL once `server/.env` and `000_create_app_user_and_db.sql` are configured; otherwise DB tests skip cleanly with an explicit message.)

## Optional External API Keys (Put Only in `server/.env`)

- **Groq Speech-to-Text**: Set `GROQ_API_KEY` (and `GROQ_STT_MODEL=whisper-large-v3-turbo` or `whisper-large-v3`). Without it, diary voice input honestly falls back to browser speech or manual text + deterministic Marathi/Hindi/English extraction.
- **India Meteorological Department (IMD)**: Register at `https://api.imd.gov.in/public/` (requires static public IP whitelisting, API key, and JWT token). Set `IMD_API_BASE_URL` and `IMD_API_KEY`. Without them, the Weather page clearly displays `Live Weather Unavailable` and tags fixture events `Demo weather data — not live`.
- **AGMARKNET Market Prices**: Set `AGMARKNET_API_URL` and `AGMARKNET_API_KEY`. Without them, market data is explicitly tagged `Demo market fixture — not live AGMARKNET data`.

## Troubleshooting

- **MySQL unreachable (`DB_UNAVAILABLE`)**: Ensure the MySQL 8.0 Windows service is started, `000_create_app_user_and_db.sql` was run, and `server/.env` matches `MYSQL_USER`/`MYSQL_PASSWORD`.
- **Vite build path contains `&` on Windows**: `client/package.json` invokes `node ./node_modules/vite/bin/vite.js` directly to avoid `cmd.exe` splitting paths containing `&`.
- **Verify MySQL connection**: Check `http://localhost:4000/api/health` or run `npm run test:db`.
