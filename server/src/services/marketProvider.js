/**
 * MarketDataProvider adapter boundary (AGMARKNET / official portal).
 * When live AGMARKNET credentials/endpoint are absent, returns clearly labelled
 * offline demo fixture prices — NEVER claimed as current live mandi prices or buyer offers.
 */

export const DEMO_MARKET_FIXTURES = [
  {
    commodity: 'Soybean',
    marketName: 'Latur APMC (Demo Fixture)',
    state: 'Maharashtra',
    district: 'Latur',
    priceDate: '2026-10-15',
    minPricePaise: 425000,
    modalPricePaise: 458000,
    maxPricePaise: 472000,
    unit: 'quintal',
    arrivalsTonnes: 420.5,
    providerName: 'DemoMarketFixtureAdapter',
    sourceLabel: 'Demo market fixture — not live AGMARKNET data (not a buyer offer)',
    isLive: false,
    notes: 'Actual buyer realisation depends on moisture, FAQ grade, hamali/weighment fees, and transport.'
  },
  {
    commodity: 'Tur (Pigeon Pea)',
    marketName: 'Udgir APMC (Demo Fixture)',
    state: 'Maharashtra',
    district: 'Latur',
    priceDate: '2026-12-10',
    minPricePaise: 680000,
    modalPricePaise: 715000,
    maxPricePaise: 740000,
    unit: 'quintal',
    arrivalsTonnes: 165.0,
    providerName: 'DemoMarketFixtureAdapter',
    sourceLabel: 'Demo market fixture — not live AGMARKNET data (not a buyer offer)',
    isLive: false,
    notes: 'Illustrative demo reference only; verify daily APMC bulletin before dispatching.'
  }
];

export function createMarketDataProvider(env, fetchImpl = fetch) {
  const configured = Boolean(env?.integrations?.agmarknetUrl && env?.integrations?.agmarknetApiKey);

  return {
    isLiveConfigured: configured,

    async fetchMarketPrices({ district = 'Latur', commodity = null } = {}) {
      if (!configured) {
        const fixtures = DEMO_MARKET_FIXTURES.filter(
          (f) => (!district || f.district.toLowerCase() === district.toLowerCase()) && (!commodity || f.commodity.toLowerCase().includes(commodity.toLowerCase()))
        );
        return {
          liveAvailable: false,
          isLive: false,
          sourceLabel: 'Live AGMARKNET API unavailable — showing clearly labelled demo fixtures only',
          reason: 'AGMARKNET_API_URL / AGMARKNET_API_KEY not configured. Never treat fixture prices as current buyer offers.',
          retrievedAtUtc: new Date().toISOString(),
          records: fixtures
        };
      }

      try {
        const url = `${env.integrations.agmarknetUrl}?api-key=${encodeURIComponent(env.integrations.agmarknetApiKey)}&format=json&filters[district]=${encodeURIComponent(district)}`;
        const res = await fetchImpl(url, { headers: { Accept: 'application/json' } });
        if (!res.ok) {
          return {
            liveAvailable: false,
            isLive: false,
            sourceLabel: 'AGMARKNET fetch failed — fallback to labelled fixtures',
            reason: `Upstream HTTP ${res.status}`,
            retrievedAtUtc: new Date().toISOString(),
            records: DEMO_MARKET_FIXTURES
          };
        }
        const json = await res.json();
        return {
          liveAvailable: true,
          isLive: true,
          sourceLabel: 'AGMARKNET Live Feed',
          retrievedAtUtc: new Date().toISOString(),
          records: json.records || []
        };
      } catch (err) {
        return {
          liveAvailable: false,
          isLive: false,
          sourceLabel: 'AGMARKNET unreachable — fallback to labelled fixtures',
          reason: err.message,
          retrievedAtUtc: new Date().toISOString(),
          records: DEMO_MARKET_FIXTURES
        };
      }
    }
  };
}
