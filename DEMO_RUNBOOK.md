# DEMO_RUNBOOK.md — Presenter & Verification Guide

## 1. Pre-Demo Checklist (Windows PowerShell)

1. Confirm MySQL Server 8.0 is running (`3306`) and `000_create_app_user_and_db.sql` has been applied.
2. Confirm `server/.env` exists with `MYSQL_PASSWORD` and `DEMO_MODE=true`. (Optional Groq, IMD, or AGMARKNET keys live ONLY in `server/.env`; the full demonstration & F.I.V.E.S. run offline with those blank.)
3. Run migrations & clean seed:
   ```powershell
   npm run migrate
   npm run seed
   ```
   *(To restore Ganesh Patil & Blank Farmer cleanly before presenting: `npm --prefix server run reset:demo -- --confirm --target=all`)*
4. Start backend in Terminal 1:
   ```powershell
   npm run dev:server
   ```
5. Start frontend in Terminal 2:
   ```powershell
   npm run dev:client
   ```
6. Verify backend health in PowerShell:
   ```powershell
   Invoke-RestMethod http://localhost:4000/api/health
   ```
   Confirm `"status": "ok"` and `"connected": true`.
7. Open **`http://localhost:5173`**.

## 2. Complete 18-Step Guided Demonstration Sequence

1. **Welcome, Language & Display Modes (`/`)**:
   - Switch between **मराठी**, **हिन्दी**, and **English** using the top header bar.
   - Click **Display & Sunlight** to toggle **Day**, **Night**, **Sunlight / High Contrast**, and **Low Light**, and slide **In-app contrast** (`80%–130%`). Note the ambient farm video pauses cleanly in high-contrast/low-light modes and includes a manual Play/Pause control.
2. **Filled Demo Sign-In via Email & Mobile (`/`)**:
   - Expand **Demo account credentials**.
   - Click **Enter filled sample (Ganesh Patil)** or enter `latur.filled@demo.test` / `Demo-Filled@2027!`.
   - Log out, switch to **Mobile Login**, and sign in with `0000000001` / `Demo-Filled@2027!` to verify both identifiers map to Ganesh Patil with zero OTP/SMS sent.
3. **Multi-Plot Farm Memory (`My Farm Profile` -> `/profile`)**:
   - Confirm region: `Maharashtra • Latur / Udgir — Demo Village` (`Sample Data (Fictional)` badge).
   - Confirm exact cultivated total: **`10 acres`** across **`Plot A` (`4.0 acres`, Owned)**, **`Plot B` (`3.5 acres`, Leased)**, and **`Plot C` (`2.5 acres`, Family-managed)**.
   - Confirm Kharif (`Soybean`, `Tur`) & Rabi (`Gram`) history, water sources (`borewell`, `farm_pond`) explicitly marked **Unknown / Not yet measured**, and electricity schedule marked **Not yet confirmed**.
4. **Source-Governed Crop Planner (`Plan My Season` -> `/planner`)**:
   - Open **Sources & Rules** showing verified `ICAR-CRIDA Latur` & `VNMKV Parbhani` rules vs `illustrative_demo` (`Summer Groundnut`) vs `unavailable` (`Saffron`).
   - Test **Check Your Own Crop Idea** with a custom crop (e.g., `Apple`) -> returns `not validated`.
   - Compare **Kharif 2026-27 Baseline Plan** (Approved v1) vs **Alternative Contingency Draft (Soybean + Tur 4:2 Intercrop)**.
5. **Live Clock & Weather Adapter (`Weather & Water` -> `/weather`)**:
   - Observe real `Asia/Kolkata` time, location coverage note, and **Live Weather Unavailable — No Fabricated Data** (when `IMD_API_KEY` is not configured).
   - Inject a demo weather fixture (`LATUR_DEMO_DELAYED_ONSET`, `8.5 mm`) -> labelled **`NOT LIVE` / `Demo weather data — not live`** and creates an affected-plot impact alert without touching farmer rainfall history.
6. **Scenario Lab — Monsoon / Dry Spell & One-Screen Check (`Scenario Lab` -> `/simulator`)**:
   - Confirm `SIMULATION — NOT A LIVE FORECAST` banner and zero page-level vertical/horizontal scrolling.
   - Run **Delayed Monsoon / Delayed Onset (25 days)** -> inspect Baseline vs Simulated Net, **3 strictly separate measures**, and affected-plot deadlines.
7. **Scenario Lab — Water Shortage / Power Outage (`/simulator`)**:
   - Select **Reduced Borewell Availability** or **Agricultural Power Supply Shift / Outage** -> inspect updated risk drivers and irrigation guidance.
8. **Scenario Lab — Cost/Price Sensitivity & Farmer-Approved Revision (`/simulator`)**:
   - Adjust **Input Cost %** (`+18`) or **Sale Price %** (`-15`), run simulation, test **Apply as Farmer-Approved Plan Revision**, and click **Reset** to verify live/baseline records stay separate.
