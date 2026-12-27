/**
 * WeatherProvider adapter boundary.
 * IMD's official portal (https://api.imd.gov.in/public/index.php) requires
 * account registration, static public IP binding, API key, and JWT bearer auth.
 * When live credentials/endpoint are absent, this adapter NEVER fabricates live readings.
 */

export const DEMO_WEATHER_FIXTURES = {
  Latur: [
    {
      fixtureCode: 'LATUR_DEMO_DELAYED_ONSET',
      district: 'Latur',
      taluka: 'Udgir',
      locationCoverage: 'District/Zone Latur synthetic fixture (not field sensor reading)',
      recordKind: 'simulated_fixture',
      providerName: 'DemoWeatherFixtureAdapter',
      providerVersion: '1.0-demo',
      sourceLabel: 'Demo weather data — not live (Synthetic Latur fixture)',
      isLive: false,
      rainfallMm: 8.5,
      tempMinC: 24.5,
      tempMaxC: 34.8,
      humidityPct: 54,
      windKmph: 16,
      warningLevel: 'yellow',
      summaryText: 'Demo fixture: Light pre-monsoon shower (8.5 mm); effective 75-100 mm sowing rains not yet met.'
    },
    {
      fixtureCode: 'LATUR_DEMO_FAVOURABLE_RAIN',
      district: 'Latur',
      taluka: 'Udgir',
      locationCoverage: 'District/Zone Latur synthetic fixture (not field sensor reading)',
      recordKind: 'simulated_fixture',
      providerName: 'DemoWeatherFixtureAdapter',
      providerVersion: '1.0-demo',
      sourceLabel: 'Demo weather data — not live (Synthetic favourable moisture fixture)',
      isLive: false,
      rainfallMm: 48.0,
      tempMinC: 22.8,
      tempMaxC: 30.2,
      humidityPct: 78,
      windKmph: 12,
      warningLevel: 'none',
      summaryText: 'Demo fixture: Beneficial 48 mm rain improves top-soil moisture for Kharif establishment.'
    },
    {
      fixtureCode: 'LATUR_DEMO_HEAVY_RAIN_ALERT',
      district: 'Latur',
      taluka: 'Udgir',
      locationCoverage: 'District/Zone Latur synthetic fixture (not field sensor reading)',
      recordKind: 'simulated_fixture',
      providerName: 'DemoWeatherFixtureAdapter',
      providerVersion: '1.0-demo',
      sourceLabel: 'Demo weather data — not live (Synthetic heavy-rain alert fixture)',
      isLive: false,
      rainfallMm: 92.0,
      tempMinC: 21.5,
      tempMaxC: 27.0,
      humidityPct: 89,
      windKmph: 24,
      warningLevel: 'orange',
      summaryText: 'Demo fixture: Heavy 92 mm rainfall event — pause field spraying and check plot drainage.'
    }
  ]
};

function buildWeatherApiCandidates({ state, district, taluka, village, pinCode, latitude, longitude }) {
  const candidates = [];
  if (Number.isFinite(latitude) && Number.isFinite(longitude)) {
    candidates.push(`${Number(latitude).toFixed(4)},${Number(longitude).toFixed(4)}`);
  }

  const cleanState = state || 'Maharashtra';
  const cleanDistrict = district || '';
  const cleanTaluka = taluka && !/demo/i.test(taluka) ? taluka : '';
  const cleanVillage = village && !/demo village|sample/i.test(village) ? village : '';

  if (cleanVillage && cleanDistrict) {
    candidates.push(`${cleanVillage}, ${cleanDistrict}, ${cleanState}, India`);
  }
  if (cleanTaluka && cleanDistrict && cleanTaluka.toLowerCase() !== cleanDistrict.toLowerCase()) {
    candidates.push(`${cleanTaluka}, ${cleanDistrict}, ${cleanState}, India`);
  } else if (cleanTaluka && !cleanDistrict) {
    candidates.push(`${cleanTaluka}, ${cleanState}, India`);
  }
  if (cleanDistrict) {
    candidates.push(`${cleanDistrict}, ${cleanState}, India`);
    candidates.push(`${cleanDistrict}, India`);
  }
  if (pinCode && /^\d{6}$/.test(String(pinCode).trim())) {
    candidates.push(String(pinCode).trim());
  }
  if (!candidates.length) {
    candidates.push(`${cleanState}, India`);
  }
  return [...new Set(candidates)];
}

