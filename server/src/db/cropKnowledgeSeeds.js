import { createPlanWithVersion, approvePlanVersion } from '../services/cropPlannerService.js';

export async function seedCropKnowledgeRegistry(db) {
  const sources = [
    {
      source_code: 'ICAR_CRIDA_LATUR',
      organization: 'ICAR - Central Research Institute for Dryland Agriculture (CRIDA)',
      title: 'District Agriculture Contingency Plan for Latur District, Maharashtra (Zone MH-7)',
      url: 'https://www.icar-crida.res.in/',
      publication_date: '2024-06',
      coverage_region: 'Latur / Central Maharashtra Plateau Zone (MH-7)',
      source_type: 'icar_crida',
      verification_status: 'verified',
      limitations: 'Covers district-level rainfed/contingency patterns for medium-deep and shallow black soils; plot-level soil depth and actual moisture must still be verified on-site.'
    },
    {
      source_code: 'VNMKV_PARBHANI',
      organization: 'Vasantrao Naik Marathwada Krishi Vidyapeeth (VNMKV), Parbhani',
      title: 'Marathwada Kharif & Rabi Crop Calendar & Package Practices (Soybean, Tur, Gram)',
      url: 'https://www.vnmkv.ac.in/',
      publication_date: '2024-06',
      coverage_region: 'Marathwada Region (Latur, Parbhani, Dharashiv, Nanded, Beed)',
      source_type: 'agri_university',
      verification_status: 'verified',
      limitations: 'Regional university guidelines; variety yield depends on timely onset (75-100 mm rainfall), pest incidence, and field drainage.'
    },
    {
      source_code: 'MPKV_RAHURI',
      organization: 'Mahatma Phule Krishi Vidyapeeth (MPKV), Rahuri',
      title: 'Western Maharashtra Rabi Chickpea & Scarcity Zone Guidance',
      url: 'https://mpkv.ac.in/',
      publication_date: '2024-01',
      coverage_region: 'Western Maharashtra & Scarcity Zone (Pune, Ahilyanagar, Solapur, Satara)',
      source_type: 'agri_university',
      verification_status: 'verified',
      limitations: 'Recommended varieties (e.g., Phule Vikram, Digvijay) require adequate residual soil moisture or protective irrigation.'
    },
    {
      source_code: 'PDKV_AKOLA',
      organization: 'Dr. Panjabrao Deshmukh Krishi Vidyapeeth (Dr. PDKV), Akola',
      title: 'Vidarbha Rainfed Soybean & Intercrop Advisory Reference',
      url: 'https://www.pdkv.ac.in/',
      publication_date: '2024-05',
      coverage_region: 'Vidarbha (Akola, Amravati, Nagpur)',
      source_type: 'agri_university',
      verification_status: 'verified',
      limitations: 'Vidarbha zone guidance; applicability to other zones requires local KVK confirmation.'
    },
    {
      source_code: 'BSKKV_DAPOLI',
      organization: 'Dr. Balasaheb Sawant Konkan Krishi Vidyapeeth (Dr. BSKKV), Dapoli',
      title: 'Konkan High-Rainfall Crop Advisory Reference',
      url: 'https://www.dbskkv.org/',
      publication_date: '2024-05',
      coverage_region: 'Konkan Coastal Zone (Ratnagiri, Sindhudurg, Raigad)',
      source_type: 'agri_university',
      verification_status: 'conditional',
      limitations: 'Konkan rice/horticulture portal reference; specific Marathwada applicability is not validated here.'
    },
    {
      source_code: 'DEMO_ILLUSTRATIVE',
      organization: 'K.R.U.S.H.I Synthetic Demonstration Reference',
      title: 'Illustrative Cost & Sample Crop Fixture (Not Agronomic Truth)',
      url: null,
      publication_date: '2026-01',
      coverage_region: 'Demo Only — Not Regionally Validated',
      source_type: 'illustrative_demo',
      verification_status: 'illustrative_demo',
      limitations: 'Synthetic demonstration figures only; never treat illustrative demo rules or sample input ranges as official university yield or profit guarantees.'
    }
  ];

  for (const s of sources) {
    await db.query(
      `INSERT IGNORE INTO source_registry
        (source_code, organization, title, url, publication_date, coverage_region, source_type, verification_status, limitations)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [s.source_code, s.organization, s.title, s.url, s.publication_date, s.coverage_region, s.source_type, s.verification_status, s.limitations]
    );
  }

  const seasons = [
    { season_code: 'Kharif', label_en: 'Kharif (Monsoon)', label_mr: 'खरीप (पावसाळी)', label_hi: 'खरीफ (मानसून)', typical_months: 'June - October' },
    { season_code: 'Rabi', label_en: 'Rabi (Winter)', label_mr: 'रब्बी (हिवाळी)', label_hi: 'रबी (सर्दियाँ)', typical_months: 'October - March' },
    { season_code: 'Summer', label_en: 'Summer', label_mr: 'उन्हाळी', label_hi: 'गर्मी (जायद)', typical_months: 'February - May' },
    { season_code: 'Perennial', label_en: 'Perennial', label_mr: 'बारमाही', label_hi: 'बारहमासी', typical_months: 'Year-round' }
  ];
  for (const sn of seasons) {
    await db.query(
      'INSERT IGNORE INTO crop_seasons (season_code, label_en, label_mr, label_hi, typical_months) VALUES (?, ?, ?, ?, ?)',
      [sn.season_code, sn.label_en, sn.label_mr, sn.label_hi, sn.typical_months]
    );
  }

  const crops = [
    { code: 'soybean', en: 'Soybean', mr: 'सोयाबीन', hi: 'सोयाबीन', cat: 'oilseed', intercrop: 1, seasons: ['Kharif'], icon: 'sprout' },
    { code: 'tur', en: 'Tur (Pigeon Pea)', mr: 'तूर', hi: 'अरहर (तूर)', cat: 'pulse', intercrop: 1, seasons: ['Kharif'], icon: 'trees' },
    { code: 'soybean_tur_4_2', en: 'Soybean + Tur (4:2 Intercrop)', mr: 'सोयाबीन + तूर (४:२ आंतरपीक)', hi: 'सोयाबीन + अरहर (4:2 अंतरफसल)', cat: 'intercrop', intercrop: 1, seasons: ['Kharif'], icon: 'layers' },
    { code: 'gram', en: 'Gram (Chana)', mr: 'हरभरा', hi: 'चना', cat: 'pulse', intercrop: 0, seasons: ['Rabi'], icon: 'bean' },
    { code: 'moog', en: 'Green Gram (Moog)', mr: 'मूग', hi: 'मूंग', cat: 'pulse', intercrop: 1, seasons: ['Kharif'], icon: 'sprout' },
    { code: 'rabi_jowar', en: 'Rabi Sorghum (Jowar)', mr: 'रब्बी ज्वारी', hi: 'रबी ज्वार', cat: 'cereal', intercrop: 0, seasons: ['Rabi'], icon: 'wheat' },
    { code: 'summer_groundnut', en: 'Summer Groundnut', mr: 'उन्हाळी भुईमूग', hi: 'गर्मी मूंगफली', cat: 'oilseed', intercrop: 0, seasons: ['Summer'], icon: 'sun' },
    { code: 'sugarcane', en: 'Sugarcane (High Water)', mr: 'ऊस', hi: 'गन्ना', cat: 'cash_crop', intercrop: 0, seasons: ['Perennial'], icon: 'droplets' },
    { code: 'saffron_demo', en: 'Saffron (Not for Maharashtra)', mr: 'केशर (अप्रमाणित)', hi: 'केसर (अप्रमाणित)', cat: 'other', intercrop: 0, seasons: ['Rabi'], icon: 'alert' }
  ];

  for (const c of crops) {
    await db.query(
      `INSERT IGNORE INTO crop_catalog
        (crop_code, name_en, name_mr, name_hi, category, supports_intercrop, default_seasons_json, icon_key)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [c.code, c.en, c.mr, c.hi, c.cat, c.intercrop, JSON.stringify(c.seasons), c.icon]
    );
  }

  const sourceRows = await db.query('SELECT id, source_code FROM source_registry');
  const sourceByCode = Object.fromEntries(sourceRows.map((r) => [r.source_code, r.id]));
  const cropRows = await db.query('SELECT id, crop_code FROM crop_catalog');
  const cropByCode = Object.fromEntries(cropRows.map((r) => [r.crop_code, r.id]));

  const rules = [
    {
      rule_code: 'LATUR_KHARIF_SOYBEAN_V1',
      crop_code: 'soybean',
      variety: 'MAUS-71, MAUS-81, MAUS-725, JS-335, KDS-726',
      season: 'Kharif',
      state: 'Maharashtra',
      district: 'Latur',
      agro_zone: 'Central Maharashtra Plateau Zone (MH-7)',
      soil_constraints: ['Medium-deep black soil', 'Deep black soil'],
      water_requirement_level: 'rainfed_medium',
      water_mm_min: 500,
      water_mm_max: 700,
      duration_days_min: 90,
      duration_days_max: 110,
      sowing_window: 'Mid-June to Late June (27th-28th SMW after 75-100 mm cumulative rain)',
      harvest_window: 'Late September to Mid-October',
      constraints_text: 'Delayed sowing past mid-July reduces yield; open conservation furrow every 2-4 rows if dry spells occur.',
      cost_min: null,
      cost_max: null,
      cost_origin: 'not_sourced',
      rule_status: 'verified',
      reviewer_status: 'Source-backed (ICAR-CRIDA Latur + VNMKV)',
      source_code: 'VNMKV_PARBHANI',
      limitations: 'Official sowing/variety rule; input costs and market sale prices must be entered by farmer or verified market source.'
    },
    {
      rule_code: 'LATUR_KHARIF_TUR_V1',
      crop_code: 'tur',
      variety: 'BSMR-736, BSMR-853, BDN-708, BDN-711, BDN-2013-2',
      season: 'Kharif',
      state: 'Maharashtra',
      district: 'Latur',
      agro_zone: 'Central Maharashtra Plateau Zone (MH-7)',
      soil_constraints: ['Medium-deep black soil', 'Well-drained soil'],
      water_requirement_level: 'rainfed_low',
      water_mm_min: 450,
      water_mm_max: 650,
      duration_days_min: 160,
      duration_days_max: 175,
      sowing_window: 'Mid-June to July',
      harvest_window: 'December to February',
      constraints_text: 'Avoid waterlogging; post-monsoon pod filling benefits from protective irrigation if dry spell persists.',
      cost_min: null,
      cost_max: null,
      cost_origin: 'not_sourced',
      rule_status: 'verified',
      reviewer_status: 'Source-backed (ICAR-CRIDA Latur + VNMKV)',
      source_code: 'ICAR_CRIDA_LATUR',
      limitations: 'Long-duration crop (~165-170 days); blocks sequential Rabi sowing on the exact same sole-crop plot.'
    },
    {
      rule_code: 'LATUR_KHARIF_SOYBEAN_TUR_INTERCROP_V1',
      crop_code: 'soybean_tur_4_2',
      variety: 'Soybean (MAUS-71/725) + Tur (BDN-711/BSMR-736) 4:2 rows',
      season: 'Kharif',
      state: 'Maharashtra',
      district: 'Latur',
      agro_zone: 'Central Maharashtra Plateau Zone (MH-7)',
      soil_constraints: ['Medium-deep black soil', 'Shallow black soil'],
      water_requirement_level: 'rainfed_medium',
      water_mm_min: 450,
      water_mm_max: 680,
      duration_days_min: 95,
      duration_days_max: 170,
      sowing_window: 'Mid-June to Mid-July (ICAR-CRIDA 4-week delay contingency option)',
      harvest_window: 'Soybean Sept-Oct; Tur Dec-Feb',
      constraints_text: 'Recommended by ICAR-CRIDA Latur contingency plan for risk diversification when monsoon is delayed up to 4 weeks.',
      cost_min: null,
      cost_max: null,
      cost_origin: 'not_sourced',
      rule_status: 'verified',
      reviewer_status: 'Source-backed (ICAR-CRIDA Contingency Plan)',
      source_code: 'ICAR_CRIDA_LATUR',
      limitations: 'Requires careful row spacing (4:2) and dual harvest scheduling.'
    },
    {
      rule_code: 'LATUR_RABI_GRAM_V1',
      crop_code: 'gram',
      variety: 'Phule Vikram, Digvijay, JAKI-9218, Vishal',
      season: 'Rabi',
      state: 'Maharashtra',
      district: 'Latur',
      agro_zone: 'Central Maharashtra Plateau Zone (MH-7)',
      soil_constraints: ['Medium-deep to deep black soil with residual moisture'],
      water_requirement_level: 'supplemental_irrigation',
      water_mm_min: 250,
      water_mm_max: 350,
      duration_days_min: 100,
      duration_days_max: 120,
      sowing_window: 'Second fortnight of October to Early November',
      harvest_window: 'February to March',
      constraints_text: 'Depends on conserved residual soil moisture after Kharif or 1-2 protective irrigations at branching/pod filling.',
      cost_min: null,
      cost_max: null,
      cost_origin: 'not_sourced',
      rule_status: 'verified',
      reviewer_status: 'Source-backed (ICAR-CRIDA + VNMKV + MPKV)',
      source_code: 'VNMKV_PARBHANI',
      limitations: 'Requires checking residual moisture or irrigation availability at sowing.'
    },
    {
      rule_code: 'LATUR_KHARIF_MOOG_CONDITIONAL',
      crop_code: 'moog',
      variety: 'BM-2003-2 (check current local KVK stock)',
      season: 'Kharif',
      state: 'Maharashtra',
      district: 'Latur',
      agro_zone: 'Central Maharashtra Plateau Zone (MH-7)',
      soil_constraints: ['Well-drained light-medium soil'],
      water_requirement_level: 'rainfed_low',
      water_mm_min: 300,
      water_mm_max: 450,
      duration_days_min: 65,
      duration_days_max: 75,
      sowing_window: 'Early onset Kharif (June)',
      harvest_window: 'Late August to September',
      constraints_text: 'Short duration pulse; highly sensitive to late-August rain during pod maturity — requires soil drainage check.',
      cost_min: null,
      cost_max: null,
      cost_origin: 'not_sourced',
      rule_status: 'conditional',
      reviewer_status: 'Conditional — needs drainage & sowing-date check',
      source_code: 'ICAR_CRIDA_LATUR',
      limitations: 'Short sowing window; verify seed availability and field drainage before choosing.'
    },
    {
      rule_code: 'LATUR_SUMMER_GROUNDNUT_DEMO',
      crop_code: 'summer_groundnut',
      variety: 'Illustrative demo reference only',
      season: 'Summer',
      state: 'Maharashtra',
      district: 'Latur',
      agro_zone: 'Demo Illustrative Fixture',
      soil_constraints: ['Light-medium well-drained soil'],
      water_requirement_level: 'high_irrigation',
      water_mm_min: 550,
      water_mm_max: 700,
      duration_days_min: 110,
      duration_days_max: 125,
      sowing_window: 'February (only with verified reliable summer water)',
      harvest_window: 'May - June',
      constraints_text: 'Marked illustrative_demo: cannot be recommended as verified without confirmed reliable summer irrigation & local KVK validation.',
      cost_min: 1800000,
      cost_max: 2400000,
      cost_origin: 'illustrative_demo',
      rule_status: 'illustrative_demo',
      reviewer_status: 'Illustrative demo rule — NOT verified',
      source_code: 'DEMO_ILLUSTRATIVE',
      limitations: 'Synthetic demonstration rule; never treat as validated agronomic advice for Latur.'
    },
    {
      rule_code: 'MAHARASHTRA_SAFFRON_UNAVAILABLE',
      crop_code: 'saffron_demo',
      variety: 'None',
      season: 'Rabi',
      state: 'Maharashtra',
      district: 'Latur',
      agro_zone: 'Not Applicable',
      soil_constraints: null,
      water_requirement_level: 'unknown',
      water_mm_min: null,
      water_mm_max: null,
      duration_days_min: null,
      duration_days_max: null,
      sowing_window: 'Not validated for Maharashtra',
      harvest_window: 'Not validated',
      constraints_text: 'No ICAR-CRIDA or Maharashtra Agricultural University validation exists for Saffron in Latur/Maharashtra.',
      cost_min: null,
      cost_max: null,
      cost_origin: 'not_sourced',
      rule_status: 'unavailable',
      reviewer_status: 'Not validated / Unavailable',
      source_code: 'DEMO_ILLUSTRATIVE',
      limitations: 'Agro-climatically unvalidated for Maharashtra plateau conditions.'
    }
  ];

  for (const r of rules) {
    const cropId = cropByCode[r.crop_code];
    const sourceId = sourceByCode[r.source_code];
    if (!cropId) continue;

    await db.query(
      `INSERT IGNORE INTO crop_rules
        (rule_code, crop_id, variety, season, state, district, agro_zone, soil_constraints_json,
         water_requirement_level, water_mm_min, water_mm_max, duration_days_min, duration_days_max,
         sowing_window, harvest_window, constraints_text, illustrative_cost_per_acre_min_paise,
         illustrative_cost_per_acre_max_paise, cost_origin, rule_status, rule_version, reviewer_status, source_id, limitations)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '1.0', ?, ?, ?)`,
      [
        r.rule_code,
        cropId,
        r.variety,
        r.season,
        r.state,
        r.district,
        r.agro_zone,
        r.soil_constraints ? JSON.stringify(r.soil_constraints) : null,
        r.water_requirement_level,
        r.water_mm_min,
        r.water_mm_max,
        r.duration_days_min,
        r.duration_days_max,
        r.sowing_window,
        r.harvest_window,
        r.constraints_text,
        r.cost_min,
        r.cost_max,
        r.cost_origin,
        r.rule_status,
        r.reviewer_status,
        sourceId,
        r.limitations
      ]
    );
  }
}

