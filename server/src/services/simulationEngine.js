import { AppError } from '../utils/errors.js';
import { sumPaise } from '../utils/money.js';
import { optionalString, validateEnum } from '../utils/validation.js';
import { createPlanWithVersion, approvePlanVersion, evaluateCropFeasibilityForPlot } from './cropPlannerService.js';
import { createSeededRng } from './riskEngine.js';
import { createWeatherProvider } from './weatherProvider.js';
import { recordAuditEvent } from './auditService.js';

export const FIVES_METADATA = {
  moduleName: "F.I.V.E.S. — Farmer's Interactive Virtual Ecosystem Simulation",
  supportingLine: 'A five-star test of agricultural resourcefulness',
  descriptiveSubtitle:
    "Farmer's Interactive Virtual Ecosystem and Scenarios Test for Agricultural Resourcefulness",
  engineVersion: 'fives-1.0-daily'
};

export const FIVES_PRESETS = [
  {
    code: 'baseline_normal',
    label: 'Baseline / Normal Season',
    summary: 'Regular Kharif onset, balanced rains, baseline demo/farmer cost assumptions.',
    defaults: {
      monsoonDelayDays: 0,
      drySpellStartDay: null,
      drySpellDays: 0,
      heavyRainDay: null,
      heavyRainMm: 0,
      waterAvailabilityFactor: 1.0,
      powerShiftImpactPct: 0,
      pestConcernDay: null,
      inputCostChangePct: 0,
      salePriceChangePct: 0
    }
  },
  {
    code: 'delayed_monsoon',
    label: 'Delayed Monsoon (+25 days)',
    summary: 'Onset delayed 25 days; pushes sowing past optimal VNMKV June window.',
    defaults: {
      monsoonDelayDays: 25,
      drySpellStartDay: null,
      drySpellDays: 0,
      heavyRainDay: null,
      heavyRainMm: 0,
      waterAvailabilityFactor: 0.85,
      powerShiftImpactPct: 0,
      pestConcernDay: null,
      inputCostChangePct: 0,
      salePriceChangePct: 0
    }
  },
  {
    code: 'dry_spell',
    label: 'Initial Rain Followed by Dry Spell (18 days)',
    summary: 'Early sowing moisture followed by an 18-day dry gap around flowering (Day 35).',
    defaults: {
      monsoonDelayDays: 5,
      drySpellStartDay: 35,
      drySpellDays: 18,
      heavyRainDay: null,
      heavyRainMm: 0,
      waterAvailabilityFactor: 0.7,
      powerShiftImpactPct: 0,
      pestConcernDay: null,
      inputCostChangePct: 5,
      salePriceChangePct: 0
    }
  },
  {
    code: 'borewell_shortage',
    label: 'Reduced Well / Borewell Availability',
    summary: 'Protective irrigation capacity drops to 55% during mid-season dry gaps.',
    defaults: {
      monsoonDelayDays: 0,
      drySpellStartDay: 40,
      drySpellDays: 10,
      heavyRainDay: null,
      heavyRainMm: 0,
      waterAvailabilityFactor: 0.55,
      powerShiftImpactPct: 0,
      pestConcernDay: null,
      inputCostChangePct: 4,
      salePriceChangePct: 0
    }
  },
  {
    code: 'farm_pond_shortage',
    label: 'Farm-Pond Water Shortage',
    summary: 'Farm pond storage drops early; limits supplementary irrigation to 60%.',
    defaults: {
      monsoonDelayDays: 0,
      drySpellStartDay: 45,
      drySpellDays: 12,
      heavyRainDay: null,
      heavyRainMm: 0,
      waterAvailabilityFactor: 0.6,
      powerShiftImpactPct: 0,
      pestConcernDay: null,
      inputCostChangePct: 0,
      salePriceChangePct: 0
    }
  },
  {
    code: 'power_outage_shift',
    label: 'Agricultural Electricity Outage / Shifted Window',
    summary: 'Feeder interruption / night-shift pumping cuts timely irrigation effectiveness by 35%.',
    defaults: {
      monsoonDelayDays: 0,
      drySpellStartDay: 38,
      drySpellDays: 7,
      heavyRainDay: null,
      heavyRainMm: 0,
      waterAvailabilityFactor: 0.8,
      powerShiftImpactPct: 35,
      pestConcernDay: null,
      inputCostChangePct: 6,
      salePriceChangePct: 0
    }
  },
  {
    code: 'heavy_rain_window',
    label: 'Heavy Rainfall at Sensitive Field Operation',
    summary: '92 mm intense rain event on Day 60 risks field waterlogging & washed spraying.',
    defaults: {
      monsoonDelayDays: 0,
      drySpellStartDay: null,
      drySpellDays: 0,
      heavyRainDay: 60,
      heavyRainMm: 92,
      waterAvailabilityFactor: 1.0,
      powerShiftImpactPct: 0,
      pestConcernDay: null,
      inputCostChangePct: 5,
      salePriceChangePct: 0
    }
  },
  {
    code: 'pest_concern',
    label: 'Farmer-Reported Pest / Disease Concern',
    summary: 'Adds field inspection & KVK advisory check on Day 42 (no fabricated diagnosis/dosage).',
    defaults: {
      monsoonDelayDays: 0,
      drySpellStartDay: null,
      drySpellDays: 0,
      heavyRainDay: null,
      heavyRainMm: 0,
      waterAvailabilityFactor: 1.0,
      powerShiftImpactPct: 0,
      pestConcernDay: 42,
      inputCostChangePct: 6,
      salePriceChangePct: 0
    }
  },
  {
    code: 'input_cost_spike',
    label: 'Fertiliser & Input Cost Increase (+18%)',
    summary: 'Tests margin resilience when seeds/fertiliser/input costs rise 18%.',
    defaults: {
      monsoonDelayDays: 0,
      drySpellStartDay: null,
      drySpellDays: 0,
      heavyRainDay: null,
      heavyRainMm: 0,
      waterAvailabilityFactor: 1.0,
      powerShiftImpactPct: 0,
      pestConcernDay: null,
      inputCostChangePct: 18,
      salePriceChangePct: 0
    }
  },
  {
    code: 'price_drop',
    label: 'Commodity Sale-Price Decrease (-15%)',
    summary: 'Tests net return sensitivity if harvest-time mandi price drops 15%.',
    defaults: {
      monsoonDelayDays: 0,
      drySpellStartDay: null,
      drySpellDays: 0,
      heavyRainDay: null,
      heavyRainMm: 0,
      waterAvailabilityFactor: 1.0,
      powerShiftImpactPct: 0,
      pestConcernDay: null,
      inputCostChangePct: 0,
      salePriceChangePct: -15
    }
  }
];

const CROP_DURATIONS_DAYS = {
  soybean: 100,
  tur: 155,
  'tur (pigeon pea)': 155,
  gram: 105,
  'gram (chana)': 105,
  'soybean + tur (4:2 intercrop)': 135,
  soybean_tur_4_2: 135,
  moog: 70,
  'green gram': 70,
  jowar: 110,
  sorghum: 110,
  groundnut: 115,
  fallow: 0
};

