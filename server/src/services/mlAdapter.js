import rfPkg from 'ml-random-forest';

const { RandomForestRegression } = rfPkg;

/**
 * Isolated Seasonal ML Adapter.
 * - Never acts as agronomic suitability authority or official scheme judge.
 * - Never mixes demo_synthetic cohort data with live_farmer records.
 * - Enforces strict chronological train/test split (training seasons strictly < test seasons).
 * - Gates live/production training until minimum dataset & chronological checks pass.
 */

export const DEMO_SYNTHETIC_COHORT = [
  // Chronologically ordered synthetic cohort (2022, 2023, 2024, 2025) for Latur-like Kharif demonstration ONLY
  { seasonYear: 2022, cropCode: 1, acres: 4.0, rainfallMm: 620, waterScore: 1, powerHours: 6, costPerAcreK: 11, yieldQtlPerAcre: 6.4, dataOrigin: 'demo_synthetic' },
  { seasonYear: 2022, cropCode: 1, acres: 3.5, rainfallMm: 580, waterScore: 1, powerHours: 5, costPerAcreK: 12, yieldQtlPerAcre: 6.0, dataOrigin: 'demo_synthetic' },
  { seasonYear: 2022, cropCode: 2, acres: 2.5, rainfallMm: 600, waterScore: 1, powerHours: 5, costPerAcreK: 10, yieldQtlPerAcre: 5.1, dataOrigin: 'demo_synthetic' },
  { seasonYear: 2022, cropCode: 1, acres: 5.0, rainfallMm: 490, waterScore: 0, powerHours: 4, costPerAcreK: 11, yieldQtlPerAcre: 4.8, dataOrigin: 'demo_synthetic' },
  { seasonYear: 2022, cropCode: 2, acres: 3.0, rainfallMm: 510, waterScore: 1, powerHours: 5, costPerAcreK: 10, yieldQtlPerAcre: 4.9, dataOrigin: 'demo_synthetic' },
  { seasonYear: 2023, cropCode: 1, acres: 4.0, rainfallMm: 440, waterScore: 0, powerHours: 4, costPerAcreK: 12, yieldQtlPerAcre: 4.2, dataOrigin: 'demo_synthetic' },
  { seasonYear: 2023, cropCode: 1, acres: 3.0, rainfallMm: 520, waterScore: 1, powerHours: 6, costPerAcreK: 12, yieldQtlPerAcre: 5.5, dataOrigin: 'demo_synthetic' },
  { seasonYear: 2023, cropCode: 2, acres: 2.5, rainfallMm: 460, waterScore: 0, powerHours: 4, costPerAcreK: 11, yieldQtlPerAcre: 4.4, dataOrigin: 'demo_synthetic' },
  { seasonYear: 2023, cropCode: 1, acres: 4.5, rainfallMm: 650, waterScore: 2, powerHours: 7, costPerAcreK: 13, yieldQtlPerAcre: 7.1, dataOrigin: 'demo_synthetic' },
  { seasonYear: 2023, cropCode: 2, acres: 3.5, rainfallMm: 640, waterScore: 2, powerHours: 6, costPerAcreK: 11, yieldQtlPerAcre: 5.8, dataOrigin: 'demo_synthetic' },
  { seasonYear: 2024, cropCode: 1, acres: 4.0, rainfallMm: 690, waterScore: 2, powerHours: 7, costPerAcreK: 13, yieldQtlPerAcre: 7.4, dataOrigin: 'demo_synthetic' },
  { seasonYear: 2024, cropCode: 1, acres: 2.0, rainfallMm: 540, waterScore: 1, powerHours: 5, costPerAcreK: 12, yieldQtlPerAcre: 5.8, dataOrigin: 'demo_synthetic' },
  { seasonYear: 2024, cropCode: 2, acres: 3.0, rainfallMm: 590, waterScore: 1, powerHours: 6, costPerAcreK: 11, yieldQtlPerAcre: 5.4, dataOrigin: 'demo_synthetic' },
  { seasonYear: 2024, cropCode: 1, acres: 5.0, rainfallMm: 470, waterScore: 0, powerHours: 4, costPerAcreK: 12, yieldQtlPerAcre: 4.6, dataOrigin: 'demo_synthetic' },
  { seasonYear: 2025, cropCode: 1, acres: 4.0, rainfallMm: 610, waterScore: 1, powerHours: 6, costPerAcreK: 13, yieldQtlPerAcre: 6.5, dataOrigin: 'demo_synthetic' },
  { seasonYear: 2025, cropCode: 2, acres: 2.5, rainfallMm: 610, waterScore: 1, powerHours: 6, costPerAcreK: 11, yieldQtlPerAcre: 5.5, dataOrigin: 'demo_synthetic' },
  { seasonYear: 2025, cropCode: 1, acres: 3.5, rainfallMm: 510, waterScore: 1, powerHours: 5, costPerAcreK: 13, yieldQtlPerAcre: 5.3, dataOrigin: 'demo_synthetic' },
  { seasonYear: 2025, cropCode: 2, acres: 3.0, rainfallMm: 480, waterScore: 0, powerHours: 4, costPerAcreK: 11, yieldQtlPerAcre: 4.6, dataOrigin: 'demo_synthetic' }
];

export function extractFeatures(row) {
  return [
    Number(row.cropCode || 1),
    Number(row.acres || 1),
    Number(row.rainfallMm || 0),
    Number(row.waterScore || 0),
    Number(row.powerHours || 0),
    Number(row.costPerAcreK || 0)
  ];
}