export async function seedPhase3FilledPlans(db, filledUserId) {
  const existing = await db.query('SELECT id FROM farm_plans WHERE user_id = ? LIMIT 1', [filledUserId]);
  if (existing.length) return { seeded: false, planId: existing[0].id };

  const farms = await db.query('SELECT id FROM farms WHERE user_id = ? ORDER BY id ASC LIMIT 1', [filledUserId]);
  if (!farms.length) return { seeded: false };
  const farmId = farms[0].id;

  const plots = await db.query('SELECT id, plot_name, normalized_acres FROM plots WHERE user_id = ? AND is_archived = 0 ORDER BY id ASC', [filledUserId]);
  const plotA = plots.find((p) => p.plot_name === 'Plot A');
  const plotB = plots.find((p) => p.plot_name === 'Plot B');
  const plotC = plots.find((p) => p.plot_name === 'Plot C');
  if (!plotA || !plotB || !plotC) return { seeded: false };

  const crops = await db.query('SELECT id, crop_code FROM crop_catalog');
  const cropByCode = Object.fromEntries(crops.map((c) => [c.crop_code, c.id]));

  // Plan 1: Ganesh Patil's Approved Kharif Baseline Plan (10.0 acres across Plot A, B, C)
  const plan1 = await createPlanWithVersion(db, filledUserId, {
    farmId,
    planTitle: 'Kharif 2026-27 Baseline Plan (Soybean + Tur — Sample)',
    season: 'Kharif',
    cropYear: '2026-27',
    objective: 'balance_risk_return',
    targetNetIncomePaise: 12000000, // ₹1,20,000 farmer-selected sample target
    dataOrigin: 'demo_synthetic',
    assumptions: {
      note: 'Sample farmer cost assumptions (illustrative only; actual expenditure depends on local input bills).',
      rainfallAssumption: 'Normal onset (late June)',
      powerAssumption: 'Intermittent pump supply (unconfirmed)'
    },
    allocations: [
      {
        plotId: plotA.id,
        cropId: cropByCode.soybean,
        allocatedAcres: 4.0,
        inputCostPaise: 2400000, // ₹24,000 sample input assumption (₹6,000/ac)
        labourCostPaise: 1600000, // ₹16,000
        irrigationCostPaise: 200000,
        machineryCostPaise: 600000,
        otherCostPaise: 200000,
        costOrigin: 'illustrative_demo',
        expectedYieldQtlPerAcre: 7.0,
        expectedPricePerQtlPaise: 460000 // ₹4,600/qtl sample assumption
      },
      {
        plotId: plotB.id,
        cropId: cropByCode.soybean,
        allocatedAcres: 1.5,
        inputCostPaise: 900000,
        labourCostPaise: 600000,
        irrigationCostPaise: 75000,
        machineryCostPaise: 225000,
        otherCostPaise: 75000,
        costOrigin: 'illustrative_demo',
        expectedYieldQtlPerAcre: 6.8,
        expectedPricePerQtlPaise: 460000
      },
      {
        plotId: plotB.id,
        cropId: cropByCode.tur,
        allocatedAcres: 2.0,
        inputCostPaise: 1100000,
        labourCostPaise: 900000,
        irrigationCostPaise: 100000,
        machineryCostPaise: 300000,
        otherCostPaise: 100000,
        costOrigin: 'illustrative_demo',
        expectedYieldQtlPerAcre: 5.5,
        expectedPricePerQtlPaise: 720000
      },
      {
        plotId: plotC.id,
        cropId: cropByCode.tur,
        allocatedAcres: 2.5,
        inputCostPaise: 1350000,
        labourCostPaise: 1100000,
        irrigationCostPaise: 125000,
        machineryCostPaise: 375000,
        otherCostPaise: 125000,
        costOrigin: 'illustrative_demo',
        expectedYieldQtlPerAcre: 5.2,
        expectedPricePerQtlPaise: 720000
      }
    ]
  });

  await approvePlanVersion(db, filledUserId, plan1.plan.id, plan1.version.id, {
    decisionReason: 'Initial baseline sample approval (10.0 acres balanced between Soybean and Tur)',
    dataOrigin: 'demo_synthetic'
  });

  // Plan 2: Alternative Draft — ICAR-CRIDA 4:2 Soybean+Tur Intercrop Contingency Draft
  await createPlanWithVersion(db, filledUserId, {
    farmId,
    planTitle: 'Alternative Contingency Draft (Soybean + Tur 4:2 Intercrop)',
    season: 'Kharif',
    cropYear: '2026-27',
    objective: 'reduce_loss',
    targetNetIncomePaise: 10500000,
    dataOrigin: 'demo_synthetic',
    assumptions: {
      note: 'ICAR-CRIDA Latur contingency option when monsoon is delayed or mid-season dry spell risk is high.'
    },
    allocations: [
      {
        plotId: plotA.id,
        cropId: cropByCode.soybean_tur_4_2,
        allocatedAcres: 4.0,
        inputCostPaise: 2200000,
        labourCostPaise: 1700000,
        irrigationCostPaise: 150000,
        machineryCostPaise: 550000,
        otherCostPaise: 150000,
        costOrigin: 'illustrative_demo',
        expectedYieldQtlPerAcre: 6.2,
        expectedPricePerQtlPaise: 520000
      },
      {
        plotId: plotB.id,
        cropId: cropByCode.soybean_tur_4_2,
        allocatedAcres: 3.5,
        inputCostPaise: 1925000,
        labourCostPaise: 1450000,
        irrigationCostPaise: 125000,
        machineryCostPaise: 475000,
        otherCostPaise: 125000,
        costOrigin: 'illustrative_demo',
        expectedYieldQtlPerAcre: 6.0,
        expectedPricePerQtlPaise: 520000
      },
      {
        plotId: plotC.id,
        cropId: cropByCode.tur,
        allocatedAcres: 2.5,
        inputCostPaise: 1350000,
        labourCostPaise: 1100000,
        irrigationCostPaise: 100000,
        machineryCostPaise: 350000,
        otherCostPaise: 100000,
        costOrigin: 'illustrative_demo',
        expectedYieldQtlPerAcre: 5.4,
        expectedPricePerQtlPaise: 720000
      }
    ]
  });

  return { seeded: true, planId: plan1.plan.id };
}