export function createWeatherProvider(env, fetchImpl = fetch) {
  const baseUrlRaw = (env?.integrations?.imdBaseUrl || '').trim();
  const apiKey = (env?.integrations?.imdApiKey || '').trim();
  const isWeatherApi = /weatherapi\.com/i.test(baseUrlRaw);
  const isImdOfficial = /imd\.gov\.in/i.test(baseUrlRaw);

  let urlHasKey = false;
  try {
    if (baseUrlRaw) {
      const parsed = new URL(baseUrlRaw);
      urlHasKey = Boolean(parsed.searchParams.get('key'));
    }
  } catch (_e) {
    urlHasKey = false;
  }
  const configured = Boolean(baseUrlRaw && (apiKey || urlHasKey));

  const configuredProviderName = isImdOfficial
    ? 'India Meteorological Department (IMD)'
    : isWeatherApi
      ? 'WeatherAPI.com (External Live Feed — Not IMD)'
      : 'External Live Weather Connector';

  return {
    isLiveConfigured: configured,
    providerName: configured ? configuredProviderName : 'IMD Live Connector (Not Configured)',

    async fetchLiveDistrictWeather(location = 'Latur') {
      const locObj = typeof location === 'string' ? { district: location } : (location || {});
      const state = locObj.state || 'Maharashtra';
      const taluka = locObj.taluka || null;
      const village = locObj.village || null;
      const pinCode = locObj.pinCode || null;
      const latitude = locObj.latitude !== undefined && locObj.latitude !== null && locObj.latitude !== '' ? Number(locObj.latitude) : null;
      const longitude = locObj.longitude !== undefined && locObj.longitude !== null && locObj.longitude !== '' ? Number(locObj.longitude) : null;
      const hasOtherPoint = Boolean(taluka || village || pinCode || Number.isFinite(latitude) || (locObj.state && locObj.state !== 'Maharashtra'));
      const district = locObj.district || (hasOtherPoint ? null : 'Latur');

      const placeLabel = [village, taluka, district, state].filter(Boolean).join(', ');
      const defaultCoverage = `District-level IMD product for ${placeLabel || district}${pinCode ? ` (PIN ${pinCode})` : ''} — not an on-farm sensor reading`;

      if (!configured) {
        return {
          liveAvailable: false,
          isLive: false,
          isOfficialImd: false,
          providerName: 'IMD Live Connector',
          reason: 'Live IMD API access is not configured (requires IMD registration, static IP binding, API key, and JWT auth at api.imd.gov.in).',
          locationCoverage: defaultCoverage,
          queriedLocation: { state, district, taluka, village, pinCode, latitude, longitude },
          issuedAtUtc: null,
          retrievedAtUtc: new Date().toISOString(),
          validUntilUtc: null,
          district
        };
      }

      try {
        let res = null;
        let queryUsed = null;

        if (isWeatherApi) {
          const candidates = buildWeatherApiCandidates({
            state,
            district,
            taluka,
            village,
            pinCode,
            latitude,
            longitude
          });
          for (const candidateQ of candidates) {
            const reqUrl = new URL(baseUrlRaw);
            if (!reqUrl.searchParams.get('key') && apiKey) {
              reqUrl.searchParams.set('key', apiKey);
            }
            reqUrl.searchParams.set('q', candidateQ);
            queryUsed = candidateQ;
            res = await fetchImpl(reqUrl.toString(), { headers: { Accept: 'application/json' } });
            if (res.ok) break;
            if (res.status !== 400 && res.status !== 404) break;
          }
        } else {
          const reqUrl = new URL(baseUrlRaw);
          if (!reqUrl.searchParams.get('district')) {
            reqUrl.searchParams.set('district', district);
          }
          if (state && !reqUrl.searchParams.get('state')) {
            reqUrl.searchParams.set('state', state);
          }
          queryUsed = `${district}, ${state}`;
          const headers = { Accept: 'application/json' };
          if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
          res = await fetchImpl(reqUrl.toString(), { headers });
        }

        if (!res || !res.ok) {
          return {
            liveAvailable: false,
            isLive: false,
            isOfficialImd: isImdOfficial,
            providerName: configuredProviderName,
            reason: `Upstream weather endpoint returned HTTP ${res ? res.status : 'unknown'} for "${queryUsed || district}".`,
            locationCoverage: defaultCoverage,
            queriedLocation: { state, district, taluka, village, pinCode, latitude, longitude },
            queryUsed,
            issuedAtUtc: null,
            retrievedAtUtc: new Date().toISOString(),
            validUntilUtc: null,
            district
          };
        }

        const payload = await res.json();
        const now = new Date();
        const reportedLoc = [payload?.location?.name, payload?.location?.region, payload?.location?.country].filter(Boolean).join(', ') || district;
        const currentObservation = payload?.current
          ? {
              tempC: payload.current.temp_c ?? null,
              feelsLikeC: payload.current.feelslike_c ?? null,
              precipMm: payload.current.precip_mm ?? null,
              humidityPct: payload.current.humidity ?? null,
              windKmph: payload.current.wind_kph ?? null,
              conditionText: payload.current.condition?.text || null,
              observedLocalTime: payload.current.last_updated || null,
              reportedLocation: reportedLoc,
              matchedLat: payload?.location?.lat ?? null,
              matchedLon: payload?.location?.lon ?? null
            }
          : null;

        const locationCoverage = isImdOfficial
          ? defaultCoverage
          : `External city/grid weather observation matched "${reportedLoc}" for requested "${placeLabel || district}"${pinCode ? ` (PIN ${pinCode})` : ''} — not an IMD official warning or on-farm gauge`;

        const sourceLabel = isImdOfficial
          ? 'Live IMD API response'
          : isWeatherApi
            ? 'Live WeatherAPI feed (external provider, non-IMD)'
            : 'Live configured external weather response (non-IMD)';

        return {
          liveAvailable: true,
          isLive: true,
          isOfficialImd: isImdOfficial,
          providerName: configuredProviderName,
          sourceLabel,
          locationCoverage,
          queriedLocation: { state, district, taluka, village, pinCode, latitude, longitude },
          queryUsed,
          issuedAtUtc: payload?.issued_at || now.toISOString(),
          retrievedAtUtc: now.toISOString(),
          validUntilUtc: payload?.valid_until || new Date(now.getTime() + 6 * 3600 * 1000).toISOString(),
          district,
          currentObservation,
          payload
        };
      } catch (err) {
        return {
          liveAvailable: false,
          isLive: false,
          isOfficialImd: isImdOfficial,
          providerName: configuredProviderName,
          reason: `Could not connect to weather endpoint: ${err.message}`,
          locationCoverage: defaultCoverage,
          queriedLocation: { state, district, taluka, village, pinCode, latitude, longitude },
          issuedAtUtc: null,
          retrievedAtUtc: new Date().toISOString(),
          validUntilUtc: null,
          district
        };
      }
    },

    getDemoFixture(district = 'Latur', fixtureCode = 'LATUR_DEMO_DELAYED_ONSET') {
      const list = DEMO_WEATHER_FIXTURES[district] || DEMO_WEATHER_FIXTURES.Latur;
      const found = list.find((f) => f.fixtureCode === fixtureCode) || list[0];
      const nowIso = new Date().toISOString();
      return {
        ...found,
        district,
        isLive: false,
        observedOrIssuedAtUtc: nowIso,
        retrievedAtUtc: nowIso,
        validUntilUtc: new Date(Date.now() + 24 * 3600 * 1000).toISOString()
      };
    }
  };
}
