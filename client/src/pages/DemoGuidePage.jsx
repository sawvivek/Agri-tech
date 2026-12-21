import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Compass, RotateCcw, ArrowRight, CheckSquare } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';

const GUIDED_STEPS = [
  {
    step: 1,
    route: '/',
    navLabel: 'Login / Welcome',
    action: 'Switch Marathi / Hindi / English and test Day, Night, Sunlight / High Contrast, Low Light, and in-app contrast slider.',
    expected: 'Palette updates immediately without claiming physical device brightness control.'
  },
  {
    step: 2,
    route: '/',
    navLabel: 'Demo Access',
    action: 'Sign in with Filled Demo (latur.filled@demo.test / Demo-Filled@2027!), then log out and verify Mobile ID (0000000001) also signs into Ganesh Patil.',
    expected: 'No OTP, email, or SMS sent; DEMO MODE badge visible.'
  },
  {
    step: 3,
    route: '/profile',
    navLabel: 'My Farm Profile',
    action: 'Inspect Latur / Udgir / Demo Village profile: 10.0 cultivated acres across Plot A (4.0 ac owned), Plot B (3.5 ac leased), Plot C (2.5 ac family-managed), Soybean/Tur Kharif & Gram Rabi history.',
    expected: 'Water sources (borewell, farm pond) remain Unknown; electricity schedule stays Not yet confirmed.'
  },
  {
    step: 4,
    route: '/planner',
    navLabel: 'Plan My Season',
    action: 'Compare approved Kharif baseline vs ICAR-CRIDA 4:2 Soybean+Tur draft; open Sources & Rules; test custom crop proposal (e.g., Apple or Summer Groundnut).',
    expected: 'Verified ICAR-CRIDA/VNMKV rules clearly separated from illustrative_demo and not_validated.'
  },
  {
    step: 5,
    route: '/weather',
    navLabel: 'Weather & Water',
    action: 'Inspect Live Clock (Asia/Kolkata) & IMD status. Inject a Demo Weather Fixture or log farmer rainfall.',
    expected: 'Shows Live Weather Unavailable unless IMD key/static-IP configured; fixtures explicitly labelled "Demo weather data — not live".'
  },
  {
    step: 6,
    route: '/simulator',
    navLabel: 'Scenario Lab',
    action: 'Run "Delayed Monsoon (25 days)" preset. Inspect Baseline vs Simulated Net, 3 separate probability/confidence measures, and affected plot deadlines.',
    expected: 'Zero page-level vertical/horizontal scrolling; SIMULATION — NOT A LIVE FORECAST badge; unvalidated deadlines show "not validated".'
  },
  {
    step: 7,
    route: '/simulator',
    navLabel: 'Scenario Lab',
    action: 'Select "Reduced Borewell Availability" or "Agricultural Power Supply Shift / Outage".',
    expected: 'Updates affected irrigation guidance and risk band deterministically.'
  },
  {
    step: 8,
    route: '/simulator',
    navLabel: 'Scenario Lab',
    action: 'Adjust Input Cost % (+18%) or Sale Price % (-15%) and click Run Simulation; test Apply as Farmer-Approved Plan Revision.',
    expected: 'Deterministic INR recalculation; confirmation creates an immutable new plan version without altering live weather/history.'
  },
  {
    step: 9,
    route: '/diary',
    navLabel: 'Diary & Ledger',
    action: 'Click "Load Marathi Sample Phrase" (आज Field A मध्ये दोन तास पाणी दिले आणि खतासाठी बाराशे रुपये खर्च झाले.) -> Extract Details -> Confirm.',
    expected: 'Extracts Plot A, 2 hours irrigation, and ₹1,200 fertiliser expense; requires farmer confirmation before saving.'
  },
  {
    step: 10,
    route: '/diary',
    navLabel: 'Diary & Ledger -> Crop Health',
    action: 'Open Crop Health tab to view or log a leaf symptom.',
    expected: 'Logs farmer-observed severity and safe KVK guidance without fabricating disease diagnosis or chemical dosage.'
  },
  {
    step: 11,
    route: '/harvest',
    navLabel: 'Harvest & Review',
    action: 'Inspect LOT-SOY-A1 (26 qtl harvested, 0.5 damaged, 1.5 retained, 15 qtl sold, 9.0 qtl remaining) and Market & Sales (₹65,400 net, ₹50,000 received, ₹15,400 outstanding).',
    expected: 'AGMARKNET fixture clearly labelled NOT LIVE; overselling past 9.0 qtl is blocked.'
  },
  {
    step: 12,
    route: '/harvest',
    navLabel: 'Harvest & Review -> Crop-Loss Help',
    action: 'Open Crop-Loss Help tab and download the preparation checklist summary.',
    expected: 'Shows more_info_needed / possible_match + official pmfby.gov.in link; never claims compensation approval.'
  },
  {
    step: 13,
    route: '/harvest',
    navLabel: 'Harvest & Review -> Season Review',
    action: 'Inspect Planned vs Actual summary, Missing Data flags, and Next-Season Carry-Forward Draft.',
    expected: 'Requires explicit farmer confirmation before confirming next-season repeat crops.'
  },
  {
    step: 14,
    route: '/',
    navLabel: 'Blank Account Verification',
    action: 'Log out and enter Blank Farmer (farmer.blank@demo.test / 0000000002 / Demo-Blank@2027!).',
    expected: 'Starts genuinely empty (0 plots, 0 plans, 0 transactions) and opens step-by-step onboarding.'
  }
];

