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

export function createWeatherProvider(env, fetchImpl = fetch) {
  const configured = Boolean(env?.integrations?.imdBaseUrl && env?.integrations?.imdApiKey);

  return {
    isLiveConfigured: configured,
    providerName: configured ? 'IMD API Platform (Configured)' : 'IMD Live Connector (Not Configured)',

    async fetchLiveDistrictWeather(district = 'Latur') {
      if (!configured) {
        return {
          liveAvailable: false,
          isLive: false,
          providerName: 'IMD Live Connector',
          reason: 'Live IMD API access is not configured (requires IMD registration, static IP binding, API key, and JWT auth at api.imd.gov.in).',
          retrievedAtUtc: new Date().toISOString(),
          district
        };
      }

      try {
        const url = `${env.integrations.imdBaseUrl.replace(/\/$/, '')}?district=${encodeURIComponent(district)}`;
        const res = await fetchImpl(url, {
          headers: {
            Authorization: `Bearer ${env.integrations.imdApiKey}`,
            Accept: 'application/json'
          }
        });
        if (!res.ok) {
          return {
            liveAvailable: false,
            isLive: false,
            providerName: 'IMD API Platform',
            reason: `Upstream IMD endpoint returned HTTP ${res.status}.`,
            retrievedAtUtc: new Date().toISOString(),
            district
          };
        }
        const payload = await res.json();
        return {
          liveAvailable: true,
          isLive: true,
          providerName: 'India Meteorological Department (IMD)',
          sourceLabel: 'Live IMD API response',
          retrievedAtUtc: new Date().toISOString(),
          district,
          payload
        };
      } catch (err) {
        return {
          liveAvailable: false,
          isLive: false,
          providerName: 'IMD API Platform',
          reason: `Could not connect to IMD endpoint: ${err.message}`,
          retrievedAtUtc: new Date().toISOString(),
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
        retrievedAtUtc: nowIso
      };
    }
  };
}
