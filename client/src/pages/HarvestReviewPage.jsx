import React, { useEffect, useState } from 'react';
import {
  PackageCheck,
  Store,
  ShieldAlert,
  ClipboardCheck,
  Plus,
  ExternalLink,
  CheckCircle2,
  Download
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { apiRequest } from '../api/client.js';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { CropVisualChip } from '../components/CropVisualChip.jsx';

function formatRs(paise) {
  if (paise === null || paise === undefined) return 'Not enough data';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0
  }).format(Number(paise) / 100);
}

export function HarvestReviewPage() {
  const { t } = useTranslation();
  const [tab, setTab] = useState('lots'); // 'lots' | 'market' | 'loss' | 'review'
  const [data, setData] = useState(null);
  const [plots, setPlots] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  // Harvest lot form
  const [lotPlotId, setLotPlotId] = useState('');
  const [lotCrop, setLotCrop] = useState('Tur (Pigeon Pea)');
  const [lotQty, setLotQty] = useState('');
  const [lotStorage, setLotStorage] = useState('');

  // Sale form
  const [saleLotId, setSaleLotId] = useState('');
  const [saleQty, setSaleQty] = useState('');
  const [salePriceRs, setSalePriceRs] = useState('');
  const [saleDeductionsRs, setSaleDeductionsRs] = useState('0');
  const [saleReceivedRs, setSaleReceivedRs] = useState('');

  // Sell now vs store calculator
  const [cmpPriceNow, setCmpPriceNow] = useState('4500');
  const [cmpFuturePrice, setCmpFuturePrice] = useState('');
  const [cmpStorageMonthly, setCmpStorageMonthly] = useState('');
  const [cmpResult, setCmpResult] = useState(null);
  const [prefMarketInput, setPrefMarketInput] = useState('');

  // Crop loss form
  const [lossPlotId, setLossPlotId] = useState('');
  const [lossCrop, setLossCrop] = useState('Soybean');
  const [lossEvent, setLossEvent] = useState('Unseasonal heavy rain / hail');
  const [lossAcres, setLossAcres] = useState('1.0');
  const [lossDamagePct, setLossDamagePct] = useState('30');
  const [lossEnrolled, setLossEnrolled] = useState(false);
  const [lossPhotoPath, setLossPhotoPath] = useState('');

  // Storage movement quick form
  const [moveLotId, setMoveLotId] = useState(null);
  const [moveType, setMoveType] = useState('loss');
  const [moveQty, setMoveQty] = useState('');
  const [moveNotes, setMoveNotes] = useState('');

  const loadAll = async () => {
    setLoading(true);
    try {
      const [hRes, fRes] = await Promise.all([
        apiRequest('/api/harvest'),
        apiRequest('/api/farm/profile')
      ]);
      setData(hRes);
      setPrefMarketInput(hRes?.preferredMarket || '');
      const pl = fRes?.plots || [];
      setPlots(pl);
      if (pl.length && !lotPlotId) {
        setLotPlotId(String(pl[0].id));
        setLossPlotId(String(pl[0].id));
      }
      if (hRes?.lots?.length && !saleLotId) {
        setSaleLotId(String(hRes.lots[0].id));
      }
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAddLot = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      const updated = await apiRequest('/api/harvest/lots', {
        method: 'POST',
        body: {
          plotId: Number(lotPlotId),
          cropName: lotCrop,
          season: 'Kharif',
          harvestedQty: Number(lotQty),
          unit: 'quintal',
          qtyOrigin: 'farmer_reported',
          storageLocation: lotStorage || null
        }
      });
      setData(updated);
      setLotQty('');
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const handleRecordSale = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      const updated = await apiRequest('/api/harvest/sales', {
        method: 'POST',
        body: {
          harvestLotId: Number(saleLotId),
          quantitySold: Number(saleQty),
          pricePerUnitRupees: Number(salePriceRs),
          deductionsRupees: Number(saleDeductionsRs || 0),
          amountReceivedRupees: saleReceivedRs !== '' ? Number(saleReceivedRs) : 0
        }
      });
      setData(updated);
      setSaleQty('');
      setSalePriceRs('');
      setSaleReceivedRs('');
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const handleCompareSellStore = async () => {
    setErrorMsg('');
    try {
      const selectedLot = (data?.lots || []).find((l) => String(l.id) === String(saleLotId));
      const avail = selectedLot?.inventory?.availableQty || 5;
      const res = await apiRequest('/api/harvest/compare-sell-store', {
        method: 'POST',
        body: {
          availableQty: avail,
          currentOfferedPricePaise: cmpPriceNow ? Math.round(Number(cmpPriceNow) * 100) : null,
          expectedFuturePricePaise: cmpFuturePrice ? Math.round(Number(cmpFuturePrice) * 100) : null,
          storageCostPerMonthPaise: cmpStorageMonthly !== '' ? Math.round(Number(cmpStorageMonthly) * 100) : null,
          months: 2
        }
      });
      setCmpResult(res);
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const handleSavePreferredMarket = async () => {
    setErrorMsg('');
    try {
      const updated = await apiRequest('/api/harvest/preferred-market', {
        method: 'POST',
        body: { preferredMarket: prefMarketInput }
      });
      setData(updated);
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const handleUploadLossPhoto = async (file) => {
    if (!file) return;
    setErrorMsg('');
    try {
      const form = new FormData();
      form.append('file', file);
      const res = await apiRequest('/api/operations/upload', { method: 'POST', body: form, isFormData: true });
      setLossPhotoPath(res.path);
    } catch (err) {
      setErrorMsg(err.message || 'Evidence upload failed.');
    }
  };

  const handleRecordMovement = async (e, harvestLotId) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      const updated = await apiRequest('/api/harvest/storage-movement', {
        method: 'POST',
        body: {
          harvestLotId,
          movementType: moveType,
          quantity: Number(moveQty),
          notes: moveNotes || null
        }
      });
      setData(updated);
      setMoveLotId(null);
      setMoveQty('');
      setMoveNotes('');
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const handleAddLossCase = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      const updated = await apiRequest('/api/harvest/crop-loss', {
        method: 'POST',
        body: {
          plotId: Number(lossPlotId),
          cropName: lossCrop,
          season: 'Kharif',
          eventType: lossEvent,
          affectedAcres: Number(lossAcres),
          estimatedDamagePct: Number(lossDamagePct),
          isEnrolledInPmfby: lossEnrolled,
          attachmentPaths: lossPhotoPath ? [lossPhotoPath] : []
        }
      });
      setData(updated);
      setLossPhotoPath('');
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const handleDownloadLossSummary = (lc) => {
    const text = [
      'K.R.U.S.H.I — Crop Loss Preparation Summary (Farmer-Entered Facts)',
      `Plot: ${lc.plot_name} | Crop: ${lc.crop_name} (${lc.season})`,
      `Event: ${lc.event_type} on ${String(lc.event_date).slice(0, 10)}`,
      `Affected Area: ${lc.affected_acres} acres | Farmer-Estimated Damage: ${lc.estimated_damage_pct ?? 'Unknown'}%`,
      `Status: ${lc.scheme_match_status} (NOT an official eligibility/compensation approval)`,
      `Official Portal: ${lc.official_portal_url}`,
      `Deadline Note: ${lc.deadline_text}`
    ].join('\n');
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `crop-loss-summary-${lc.id}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleGenerateReview = async (confirmNext = false) => {
    setErrorMsg('');
    try {
      const updated = await apiRequest('/api/harvest/season-review', {
        method: 'POST',
        body: { season: 'Kharif', cropYear: '2026-27', confirmNextSeason: confirmNext }
      });
      setData(updated);
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  if (loading) return <div className="p-6 text-center text-inkMuted">{t('app.loading')}</div>;

  const latestReview = data?.reviews?.[0] || null;
  const parsedSnapshot = latestReview
    ? (typeof latestReview.report_snapshot_json === 'string' ? JSON.parse(latestReview.report_snapshot_json) : latestReview.report_snapshot_json)
    : null;
  const parsedImpact = latestReview
    ? (typeof latestReview.impact_summary_json === 'string' ? JSON.parse(latestReview.impact_summary_json) : latestReview.impact_summary_json)
    : null;
  const parsedNextDraft = latestReview
    ? (typeof latestReview.next_season_draft_json === 'string' ? JSON.parse(latestReview.next_season_draft_json) : latestReview.next_season_draft_json)
    : null;

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-extrabold">{t('nav.harvest')}</h1>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {[
          { id: 'lots', label: t('harvest.tabLots'), Icon: PackageCheck },
          { id: 'market', label: t('harvest.tabMarket'), Icon: Store },
          { id: 'loss', label: t('harvest.tabLoss'), Icon: ShieldAlert },
          { id: 'review', label: t('harvest.tabReview'), Icon: ClipboardCheck }
        ].map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border text-xs sm:text-sm font-bold ${
              tab === id ? 'bg-brand text-white border-brand' : 'bg-card border-borderLine text-ink'
            }`}
          >
            <Icon className="w-4 h-4 shrink-0" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {errorMsg && (
        <div role="alert" className="p-3 rounded-xl border border-[var(--accent-red)] bg-[var(--badge-red-bg)] text-sm">
          {errorMsg}
        </div>
      )}

      {tab === 'lots' && (
        <div className="space-y-5">
          {plots.length > 0 && (
            <form onSubmit={handleAddLot} className="p-4 rounded-2xl bg-card border border-borderLine grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-sm">
              <select value={lotPlotId} onChange={(e) => setLotPlotId(e.target.value)} className="px-3 py-2 rounded-xl border border-borderLine bg-surface" required>
                {plots.map((p) => (
                  <option key={p.id} value={p.id}>{p.plot_name}</option>
                ))}
              </select>
              <input type="text" required value={lotCrop} onChange={(e) => setLotCrop(e.target.value)} placeholder="Crop" className="px-3 py-2 rounded-xl border border-borderLine bg-surface" />
              <input type="number" step="0.1" min="0.1" required value={lotQty} onChange={(e) => setLotQty(e.target.value)} placeholder="Harvested (quintal)" className="px-3 py-2 rounded-xl border border-borderLine bg-surface" />
              <input type="text" value={lotStorage} onChange={(e) => setLotStorage(e.target.value)} placeholder="Storage location" className="px-3 py-2 rounded-xl border border-borderLine bg-surface" />
              <button type="submit" className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-brand text-white font-bold">
                <Plus className="w-4 h-4" />
                <span>Add Lot</span>
              </button>
            </form>
          )}

          {!data?.lots?.length ? (
            <p className="text-sm text-inkMuted">No harvest lots recorded yet.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {data.lots.map((lot) => {
                const harvested = Math.max(Number(lot.inventory.harvestedQty || 0), 0);
                const soldPct = harvested > 0 ? Math.min(100, Math.round((Number(lot.inventory.soldQty || 0) / harvested) * 100)) : 0;
                const availPct = harvested > 0 ? Math.min(100 - soldPct, Math.round((Number(lot.inventory.availableQty || 0) / harvested) * 100)) : 0;
                const otherPct = Math.max(0, 100 - soldPct - availPct);
                return (
                <article key={lot.id} className="p-4 rounded-2xl bg-card border border-borderLine border-l-4 border-l-brand card-border card-interactive space-y-2.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <CropVisualChip name={lot.crop_name} size="sm" />
                      <strong className="text-base">— {lot.plot_name}</strong>
                    </div>
                    <StatusBadge variant={lot.data_origin === 'demo_synthetic' ? 'attention' : 'info'} label={`${lot.qty_origin} • ${lot.batch_reference || `LOT-${lot.id}`}`} />
                  </div>
                  <div className="grid grid-cols-3 gap-2 pt-1">
                    <div className="p-2 rounded-lg bg-surface border border-borderLine">
                      <span className="block text-inkMuted">Harvested</span>
                      <strong>{lot.inventory.harvestedQty} {lot.unit}</strong>
                    </div>
                    <div className="p-2 rounded-lg bg-surface border border-borderLine">
                      <span className="block text-inkMuted">Sold</span>
                      <strong>{lot.inventory.soldQty} {lot.unit}</strong>
                    </div>
                    <div className="p-2 rounded-lg bg-surface border border-brand">
                      <span className="block text-inkMuted">Available Stock</span>
                      <strong className="text-brand">{lot.inventory.availableQty} {lot.unit}</strong>
                    </div>
                  </div>
                  {harvested > 0 && (
                    <div className="space-y-1">
                      <div className="h-2 w-full rounded-full bg-surface border border-borderLine/70 overflow-hidden flex">
                        {soldPct > 0 && (
                          <div className="h-full bg-[var(--accent-blue)] transition-all duration-300" style={{ width: `${soldPct}%` }} title={`Sold: ${soldPct}%`} />
                        )}
                        {availPct > 0 && (
                          <div className="h-full bg-brand transition-all duration-300" style={{ width: `${availPct}%` }} title={`Available: ${availPct}%`} />
                        )}
                        {otherPct > 0 && (
                          <div className="h-full bg-[var(--accent-amber)] transition-all duration-300" style={{ width: `${otherPct}%` }} title={`Retained / Loss: ${otherPct}%`} />
                        )}
                      </div>
                      <div className="flex flex-wrap gap-3 text-[11px] text-inkMuted">
                        <span>Sold {soldPct}%</span>
                        <span>Available {availPct}%</span>
                        {otherPct > 0 && <span>Retained/Loss {otherPct}%</span>}
                      </div>
                    </div>
                  )}
                  <p className="text-inkMuted">
                    Damaged: {lot.inventory.damagedQty} {lot.unit} • Retained: {lot.inventory.retainedQty} {lot.unit} • Storage Loss: {lot.inventory.storageLossQty} {lot.unit} • Moisture:{' '}
                    {lot.moisture_pct ? `${lot.moisture_pct}% (${lot.moisture_measured ? 'measured' : 'estimated'})` : 'Unknown'}
                  </p>
                  {lot.storage_location && <p className="text-inkMuted">Storage: {lot.storage_location}</p>}
                  <button
                    type="button"
                    onClick={() => setMoveLotId((prev) => (prev === lot.id ? null : lot.id))}
                    className="px-2.5 py-1 rounded-lg border border-borderLine bg-surface font-semibold min-h-0"
                  >
                    Log Storage Movement / Loss
                  </button>
                  {moveLotId === lot.id && (
                    <form onSubmit={(e) => handleRecordMovement(e, lot.id)} className="p-2.5 rounded-xl bg-surface border border-borderLine space-y-2">
                      <div className="grid grid-cols-2 gap-2">
                        <select value={moveType} onChange={(e) => setMoveType(e.target.value)} className="px-2 py-1.5 rounded border border-borderLine bg-card min-h-0">
                          <option value="loss">Storage Loss</option>
                          <option value="out">Stock Out</option>
                          <option value="retention">Household Retention</option>
                        </select>
                        <input type="number" step="0.01" min="0.01" required placeholder={`Qty (${lot.unit})`} value={moveQty} onChange={(e) => setMoveQty(e.target.value)} className="px-2 py-1.5 rounded border border-borderLine bg-card min-h-0" />
                      </div>
                      <input type="text" placeholder="Notes" value={moveNotes} onChange={(e) => setMoveNotes(e.target.value)} className="w-full px-2 py-1.5 rounded border border-borderLine bg-card min-h-0" />
                      <button type="submit" className="px-3 py-1 rounded bg-brand text-white font-bold min-h-0">Save Movement</button>
                    </form>
                  )}
                </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {tab === 'market' && (
        <div className="space-y-5">
          <section className="p-4 rounded-2xl bg-card border border-borderLine space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-bold text-base">Market Intelligence (AGMARKNET Boundary)</h2>
              <StatusBadge variant={data?.market?.isLive ? 'favourable' : 'simulated'} label={data?.market?.isLive ? 'LIVE AGMARKNET' : 'DEMO FIXTURE — NOT LIVE'} />
            </div>
            <p className="text-xs text-inkMuted">{data?.market?.sourceLabel}</p>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <label htmlFor="pref-mandi" className="font-semibold">Preferred APMC / Market:</label>
              <input
                id="pref-mandi"
                type="text"
                value={prefMarketInput}
                onChange={(e) => setPrefMarketInput(e.target.value)}
                placeholder="e.g., Udgir APMC or Latur APMC"
                className="px-2.5 py-1.5 rounded-lg border border-borderLine bg-surface min-h-0"
              />
              <button
                type="button"
                onClick={handleSavePreferredMarket}
                className="px-3 py-1.5 rounded-lg bg-brand text-white font-bold min-h-0"
              >
                Save Preferred Mandi
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {(data?.market?.records || []).map((rec, idx) => (
                <div key={idx} className={`p-3 rounded-xl bg-surface border text-xs space-y-1 ${rec.isPreferredMarket ? 'border-2 border-brand' : 'border-borderLine'}`}>
                  <div className="flex flex-wrap justify-between gap-1 font-bold text-sm">
                    <span>{rec.commodity} — {rec.marketName}</span>
                    <span>{formatRs(rec.modalPricePaise)}/{rec.unit}</span>
                  </div>
                  <p className="text-inkMuted">
                    {rec.state} / {rec.district} • Min {formatRs(rec.minPricePaise)} – Max {formatRs(rec.maxPricePaise)} • Reporting Date: {rec.priceDate}
                  </p>
                  <p className="text-[11px] text-inkMuted">
                    {rec.variety ? `Variety: ${rec.variety}` : 'Variety: N/A'} • {rec.grade ? `Grade: ${rec.grade}` : 'Grade: N/A'}
                    {rec.arrivalsTonnes !== null && rec.arrivalsTonnes !== undefined ? ` • Arrivals: ${rec.arrivalsTonnes} t` : ''}
                  </p>
                  <p className="text-[11px] text-inkMuted">{rec.sourceLabel}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Sell Now vs Store Comparison */}
          <section className="p-4 rounded-2xl bg-card border border-borderLine space-y-3 text-sm">
            <h3 className="font-bold">Sell Now vs Store &amp; Review Later (Requires Entered Costs)</h3>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <input type="number" placeholder="Current price ₹/qtl" value={cmpPriceNow} onChange={(e) => setCmpPriceNow(e.target.value)} className="px-3 py-2 rounded-xl border border-borderLine bg-surface" />
              <input type="number" placeholder="Assumed future ₹/qtl" value={cmpFuturePrice} onChange={(e) => setCmpFuturePrice(e.target.value)} className="px-3 py-2 rounded-xl border border-borderLine bg-surface" />
              <input type="number" placeholder="Storage ₹/month" value={cmpStorageMonthly} onChange={(e) => setCmpStorageMonthly(e.target.value)} className="px-3 py-2 rounded-xl border border-borderLine bg-surface" />
              <button type="button" onClick={handleCompareSellStore} className="px-4 py-2 rounded-xl bg-brand text-white font-bold">
                Compare
              </button>
            </div>
            {cmpResult && (
              <div className="p-3 rounded-xl bg-surface border border-borderLine text-xs space-y-1">
                {!cmpResult.comparable ? (
                  <p>{cmpResult.reason}</p>
                ) : (
                  <>
                    <p><strong>Sell Now Gross:</strong> {formatRs(cmpResult.sellNowNetPaise)} vs <strong>Store 2 Mo Net:</strong> {formatRs(cmpResult.storeLaterNetPaise)}</p>
                    <p className="text-inkMuted">{cmpResult.caveat}</p>
                  </>
                )}
              </div>
            )}
          </section>

          {/* Partial Sale Form + Sale History */}
          {data?.lots?.length > 0 ? (
            <form onSubmit={handleRecordSale} className="p-4 rounded-2xl bg-card border border-borderLine grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2 text-sm">
              <select value={saleLotId} onChange={(e) => setSaleLotId(e.target.value)} className="px-3 py-2 rounded-xl border border-borderLine bg-surface">
                {data.lots.map((l) => (
                  <option key={l.id} value={l.id}>{l.crop_name} ({l.inventory.availableQty} {l.unit} avail)</option>
                ))}
              </select>
              <input type="number" step="0.1" min="0.1" required placeholder="Qty sold" value={saleQty} onChange={(e) => setSaleQty(e.target.value)} className="px-3 py-2 rounded-xl border border-borderLine bg-surface" />
              <input type="number" min="1" required placeholder="Price ₹/unit" value={salePriceRs} onChange={(e) => setSalePriceRs(e.target.value)} className="px-3 py-2 rounded-xl border border-borderLine bg-surface" />
              <input type="number" min="0" placeholder="Deductions ₹" value={saleDeductionsRs} onChange={(e) => setSaleDeductionsRs(e.target.value)} className="px-3 py-2 rounded-xl border border-borderLine bg-surface" />
              <input type="number" min="0" placeholder="Received ₹" value={saleReceivedRs} onChange={(e) => setSaleReceivedRs(e.target.value)} className="px-3 py-2 rounded-xl border border-borderLine bg-surface" />
              <button type="submit" className="px-4 py-2 rounded-xl bg-brand text-white font-bold">Record Sale</button>
            </form>
          ) : (
            <p className="text-xs text-inkMuted">Record a harvest lot first to log partial or full crop sales.</p>
          )}

          <div className="space-y-2">
            {!data?.sales?.length && (
              <p className="text-xs text-inkMuted">No sale records logged yet.</p>
            )}
            {(data?.sales || []).map((s) => (
              <div key={s.id} className="p-3 rounded-xl bg-card border border-borderLine flex flex-wrap justify-between gap-2 text-xs">
                <div>
                  <strong className="text-sm">{s.crop_name} — {s.quantity_sold} {s.unit}</strong> @ {formatRs(s.price_per_unit_paise)}/{s.unit}
                  <p className="text-inkMuted">{s.market_name || 'Buyer'} • Deductions/Transport/Fees: {formatRs(Number(s.deductions_paise) + Number(s.transport_cost_paise) + Number(s.fees_paise))}</p>
                </div>
                <div className="text-right">
                  <div className="font-bold text-sm">Net: {formatRs(s.net_amount_paise)}</div>
                  <div className="text-inkMuted">Received: {formatRs(s.amount_received_paise)} | Outstanding: {formatRs(s.outstanding_paise)}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'loss' && (
        <div className="space-y-5">
          {plots.length > 0 ? (
            <form onSubmit={handleAddLossCase} className="p-4 rounded-2xl bg-card border border-borderLine space-y-3 text-sm">
              <h2 className="font-bold text-base">Document Crop-Loss Event &amp; Prepare Official Checklist</h2>
              <p className="text-xs text-inkMuted">
                This prepares your evidence &amp; official portal links. It NEVER approves an insurance claim or guarantees compensation.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <select value={lossPlotId} onChange={(e) => setLossPlotId(e.target.value)} className="px-3 py-2 rounded-xl border border-borderLine bg-surface">
                  {plots.map((p) => (
                    <option key={p.id} value={p.id}>{p.plot_name} ({Number(p.normalized_acres)} ac)</option>
                  ))}
                </select>
                <input type="text" required value={lossCrop} onChange={(e) => setLossCrop(e.target.value)} placeholder="Crop" className="px-3 py-2 rounded-xl border border-borderLine bg-surface" />
                <input type="text" required value={lossEvent} onChange={(e) => setLossEvent(e.target.value)} placeholder="Weather/loss event" className="px-3 py-2 rounded-xl border border-borderLine bg-surface" />
                <input type="number" step="0.1" min="0.1" required value={lossAcres} onChange={(e) => setLossAcres(e.target.value)} placeholder="Affected acres" className="px-3 py-2 rounded-xl border border-borderLine bg-surface" />
                <input type="number" min="0" max="100" value={lossDamagePct} onChange={(e) => setLossDamagePct(e.target.value)} placeholder="Farmer-est. damage %" className="px-3 py-2 rounded-xl border border-borderLine bg-surface" />
                <label className="flex items-center gap-2 px-3 py-2 rounded-xl border border-borderLine bg-surface text-xs cursor-pointer">
                  <input type="checkbox" checked={lossEnrolled} onChange={(e) => setLossEnrolled(e.target.checked)} className="min-h-0" />
                  <span>Enrolled in PMFBY?</span>
                </label>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <input type="file" accept="image/*,application/pdf" onChange={(e) => handleUploadLossPhoto(e.target.files?.[0])} className="text-xs" />
                  {lossPhotoPath && <StatusBadge variant="favourable" label="Evidence attached ✓" />}
                </div>
                <button type="submit" className="px-5 py-2 rounded-xl bg-brand text-white font-bold">Prepare Loss Checklist</button>
              </div>
            </form>
          ) : (
            <div className="p-4 rounded-2xl bg-card border border-borderLine text-sm text-inkMuted">
              Add at least one farm plot in Onboarding or My Farm Profile before documenting crop-loss evidence.
            </div>
          )}

          {(data?.lossCases || []).map((lc) => {
            const checklist = typeof lc.checklist_json === 'string' ? JSON.parse(lc.checklist_json) : (lc.checklist_json || []);
            return (
              <article key={lc.id} className="p-4 rounded-2xl bg-card border border-borderLine space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong className="text-sm">{lc.plot_name} — {lc.crop_name} ({lc.event_type})</strong>
                  <StatusBadge variant="attention" label={`Status: ${lc.scheme_match_status}`} />
                </div>
                <p className="text-inkMuted">
                  Affected: {lc.affected_acres} acres • Farmer-estimated damage ({lc.damage_origin}): {lc.estimated_damage_pct ?? 'Unknown'}%
                </p>
                <ul className="list-disc pl-5 text-inkMuted space-y-1">
                  {checklist.map((c, idx) => (
                    <li key={idx}>{c.item}</li>
                  ))}
                </ul>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-borderLine/60">
                  <a href={lc.official_portal_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-brand font-bold underline">
                    <span>Official PMFBY Portal</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                  <button type="button" onClick={() => handleDownloadLossSummary(lc)} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-borderLine bg-surface font-semibold min-h-0">
                    <Download className="w-3.5 h-3.5" />
                    <span>Download Summary</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {tab === 'review' && (
        <div className="space-y-5">
          <div className="p-4 rounded-2xl bg-card border border-borderLine flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-bold text-base">End-of-Season Plan vs Actual &amp; Next-Season Draft</h2>
              <p className="text-xs text-inkMuted">Missing figures remain unknown; next-season crop continuity always requires your explicit confirmation.</p>
            </div>
            <button
              type="button"
              disabled={plots.length === 0}
              onClick={() => handleGenerateReview(false)}
              className="px-4 py-2 rounded-xl bg-brand text-white text-sm font-bold disabled:opacity-50"
            >
              Refresh Season Report
            </button>
          </div>

          {plots.length === 0 && !parsedSnapshot && (
            <div className="p-4 rounded-2xl bg-card border border-borderLine text-sm text-inkMuted">
              Complete onboarding and add at least one plot before generating a season review.
            </div>
          )}

          {parsedSnapshot && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded-xl bg-card border border-borderLine">
                <div className="text-xs text-inkMuted">Planned Est. Cost</div>
                <div className="font-extrabold">{formatRs(parsedSnapshot.plannedCostPaise)}</div>
              </div>
              <div className="p-3 rounded-xl bg-card border border-borderLine">
                <div className="text-xs text-inkMuted">Actual Recorded Expense</div>
                <div className="font-extrabold">{formatRs(parsedSnapshot.actualExpensePaise)}</div>
              </div>
              <div className="p-3 rounded-xl bg-card border border-borderLine">
                <div className="text-xs text-inkMuted">Income Received</div>
                <div className="font-extrabold text-brand">{formatRs(parsedSnapshot.actualIncomeReceivedPaise)}</div>
              </div>
              <div className="p-3 rounded-xl bg-card border border-borderLine">
                <div className="text-xs text-inkMuted">Outstanding Payment</div>
                <div className="font-extrabold">{formatRs(parsedSnapshot.totalOutstandingReceivablePaise)}</div>
              </div>
            </div>
          )}

          {parsedImpact && (
            <section className="p-4 rounded-2xl bg-card border border-borderLine space-y-2 text-xs">
              <h3 className="font-bold text-sm">Measured Impact Summary (&ldquo;What Changed?&rdquo;)</h3>
              <p><strong>Economic:</strong> {parsedImpact.economic?.note}</p>
              <p><strong>Operational:</strong> {parsedImpact.operational?.recordsOrganisedInOnePlace} records organised in one farm memory ({parsedImpact.operational?.timeSavedNote})</p>
              <p><strong>Environmental / Resource:</strong> Damaged crop qty recorded: {parsedImpact.environmentalAndResource?.damagedCropRecordedQty} qtl. {parsedImpact.environmentalAndResource?.waterEfficiencyNote}</p>
              <p className="text-inkMuted">{parsedImpact.socialAndIndirectContext?.note}</p>
            </section>
          )}

          {parsedNextDraft && (
            <section className="p-4 rounded-2xl bg-card border-2 border-brand space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-bold text-sm">Next-Season Planning Handoff Draft</h3>
                <StatusBadge
                  variant={latestReview?.farmer_confirmed_next_season ? 'favourable' : 'attention'}
                  label={latestReview?.farmer_confirmed_next_season ? 'Confirmed by Farmer' : 'Awaiting Farmer Confirmation'}
                />
              </div>
              <p className="text-inkMuted">{parsedNextDraft.previousSeasonComparison}</p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {(parsedNextDraft.suggestedPlots || []).map((sp) => (
                  <div key={sp.plotId} className="p-2.5 rounded-xl bg-surface border border-borderLine">
                    <strong>{sp.plotName}</strong> ({sp.acres} ac • {sp.arrangement})
                    <div className="text-inkMuted">Previous crop: {sp.suggestedCrop || 'None'}</div>
                  </div>
                ))}
              </div>
              {!latestReview?.farmer_confirmed_next_season && (
                <button
                  type="button"
                  onClick={() => handleGenerateReview(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand text-white font-bold"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Confirm Carry-Forward Draft for Next Season</span>
                </button>
              )}
            </section>
          )}
        </div>
      )}
    </div>
  );
}