9. **Diary & Marathi Voice Phrase (`Diary & Ledger` -> `/diary`)**:
   - Click **Load Marathi Sample Phrase** (`आज Field A मध्ये दोन तास पाणी दिले आणि खतासाठी बाराशे रुपये खर्च झाले.`) -> **Extract Details**. (When `GROQ_API_KEY` is set, voice audio uses Groq Whisper STT and assistant explanations use Groq; browser/manual fallback runs honestly when unconfigured.)
   - Confirm extracted **Plot A**, **Irrigation: 2 hours**, and **Fertiliser expense: ₹1,200** -> click **Confirm & Save to Farm Diary**.
10. **Crop Health Safe Guidance (`Diary & Ledger -> Crop Health`)**:
    - Inspect or log an observation -> shows farmer-observed severity and safe KVK Latur guidance without fabricating disease diagnosis or chemical dosage.
11. **Harvest, Storage & Partial Sale (`Harvest & Review` -> `/harvest`)**:
    - Inspect **`LOT-SOY-A1`**: `26 quintal` harvested, `0.5 quintal` damaged, `1.5 quintal` retained, `15 quintal` sold, **`9 quintal` available stock**.
    - Under **Market & Sales**, note `DEMO FIXTURE — NOT LIVE` on APMC fixtures, inspect/update preferred APMC (`Udgir APMC`), and verify partial sale reconciliation (`₹69,000` gross, `₹3,600` deductions, **`₹65,400` net**, `₹50,000` received, **`₹15,400` outstanding**).
12. **Crop-Loss Assistance Checklist (`Harvest & Review -> Crop-Loss Help`)**:
    - Inspect sample case (`more_info_needed`), official `https://pmfby.gov.in/` link, Farmer ID portal-only notice, and **Download Summary**.
13. **Season Review & Next-Season Confirmation (`Harvest & Review -> Season Review`)**:
    - Inspect planned vs actual expenditure, missing-data flags, measured impact summary, and **Next-Season Planning Handoff Draft** (`Awaiting Farmer Confirmation`).
14. **F.I.V.E.S. Setup (`F.I.V.E.S.` -> `/fives`)**:
    - Click **Start F.I.V.E.S.** on Home or **F.I.V.E.S.** in the navbar; walk through the 9-step setup wizard prefilled from Ganesh Patil's farm (Seeded Demonstration, Latur/Udgir confirmation, virtual dates, 4.0/3.5/2.5 ac plots, water/power, weather preset).
15. **F.I.V.E.S. Run & Accelerated 2D Virtual Field (`/fives`)**:
    - Click **RUN SIMULATION** (or **Judge Walkthrough**), inspect the proportional top-down 2D SVG field, crop blocks & stages, weather overlay, **Play**, **+1d**, **+1wk**, speed (`1x`, `3x`, `7x`), and timeline scrubber. Confirm zero page-level scrolling.
16. **F.I.V.E.S. Mid-Run Interactivity & Plot Split (`/fives`)**:
    - Pause around Day 35, switch to **Change Conditions**, and trigger a weather/water event, **Split Plot into Crop Block / Fallow**, or **Change Crop** (unvalidated crop such as Apple is flagged `UNVALIDATED EXPERIMENT`). Click **Apply Forward** -> creates Branch v2 from the current virtual date while keeping earlier snapshots (`Day 0..34`) untouched!
17. **F.I.V.E.S. Baseline vs Branch Comparison & Reset (`/fives`)**:
    - Switch to **Results & Compare** and **Events** log to inspect before/after impacts and provenance badges, then press **Reset** -> restores Baseline v1 without altering real weather logs, diary, or approved plans.
18. **Blank Account & Temporary Test Farm Verification (`/`)**:
    - Log out and click **Start with blank profile (From zero)** (`farmer.blank@demo.test` / `0000000002` / `Demo-Blank@2027!`).
    - Confirm 0 plots/plans/transactions and immediate onboarding launch. Optionally test **F.I.V.E.S. -> Temporary Simulation-Only Farm** and confirm Blank Farmer's real profile remains completely empty.

## 3. Manual Browser Viewport Verification Checklist

Test both `/simulator` and `/fives` (plus all standard pages) in Chrome/Edge DevTools Device Toolbar at:
`320x640`, `360x800`, `390x844`, `430x932`, `768x1024`, `1024x768`, `1366x768`, `1440x900`.
Verify `document.documentElement.scrollWidth <= window.innerWidth` on every page, and `document.documentElement.scrollHeight <= window.innerHeight` on `/simulator` and `/fives`.

## 4. Fallback Recovery

- **If an external API key (`GROQ_API_KEY`, `IMD_API_KEY`, `AGMARKNET_API_KEY`, `AGMARKNET_RESOURCE_ID`) is absent, invalid, or rate-limited**: remove or clear the key in `server/.env` and restart `npm run dev:server`; the app, F.I.V.E.S., voice manual entry, and offline labelled fixtures continue working without crashing or faking live responses.