function toIsoDateString(val) {
  if (!val) return '2026-06-15';
  if (val instanceof Date) {
    if (Number.isNaN(val.getTime())) return '2026-06-15';
    const y = val.getFullYear();
    const m = String(val.getMonth() + 1).padStart(2, '0');
    const d = String(val.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return String(val).slice(0, 10);
}

function addDaysIso(startIso, offsetDays) {
  const base = new Date(`${toIsoDateString(startIso)}T00:00:00Z`);
  base.setUTCDate(base.getUTCDate() + Number(offsetDays || 0));
  return base.toISOString().slice(0, 10);
}

function getCropDurationDays(cropName) {
  if (!cropName) return 100;
  const lower = cropName.toLowerCase();
  for (const [k, days] of Object.entries(CROP_DURATIONS_DAYS)) {
    if (lower.includes(k)) return days;
  }
  return 110;
}

function computeCropStage(dayIndex, sowingDay, cropName, croppingPattern) {
  if (!cropName || croppingPattern === 'fallow' || /fallow/i.test(cropName)) {
    return { stage: 'Fallow', progressPct: 0 };
  }
  const daysSinceSow = dayIndex - sowingDay;
  if (daysSinceSow < 0) return { stage: 'Pre-sowing', progressPct: 0 };
  const totalDur = getCropDurationDays(cropName);
  const ratio = Math.min(1, daysSinceSow / Math.max(45, totalDur));
  if (ratio < 0.12) return { stage: 'Germination', progressPct: Math.round(ratio * 100) };
  if (ratio < 0.45) return { stage: 'Vegetative', progressPct: Math.round(ratio * 100) };
  if (ratio < 0.68) return { stage: 'Flowering', progressPct: Math.round(ratio * 100) };
  if (ratio < 0.92) return { stage: 'Pod / Grain Filling', progressPct: Math.round(ratio * 100) };
  return { stage: 'Harvest Ready', progressPct: Math.round(ratio * 100) };
}

/**
 * Pure deterministic seeded F.I.V.E.S. horizon engine.
 * - Preserves snapshots strictly < fromDayIndex when branching forward-only.
 * - Keeps money in integer paise.
 * - Refuses fake water volumes when inputs are missing (`water balance incomplete`).
 * - Keeps 3 probability/confidence measures strictly separate.
 */
export function runDeterministicFivesHorizon({
  startDate = '2026-06-15',
  totalDays = 120,
  mode = 'seeded_demo',
  plots = [],
  initialAllocations = [],
  waterSources = [],
  electricityProfiles = [],
  scenarioConfig = {},
  midRunEvents = [],
  liveObservations = [],
  targetNetIncomePaise = null,
  randomSeed = 202607,
  fromDayIndex = 0,
  priorSnapshots = []
}) {
  const safeStart = String(startDate).slice(0, 10);
  const daysCount = Math.min(180, Math.max(14, Number(totalDays) || 120));
  const seed = Number.isInteger(Number(randomSeed)) ? Number(randomSeed) : 202607;
  const rng = createSeededRng(seed);

  // Clone mutable simulation-only copies of plots & crop blocks
  let activeBlocks = initialAllocations.map((a, idx) => ({
    blockKey: a.blockKey || `blk-${a.plotId || idx}-${idx}`,
    plotId: a.plotId,
    plotName: a.plotName || `Plot ${idx + 1}`,
    plotTotalAcres: Number(a.plotTotalAcres ?? a.allocatedAcres ?? 1),
    arrangement: a.arrangement || 'owned',
    cropName: a.cropName || 'Soybean',
    cropCode: a.cropCode || null,
    variety: a.variety || null,
    croppingPattern: a.croppingPattern || 'sole',
    allocatedAcres: Number(a.allocatedAcres || 1),
    sowingDay: Number(a.sowingDay ?? (Number(scenarioConfig.monsoonDelayDays || 0) > 14 ? 22 : 10)),
    inputCostPaise: a.inputCostPaise !== undefined && a.inputCostPaise !== null ? Number(a.inputCostPaise) : null,
    labourCostPaise: a.labourCostPaise !== undefined && a.labourCostPaise !== null ? Number(a.labourCostPaise) : null,
    irrigationCostPaise: a.irrigationCostPaise !== undefined && a.irrigationCostPaise !== null ? Number(a.irrigationCostPaise) : null,
    machineryCostPaise: a.machineryCostPaise !== undefined && a.machineryCostPaise !== null ? Number(a.machineryCostPaise) : null,
    otherCostPaise: a.otherCostPaise !== undefined && a.otherCostPaise !== null ? Number(a.otherCostPaise) : null,
    expectedYieldQtlPerAcre: a.expectedYieldQtlPerAcre !== undefined && a.expectedYieldQtlPerAcre !== null ? Number(a.expectedYieldQtlPerAcre) : null,
    expectedPricePerQtlPaise: a.expectedPricePerQtlPaise !== undefined && a.expectedPricePerQtlPaise !== null ? Number(a.expectedPricePerQtlPaise) : null,
    costOrigin: a.costOrigin || 'not_enough_data',
    sowingWindow: a.sowingWindow || null,
    ruleValidationStatus: a.ruleValidationStatus || 'verified_feasible',
    pestFlagged: false,
    stressPoints: 0
  }));

  // Determine whether enough water inputs exist for a simplified water balance estimate
  const hasKnownWaterInput =
    Boolean(scenarioConfig.assumeSyntheticWaterBalance) ||
    waterSources.some((w) => w.availability_status && w.availability_status !== 'unknown');

  const snapshots = [];
  let monsoonDelayDays = Math.min(60, Math.max(0, Number(scenarioConfig.monsoonDelayDays || 0)));
  let waterAvailabilityFactor = Math.min(1.2, Math.max(0.1, Number(scenarioConfig.waterAvailabilityFactor ?? 1.0)));
  let powerShiftImpactPct = Math.min(100, Math.max(0, Number(scenarioConfig.powerShiftImpactPct || 0)));
  let inputCostChangePct = Math.min(100, Math.max(-50, Number(scenarioConfig.inputCostChangePct || 0)));
  let salePriceChangePct = Math.min(50, Math.max(-70, Number(scenarioConfig.salePriceChangePct || 0)));
  let soilMoisturePct = hasKnownWaterInput ? 62 : null;
  let cumulativeRainMm = 0;

  const liveDaysHorizon = mode === 'live_input' && liveObservations.length ? Math.min(5, liveObservations.length) : 0;

  for (let d = 0; d <= daysCount; d += 1) {
    const vDate = addDaysIso(safeStart, d);

    // Apply scheduled or mid-run events occurring on day d (even if d < fromDayIndex so running state converges cleanly)
    const dayEvents = midRunEvents.filter((ev) => Number(ev.virtualDayIndex) === d);
    const activeEventLabels = [];

    for (const ev of dayEvents) {
      const p = ev.changedValues || {};
      activeEventLabels.push(ev.title || ev.eventType);

      if (ev.eventType === 'weather_rainfall' && p.rainfallMm !== undefined) {
        cumulativeRainMm = Number((cumulativeRainMm + Number(p.rainfallMm)).toFixed(1));
        if (soilMoisturePct !== null) {
          soilMoisturePct = Math.min(100, Math.round(soilMoisturePct + Number(p.rainfallMm) * 0.45));
        }
      } else if (ev.eventType === 'weather_dry_spell') {
        activeBlocks.forEach((b) => {
          b.stressPoints += 12;
        });
      } else if (ev.eventType === 'weather_delayed_monsoon' && p.monsoonDelayDays !== undefined) {
        monsoonDelayDays = Number(p.monsoonDelayDays);
        activeBlocks.forEach((b) => {
          if (b.sowingDay < monsoonDelayDays) b.sowingDay = monsoonDelayDays;
        });
      } else if (ev.eventType === 'weather_heavy_rain') {
        cumulativeRainMm = Number((cumulativeRainMm + Number(p.rainfallMm || 85)).toFixed(1));
        activeBlocks.forEach((b) => {
          b.stressPoints += 9;
        });
      } else if (ev.eventType === 'water_change' && p.waterAvailabilityFactor !== undefined) {
        waterAvailabilityFactor = Math.min(1.2, Math.max(0.1, Number(p.waterAvailabilityFactor)));
        if (p.assumeSyntheticWaterBalance) {
          soilMoisturePct = soilMoisturePct === null ? Math.round(waterAvailabilityFactor * 60) : soilMoisturePct;
        }
      } else if (ev.eventType === 'power_change' && p.powerShiftImpactPct !== undefined) {
        powerShiftImpactPct = Math.min(100, Math.max(0, Number(p.powerShiftImpactPct)));
      } else if (ev.eventType === 'cost_price_change') {
        if (p.inputCostChangePct !== undefined) inputCostChangePct = Number(p.inputCostChangePct);
        if (p.salePriceChangePct !== undefined) salePriceChangePct = Number(p.salePriceChangePct);
      } else if (ev.eventType === 'pest_concern') {
        activeBlocks.forEach((b) => {
          if (!p.plotId || Number(b.plotId) === Number(p.plotId)) {
            b.pestFlagged = true;
            b.stressPoints += 10;
          }
        });
      } else if (ev.eventType === 'split_plot') {
        const targetPlotId = Number(p.plotId);
        const newSplitAcres = Number(p.newBlockAcres);
        const primary = activeBlocks.find((b) => Number(b.plotId) === targetPlotId);
        if (primary && Number.isFinite(newSplitAcres) && newSplitAcres > 0 && newSplitAcres < primary.allocatedAcres) {
          const remainAcres = Number((primary.allocatedAcres - newSplitAcres).toFixed(4));
          const ratioPrimary = remainAcres / primary.allocatedAcres;
          const ratioSecondary = newSplitAcres / primary.allocatedAcres;

          const baseInput = primary.inputCostPaise;
          const baseLabour = primary.labourCostPaise;

          primary.allocatedAcres = remainAcres;
          if (baseInput !== null) primary.inputCostPaise = Math.round(baseInput * ratioPrimary);
          if (baseLabour !== null) primary.labourCostPaise = Math.round(baseLabour * ratioPrimary);

          activeBlocks.push({
            ...primary,
            blockKey: `split-${targetPlotId}-d${d}-${activeBlocks.length}`,
            cropName: p.newCropName || 'Tur (Pigeon Pea)',
            cropCode: p.newCropCode || null,
            croppingPattern: p.setFallow ? 'fallow' : (p.croppingPattern || 'intercrop'),
            allocatedAcres: newSplitAcres,
            inputCostPaise: p.setFallow ? 0 : (baseInput !== null ? Math.round(baseInput * ratioSecondary) : null),
            labourCostPaise: p.setFallow ? 0 : (baseLabour !== null ? Math.round(baseLabour * ratioSecondary) : null),
            irrigationCostPaise: null,
            machineryCostPaise: null,
            otherCostPaise: null,
            ruleValidationStatus: p.ruleValidationStatus || 'UNVALIDATED_EXPERIMENT'
          });
        }
      } else if (ev.eventType === 'merge_blocks') {
        const targetPlotId = Number(p.plotId);
        const matching = activeBlocks.filter((b) => Number(b.plotId) === targetPlotId);
        if (matching.length > 1) {
          const keeper = matching[0];
          const sumAcres = Number(matching.reduce((s, x) => s + Number(x.allocatedAcres), 0).toFixed(4));
          const totalInput = matching.every((x) => x.inputCostPaise !== null)
            ? sumPaise(matching.map((x) => x.inputCostPaise))
            : keeper.inputCostPaise;
          keeper.allocatedAcres = sumAcres;
          keeper.inputCostPaise = totalInput;
          activeBlocks = [
            ...activeBlocks.filter((b) => Number(b.plotId) !== targetPlotId),
            keeper
          ];
        }
      } else if (ev.eventType === 'change_crop') {
        const targetPlotId = Number(p.plotId);
        activeBlocks.forEach((b) => {
          if (Number(b.plotId) === targetPlotId && (!p.blockKey || b.blockKey === p.blockKey)) {
            if (p.newCropName) b.cropName = p.newCropName;
            if (p.croppingPattern) b.croppingPattern = p.croppingPattern;
            if (p.sowingDay !== undefined) b.sowingDay = Number(p.sowingDay);
            b.ruleValidationStatus = p.ruleValidationStatus || 'UNVALIDATED_EXPERIMENT';
          }
        });
      }
    }

    // Preserve pre-branch historical snapshots verbatim when branching forward
    if (d < fromDayIndex && priorSnapshots[d]) {
      snapshots.push(priorSnapshots[d]);
      continue;
    }

    // Compute daily weather & moisture state
    let weatherState = 'sunny';
    let dailyRainMm = 0;
    let dayProvenance = mode === 'seeded_demo' ? 'DEMO_SYNTHETIC' : 'SIMULATED';

    if (d < liveDaysHorizon && liveObservations[d]) {
      dailyRainMm = Number(liveObservations[d].rainfall_mm || 0);
      dayProvenance = liveObservations[d].is_live ? 'LIVE_INPUT' : 'FORECAST_INPUT';
      weatherState = dailyRainMm >= 50 ? 'heavy_rain' : dailyRainMm > 4 ? 'rain' : 'cloudy';
    } else {
      const inDrySpell =
        scenarioConfig.drySpellStartDay !== null &&
        scenarioConfig.drySpellStartDay !== undefined &&
        d >= Number(scenarioConfig.drySpellStartDay) &&
        d < Number(scenarioConfig.drySpellStartDay) + Number(scenarioConfig.drySpellDays || 0);
      const isHeavyDay = scenarioConfig.heavyRainDay !== null && d === Number(scenarioConfig.heavyRainDay);

      if (isHeavyDay) {
        dailyRainMm = Number(scenarioConfig.heavyRainMm || 92);
        weatherState = 'heavy_rain';
      } else if (inDrySpell) {
        dailyRainMm = 0;
        weatherState = 'dry_spell';
      } else if (d >= monsoonDelayDays) {
        // Reproducible light seasonal shower pattern
        const roll = rng();
        if (roll > 0.72) {
          dailyRainMm = Number((6 + rng() * 14).toFixed(1));
          weatherState = 'rain';
        } else if (roll > 0.45) {
          weatherState = 'cloudy';
        }
      }
    }

    cumulativeRainMm = Number((cumulativeRainMm + dailyRainMm).toFixed(1));

    if (soilMoisturePct !== null) {
      const evapLoss = weatherState === 'dry_spell' ? 2.4 : weatherState === 'sunny' ? 1.5 : 0.7;
      const rainGain = dailyRainMm * 0.65;
      const irrBonus = powerShiftImpactPct < 50 && waterAvailabilityFactor > 0.6 && weatherState === 'dry_spell' ? 1.2 : 0;
      soilMoisturePct = Math.max(8, Math.min(100, Math.round(soilMoisturePct + rainGain + irrBonus - evapLoss)));
    }

    // Apply gradual stress during simulated dry spells or low water/power windows
    if (weatherState === 'dry_spell' && (waterAvailabilityFactor < 0.8 || powerShiftImpactPct > 20)) {
      activeBlocks.forEach((b) => {
        b.stressPoints = Math.min(60, b.stressPoints + 0.8);
      });
    }

    const blockStates = activeBlocks.map((b) => {
      const { stage, progressPct } = computeCropStage(d, b.sowingDay, b.cropName, b.croppingPattern);
      const costDefined =
        b.inputCostPaise !== null ||
        b.labourCostPaise !== null ||
        b.irrigationCostPaise !== null ||
        b.machineryCostPaise !== null ||
        b.otherCostPaise !== null;
      const baseCost = costDefined
        ? sumPaise([
            b.inputCostPaise || 0,
            b.labourCostPaise || 0,
            b.irrigationCostPaise || 0,
            b.machineryCostPaise || 0,
            b.otherCostPaise || 0
          ])
        : null;
      const scaledCost = baseCost !== null ? Math.round(baseCost * (1 + inputCostChangePct / 100)) : null;

      return {
        blockKey: b.blockKey,
        plotId: b.plotId,
        plotName: b.plotName,
        plotTotalAcres: b.plotTotalAcres,
        arrangement: b.arrangement,
        cropName: b.cropName,
        croppingPattern: b.croppingPattern,
        allocatedAcres: b.allocatedAcres,
        stage,
        progressPct,
        pestFlagged: b.pestFlagged,
        stressPoints: Math.round(b.stressPoints),
        ruleValidationStatus: b.ruleValidationStatus,
        projectedCostPaise: scaledCost
      };
    });

    const pendingOps = [];
    if (d === monsoonDelayDays && monsoonDelayDays > 0) pendingOps.push('Sowing / onset adjustment check');
    if (weatherState === 'heavy_rain') pendingOps.push('Pause spraying & verify plot drainage');
    if (weatherState === 'dry_spell') pendingOps.push('Soil-mulch interculture / protective irrigation check');
    if (activeBlocks.some((b) => b.pestFlagged)) pendingOps.push('Document crop symptoms & contact KVK');
    if (d >= daysCount - 7) pendingOps.push('Prepare harvest & storage lot records');

    const totalCostPaise = blockStates.every((b) => b.projectedCostPaise !== null)
      ? sumPaise(blockStates.map((b) => b.projectedCostPaise))
      : null;

    snapshots.push({
      dayIndex: d,
      virtualDate: vDate,
      provenance: dayProvenance,
      weatherState,
      dailyRainMm,
      cumulativeRainMm,
      soilMoisturePct,
      waterBalanceStatus: soilMoisturePct !== null ? 'estimated_simplified' : 'water balance incomplete',
      powerStatus: powerShiftImpactPct > 0 ? `Reduced / shifted (-${powerShiftImpactPct}%)` : (electricityProfiles[0]?.supply_pattern || 'unknown'),
      waterAvailabilityFactor,
      totalCostPaise,
      pendingOperations: pendingOps,
      eventLabels: activeEventLabels,
      blocks: blockStates
    });
  }

  // Final horizon summary + 3 separate probability/confidence measures
  const finalSnap = snapshots[snapshots.length - 1];
  const avgStress = activeBlocks.length
    ? activeBlocks.reduce((s, b) => s + b.stressPoints, 0) / activeBlocks.length
    : 0;
  const yieldStressFactor = Number(
    Math.max(0.35, 1 - Math.min(0.45, avgStress / 100) - (1 - Math.min(1, waterAvailabilityFactor)) * 0.2).toFixed(4)
  );

  const hasCompleteFinancials =
    activeBlocks.length > 0 &&
    activeBlocks.every(
      (b) =>
        (b.inputCostPaise !== null || b.labourCostPaise !== null) &&
        b.expectedYieldQtlPerAcre !== null &&
        b.expectedPricePerQtlPaise !== null
    );

  const totalCostPaise = finalSnap?.totalCostPaise ?? null;
  const expectedGrossRevenuePaise = hasCompleteFinancials
    ? sumPaise(
        activeBlocks.map((b) =>
          Math.round(
            b.allocatedAcres *
              b.expectedYieldQtlPerAcre *
              b.expectedPricePerQtlPaise *
              yieldStressFactor *
              (1 + salePriceChangePct / 100)
          )
        )
      )
    : null;
  const expectedNetReturnPaise =
    totalCostPaise !== null && expectedGrossRevenuePaise !== null
      ? expectedGrossRevenuePaise - totalCostPaise
      : null;

  const missingFactors = [];
  let confScore = 88;
  if (!hasKnownWaterInput) {
    confScore -= 25;
    missingFactors.push('Water volume/level marked unknown — water balance incomplete');
  }
  if (!electricityProfiles.length || electricityProfiles.some((e) => e.verification_status === 'unconfirmed')) {
    confScore -= 15;
    missingFactors.push('Agricultural power schedule unconfirmed');
  }
  if (!hasCompleteFinancials) {
    confScore -= 30;
    missingFactors.push('Yield, expected mandi price, or full cost assumptions missing');
  }
  if (mode === 'seeded_demo') {
    confScore -= 15;
    missingFactors.push('Uses synthetic seeded demo assumptions (not live empirical field telemetry)');
  }
  if (activeBlocks.some((b) => b.ruleValidationStatus === 'UNVALIDATED_EXPERIMENT')) {
    confScore -= 15;
    missingFactors.push('Contains UNVALIDATED EXPERIMENT crop override');
  }
  confScore = Math.max(10, Math.min(95, confScore));

  let targetAchievement = {
    available: false,
    probabilityPct: null,
    targetDefinition: 'Farmer-selected net return target',
    reasonUnavailable: 'Missing yield, expected price, cost assumptions, or rupee target.'
  };
  let financialLoss = {
    available: false,
    probabilityPct: null,
    lossDefinition: 'Revenue less included scenario costs < ₹0',
    reasonUnavailable: 'Cannot calculate financial-loss probability without cost and revenue assumptions.'
  };

  if (hasCompleteFinancials) {
    const mcRng = createSeededRng(seed + 97);
    let lossCount = 0;
    let targetHit = 0;
    const runs = 300;
    for (let i = 0; i < runs; i += 1) {
      const yDraw = 0.8 + (mcRng() + mcRng()) * 0.2;
      const pDraw = 0.85 + (mcRng() + mcRng()) * 0.15;
      const net = Math.round(expectedGrossRevenuePaise * yDraw * pDraw) - totalCostPaise;
      if (net < 0) lossCount += 1;
      if (targetNetIncomePaise !== null && net >= Number(targetNetIncomePaise)) targetHit += 1;
    }
    financialLoss = {
      available: true,
      probabilityPct: Number(((lossCount / runs) * 100).toFixed(1)),
      lossDefinition: 'Simulated revenue minus included plan costs < ₹0.',
      assumptionBasis: 'Seeded virtual-ecosystem draw on scenario assumptions — NOT calibrated actuarial odds.'
    };
    if (targetNetIncomePaise !== null && Number(targetNetIncomePaise) > 0) {
      targetAchievement = {
        available: true,
        probabilityPct: Number(((targetHit / runs) * 100).toFixed(1)),
        targetNetIncomePaise: Number(targetNetIncomePaise),
        targetDefinition: `Net return >= ₹${Math.round(Number(targetNetIncomePaise) / 100).toLocaleString('en-IN')}`
      };
    } else {
      targetAchievement.reasonUnavailable = 'No target rupee amount selected for this simulation.';
    }
  }

  let riskBand = 'Lower';
  if (!hasCompleteFinancials && avgStress < 5) riskBand = 'Unknown';
  else if (avgStress >= 24 || inputCostChangePct >= 15 || salePriceChangePct <= -15 || (expectedNetReturnPaise !== null && expectedNetReturnPaise < 0)) {
    riskBand = 'Elevated';
  } else if (avgStress >= 10 || monsoonDelayDays >= 20 || waterAvailabilityFactor < 0.8) {
    riskBand = 'Moderate';
  }

  return {
    engineVersion: FIVES_METADATA.engineVersion,
    randomSeed: seed,
    startDate: safeStart,
    totalDays: daysCount,
    snapshots,
    resultSummary: {
      riskBand,
      yieldStressFactor,
      waterBalanceSummary: {
        status: finalSnap?.waterBalanceStatus || 'water balance incomplete',
        finalSoilMoisturePct: finalSnap?.soilMoisturePct ?? null,
        cumulativeRainMm: finalSnap?.cumulativeRainMm ?? 0,
        note: hasKnownWaterInput
          ? 'Simplified soil-moisture indicator based on farmer/scenario assumptions — not a volumetric well gauge.'
          : 'Water quantities marked unknown — water balance incomplete.'
      },
      costRevenueSummary: {
        totalCostPaise,
        expectedGrossRevenuePaise,
        expectedNetReturnPaise
      },
      threeMeasures: {
        targetAchievement,
        financialLoss,
        modelConfidence: {
          scorePct: confScore,
          band: confScore >= 70 ? 'Moderate Evidence' : confScore >= 45 ? 'Limited Evidence' : 'Low Evidence',
          label: 'Evidence & data completeness — NOT a crop success probability',
          missingFactors
        }
      },
      limitationsText:
        'SIMULATED DECISION SUPPORT ONLY. Never a guarantee of yield, rainfall, water volume, market price, or income. Live records remain separate unless explicitly applied.'
    }
  };
}

export async function getFivesBootstrap(db, userId, env) {
  const farms = await db.query('SELECT * FROM farms WHERE user_id = ? ORDER BY id ASC LIMIT 1', [userId]);
  const plots = await db.query('SELECT * FROM plots WHERE user_id = ? AND is_archived = 0 ORDER BY id ASC', [userId]);
  const waterSources = await db.query('SELECT * FROM water_sources WHERE user_id = ? ORDER BY id ASC', [userId]);
  const electricityProfiles = await db.query('SELECT * FROM electricity_profiles WHERE user_id = ? ORDER BY id ASC', [userId]);
  const plans = await db.query(
    "SELECT fp.*, pv.id AS version_id, pv.version_number FROM farm_plans fp LEFT JOIN plan_versions pv ON pv.id = fp.current_version_id WHERE fp.user_id = ? ORDER BY FIELD(fp.status,'approved','draft','archived'), fp.updated_at DESC",
    [userId]
  );
  const sessions = await db.query(
    'SELECT * FROM simulation_sessions WHERE user_id = ? ORDER BY updated_at DESC LIMIT 10',
    [userId]
  );

  const normalizedSessions = sessions.map((s) => ({
    ...s,
    virtual_start_date: toIsoDateString(s.virtual_start_date),
    virtual_current_date: toIsoDateString(s.virtual_current_date),
    virtual_end_date: toIsoDateString(s.virtual_end_date)
  }));

  const weatherProvider = createWeatherProvider(env);
  const liveWeatherStatus = await weatherProvider.fetchLiveDistrictWeather({
    district: farms[0]?.district || 'Latur',
    taluka: farms[0]?.taluka || null,
    pinCode: farms[0]?.pin_code || null
  });

  const crops = await db.query('SELECT id, crop_code, name_en, name_mr, name_hi FROM crop_catalog ORDER BY id ASC');

  return {
    metadata: FIVES_METADATA,
    presets: FIVES_PRESETS,
    crops,
    farm: farms[0] || null,
    plots,
    waterSources,
    electricityProfiles,
    plans,
    sessions: normalizedSessions,
    liveWeatherStatus
  };
}

async function resolveInitialSimulationSetup(db, userId, payload) {
  const requestedMode = validateEnum(
    payload.mode || 'seeded_demo',
    new Set(['seeded_demo', 'my_farm', 'live_input', 'temporary_test']),
    'mode'
  );

  if (requestedMode === 'temporary_test') {
    const customPlots = Array.isArray(payload.customPlots) && payload.customPlots.length
      ? payload.customPlots
      : [
          { plotId: null, plotName: 'Test Plot 1', normalizedAcres: 3.0, arrangement: 'owned' },
          { plotId: null, plotName: 'Test Plot 2', normalizedAcres: 2.0, arrangement: 'leased' }
        ];
    const allocations = customPlots.map((p, idx) => ({
      blockKey: `temp-${idx}`,
      plotId: idx + 1,
      plotName: optionalString(p.plotName, 80) || `Test Plot ${idx + 1}`,
      plotTotalAcres: Number(p.normalizedAcres || 2),
      arrangement: p.arrangement || 'owned',
      cropName: p.cropName || 'Soybean',
      croppingPattern: 'sole',
      allocatedAcres: Number(p.normalizedAcres || 2),
      inputCostPaise: p.inputCostRupees ? Math.round(Number(p.inputCostRupees) * 100) : null,
      expectedYieldQtlPerAcre: p.expectedYieldQtlPerAcre ? Number(p.expectedYieldQtlPerAcre) : null,
      expectedPricePerQtlPaise: p.expectedPricePerQtlRupees ? Math.round(Number(p.expectedPricePerQtlRupees) * 100) : null,
      ruleValidationStatus: 'UNVALIDATED_EXPERIMENT'
    }));
    return {
      mode: 'temporary_test',
      farmId: null,
      basePlanVersionId: null,
      plots: allocations.map((a) => ({ id: a.plotId, plot_name: a.plotName, normalized_acres: a.plotTotalAcres })),
      allocations,
      waterSources: payload.assumeSyntheticWaterBalance ? [{ availability_status: 'limited', quantity_status: 'estimated' }] : [],
      electricityProfiles: [{ verification_status: 'unconfirmed', supply_pattern: 'unknown' }],
      targetNetIncomePaise: payload.targetNetIncomeRupees ? Math.round(Number(payload.targetNetIncomeRupees) * 100) : null
    };
  }

  // For seeded_demo when user is not filled demo OR directly requesting filled demo preview, load saved farm or synthetic Latur fixture
  let farmRows = await db.query('SELECT * FROM farms WHERE user_id = ? ORDER BY id ASC LIMIT 1', [userId]);
  let targetOwnerId = userId;

  if (requestedMode === 'seeded_demo') {
    const filledUser = await db.query("SELECT id FROM users WHERE is_demo = 1 AND demo_variant = 'filled' LIMIT 1");
    if (filledUser.length) {
      targetOwnerId = filledUser[0].id;
      farmRows = await db.query('SELECT * FROM farms WHERE user_id = ? ORDER BY id ASC LIMIT 1', [targetOwnerId]);
    }
  }

  if (!farmRows.length) {
    throw new AppError(400, 'NO_FARM', 'Complete farm profile or choose Temporary Test Farm to start F.I.V.E.S.');
  }
  const farm = farmRows[0];
  const plots = await db.query('SELECT * FROM plots WHERE user_id = ? AND is_archived = 0 ORDER BY id ASC', [targetOwnerId]);
  const waterSources = await db.query('SELECT * FROM water_sources WHERE user_id = ?', [targetOwnerId]);
  const electricityProfiles = await db.query('SELECT * FROM electricity_profiles WHERE user_id = ?', [targetOwnerId]);

  const planId = payload.basePlanId ? Number(payload.basePlanId) : null;
  const plans = planId
    ? await db.query('SELECT * FROM farm_plans WHERE id = ? AND user_id = ? LIMIT 1', [planId, targetOwnerId])
    : await db.query("SELECT * FROM farm_plans WHERE user_id = ? ORDER BY FIELD(status,'approved','draft','archived'), updated_at DESC LIMIT 1", [targetOwnerId]);

  const chosenPlan = plans[0] || null;
  let allocations = [];

  if (chosenPlan?.current_version_id) {
    const rows = await db.query(
      `SELECT ppa.*, p.plot_name, p.normalized_acres AS plot_total_acres, p.cultivation_arrangement, cc.name_en AS crop_name_en, cc.crop_code
       FROM plan_plot_allocations ppa
       INNER JOIN plots p ON p.id = ppa.plot_id
       LEFT JOIN crop_catalog cc ON cc.id = ppa.crop_id
       WHERE ppa.plan_version_id = ?`,
      [chosenPlan.current_version_id]
    );
    allocations = rows.map((r, i) => ({
      blockKey: `plan-${r.plot_id}-${i}`,
      plotId: r.plot_id,
      plotName: r.plot_name,
      plotTotalAcres: Number(r.plot_total_acres),
      arrangement: r.cultivation_arrangement,
      cropName: r.crop_name_en || r.custom_crop_name || 'Soybean',
      cropCode: r.crop_code || null,
      croppingPattern: 'sole',
      allocatedAcres: Number(r.allocated_acres),
      inputCostPaise: r.input_cost_paise !== null ? Number(r.input_cost_paise) : null,
      labourCostPaise: r.labour_cost_paise !== null ? Number(r.labour_cost_paise) : null,
      irrigationCostPaise: r.irrigation_cost_paise !== null ? Number(r.irrigation_cost_paise) : null,
      machineryCostPaise: r.machinery_cost_paise !== null ? Number(r.machinery_cost_paise) : null,
      otherCostPaise: r.other_cost_paise !== null ? Number(r.other_cost_paise) : null,
      expectedYieldQtlPerAcre: r.expected_yield_qtl_per_acre !== null ? Number(r.expected_yield_qtl_per_acre) : null,
      expectedPricePerQtlPaise: r.expected_price_per_qtl_paise !== null ? Number(r.expected_price_per_qtl_paise) : null,
      costOrigin: r.cost_origin,
      sowingWindow: r.sowing_window,
      ruleValidationStatus: r.feasibility_status || 'verified_feasible'
    }));
  } else if (plots.length) {
    allocations = plots.map((p, i) => ({
      blockKey: `plot-${p.id}-${i}`,
      plotId: p.id,
      plotName: p.plot_name,
      plotTotalAcres: Number(p.normalized_acres),
      arrangement: p.cultivation_arrangement,
      cropName: payload.defaultCropName || 'Soybean',
      croppingPattern: 'sole',
      allocatedAcres: Number(p.normalized_acres),
      inputCostPaise: null,
      expectedYieldQtlPerAcre: null,
      expectedPricePerQtlPaise: null,
      costOrigin: 'not_enough_data',
      ruleValidationStatus: 'conditional'
    }));
  }

  return {
    mode: requestedMode,
    farmId: requestedMode === 'seeded_demo' && targetOwnerId !== userId ? null : farm.id,
    basePlanVersionId: requestedMode === 'seeded_demo' && targetOwnerId !== userId ? null : (chosenPlan?.current_version_id || null),
    plots,
    allocations,
    waterSources,
    electricityProfiles,
    targetNetIncomePaise: payload.targetNetIncomeRupees
      ? Math.round(Number(payload.targetNetIncomeRupees) * 100)
      : (chosenPlan?.target_net_income_paise ?? null)
  };
}

export async function createFivesSession(db, userId, env, payload = {}) {
  const setup = await resolveInitialSimulationSetup(db, userId, payload);
  const preset = FIVES_PRESETS.find((p) => p.code === payload.presetCode) || FIVES_PRESETS[0];
  const scenarioConfig = {
    ...preset.defaults,
    ...(payload.scenarioOverrides || {}),
    assumeSyntheticWaterBalance:
      payload.assumeSyntheticWaterBalance !== undefined
        ? Boolean(payload.assumeSyntheticWaterBalance)
        : setup.mode === 'seeded_demo'
  };

  const startDate = String(payload.startDate || '2026-06-15').slice(0, 10);
  const totalDays = Math.min(180, Math.max(14, Number(payload.totalDays || 120)));
  const randomSeed = Number.isInteger(Number(payload.randomSeed)) ? Number(payload.randomSeed) : 202607;
  const endDate = addDaysIso(startDate, totalDays);

  let liveObservations = [];
  if (setup.mode === 'live_input') {
    liveObservations = await db.query(
      'SELECT rainfall_mm, is_live, observed_or_issued_at FROM weather_records WHERE user_id = ? ORDER BY retrieved_at DESC LIMIT 5',
      [userId]
    );
  }

  const horizon = runDeterministicFivesHorizon({
    startDate,
    totalDays,
    mode: setup.mode,
    plots: setup.plots,
    initialAllocations: setup.allocations,
    waterSources: setup.waterSources,
    electricityProfiles: setup.electricityProfiles,
    scenarioConfig,
    midRunEvents: [],
    liveObservations,
    targetNetIncomePaise: setup.targetNetIncomePaise,
    randomSeed
  });

  const sessionId = await db.withTransaction(async (txDb) => {
    const sessRes = await txDb.query(
      `INSERT INTO simulation_sessions
        (user_id, farm_id, base_plan_version_id, title, mode, status, virtual_start_date, virtual_current_date,
         virtual_end_date, current_day_index, total_days, step_mode, speed_multiplier, random_seed, engine_version)
       VALUES (?, ?, ?, ?, ?, 'paused', ?, ?, ?, 0, ?, 'daily', 1, ?, ?)`,
      [
        userId,
        setup.farmId,
        setup.basePlanVersionId,
        optionalString(payload.title, 180) || `F.I.V.E.S. — ${preset.label}`,
        setup.mode,
        startDate,
        startDate,
        endDate,
        horizon.totalDays,
        horizon.randomSeed,
        horizon.engineVersion
      ]
    );
    const sid = sessRes.insertId;

    const verRes = await txDb.query(
      `INSERT INTO simulation_versions
        (session_id, user_id, version_number, parent_version_id, branch_from_day_index, branch_virtual_date,
         label, input_snapshot_json, provenance_json, is_active)
       VALUES (?, ?, 1, NULL, 0, ?, 'Baseline v1', ?, ?, 1)`,
      [
        sid,
        userId,
        startDate,
        JSON.stringify({
          mode: setup.mode,
          startDate,
          totalDays: horizon.totalDays,
          randomSeed: horizon.randomSeed,
          scenarioConfig,
          targetNetIncomePaise: setup.targetNetIncomePaise,
          plots: setup.plots,
          allocations: setup.allocations,
          waterSources: setup.waterSources,
          electricityProfiles: setup.electricityProfiles
        }),
        JSON.stringify({
          mode: setup.mode,
          weatherSource: setup.mode === 'live_input' ? 'Live / Forecast where connected; remainder SIMULATED' : 'SIMULATED / DEMO SYNTHETIC',
          locationConfirmed: Boolean(payload.locationConfirmed)
        })
      ]
    );
    const vid = verRes.insertId;

    await txDb.query(
      `INSERT INTO simulation_events
        (session_id, version_id, user_id, virtual_day_index, virtual_date, event_type, title, changed_values_json, data_origin, user_confirmed)
       VALUES (?, ?, ?, 0, ?, 'session_initialized', ?, ?, ?, 1)`,
      [
        sid,
        vid,
        userId,
        startDate,
        `Initialized F.I.V.E.S. (${preset.label})`,
        JSON.stringify(scenarioConfig),
        setup.mode === 'seeded_demo' ? 'demo_synthetic' : 'simulated'
      ]
    );

    for (const snap of horizon.snapshots) {
      await txDb.query(
        `INSERT INTO simulation_snapshots (session_id, version_id, user_id, day_index, virtual_date, state_json)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [sid, vid, userId, snap.dayIndex, snap.virtualDate, JSON.stringify(snap)]
      );
    }

    await txDb.query(
      `INSERT INTO simulation_results
        (session_id, version_id, user_id, risk_band, baseline_comparison_json, three_measures_json,
         water_balance_summary_json, cost_revenue_summary_json, limitations_text)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        sid,
        vid,
        userId,
        horizon.resultSummary.riskBand,
        JSON.stringify(horizon.resultSummary.costRevenueSummary),
        JSON.stringify(horizon.resultSummary.threeMeasures),
        JSON.stringify(horizon.resultSummary.waterBalanceSummary),
        JSON.stringify(horizon.resultSummary.costRevenueSummary),
        horizon.resultSummary.limitationsText
      ]
    );

    return sid;
  });

  return getFivesSessionDetail(db, userId, sessionId);
}

export async function getFivesSessionDetail(db, userId, sessionId) {
  const sessRows = await db.query(
    'SELECT * FROM simulation_sessions WHERE id = ? AND user_id = ? LIMIT 1',
    [sessionId, userId]
  );
  if (!sessRows.length) {
    throw new AppError(404, 'NOT_FOUND', 'F.I.V.E.S. simulation session not found.');
  }
  const session = {
    ...sessRows[0],
    virtual_start_date: toIsoDateString(sessRows[0].virtual_start_date),
    virtual_current_date: toIsoDateString(sessRows[0].virtual_current_date),
    virtual_end_date: toIsoDateString(sessRows[0].virtual_end_date)
  };

  const versions = await db.query(
    'SELECT * FROM simulation_versions WHERE session_id = ? AND user_id = ? ORDER BY version_number ASC',
    [sessionId, userId]
  );
  const activeVersion = versions.find((v) => v.is_active) || versions[versions.length - 1];
  const baselineVersion = versions[0];

  const events = await db.query(
    'SELECT * FROM simulation_events WHERE session_id = ? AND version_id = ? ORDER BY virtual_day_index ASC, id ASC',
    [sessionId, activeVersion.id]
  );

  const snapRows = await db.query(
    'SELECT day_index, virtual_date, state_json FROM simulation_snapshots WHERE session_id = ? AND version_id = ? ORDER BY day_index ASC',
    [sessionId, activeVersion.id]
  );
  const snapshots = snapRows.map((r) => (typeof r.state_json === 'string' ? JSON.parse(r.state_json) : r.state_json));

  const resRows = await db.query(
    'SELECT * FROM simulation_results WHERE session_id = ? AND version_id IN (?, ?) ORDER BY version_id ASC',
    [sessionId, baselineVersion.id, activeVersion.id]
  );
  const baselineResult = resRows.find((r) => r.version_id === baselineVersion.id) || resRows[0];
  const activeResult = resRows.find((r) => r.version_id === activeVersion.id) || resRows[resRows.length - 1];

  const parseJson = (v) => (typeof v === 'string' ? JSON.parse(v) : v);

  return {
    metadata: FIVES_METADATA,
    isSimulated: true,
    session,
    versions: versions.map((v) => ({
      id: v.id,
      versionNumber: v.version_number,
      parentVersionId: v.parent_version_id,
      branchFromDayIndex: v.branch_from_day_index,
      branchVirtualDate: toIsoDateString(v.branch_virtual_date),
      label: v.label,
      isActive: Boolean(v.is_active),
      provenance: parseJson(v.provenance_json)
    })),
    activeVersion: {
      id: activeVersion.id,
      versionNumber: activeVersion.version_number,
      label: activeVersion.label,
      branchFromDayIndex: activeVersion.branch_from_day_index
    },
    events: events.map((e) => ({
      id: e.id,
      virtualDayIndex: e.virtual_day_index,
      virtualDate: toIsoDateString(e.virtual_date),
      eventType: e.event_type,
      title: e.title,
      changedValues: parseJson(e.changed_values_json),
      before: e.before_json ? parseJson(e.before_json) : null,
      after: e.after_json ? parseJson(e.after_json) : null,
      dataOrigin: e.data_origin
    })),
    snapshots,
    currentSnapshot: snapshots[session.current_day_index] || snapshots[0] || null,
    baselineResult: baselineResult
      ? {
          riskBand: baselineResult.risk_band,
          costRevenueSummary: parseJson(baselineResult.cost_revenue_summary_json),
          threeMeasures: parseJson(baselineResult.three_measures_json),
          waterBalanceSummary: parseJson(baselineResult.water_balance_summary_json)
        }
      : null,
    activeResult: activeResult
      ? {
          riskBand: activeResult.risk_band,
          costRevenueSummary: parseJson(activeResult.cost_revenue_summary_json),
          threeMeasures: parseJson(activeResult.three_measures_json),
          waterBalanceSummary: parseJson(activeResult.water_balance_summary_json),
          limitationsText: activeResult.limitations_text
        }
      : null
  };
}

export async function controlFivesSession(db, userId, sessionId, payload = {}) {
  const detail = await getFivesSessionDetail(db, userId, sessionId);
  const sess = detail.session;
  const action = validateEnum(
    payload.action,
    new Set(['pause', 'resume', 'step_day', 'step_week', 'jump_day', 'set_speed', 'restart_baseline']),
    'action'
  );

  let nextStatus = sess.status;
  let nextDay = Number(sess.current_day_index);
  let nextSpeed = Number(sess.speed_multiplier || 1);

  if (action === 'pause') nextStatus = 'paused';
  else if (action === 'resume') nextStatus = 'running';
  else if (action === 'step_day') {
    nextDay = Math.min(sess.total_days, nextDay + 1);
    if (nextDay >= sess.total_days) nextStatus = 'completed';
  } else if (action === 'step_week') {
    nextDay = Math.min(sess.total_days, nextDay + 7);
    if (nextDay >= sess.total_days) nextStatus = 'completed';
  } else if (action === 'jump_day') {
    nextDay = Math.min(sess.total_days, Math.max(0, Number(payload.dayIndex || 0)));
    if (nextDay >= sess.total_days) nextStatus = 'completed';
    else if (nextStatus === 'completed') nextStatus = 'paused';
  } else if (action === 'set_speed') {
    const sp = Number(payload.speedMultiplier);
    if ([1, 3, 7].includes(sp)) nextSpeed = sp;
  } else if (action === 'restart_baseline') {
    nextDay = 0;
    nextStatus = 'paused';
    const baseVer = detail.versions[0];
    await db.query('UPDATE simulation_versions SET is_active = CASE WHEN id = ? THEN 1 ELSE 0 END WHERE session_id = ? AND user_id = ?', [
      baseVer.id,
      sessionId,
      userId
    ]);
  }

  const nextDate = addDaysIso(sess.virtual_start_date, nextDay);
  await db.query(
    `UPDATE simulation_sessions
     SET status = ?, current_day_index = ?, virtual_current_date = ?, speed_multiplier = ?
     WHERE id = ? AND user_id = ?`,
    [nextStatus, nextDay, nextDate, nextSpeed, sessionId, userId]
  );

  return getFivesSessionDetail(db, userId, sessionId);
}

export async function applyMidRunBranchEvent(db, userId, sessionId, payload = {}) {
  const detail = await getFivesSessionDetail(db, userId, sessionId);
  const sess = detail.session;
  const activeVerRows = await db.query(
    'SELECT * FROM simulation_versions WHERE id = ? AND user_id = ? LIMIT 1',
    [detail.activeVersion.id, userId]
  );
  const activeVer = activeVerRows[0];
  const baseSnapshotInput = typeof activeVer.input_snapshot_json === 'string'
    ? JSON.parse(activeVer.input_snapshot_json)
    : activeVer.input_snapshot_json;

  const branchDay = Math.min(
    sess.total_days,
    Math.max(0, Number(payload.virtualDayIndex ?? sess.current_day_index))
  );
  const branchDate = addDaysIso(sess.virtual_start_date, branchDay);
  const currentDaySnap = detail.snapshots[branchDay] || detail.snapshots[0];

  const eventType = validateEnum(
    payload.eventType,
    new Set([
      'weather_rainfall',
      'weather_delayed_monsoon',
      'weather_dry_spell',
      'weather_heavy_rain',
      'water_change',
      'power_change',
      'cost_price_change',
      'pest_concern',
      'split_plot',
      'merge_blocks',
      'change_crop'
    ]),
    'eventType'
  );

  const changedValues = { ...(payload.changedValues || {}) };
  let dataOrigin = 'simulated';

  // Validate plot split totals strictly against parent plot area
  if (eventType === 'split_plot') {
    const plotId = Number(changedValues.plotId);
    const splitAcres = Number(changedValues.newBlockAcres);
    const matchingBlocks = (currentDaySnap?.blocks || []).filter((b) => Number(b.plotId) === plotId);
    if (!matchingBlocks.length) {
      throw new AppError(400, 'PLOT_NOT_FOUND', 'Target plot not found in simulation.');
    }
    const maxParentAcres = Number(matchingBlocks[0].plotTotalAcres);
    const primaryAcres = Number(matchingBlocks[0].allocatedAcres);
    if (!Number.isFinite(splitAcres) || splitAcres <= 0 || splitAcres >= primaryAcres) {
      throw new AppError(
        409,
        'BLOCK_EXCEEDS_PLOT',
        `Split block area (${splitAcres} ac) must be positive and smaller than remaining block (${primaryAcres} ac of ${maxParentAcres} ac plot).`
      );
    }
  }

  // Check crop_rules on crop switch / split
  let ruleCheckNote = null;
  if ((eventType === 'change_crop' || eventType === 'split_plot') && changedValues.newCropName) {
    const cropRows = await db.query(
      'SELECT cr.*, sr.organization AS source_organization, sr.title AS source_title, sr.publication_date FROM crop_rules cr INNER JOIN crop_catalog cc ON cc.id = cr.crop_id LEFT JOIN source_registry sr ON sr.id = cr.source_id WHERE LOWER(cc.name_en) LIKE ? LIMIT 1',
      [`%${String(changedValues.newCropName).toLowerCase()}%`]
    );
    const farm = await db.query('SELECT district FROM farms WHERE id = ? LIMIT 1', [sess.farm_id]);
    const district = farm[0]?.district || 'Latur';
    const evalRes = evaluateCropFeasibilityForPlot({
      cropRule: cropRows[0] || null,
      customCropName: changedValues.newCropName,
      plot: { soil_type: null },
      waterSources: baseSnapshotInput.waterSources || [],
      district,
      season: 'Kharif'
    });
    ruleCheckNote = evalRes.explanation;
    if (evalRes.feasibilityStatus !== 'verified_feasible') {
      changedValues.ruleValidationStatus = 'UNVALIDATED_EXPERIMENT';
      dataOrigin = 'unvalidated_experiment';
    } else {
      changedValues.ruleValidationStatus = 'verified_feasible';
    }
  }

  const nextEvents = [
    ...detail.events.map((e) => ({
      virtualDayIndex: e.virtualDayIndex,
      virtualDate: e.virtualDate,
      eventType: e.eventType,
      title: e.title,
      changedValues: e.changedValues,
      dataOrigin: e.dataOrigin
    })),
    {
      virtualDayIndex: branchDay,
      virtualDate: branchDate,
      eventType,
      title: optionalString(payload.title, 180) || `${eventType.replace('_', ' ')} from ${branchDate}`,
      changedValues,
      dataOrigin
    }
  ];

  const backdated = payload.backdatedConfirmed === true;
  const horizon = runDeterministicFivesHorizon({
    startDate: baseSnapshotInput.startDate,
    totalDays: baseSnapshotInput.totalDays,
    mode: baseSnapshotInput.mode,
    plots: baseSnapshotInput.plots,
    initialAllocations: baseSnapshotInput.allocations,
    waterSources: baseSnapshotInput.waterSources,
    electricityProfiles: baseSnapshotInput.electricityProfiles,
    scenarioConfig: baseSnapshotInput.scenarioConfig,
    midRunEvents: nextEvents,
    targetNetIncomePaise: baseSnapshotInput.targetNetIncomePaise,
    randomSeed: baseSnapshotInput.randomSeed,
    fromDayIndex: backdated ? 0 : branchDay,
    priorSnapshots: detail.snapshots
  });

  const nextVerNumber = Math.max(...detail.versions.map((v) => v.versionNumber)) + 1;

  await db.withTransaction(async (txDb) => {
    await txDb.query('UPDATE simulation_versions SET is_active = 0 WHERE session_id = ? AND user_id = ?', [sessionId, userId]);
    const verRes = await txDb.query(
      `INSERT INTO simulation_versions
        (session_id, user_id, version_number, parent_version_id, branch_from_day_index, branch_virtual_date,
         label, input_snapshot_json, provenance_json, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
      [
        sessionId,
        userId,
        nextVerNumber,
        activeVer.id,
        branchDay,
        branchDate,
        `Branch v${nextVerNumber} (${branchDate})`,
        JSON.stringify(baseSnapshotInput),
        JSON.stringify({
          mode: baseSnapshotInput.mode,
          branchDate,
          forwardOnly: !backdated,
          ruleCheckNote
        })
      ]
    );
    const newVid = verRes.insertId;

    for (const ev of nextEvents) {
      await txDb.query(
        `INSERT INTO simulation_events
          (session_id, version_id, user_id, virtual_day_index, virtual_date, event_type, title, changed_values_json, before_json, after_json, data_origin, user_confirmed)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        [
          sessionId,
          newVid,
          userId,
          ev.virtualDayIndex,
          ev.virtualDate,
          ev.eventType,
          ev.title,
          JSON.stringify(ev.changedValues),
          ev.virtualDayIndex === branchDay ? JSON.stringify({ costPaise: currentDaySnap?.totalCostPaise ?? null, rainMm: currentDaySnap?.cumulativeRainMm ?? 0 }) : null,
          ev.virtualDayIndex === branchDay ? JSON.stringify(changedValues) : null,
          ev.dataOrigin || 'simulated'
        ]
      );
    }

    for (const snap of horizon.snapshots) {
      await txDb.query(
        `INSERT INTO simulation_snapshots (session_id, version_id, user_id, day_index, virtual_date, state_json)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [sessionId, newVid, userId, snap.dayIndex, snap.virtualDate, JSON.stringify(snap)]
      );
    }

    await txDb.query(
      `INSERT INTO simulation_results
        (session_id, version_id, user_id, risk_band, baseline_comparison_json, three_measures_json,
         water_balance_summary_json, cost_revenue_summary_json, limitations_text)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        sessionId,
        newVid,
        userId,
        horizon.resultSummary.riskBand,
        JSON.stringify(horizon.resultSummary.costRevenueSummary),
        JSON.stringify(horizon.resultSummary.threeMeasures),
        JSON.stringify(horizon.resultSummary.waterBalanceSummary),
        JSON.stringify(horizon.resultSummary.costRevenueSummary),
        horizon.resultSummary.limitationsText
      ]
    );

    await txDb.query(
      'UPDATE simulation_sessions SET current_day_index = ?, virtual_current_date = ? WHERE id = ? AND user_id = ?',
      [branchDay, branchDate, sessionId, userId]
    );
  });

  const updated = await getFivesSessionDetail(db, userId, sessionId);
  return { ...updated, ruleCheckNote };
}

export async function applyFivesBranchToFarmPlan(db, userId, sessionId, { confirm, decisionReason } = {}) {
  if (confirm !== true) {
    throw new AppError(400, 'CONFIRMATION_REQUIRED', 'Farmer confirmation is required before modifying saved farm plans.');
  }
  const detail = await getFivesSessionDetail(db, userId, sessionId);
  const sess = detail.session;
  if (!sess.farm_id) {
    throw new AppError(400, 'NO_OWNED_FARM', 'Cannot apply a temporary/demo simulation to your real farm without saved plots first.');
  }

  const realPlots = await db.query('SELECT id FROM plots WHERE user_id = ? AND farm_id = ? AND is_archived = 0', [userId, sess.farm_id]);
  const realPlotSet = new Set(realPlots.map((p) => p.id));
  const crops = await db.query('SELECT id, name_en FROM crop_catalog');

  const finalBlocks = (detail.snapshots[detail.snapshots.length - 1]?.blocks || []).filter((b) => realPlotSet.has(Number(b.plotId)));
  if (!finalBlocks.length) {
    throw new AppError(400, 'NO_VALID_PLOTS', 'No matching saved farm plots found to update.');
  }

  const plans = await db.query('SELECT * FROM farm_plans WHERE user_id = ? AND farm_id = ? ORDER BY updated_at DESC LIMIT 1', [
    userId,
    sess.farm_id
  ]);
  const basePlan = plans[0] || null;

  const { plan, version } = await createPlanWithVersion(db, userId, {
    existingPlanId: basePlan?.id || null,
    farmId: sess.farm_id,
    planTitle: basePlan?.plan_title || 'F.I.V.E.S. Approved Season Plan',
    season: basePlan?.season || 'Kharif',
    cropYear: basePlan?.crop_year || '2026-27',
    objective: basePlan?.objective || 'balance_risk_return',
    targetNetIncomePaise: basePlan?.target_net_income_paise || null,
    dataOrigin: 'farmer_reported',
    assumptions: {
      revisedFromFivesSessionId: sess.id,
      revisedFromFivesVersion: detail.activeVersion.versionNumber
    },
    allocations: finalBlocks.map((b) => {
      const matchedCrop = crops.find((c) => c.name_en.toLowerCase() === String(b.cropName || '').toLowerCase());
      return {
        plotId: Number(b.plotId),
        cropId: matchedCrop?.id || null,
        customCropName: matchedCrop ? null : b.cropName,
        allocatedAcres: Number(b.allocatedAcres),
        inputCostPaise: b.projectedCostPaise,
        costOrigin: b.projectedCostPaise !== null ? 'estimated' : 'not_enough_data'
      };
    })
  });

  const approved = await approvePlanVersion(db, userId, plan.id, version.id, {
    decisionReason: decisionReason || `Farmer approved F.I.V.E.S. session #${sess.id} v${detail.activeVersion.versionNumber}`
  });

  await recordAuditEvent(db, {
    userId,
    actorUserId: userId,
    entityType: 'fives_apply_plan',
    entityId: version.id,
    action: 'apply_fives_revision',
    summary: `Farmer applied F.I.V.E.S. session #${sess.id} as immutable plan v${version.version_number}`,
    dataOrigin: 'farmer_reported'
  });

  return approved;
}
