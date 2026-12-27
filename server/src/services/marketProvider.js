/**
 * MarketDataProvider adapter boundary (AGMARKNET / official Open Government Data OGD API).
 * Resource ID example on data.gov.in: 9ef84268-d588-465a-a308-a864a43d0070
 * ("Current Daily Price of Various Commodities from Various Markets (Mandi)").
 * Filters by State (Maharashtra), District, and Commodity; never invents prices or buyer offers.
 */

export const DEMO_MARKET_FIXTURES = [
  {
    commodity: 'Soybean',
    variety: 'Yellow (Demo)',
    grade: 'FAQ (Sample)',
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
    variety: 'Red (Demo)',
    grade: 'FAQ (Sample)',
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
  },
  {
    commodity: 'Soybean',
    variety: 'Yellow (Demo)',
    grade: 'FAQ (Sample)',
    marketName: 'Ahmedpur APMC (Demo Fixture)',
    state: 'Maharashtra',
    district: 'Latur',
    priceDate: '2026-10-15',
    minPricePaise: 418000,
    modalPricePaise: 451000,
    maxPricePaise: 468000,
    unit: 'quintal',
    arrivalsTonnes: 195.0,
    providerName: 'DemoMarketFixtureAdapter',
    sourceLabel: 'Demo market fixture — not live AGMARKNET data (not a buyer offer)',
    isLive: false,
    notes: 'Comparison market shown strictly as offline sample fixture.'
  }
];

function rupeesFieldToPaise(val) {
  const n = Number(val);
  return Number.isFinite(n) ? Math.round(n * 100) : null;
}

export function createMarketDataProvider(env, fetchImpl = fetch) {
  const resourceId = (env?.integrations?.agmarknetResourceId || '').trim();
  const baseUrl = (env?.integrations?.agmarknetUrl || '').trim() ||
    (resourceId ? `https://api.data.gov.in/resource/${resourceId}` : '');
  const apiKey = (env?.integrations?.agmarknetApiKey || '').trim();
  const configured = Boolean(baseUrl && apiKey);

  return {
    isLiveConfigured: configured,
    resourceId: resourceId || null,

    async fetchMarketPrices({ state = 'Maharashtra', district = 'Latur', commodity = null, preferredMarket = null } = {}) {
      const tagPreferred = (rows) =>
        rows.map((r) => ({
          ...r,
          isPreferredMarket: Boolean(
            preferredMarket && r.marketName && r.marketName.toLowerCase().includes(preferredMarket.toLowerCase())
          )
        }));

      if (!configured) {
        const fixtures = DEMO_MARKET_FIXTURES.filter(
          (f) =>
            (!state || f.state.toLowerCase() === state.toLowerCase()) &&
            (!district || f.district.toLowerCase() === district.toLowerCase()) &&
            (!commodity || f.commodity.toLowerCase().includes(commodity.toLowerCase()))
        );
        return {
          liveAvailable: false,
          isLive: false,
          resourceId: resourceId || null,
          preferredMarket: preferredMarket || null,
          sourceLabel: 'Live AGMARKNET API unavailable — showing clearly labelled demo fixtures only',
          reason: 'AGMARKNET_RESOURCE_ID / AGMARKNET_API_KEY not configured. Never treat fixture prices as current buyer offers.',
          retrievedAtUtc: new Date().toISOString(),
          availableMarkets: [...new Set(fixtures.map((f) => f.marketName))],
          records: tagPreferred(fixtures)
        };
      }

      try {
        const url = new URL(baseUrl);
        url.searchParams.set('api-key', apiKey);
        url.searchParams.set('format', 'json');
        url.searchParams.set('limit', '50');
        if (state) url.searchParams.set('filters[state]', state);
        if (district) url.searchParams.set('filters[district]', district);
        if (commodity) url.searchParams.set('filters[commodity]', commodity);

        const res = await fetchImpl(url.toString(), { headers: { Accept: 'application/json' } });
        if (!res.ok) {
          return {
            liveAvailable: false,
            isLive: false,
            resourceId: resourceId || null,
            preferredMarket: preferredMarket || null,
            sourceLabel: 'AGMARKNET OGD fetch failed — fallback to labelled fixtures',
            reason: `Upstream HTTP ${res.status}`,
            retrievedAtUtc: new Date().toISOString(),
            availableMarkets: [...new Set(DEMO_MARKET_FIXTURES.map((f) => f.marketName))],
            records: tagPreferred(DEMO_MARKET_FIXTURES)
          };
        }
        const json = await res.json();
        const mapped = (json.records || []).map((rec) => ({
          commodity: rec.commodity || commodity || 'Unknown',
          variety: rec.variety || null,
          grade: rec.grade || null,
          marketName: rec.market || 'APMC',
          state: rec.state || state,
          district: rec.district || district,
          priceDate: rec.arrival_date || new Date().toISOString().slice(0, 10),
          minPricePaise: rupeesFieldToPaise(rec.min_price),
          modalPricePaise: rupeesFieldToPaise(rec.modal_price),
          maxPricePaise: rupeesFieldToPaise(rec.max_price),
          unit: 'quintal',
          arrivalsTonnes: rec.arrivals ? Number(rec.arrivals) : null,
          providerName: 'OGD data.gov.in AGMARKNET',
          sourceLabel: `OGD AGMARKNET (${resourceId || 'configured endpoint'}) — reporting date ${rec.arrival_date || 'N/A'}`,
          isLive: true
        }));
        return {
          liveAvailable: true,
          isLive: true,
          resourceId: resourceId || null,
          preferredMarket: preferredMarket || null,
          sourceLabel: `AGMARKNET Live Feed via data.gov.in (${mapped.length} valid records)`,
          retrievedAtUtc: new Date().toISOString(),
          availableMarkets: [...new Set(mapped.map((m) => m.marketName))],
          records: tagPreferred(mapped)
        };
      } catch (err) {
        return {
          liveAvailable: false,
          isLive: false,
          resourceId: resourceId || null,
          preferredMarket: preferredMarket || null,
          sourceLabel: 'AGMARKNET unreachable — fallback to labelled fixtures',
          reason: err.message,
          retrievedAtUtc: new Date().toISOString(),
          availableMarkets: [...new Set(DEMO_MARKET_FIXTURES.map((f) => f.marketName))],
          records: tagPreferred(DEMO_MARKET_FIXTURES)
        };
      }
    }
  };
}
