# DATA_PROVENANCE.md — Data Origins, Sources & Limitations

Every record in **K.R.U.S.H.I** explicitly tracks its origin and reliability so farmer-entered observations, official agricultural references, synthetic demo fixtures, and simulated outputs are never confused.

## 1. Data Origin Classification

| Classification | Database Tag / Field | Meaning & UI Marker |
|---|---|---|
| **Verified Source Rules** | `rule_status = 'verified'` (`source_registry`) | Regional crop sowing/harvest windows, varieties, and contingency options backed by ICAR-CRIDA Latur or Maharashtra Agricultural Universities (VNMKV Parbhani, MPKV Rahuri, Dr. PDKV Akola). |
| **Farmer-Reported** | `data_origin = 'farmer_reported'` | Facts entered directly by the farmer (plots, cultivation arrangements, rainfall observations, operations, ledger expenses, sale receipts, symptom observations). |
| **Unknown / Unconfirmed** | `unknown` / `unconfirmed` / `not_enough_data` | Missing water volume, unconfirmed agricultural power hours, missing soil details, unmeasured moisture, or unentered costs. Never fabricated. |
| **Synthetic Demo Data** | `data_origin = 'demo_synthetic'` | Fictional 10-acre Latur/Udgir profile (`Ganesh Patil`), sample ₹1,200 fertiliser / 2-hr Field A entry, `LOT-SOY-A1`, and synthetic ML cohort. Marked `Sample Data (Fictional)`. |
| **Demo Weather / Market Fixtures** | `is_live = 0`, `record_kind = 'simulated_fixture'` | Offline weather/APMC price fixtures used only when live IMD/AGMARKNET keys are unconfigured. Explicitly labelled `not live`. |
| **Simulated Scenarios** | `is_simulated = 1` (`scenario_runs`) | What-if Scenario Lab projections (`SIMULATION — NOT A LIVE FORECAST`). Isolated from historical records and baseline plans unless farmer explicitly approves a new plan version. |

## 2. Verified & Referenced Sources

1. **ICAR - Central Research Institute for Dryland Agriculture (CRIDA)**: *District Agriculture Contingency Plan for Latur District, Maharashtra (Zone MH-7)* — supports delayed monsoon options, Soybean+Tur (4:2) intercropping, and moisture-conservation furrows (`https://www.icar-crida.res.in/`).
2. **Vasantrao Naik Marathwada Krishi Vidyapeeth (VNMKV), Parbhani**: *Marathwada Kharif & Rabi Crop Calendar* — supports Latur Soybean, Tur, and Gram sowing/harvest windows and varieties (`https://www.vnmkv.ac.in/`).
3. **Mahatma Phule Krishi Vidyapeeth (MPKV), Rahuri** (`https://mpkv.ac.in/`), **Dr. PDKV, Akola** (`https://www.pdkv.ac.in/`), and **Dr. BSKKV, Dapoli** (`https://www.dbskkv.org/`): Regional Maharashtra agricultural university registry references with zone coverage noted.
4. **India Meteorological Department (IMD) API Portal**: `https://api.imd.gov.in/public/` — official live weather source when registered with static IP & JWT auth.
5. **AGMARKNET**: `https://agmarknet.gov.in/` — official mandi market data reference when configured.
6. **PMFBY Official Portal**: `https://pmfby.gov.in/` — official crop-insurance portal linked in crop-loss preparation checklists.

## 3. Known Limitations

- Agronomic rules reflect district/agro-climatic zone guidance; actual plot performance depends on field drainage, seed quality, pest pressure, and local weather.
- Synthetic demo yields, prices, and cost breakdowns are illustrative only and must never be presented as guaranteed profit, calibrated probability, or official scheme approval.
- Water and energy savings are NOT claimed unless comparable metered baseline values exist.