export function performChronologicalSplit(rows) {
  const sorted = [...rows].sort((a, b) => a.seasonYear - b.seasonYear);
  const distinctYears = [...new Set(sorted.map((r) => r.seasonYear))].sort((a, b) => a - b);
  if (distinctYears.length < 2) {
    return { valid: false, reason: 'At least 2 distinct chronological seasons are required for holdout validation.', train: [], test: [], distinctYears };
  }
  const cutoffYear = distinctYears[distinctYears.length - 1];
  const train = sorted.filter((r) => r.seasonYear < cutoffYear);
  const test = sorted.filter((r) => r.seasonYear >= cutoffYear);
  return {
    valid: train.length > 0 && test.length > 0,
    trainYears: distinctYears.slice(0, -1),
    testYears: [cutoffYear],
    train,
    test
  };
}

export function trainAndEvaluateSeasonalModel({
  observations,
  cohortType = 'demo_synthetic',
  minLiveSeasons = 3,
  minLiveSamples = 30
}) {
  // Strictly refuse mixing synthetic rows into live_farmer training
  const cleanObs = observations.filter((row) =>
    cohortType === 'live_farmer' ? row.dataOrigin !== 'demo_synthetic' : row.dataOrigin === 'demo_synthetic'
  );

  if (cohortType === 'live_farmer') {
    const distinctSeasons = new Set(cleanObs.map((r) => r.seasonYear)).size;
    if (distinctSeasons < minLiveSeasons || cleanObs.length < minLiveSamples) {
      return {
        cohortType: 'live_farmer',
        validationPassed: false,
        usedDeterministicFallback: true,
        sampleCount: cleanObs.length,
        distinctSeasons,
        fallbackReason: `Live farmer ML disabled: requires at least ${minLiveSeasons} verified farmer seasons and ${minLiveSamples} labelled plot-season records (found ${distinctSeasons} seasons, ${cleanObs.length} records). Falling back to deterministic rules.`,
        label: 'LIVE ML GATED — FALLBACK TO DETERMINISTIC RULES',
        metrics: null,
        limitations: 'Prototype gating threshold; synthetic demo observations are strictly excluded from live farmer training.'
      };
    }
  }

  const split = performChronologicalSplit(cleanObs);
  if (!split.valid) {
    return {
      cohortType,
      validationPassed: false,
      usedDeterministicFallback: true,
      sampleCount: cleanObs.length,
      fallbackReason: split.reason,
      label: 'VALIDATION FAILED — DETERMINISTIC FALLBACK',
      metrics: null,
      limitations: 'Chronological holdout split could not be formed.'
    };
  }

  // Verify zero temporal leakage (max train seasonYear < min test seasonYear)
  const maxTrainYear = Math.max(...split.train.map((r) => r.seasonYear));
  const minTestYear = Math.min(...split.test.map((r) => r.seasonYear));
  if (maxTrainYear >= minTestYear) {
    throw new Error('Temporal leakage violation detected in chronological split.');
  }

  const trainX = split.train.map(extractFeatures);
  const trainY = split.train.map((r) => Number(r.yieldQtlPerAcre));
  const testX = split.test.map(extractFeatures);
  const testY = split.test.map((r) => Number(r.yieldQtlPerAcre));

  const rf = new RandomForestRegression({
    seed: 42,
    nEstimators: 25,
    maxFeatures: 0.8,
    selectionMethod: 'mean'
  });
  rf.train(trainX, trainY);

  const predictions = rf.predict(testX);
  let absErrSum = 0;
  let sqErrSum = 0;
  for (let i = 0; i < testY.length; i += 1) {
    const err = predictions[i] - testY[i];
    absErrSum += Math.abs(err);
    sqErrSum += err * err;
  }
  const mae = Number((absErrSum / testY.length).toFixed(3));
  const rmse = Number(Math.sqrt(sqErrSum / testY.length).toFixed(3));

  const sampleInput = [1, 4.0, 560, 1, 5, 12];
  const samplePred = Number(rf.predict([sampleInput])[0].toFixed(2));

  return {
    cohortType,
    algorithm: 'ml-random-forest (RandomForestRegression)',
    validationPassed: true,
    usedDeterministicFallback: false,
    sampleCount: cleanObs.length,
    trainCount: split.train.length,
    testCount: split.test.length,
    chronologicalSplit: {
      trainYears: split.trainYears,
      testYears: split.testYears,
      leakageCheckPassed: true
    },
    metrics: { maeQtlPerAcre: mae, rmseQtlPerAcre: rmse },
    sampleDemonstrationOutput:
      cohortType === 'demo_synthetic'
        ? {
            predictedQtlPerAcre: samplePred,
            label: 'DEMO MODEL — SYNTHETIC TRAINING DATA; NOT A FARMER-SPECIFIC PREDICTION'
          }
        : null,
    label:
      cohortType === 'demo_synthetic'
        ? 'DEMO MODEL — SYNTHETIC TRAINING DATA; NOT A FARMER-SPECIFIC PREDICTION'
        : 'Validated Live Seasonal Prototype Model',
    limitations:
      cohortType === 'demo_synthetic'
        ? 'Trained strictly on 18 synthetic demonstration rows across 2022-2025; not calibrated and does NOT predict actual yield or profit.'
        : 'Requires continuous out-of-time monitoring; deterministic agronomic rules remain authoritative.'
  };
}
