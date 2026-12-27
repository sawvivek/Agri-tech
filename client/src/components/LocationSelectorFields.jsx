import React, { useEffect, useState } from 'react';
import { LocateFixed, X } from 'lucide-react';
import { apiRequest } from '../api/client.js';

export function LocationSelectorFields({
  value = {},
  onChange,
  statesList = null,
  showGps = true,
  showConfirmCheckbox = false,
  idPrefix = 'loc'
}) {
  const [fetchedStates, setFetchedStates] = useState([]);
  const [customDistrictMode, setCustomDistrictMode] = useState(false);
  const [customTalukaMode, setCustomTalukaMode] = useState(false);
  const [gpsStatus, setGpsStatus] = useState('');

  useEffect(() => {
    if (statesList && statesList.length) return;
    let active = true;
    apiRequest('/api/farm/locations')
      .then((res) => {
        if (active) setFetchedStates(res?.states || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [statesList]);

  const states = statesList && statesList.length ? statesList : fetchedStates;
  const currentState = value.state || 'Maharashtra';
  const currentDistrict = value.district || '';
  const currentTaluka = value.taluka || '';
  const currentVillage = value.village || '';
  const currentPin = value.pinCode || '';
  const currentLat = value.latitude ?? '';
  const currentLon = value.longitude ?? '';

  const stateObj = states.find((s) => s.state === currentState);
  const districtsRaw = stateObj?.districts || [];
  const districtNames = districtsRaw.map((d) => (typeof d === 'string' ? d : d.district));
  const selectedDistrictObj = districtsRaw.find(
    (d) => typeof d === 'object' && d.district === currentDistrict
  );
  const talukas = selectedDistrictObj?.talukas || [];

  const isDistrictInList = !currentDistrict || districtNames.includes(currentDistrict);
  const isTalukaInList = !currentTaluka || talukas.includes(currentTaluka);
  const useFreeDistrict = customDistrictMode || !districtNames.length || !isDistrictInList;
  const useFreeTaluka = customTalukaMode || !talukas.length || !isTalukaInList;

  const updateField = (patch) => {
    onChange?.({
      ...value,
      ...patch
    });
  };

  const handleRequestGps = () => {
    if (!navigator.geolocation) {
      setGpsStatus('Device GPS is not supported in this browser; enter state/district manually.');
      return;
    }
    setGpsStatus('Detecting optional device coordinates...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(5));
        const lon = Number(pos.coords.longitude.toFixed(5));
        setGpsStatus(`GPS captured (${lat}, ${lon}).`);
        updateField({
          latitude: lat,
          longitude: lon,
          locationMethod: 'gps'
        });
      },
      () => {
        setGpsStatus('GPS permission declined. Manual state/place selection works normally.');
        updateField({ locationMethod: 'manual' });
      },
      { timeout: 6000 }
    );
  };

  return (
    <div className="space-y-3">
      {showGps && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleRequestGps}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-borderLine bg-surface text-xs sm:text-sm font-semibold hover:bg-muted min-h-0"
          >
            <LocateFixed className="w-4 h-4 text-brand" aria-hidden="true" />
            <span>Use device GPS (optional)</span>
          </button>
          {currentLat !== '' && currentLon !== '' && currentLat !== null && currentLon !== null && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--badge-green-bg)] border border-[var(--accent-green)] text-xs font-semibold">
              <span>GPS: {Number(currentLat).toFixed(4)}, {Number(currentLon).toFixed(4)}</span>
              <button
                type="button"
                aria-label="Clear GPS coordinates"
                onClick={() => {
                  setGpsStatus('');
                  updateField({ latitude: null, longitude: null, locationMethod: 'manual' });
                }}
                className="min-h-0 p-0.5 hover:opacity-75"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </span>
          )}
          {gpsStatus && <span className="text-xs text-inkMuted">{gpsStatus}</span>}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {/* State */}
        <div>
          <label htmlFor={`${idPrefix}-state`} className="block text-xs sm:text-sm font-semibold mb-1">
            State
          </label>
          <select
            id={`${idPrefix}-state`}
            value={states.some((s) => s.state === currentState) ? currentState : 'Maharashtra'}
            onChange={(e) => {
              setCustomDistrictMode(false);
              setCustomTalukaMode(false);
              updateField({
                state: e.target.value,
                district: '',
                taluka: ''
              });
            }}
            className="w-full px-3 py-2 rounded-xl border border-borderLine bg-surface text-sm"
          >
            {states.length ? (
              states.map((s) => (
                <option key={s.state} value={s.state}>
                  {s.state}{s.hasVerifiedCropRules ? ' (Verified crop rules)' : ''}
                </option>
              ))
            ) : (
              <option value="Maharashtra">Maharashtra</option>
            )}
          </select>
        </div>

        {/* District / City */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <label htmlFor={`${idPrefix}-district`} className="block text-xs sm:text-sm font-semibold">
              District / City
            </label>
            {districtNames.length > 0 && (
              <button
                type="button"
                onClick={() => setCustomDistrictMode((prev) => !prev)}
                className="text-[11px] font-semibold text-brand underline min-h-0"
              >
                {useFreeDistrict ? 'Choose from list' : 'Type other city'}
              </button>
            )}
          </div>
          {!useFreeDistrict ? (
            <select
              id={`${idPrefix}-district`}
              value={currentDistrict}
              onChange={(e) => {
                if (e.target.value === '__other__') {
                  setCustomDistrictMode(true);
                  updateField({ district: '', taluka: '' });
                } else {
                  setCustomTalukaMode(false);
                  updateField({ district: e.target.value, taluka: '' });
                }
              }}
              className="w-full px-3 py-2 rounded-xl border border-borderLine bg-surface text-sm"
            >
              <option value="">-- Select District / City --</option>
              {districtNames.map((dName) => (
                <option key={dName} value={dName}>{dName}</option>
              ))}
              <option value="__other__">Other city / district...</option>
            </select>
          ) : (
            <input
              id={`${idPrefix}-district`}
              type="text"
              value={currentDistrict}
              onChange={(e) => updateField({ district: e.target.value })}
              placeholder="Enter district or city (e.g., Pune, Karnal)"
              className="w-full px-3 py-2 rounded-xl border border-borderLine bg-surface text-sm"
            />
          )}
        </div>

        {/* Taluka / Town */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <label htmlFor={`${idPrefix}-taluka`} className="block text-xs sm:text-sm font-semibold">
              Taluka / Tehsil / Town
            </label>
            {talukas.length > 0 && (
              <button
                type="button"
                onClick={() => setCustomTalukaMode((prev) => !prev)}
                className="text-[11px] font-semibold text-brand underline min-h-0"
              >
                {useFreeTaluka ? 'Pick list' : 'Type other'}
              </button>
            )}
          </div>
          {!useFreeTaluka ? (
            <select
              id={`${idPrefix}-taluka`}
              value={currentTaluka}
              onChange={(e) => {
                if (e.target.value === '__other__') {
                  setCustomTalukaMode(true);
                  updateField({ taluka: '' });
                } else {
                  updateField({ taluka: e.target.value });
                }
              }}
              className="w-full px-3 py-2 rounded-xl border border-borderLine bg-surface text-sm"
            >
              <option value="">-- Select Taluka --</option>
              {talukas.map((tk) => (
                <option key={tk} value={tk}>{tk}</option>
              ))}
              <option value="__other__">Other town / taluka...</option>
            </select>
          ) : (
            <input
              id={`${idPrefix}-taluka`}
              type="text"
              value={currentTaluka}
              onChange={(e) => updateField({ taluka: e.target.value })}
              placeholder="Optional taluka / town"
              className="w-full px-3 py-2 rounded-xl border border-borderLine bg-surface text-sm"
            />
          )}
        </div>

        {/* Village / Place */}
        <div>
          <label htmlFor={`${idPrefix}-village`} className="block text-xs sm:text-sm font-semibold mb-1">
            Village / Place (optional)
          </label>
          <input
            id={`${idPrefix}-village`}
            type="text"
            value={currentVillage}
            onChange={(e) => updateField({ village: e.target.value })}
            placeholder="Enter village or place name"
            className="w-full px-3 py-2 rounded-xl border border-borderLine bg-surface text-sm"
          />
        </div>

        {/* PIN Code */}
        <div>
          <label htmlFor={`${idPrefix}-pincode`} className="block text-xs sm:text-sm font-semibold mb-1">
            PIN code (optional)
          </label>
          <input
            id={`${idPrefix}-pincode`}
            type="text"
            inputMode="numeric"
            maxLength={6}
            value={currentPin}
            onChange={(e) => updateField({ pinCode: e.target.value })}
            placeholder="e.g., 413517"
            className="w-full px-3 py-2 rounded-xl border border-borderLine bg-surface text-sm"
          />
        </div>
      </div>

      {currentState !== 'Maharashtra' && (
        <p className="text-[11px] text-inkMuted bg-[var(--badge-amber-bg)] border border-[var(--accent-amber)] rounded-lg px-2.5 py-1.5">
          Live weather resolves across {currentState}; curated ICAR-CRIDA / university crop suitability rules currently cover Maharashtra districts and remain unvalidated outside Maharashtra.
        </p>
      )}

      {showConfirmCheckbox && (
        <label className="flex items-start gap-2 p-2.5 rounded-xl bg-surface border border-borderLine text-xs cursor-pointer">
          <input
            type="checkbox"
            checked={Boolean(value.locationConfirmed)}
            onChange={(e) => updateField({ locationConfirmed: e.target.checked })}
            className="mt-0.5 min-h-0"
          />
          <span>I confirm this location represents my farm/plot (not merely where my phone is right now).</span>
        </label>
      )}
    </div>
  );
}