export function DemoGuidePage() {
  const { t } = useTranslation();
  const { user, meta, resetDemo } = useAuth();
  const [confirmReset, setConfirmReset] = useState(false);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const handleReset = async () => {
    setBusy(true);
    setErrorMsg('');
    try {
      await resetDemo('filled');
      setConfirmReset(false);
      setStatusMsg('Filled demo account reset to exact baseline seed state.');
    } catch (err) {
      setErrorMsg(err.message || 'Demo reset failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <section className="p-5 rounded-2xl bg-card border border-borderLine card-border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <StatusBadge variant="attention" label="14-Step Presenter Walkthrough" />
          </div>
          <h1 className="text-2xl font-extrabold flex items-center gap-2">
            <Compass className="w-6 h-6 text-brand" />
            <span>{t('nav.demoGuide')}</span>
          </h1>
          <p className="text-sm text-inkMuted">
            Verify every K.R.U.S.H.I capability offline on Windows with consistent synthetic seed values.
          </p>
        </div>

        {meta?.demoMode && user?.isDemo && (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-borderLine bg-surface text-xs font-bold"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Reset Filled Demo</span>
            </button>
          </div>
        )}
      </section>

      {errorMsg && (
        <div role="alert" className="p-3 rounded-xl border border-[var(--accent-red)] bg-[var(--badge-red-bg)] text-sm">
          {errorMsg}
        </div>
      )}

      {statusMsg && (
        <div role="status" className="p-3 rounded-xl border border-[var(--accent-green)] bg-[var(--badge-green-bg)] text-sm font-semibold">
          {statusMsg}
        </div>
      )}

      {confirmReset && (
        <div className="p-4 rounded-xl bg-card border border-[var(--accent-amber)] space-y-2 text-sm">
          <p className="font-semibold">Confirm resetting the filled demo account back to clean seed state?</p>
          <div className="flex gap-2">
            <button type="button" disabled={busy} onClick={handleReset} className="px-4 py-1.5 rounded-lg bg-[var(--accent-amber)] text-white font-bold min-h-0 disabled:opacity-50">
              {busy ? 'Resetting...' : 'Confirm Reset'}
            </button>
            <button type="button" disabled={busy} onClick={() => setConfirmReset(false)} className="px-4 py-1.5 rounded-lg border border-borderLine min-h-0">
              Cancel
            </button>
          </div>
        </div>
      )}

      <div className="space-y-3">
        {GUIDED_STEPS.map((item) => (
          <article key={item.step} className="p-4 rounded-2xl bg-card border border-borderLine card-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded-full bg-brand text-white text-xs font-bold">Step {item.step}</span>
                <strong className="text-sm">{item.navLabel}</strong>
              </div>
              <p className="text-sm text-ink">{item.action}</p>
              <p className="text-xs text-inkMuted flex items-start gap-1.5">
                <CheckSquare className="w-3.5 h-3.5 text-brand shrink-0 mt-0.5" />
                <span><strong>Expected:</strong> {item.expected}</span>
              </p>
            </div>
            <Link
              to={item.route}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-borderLine bg-surface text-xs font-bold shrink-0 hover:bg-muted"
            >
              <span>Open</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </article>
        ))}
      </div>
    </div>
  );
}
