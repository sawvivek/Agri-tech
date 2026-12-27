import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  MapPin,
  Droplets,
  Zap,
  Sprout,
  Plus,
  Trash2,
  AlertTriangle,
  Edit3,
  Layers
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { apiRequest } from '../api/client.js';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { OptionalFarmMap } from '../components/OptionalFarmMap.jsx';
import { CropVisualChip } from '../components/CropVisualChip.jsx';
import { LocationSelectorFields } from '../components/LocationSelectorFields.jsx';

function arrangementBorderClass(arrangement) {
  switch (arrangement) {
    case 'owned':
      return 'border-l-[var(--accent-green)]';
    case 'leased':
      return 'border-l-[var(--accent-amber)]';
    case 'sharecropped':
      return 'border-l-[var(--accent-blue)]';
    case 'family_managed':
      return 'border-l-brand';
    default:
      return 'border-l-borderLine';
  }
}

export function FarmProfilePage() {
  const { t } = useTranslation();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [showAddPlot, setShowAddPlot] = useState(false);
  const [editingPlotId, setEditingPlotId] = useState(null);
  const [confirmArchiveId, setConfirmArchiveId] = useState(null);
  const [cropFormPlotId, setCropFormPlotId] = useState(null);
  const [blockFormPlotId, setBlockFormPlotId] = useState(null);
  const [showLocEditor, setShowLocEditor] = useState(false);
  const [locForm, setLocForm] = useState({ state: 'Maharashtra', district: '', taluka: '', village: '', pinCode: '', latitude: null, longitude: null, locationConfirmed: false });

  // Plot form
  const [plotName, setPlotName] = useState('');
  const [areaValue, setAreaValue] = useState('');
  const [areaUnit, setAreaUnit] = useState('acre');
  const [arrangement, setArrangement] = useState('owned');
  const [soilType, setSoilType] = useState('');

  // Crop assignment form
  const [season, setSeason] = useState('Kharif');
  const [cropName, setCropName] = useState('');
  const [cropAcres, setCropAcres] = useState('');
  const [croppingPattern, setCroppingPattern] = useState('sole');

  // Block form
  const [blockName, setBlockName] = useState('');
  const [blockArea, setBlockArea] = useState('');
  const [pendingOverAlloc, setPendingOverAlloc] = useState(null); // { type: 'block'|'crop', plotId }

  // Inline water/power add
  const [showAddWater, setShowAddWater] = useState(false);
  const [waterType, setWaterType] = useState('borewell');
  const [waterLabel, setWaterLabel] = useState('');
  const [waterAvail, setWaterAvail] = useState('unknown');
  const [showPowerForm, setShowPowerForm] = useState(false);
  const [powerPattern, setPowerPattern] = useState('intermittent');
  const [powerHours, setPowerHours] = useState('');
  const [powerNotes, setPowerNotes] = useState('');

  const loadProfile = async () => {
    setLoading(true);
    try {
      const res = await apiRequest('/api/farm/profile');
      setData(res);
      const p = res?.profile || {};
      const f = res?.farms?.[0] || {};
      setLocForm({
        state: p.state || f.state || 'Maharashtra',
        district: p.district || f.district || '',
        taluka: p.taluka || f.taluka || '',
        village: p.village || f.village || '',
        pinCode: p.pinCode || f.pin_code || '',
        latitude: f.latitude ?? null,
        longitude: f.longitude ?? null,
        locationConfirmed: Boolean(f.location_confirmed)
      });
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSaveFarmLocation = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      await apiRequest('/api/weather/location', {
        method: 'PUT',
        body: locForm
      });
      setShowLocEditor(false);
      await loadProfile();
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  useEffect(() => {
    loadProfile();
  }, []);

  const handleSavePlot = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      const payload = {
        plotName,
        areaValue: Number(areaValue),
        areaUnit,
        cultivationArrangement: arrangement,
        soilType: soilType || null
      };
      const updated = editingPlotId
        ? await apiRequest(`/api/farm/plots/${editingPlotId}`, { method: 'PUT', body: payload })
        : await apiRequest('/api/farm/plots', { method: 'POST', body: payload });
      setData(updated);
      setShowAddPlot(false);
      setEditingPlotId(null);
      setPlotName('');
      setAreaValue('');
      setSoilType('');
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const handleArchivePlot = async (plotId) => {
    try {
      const updated = await apiRequest(`/api/farm/plots/${plotId}`, {
        method: 'DELETE',
        body: { confirm: true }
      });
      setData(updated);
      setConfirmArchiveId(null);
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const handleAddCrop = async (e, plotId, confirmOver = false) => {
    if (e) e.preventDefault();
    setErrorMsg('');
    try {
      const updated = await apiRequest('/api/farm/crop-assignments', {
        method: 'POST',
        body: {
          plotId,
          season,
          cropYear: '2026-27',
          cropName,
          croppingPattern,
          allocatedAreaValue: Number(cropAcres),
          allocatedAreaUnit: 'acre',
          status: 'planned',
          allowOverAllocationConfirm: confirmOver
        }
      });
      setData(updated);
      setCropFormPlotId(null);
      setPendingOverAlloc(null);
      setCropName('');
      setCropAcres('');
    } catch (err) {
      if (err.code === 'CROP_EXCEEDS_PLOT') {
        setPendingOverAlloc({ type: 'crop', plotId, message: err.message });
      } else {
        setErrorMsg(err.message);
      }
    }
  };

  const handleDeleteCropAssignment = async (assignmentId) => {
    setErrorMsg('');
    try {
      const updated = await apiRequest(`/api/farm/crop-assignments/${assignmentId}`, { method: 'DELETE' });
      setData(updated);
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const handleAddBlock = async (e, plotId, confirmOver = false) => {
    if (e) e.preventDefault();
    setErrorMsg('');
    try {
      const updated = await apiRequest(`/api/farm/plots/${plotId}/blocks`, {
        method: 'POST',
        body: {
          blockName,
          areaValue: Number(blockArea),
          areaUnit: 'acre',
          allowOverAllocationConfirm: confirmOver
        }
      });
      setData(updated);
      setBlockFormPlotId(null);
      setPendingOverAlloc(null);
      setBlockName('');
      setBlockArea('');
    } catch (err) {
      if (err.code === 'BLOCK_EXCEEDS_PLOT') {
        setPendingOverAlloc({ type: 'block', plotId, message: err.message });
      } else {
        setErrorMsg(err.message);
      }
    }
  };

  const handleAddWater = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      const updated = await apiRequest('/api/farm/water-sources', {
        method: 'POST',
        body: { sourceType: waterType, label: waterLabel, availabilityStatus: waterAvail, quantityStatus: 'unknown' }
      });
      setData(updated);
      setShowAddWater(false);
      setWaterLabel('');
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const handleSavePower = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      const updated = await apiRequest('/api/farm/electricity-profiles', {
        method: 'POST',
        body: {
          supplyPattern: powerPattern,
          usualHoursPerDay: powerHours ? Number(powerHours) : null,
          scheduleNotes: powerNotes || null,
          verificationStatus: powerPattern === 'unknown' ? 'unconfirmed' : 'farmer_reported'
        }
      });
      setData(updated);
      setShowPowerForm(false);
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  if (loading) {
    return <div className="p-6 text-center text-inkMuted">{t('app.loading')}</div>;
  }

  const profile = data?.profile || {};
  const plots = data?.plots || [];
  const totals = data?.totals || { plotCount: 0, totalCultivatedAcres: 0, arrangementBreakdown: {} };

  return (
    <div className="space-y-6">
      <section className="p-5 rounded-2xl hero-surface border border-borderLine card-border space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1">
              {profile.dataOrigin === 'demo_synthetic' && (
                <StatusBadge variant="attention" label={t('dashboard.demoSampleMarker')} />
              )}
              <StatusBadge variant="info" label={`${profile.state || 'Maharashtra'} • ${profile.district || 'Unassigned'} ${profile.taluka ? `/ ${profile.taluka}` : ''}`} />
            </div>
            <h1 className="text-2xl font-extrabold">{t('farm.title')}</h1>
            <p className="text-sm text-inkMuted">
              {profile.displayName} {profile.village ? `— ${profile.village}` : ''}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setShowLocEditor((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-borderLine bg-surface text-sm font-semibold hover:bg-muted"
            >
              <MapPin className="w-4 h-4 text-brand" />
              <span>{showLocEditor ? 'Hide Location Editor' : 'Change Location'}</span>
            </button>
            <Link
              to="/onboarding"
              className="px-4 py-2 rounded-xl border border-borderLine bg-surface text-sm font-semibold hover:bg-muted"
            >
              {t('nav.onboarding')}
            </Link>
            <button
              type="button"
              onClick={() => {
                setEditingPlotId(null);
                setPlotName('');
                setAreaValue('');
                setArrangement('owned');
                setShowAddPlot((prev) => !prev);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand text-white text-sm font-bold"
            >
              <Plus className="w-4 h-4" />
              <span>{t('farm.addPlot')}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
          <div className="p-3 rounded-xl bg-surface border border-borderLine">
            <div className="text-xs text-inkMuted">{t('farm.cultivatedTotal')}</div>
            <div className="text-xl font-extrabold text-brand">
              {totals.totalCultivatedAcres} {t('farm.acresUnit')}
            </div>
          </div>
          {['owned', 'leased', 'family_managed'].map((arr) => (
            <div key={arr} className="p-3 rounded-xl bg-surface border border-borderLine">
              <div className="text-xs text-inkMuted">{t(`farm.arrangements.${arr}`)}</div>
              <div className="text-lg font-bold">
                {totals.arrangementBreakdown?.[arr] || 0} {t('farm.acresUnit')}
              </div>
            </div>
          ))}
        </div>

        {profile.primaryObjective && (
          <p className="text-sm text-inkMuted">
            <strong>Goal:</strong> {t(`farm.objectives.${profile.primaryObjective}`)}
          </p>
        )}

        {data?.farms?.[0]?.latitude !== null && data?.farms?.[0]?.latitude !== undefined && (
          <div className="pt-2 space-y-1">
            <p className="text-xs text-inkMuted font-semibold">Optional GPS Farm Map (OpenStreetMap — loads only when coordinates are saved)</p>
            <OptionalFarmMap
              latitude={data.farms[0].latitude}
              longitude={data.farms[0].longitude}
              label={data.farms[0].name}
            />
          </div>
        )}
      </section>

        {errorMsg && (
        <div role="alert" className="p-3 rounded-xl border border-[var(--accent-red)] bg-[var(--badge-red-bg)] text-sm">
          {errorMsg}
        </div>
      )}

      {showLocEditor && (
        <form onSubmit={handleSaveFarmLocation} className="p-5 rounded-2xl bg-card border-2 border-brand space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-bold text-base">Update Farm State, Place &amp; Coordinates</h2>
            <button type="button" onClick={() => setShowLocEditor(false)} className="text-xs text-inkMuted underline min-h-0">Close</button>
          </div>
          <LocationSelectorFields
            idPrefix="prof"
            value={locForm}
            onChange={setLocForm}
            showConfirmCheckbox
          />
          <div className="flex gap-2">
            <button type="submit" className="px-4 py-2 rounded-xl bg-brand text-white text-sm font-bold">
              Save Farm Location
            </button>
            <button type="button" onClick={() => setShowLocEditor(false)} className="px-4 py-2 rounded-xl border border-borderLine text-sm">
              {t('actions.cancel')}
            </button>
          </div>
        </form>
      )}

      {showAddPlot && (
        <form onSubmit={handleSavePlot} className="p-5 rounded-2xl bg-card border-2 border-brand space-y-3">
          <h2 className="font-bold text-base">{editingPlotId ? 'Edit Plot' : t('farm.addPlot')}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <input
              type="text"
              required
              placeholder="Plot name (e.g., Plot D)"
              value={plotName}
              onChange={(e) => setPlotName(e.target.value)}
              className="px-3 py-2 rounded-xl border border-borderLine bg-surface"
            />
            <input
              type="number"
              step="0.01"
              min="0.05"
              required
              placeholder="Area"
              value={areaValue}
              onChange={(e) => setAreaValue(e.target.value)}
              className="px-3 py-2 rounded-xl border border-borderLine bg-surface"
            />
            <select
              value={areaUnit}
              onChange={(e) => setAreaUnit(e.target.value)}
              className="px-3 py-2 rounded-xl border border-borderLine bg-surface"
            >
              <option value="acre">Acre</option>
              <option value="hectare">Hectare</option>
              <option value="guntha">Guntha</option>
              <option value="bigha">Bigha</option>
            </select>
            <select
              value={arrangement}
              onChange={(e) => setArrangement(e.target.value)}
              className="px-3 py-2 rounded-xl border border-borderLine bg-surface"
            >
              <option value="owned">{t('farm.arrangements.owned')}</option>
              <option value="leased">{t('farm.arrangements.leased')}</option>
              <option value="sharecropped">{t('farm.arrangements.sharecropped')}</option>
              <option value="family_managed">{t('farm.arrangements.family_managed')}</option>
              <option value="other">{t('farm.arrangements.other')}</option>
            </select>
          </div>
          <input
            type="text"
            placeholder="Optional soil notes (Soil Health Card not required)"
            value={soilType}
            onChange={(e) => setSoilType(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-borderLine bg-surface"
          />
          <div className="flex gap-2">
            <button type="submit" className="px-4 py-2 rounded-xl bg-brand text-white text-sm font-bold">
              {t('app.save')}
            </button>
            <button
              type="button"
              onClick={() => setShowAddPlot(false)}
              className="px-4 py-2 rounded-xl border border-borderLine text-sm font-semibold"
            >
              {t('app.cancel')}
            </button>
          </div>
        </form>
      )}

      {/* Plots list */}
      <section className="space-y-4">
        {plots.length === 0 ? (
          <div className="p-6 rounded-2xl bg-card border border-borderLine text-center space-y-3">
            <p className="text-sm text-inkMuted">{t('farm.noPlotsYet')}</p>
            <Link to="/onboarding" className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-brand text-white text-sm font-bold">
              <span>{t('dashboard.startOnboarding')}</span>
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {plots.map((plot) => (
              <article
                key={plot.id}
                className={`p-4 rounded-2xl bg-card border border-borderLine border-l-4 ${arrangementBorderClass(plot.cultivation_arrangement)} card-border card-interactive space-y-3`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="font-bold text-lg flex items-center gap-2">
                      <MapPin className="w-4 h-4 text-brand shrink-0" aria-hidden="true" />
                      <span>{plot.plot_name}</span>
                    </h2>
                    <p className="text-sm font-semibold text-brand">
                      {Number(plot.area_value)} {plot.area_unit} ({Number(plot.normalized_acres)} {t('farm.acresUnit')})
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5 justify-end">
                    <StatusBadge variant="info" label={t(`farm.arrangements.${plot.cultivation_arrangement}`)} />
                    {plot.data_origin === 'demo_synthetic' && (
                      <StatusBadge variant="attention" label="Sample" />
                    )}
                  </div>
                </div>

                {plot.soil_type && (
                  <p className="text-xs text-inkMuted">Soil: {plot.soil_type}</p>
                )}

                {plot.blocks?.length > 0 && (
                  <div className="p-2.5 rounded-xl bg-surface border border-borderLine space-y-1.5">
                    <div className="text-xs font-bold flex items-center justify-between gap-1.5">
                      <span className="flex items-center gap-1.5">
                        <Layers className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
                        <span>Crop Blocks ({plot.blocksTotalAcres} / {Number(plot.normalized_acres)} ac)</span>
                      </span>
                      <span className="text-[11px] font-semibold text-inkMuted">
                        {Number(plot.normalized_acres) > 0
                          ? `${Math.min(100, Math.round((Number(plot.blocksTotalAcres || 0) / Number(plot.normalized_acres)) * 100))}%`
                          : '0%'}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-card border border-borderLine/60 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-brand transition-all duration-300"
                        style={{
                          width: `${
                            Number(plot.normalized_acres) > 0
                              ? Math.min(100, Math.round((Number(plot.blocksTotalAcres || 0) / Number(plot.normalized_acres)) * 100))
                              : 0
                          }%`
                        }}
                      />
                    </div>
                    {plot.blocks.map((b) => (
                      <div key={b.id} className="text-xs text-inkMuted">
                        • {b.block_name}: {Number(b.area_value)} {b.area_unit}
                      </div>
                    ))}
                  </div>
                )}

                {plot.cropAssignments?.length > 0 && (
                  <div className="p-2.5 rounded-xl bg-surface border border-borderLine space-y-2">
                    <div className="text-xs font-bold flex items-center gap-1.5">
                      <Sprout className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
                      <span>Crop History / Season Assignments</span>
                    </div>
                    {plot.cropAssignments.map((ca) => (
                      <div key={ca.id} className="text-xs flex items-center justify-between gap-2">
                        <span className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-inkMuted">{ca.season} ({ca.crop_year}):</span>
                          <CropVisualChip name={ca.crop_name} size="sm" />
                          <span>— {Number(ca.allocated_acres)} ac ({ca.cropping_pattern})</span>
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] text-inkMuted">{ca.status}</span>
                          <button
                            type="button"
                            onClick={() => handleDeleteCropAssignment(ca.id)}
                            className="p-1 rounded hover:bg-muted text-[var(--accent-red)] min-h-0"
                            aria-label="Remove crop assignment"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingPlotId(plot.id);
                      setPlotName(plot.plot_name);
                      setAreaValue(String(plot.area_value));
                      setAreaUnit(plot.area_unit);
                      setArrangement(plot.cultivation_arrangement);
                      setSoilType(plot.soil_type || '');
                      setShowAddPlot(true);
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-borderLine text-xs font-semibold min-h-0"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setBlockFormPlotId((prev) => (prev === plot.id ? null : plot.id))}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-borderLine text-xs font-semibold min-h-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{t('farm.addBlock')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCropFormPlotId((prev) => (prev === plot.id ? null : plot.id))}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-borderLine text-xs font-semibold min-h-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{t('farm.addCrop')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmArchiveId(plot.id)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[var(--accent-red)] text-[var(--accent-red)] text-xs font-semibold min-h-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{t('farm.archivePlot')}</span>
                  </button>
                </div>

                {confirmArchiveId === plot.id && (
                  <div className="p-3 rounded-xl bg-[var(--badge-red-bg)] border border-[var(--accent-red)] space-y-2 text-xs">
                    <p className="font-semibold">{t('farm.confirmArchive')}</p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => handleArchivePlot(plot.id)}
                        className="px-3 py-1 rounded bg-[var(--accent-red)] text-white font-bold min-h-0"
                      >
                        {t('app.confirm')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmArchiveId(null)}
                        className="px-3 py-1 rounded border border-borderLine bg-card font-semibold min-h-0"
                      >
                        {t('app.cancel')}
                      </button>
                    </div>
                  </div>
                )}

                {blockFormPlotId === plot.id && (
                  <form onSubmit={(e) => handleAddBlock(e, plot.id)} className="p-3 rounded-xl bg-surface border border-borderLine space-y-2 text-xs">
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        required
                        placeholder="Block name"
                        value={blockName}
                        onChange={(e) => setBlockName(e.target.value)}
                        className="px-2.5 py-1.5 rounded border border-borderLine bg-card min-h-0"
                      />
                      <input
                        type="number"
                        step="0.01"
                        min="0.05"
                        required
                        placeholder="Acres"
                        value={blockArea}
                        onChange={(e) => setBlockArea(e.target.value)}
                        className="px-2.5 py-1.5 rounded border border-borderLine bg-card min-h-0"
                      />
                    </div>
                    <button type="submit" className="px-3 py-1.5 rounded bg-brand text-white font-bold min-h-0">
                      Save Block
                    </button>
                  </form>
                )}

                {cropFormPlotId === plot.id && (
                  <form onSubmit={(e) => handleAddCrop(e, plot.id)} className="p-3 rounded-xl bg-surface border border-borderLine space-y-2 text-xs">
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={season}
                        onChange={(e) => setSeason(e.target.value)}
                        className="px-2.5 py-1.5 rounded border border-borderLine bg-card min-h-0"
                      >
                        <option value="Kharif">Kharif</option>
                        <option value="Rabi">Rabi</option>
                        <option value="Summer">Summer</option>
                        <option value="Perennial">Perennial</option>
                      </select>
                      <select
                        value={croppingPattern}
                        onChange={(e) => setCroppingPattern(e.target.value)}
                        className="px-2.5 py-1.5 rounded border border-borderLine bg-card min-h-0"
                      >
                        <option value="sole">Sole crop</option>
                        <option value="intercrop">Intercrop / Mixed</option>
                        <option value="sequential">Sequential season</option>
                        <option value="fallow">Fallow</option>
                      </select>
                      <input
                        type="text"
                        required
                        placeholder="Crop name"
                        value={cropName}
                        onChange={(e) => setCropName(e.target.value)}
                        className="px-2.5 py-1.5 rounded border border-borderLine bg-card min-h-0"
                      />
                      <input
                        type="number"
                        step="0.01"
                        min="0.05"
                        required
                        placeholder="Acres"
                        value={cropAcres}
                        onChange={(e) => setCropAcres(e.target.value)}
                        className="px-2.5 py-1.5 rounded border border-borderLine bg-card min-h-0"
                      />
                    </div>
                    <button type="submit" className="px-3 py-1.5 rounded bg-brand text-white font-bold min-h-0">
                      Save Crop
                    </button>
                  </form>
                )}

                {pendingOverAlloc && pendingOverAlloc.plotId === plot.id && (
                  <div className="p-3 rounded-xl bg-[var(--badge-amber-bg)] border border-[var(--accent-amber)] space-y-2 text-xs">
                    <p className="font-semibold">{pendingOverAlloc.message}</p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          pendingOverAlloc.type === 'block'
                            ? handleAddBlock(null, plot.id, true)
                            : handleAddCrop(null, plot.id, true)
                        }
                        className="px-3 py-1 rounded bg-[var(--accent-amber)] text-white font-bold min-h-0"
                      >
                        Confirm Over-Allocation
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingOverAlloc(null)}
                        className="px-3 py-1 rounded border border-borderLine bg-card font-semibold min-h-0"
                      >
                        {t('app.cancel')}
                      </button>
                    </div>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Water & Electricity status */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="p-4 rounded-2xl bg-card border border-borderLine card-border space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-bold text-base flex items-center gap-2">
              <Droplets className="w-5 h-5 text-brand" aria-hidden="true" />
              <span>Water Sources</span>
            </h2>
            <button
              type="button"
              onClick={() => setShowAddWater((p) => !p)}
              className="px-2.5 py-1 rounded-lg border border-borderLine bg-surface text-xs font-semibold min-h-0"
            >
              + {t('farm.addWater')}
            </button>
          </div>
          {showAddWater && (
            <form onSubmit={handleAddWater} className="p-3 rounded-xl bg-surface border border-borderLine space-y-2 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <select value={waterType} onChange={(e) => setWaterType(e.target.value)} className="px-2 py-1.5 rounded border border-borderLine bg-card min-h-0">
                  <option value="borewell">Borewell</option>
                  <option value="open_well">Open Well</option>
                  <option value="farm_pond">Farm Pond</option>
                  <option value="canal">Canal</option>
                  <option value="rain">Rainfed</option>
                </select>
                <input type="text" required placeholder="Label" value={waterLabel} onChange={(e) => setWaterLabel(e.target.value)} className="px-2 py-1.5 rounded border border-borderLine bg-card min-h-0" />
                <select value={waterAvail} onChange={(e) => setWaterAvail(e.target.value)} className="px-2 py-1.5 rounded border border-borderLine bg-card min-h-0">
                  <option value="unknown">Unknown</option>
                  <option value="adequate">Adequate</option>
                  <option value="limited">Limited</option>
                  <option value="dry">Dry</option>
                </select>
              </div>
              <button type="submit" className="px-3 py-1 rounded bg-brand text-white font-bold min-h-0">Save</button>
            </form>
          )}
          {!data?.waterSources?.length ? (
            <p className="text-sm text-inkMuted">No water sources recorded yet.</p>
          ) : (
            data.waterSources.map((ws) => (
              <div key={ws.id} className="p-3 rounded-xl bg-surface border border-borderLine space-y-1 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <strong>{ws.label}</strong>
                  <StatusBadge variant={ws.availability_status === 'unknown' ? 'unknown' : 'info'} label={ws.availability_status === 'unknown' ? t('farm.unknownLabel') : ws.availability_status} />
                </div>
                <p className="text-xs text-inkMuted">
                  Quantity: {ws.quantity_status} {ws.notes ? `— ${ws.notes}` : ''}
                </p>
              </div>
            ))
          )}
        </div>

        <div className="p-4 rounded-2xl bg-card border border-borderLine card-border space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-bold text-base flex items-center gap-2">
              <Zap className="w-5 h-5 text-brand" aria-hidden="true" />
              <span>Agricultural Electricity</span>
            </h2>
            <button
              type="button"
              onClick={() => setShowPowerForm((p) => !p)}
              className="px-2.5 py-1 rounded-lg border border-borderLine bg-surface text-xs font-semibold min-h-0"
            >
              Update Power
            </button>
          </div>
          {showPowerForm && (
            <form onSubmit={handleSavePower} className="p-3 rounded-xl bg-surface border border-borderLine space-y-2 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <select value={powerPattern} onChange={(e) => setPowerPattern(e.target.value)} className="px-2 py-1.5 rounded border border-borderLine bg-card min-h-0">
                  <option value="unknown">Unknown</option>
                  <option value="intermittent">Intermittent</option>
                  <option value="day_shift">Day Shift</option>
                  <option value="night_shift">Night Shift</option>
                  <option value="rotational">Rotational</option>
                  <option value="varies">Varies</option>
                </select>
                <input type="number" step="0.5" placeholder="Hours/day (optional)" value={powerHours} onChange={(e) => setPowerHours(e.target.value)} className="px-2 py-1.5 rounded border border-borderLine bg-card min-h-0" />
              </div>
              <input type="text" placeholder="Schedule notes" value={powerNotes} onChange={(e) => setPowerNotes(e.target.value)} className="w-full px-2 py-1.5 rounded border border-borderLine bg-card min-h-0" />
              <button type="submit" className="px-3 py-1 rounded bg-brand text-white font-bold min-h-0">{t('farm.savePower')}</button>
            </form>
          )}
          {!data?.electricityProfiles?.length ? (
            <p className="text-sm text-inkMuted">No electricity schedule recorded yet.</p>
          ) : (
            data.electricityProfiles.map((ep) => (
              <div key={ep.id} className="p-3 rounded-xl bg-surface border border-borderLine space-y-1 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <strong className="capitalize">{ep.supply_pattern.replace('_', ' ')}</strong>
                  <StatusBadge
                    variant={ep.verification_status === 'unconfirmed' ? 'attention' : 'info'}
                    label={ep.verification_status === 'unconfirmed' ? t('farm.unconfirmedLabel') : ep.verification_status}
                  />
                </div>
                {ep.schedule_notes && <p className="text-xs text-inkMuted">{ep.schedule_notes}</p>}
              </div>
            ))
          )}
        </div>
      </section>

      {data?.missingPrompts?.length > 0 && (
        <section className="p-4 rounded-2xl bg-surface border border-[var(--accent-amber)] space-y-2">
          <h2 className="font-bold text-sm flex items-center gap-2 text-[var(--accent-amber)]">
            <AlertTriangle className="w-4 h-4" aria-hidden="true" />
            <span>{t('farm.missingInfoTitle')}</span>
          </h2>
          <ul className="list-disc pl-5 text-xs text-inkMuted space-y-1">
            {data.missingPrompts.map((mp) => (
              <li key={mp.key}>{mp.message}</li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
