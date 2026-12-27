/**
 * Voice diary transcription, TTS playback, & deterministic multilingual field extractor.
 * - Uses Groq as the backend AI provider (STT: /openai/v1/audio/transcriptions, optional TTS: /openai/v1/audio/speech)
 *   strictly on the backend when GROQ_API_KEY is configured.
 * - Never exposes API key to the browser.
 * - Never fabricates transcription success when Groq is unavailable.
 * - Parses Marathi / Hindi / English / code-switched sentences and ALWAYS asks farmer confirmation before saving.
 */

const WORD_NUMBERS = {
  // Marathi & Hindi number words
  'एक': 1, 'ek': 1, 'one': 1,
  'दोन': 2, 'दो': 2, 'don': 2, 'do': 2, 'two': 2,
  'तीन': 3, 'teen': 3, 'three': 3,
  'चार': 4, 'char': 4, 'four': 4,
  'पाच': 5, 'पाँच': 5, 'pach': 5, 'paanch': 5, 'five': 5,
  'सहा': 6, 'छह': 6, 'saha': 6, 'six': 6,
  'सात': 7, 'saat': 7, 'seven': 7,
  'आठ': 8, 'aath': 8, 'eight': 8,
  'शंभर': 100, 'सौ': 100,
  'दोनशे': 200, 'दो सौ': 200,
  'तीनशे': 300, 'तीन सौ': 300,
  'चारशे': 400, 'चार सौ': 400,
  'पाचशे': 500, 'पाँच सौ': 500,
  'सहाशे': 600, 'सातशे': 700, 'आठशे': 800, 'नऊशे': 900,
  'हजार': 1000, 'एक हजार': 1000,
  'बाराशे': 1200, 'बारह सौ': 1200,
  'पंधराशे': 1500, 'दीड हजार': 1500,
  'दोन हजार': 2000, 'दो हजार': 2000,
  'अडीच हजार': 2500, 'पाच हजार': 5000
};

const DEVANAGARI_DIGITS = {
  '०': '0', '१': '1', '२': '2', '३': '3', '४': '4',
  '५': '5', '६': '6', '७': '7', '८': '8', '९': '9'
};

export function normalizeDevanagariDigits(text = '') {
  return String(text).replace(/[०-९]/g, (d) => DEVANAGARI_DIGITS[d] || d);
}

export async function transcribeAudioWithGroq({
  buffer,
  filename = 'diary.webm',
  mimeType = 'audio/webm',
  env,
  language = null,
  fetchImpl = fetch
}) {
  const apiKey = env?.integrations?.groqApiKey;
  if (!apiKey) {
    return {
      transcribed: false,
      provider: 'unavailable',
      model: null,
      reason: 'GROQ_API_KEY is not configured. Use browser speech recognition or manual text entry.'
    };
  }

  const model = env.integrations.groqSttModel || 'whisper-large-v3-turbo';
  const formData = new FormData();
  const blob = new Blob([buffer], { type: mimeType });
  formData.append('file', blob, filename);
  formData.append('model', model);
  formData.append('response_format', 'json');
  if (language && ['mr', 'hi', 'en'].includes(language)) {
    formData.append('language', language);
  }

  try {
    const res = await fetchImpl('https://api.groq.com/openai/v1/audio/transcriptions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`
      },
      body: formData
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      return {
        transcribed: false,
        provider: 'groq_error',
        model,
        reason: `Groq transcription error (${res.status}): ${errText.slice(0, 180)}`
      };
    }

    const json = await res.json();
    return {
      transcribed: true,
      provider: 'groq',
      model,
      transcript: (json.text || '').trim(),
      detectedLanguage: json.language || language || 'unknown'
    };
  } catch (err) {
    return {
      transcribed: false,
      provider: 'groq_error',
      model,
      reason: `Groq transcription unreachable: ${err.message}`
    };
  }
}

export async function synthesizeSpeechWithGroq({
  text,
  voice = 'troy',
  env,
  fetchImpl = fetch
}) {
  const cleanText = String(text || '').trim().slice(0, 1500);
  if (!cleanText) {
    return { synthesized: false, provider: 'invalid', reason: 'Text is empty.' };
  }

  const apiKey = env?.integrations?.groqApiKey;
  if (!apiKey) {
    return {
      synthesized: false,
      provider: 'unavailable',
      model: null,
      fallback: 'browser_speech_synthesis',
      reason: 'GROQ_API_KEY is not configured; falling back to browser speech synthesis.'
    };
  }

  const model = env.integrations.groqTtsModel;
  if (!model) {
    return {
      synthesized: false,
      provider: 'browser_speech_synthesis',
      model: null,
      fallback: 'browser_speech_synthesis',
      reason: 'Using browser speech synthesis for multilingual readout.'
    };
  }

  try {
    const res = await fetchImpl('https://api.groq.com/openai/v1/audio/speech', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model,
        voice,
        input: cleanText,
        response_format: 'wav'
      })
    });

    if (!res.ok) {
      return {
        synthesized: false,
        provider: 'groq_error',
        model,
        fallback: 'browser_speech_synthesis',
        reason: `Groq speech synthesis error (${res.status}); using browser speech fallback.`
      };
    }

    const arrayBuffer = await res.arrayBuffer();
    return {
      synthesized: true,
      provider: 'groq',
      model,
      contentType: 'audio/wav',
      audioBuffer: Buffer.from(arrayBuffer)
    };
  } catch (err) {
    return {
      synthesized: false,
      provider: 'groq_error',
      model,
      fallback: 'browser_speech_synthesis',
      reason: `Groq speech synthesis unreachable: ${err.message}`
    };
  }
}

function extractRupeeAmount(text) {
  const digitMatch = text.match(/(?:₹|rs\.?|inr)?\s*([\d,]+(?:\.\d+)?)\s*(?:रुपये|रुपया|rupees|rs|₹)?/gi);
  if (digitMatch) {
    for (const seg of digitMatch) {
      if (/(?:₹|rs|रुपये|रुपया|rupees|खर्च|spent|cost)/i.test(seg) || /खर्च|spent|रुपये|₹/i.test(text)) {
        const cleanDigits = seg.replace(/[^\d.]/g, '');
        const num = Number(cleanDigits);
        if (Number.isFinite(num) && num >= 20) {
          return num;
        }
      }
    }
  }
  for (const [word, val] of Object.entries(WORD_NUMBERS)) {
    if (val >= 100 && text.includes(word)) {
      return val;
    }
  }
  return null;
}

function extractDurationHours(text) {
  const numHours = text.match(/(\d+(?:\.\d+)?)\s*(?:तास|घंटे|घंटा|hours?|hrs?)/i);
  if (numHours) return Number(numHours[1]);

  for (const [word, val] of Object.entries(WORD_NUMBERS)) {
    if (val <= 24 && new RegExp(`${word}\\s*(?:तास|घंटे|घंटा|hours?|hrs?)`, 'i').test(text)) {
      return val;
    }
  }
  return null;
}

function matchPlotFromText(text, plots = []) {
  const lower = text.toLowerCase();
  const matches = [];
  for (const plot of plots) {
    const pName = plot.plot_name.toLowerCase();
    const letterMatch = pName.match(/^plot\s+([a-z0-9]+)$/i);
    if (lower.includes(pName)) {
      matches.push(plot);
    } else if (letterMatch && (lower.includes(`field ${letterMatch[1]}`) || lower.includes(`शेत ${letterMatch[1]}`) || lower.includes(`प्लॉट ${letterMatch[1]}`))) {
      matches.push(plot);
    }
  }
  return matches;
}

/**
 * Deterministic multilingual extractor for Marathi / Hindi / English farm diary text.
 * Always produces a confirmation draft; asks focused clarification if plot or amount is ambiguous.
 */
export function parseVoiceDiaryTranscript(transcript, { plots = [], cropAssignments = [] } = {}) {
  const clean = normalizeDevanagariDigits(transcript || '').trim();
  const lower = clean.toLowerCase();

  const matchedPlots = matchPlotFromText(clean, plots);
  const resolvedPlot = matchedPlots.length === 1 ? matchedPlots[0] : null;
  const plotAmbiguous = matchedPlots.length !== 1 && plots.length > 0;

  const hasIrrigation = /(पाणी|सिंचन|पानी|irrigat|pump|पंप)/i.test(clean);
  const hasFertiliser = /(खत|खतासाठी|खाद|fertilis|fertiliz|urea|dap|युरिया)/i.test(clean);
  const hasSpraying = /(फवारणी|छिड़काव|spray)/i.test(clean);
  const hasWeeding = /(निंदणी|निराई|weed)/i.test(clean);
  const hasSowing = /(पेरणी|बुवाई|sow)/i.test(clean);
  const hasHarvest = /(कापणी|कटाई|harvest)/i.test(clean);
  const hasLabour = /(मजुरी|मजदूरी|labour|labor)/i.test(clean);

  const durationHours = extractDurationHours(clean);
  const expenseRupees = extractRupeeAmount(clean);

  let detectedCrop = null;
  if (/सोयाबीन|soybean/i.test(lower)) detectedCrop = 'Soybean';
  else if (/तूर|अरहर|tur|pigeon\s*pea/i.test(lower)) detectedCrop = 'Tur (Pigeon Pea)';
  else if (/हरभरा|चना|gram|chana/i.test(lower)) detectedCrop = 'Gram (Chana)';

  if (!detectedCrop && resolvedPlot) {
    const plotCrop = cropAssignments.find((c) => c.plot_id === resolvedPlot.id);
    if (plotCrop) detectedCrop = plotCrop.crop_name;
  }

  const extractedEvents = [];
  if (hasIrrigation) {
    extractedEvents.push({
      operationType: 'irrigation',
      plotId: resolvedPlot?.id || null,
      plotName: resolvedPlot?.plot_name || null,
      cropName: detectedCrop,
      quantityValue: durationHours,
      quantityUnit: durationHours !== null ? 'hours' : null,
      quantityOrigin: durationHours !== null ? 'farmer_reported' : 'unknown',
      costRupees: !hasFertiliser ? expenseRupees : null,
      ledgerCategory: 'irrigation',
      summary: durationHours !== null ? `Irrigation for ${durationHours} hours` : 'Irrigation (duration unknown)'
    });
  }

  if (hasFertiliser) {
    extractedEvents.push({
      operationType: 'fertiliser',
      plotId: resolvedPlot?.id || null,
      plotName: resolvedPlot?.plot_name || null,
      cropName: detectedCrop,
      quantityValue: null,
      quantityUnit: null,
      quantityOrigin: 'unknown',
      costRupees: expenseRupees,
      ledgerCategory: 'fertiliser',
      summary: expenseRupees !== null ? `Fertiliser expense ₹${expenseRupees.toLocaleString('en-IN')}` : 'Fertiliser application'
    });
  }

  if (!extractedEvents.length) {
    let opType = 'other';
    let category = 'other';
    if (hasSpraying) { opType = 'spraying'; category = 'pesticides'; }
    else if (hasWeeding) { opType = 'weeding'; category = 'labour'; }
    else if (hasSowing) { opType = 'sowing'; category = 'seeds'; }
    else if (hasHarvest) { opType = 'harvesting'; category = 'harvesting'; }
    else if (hasLabour) { opType = 'labour'; category = 'labour'; }

    extractedEvents.push({
      operationType: opType,
      plotId: resolvedPlot?.id || null,
      plotName: resolvedPlot?.plot_name || null,
      cropName: detectedCrop,
      quantityValue: durationHours,
      quantityUnit: durationHours !== null ? 'hours' : null,
      quantityOrigin: durationHours !== null ? 'farmer_reported' : 'unknown',
      costRupees: expenseRupees,
      ledgerCategory: category,
      summary: clean.slice(0, 120)
    });
  }

  const clarificationQuestions = [];
  if (plotAmbiguous) {
    clarificationQuestions.push(
      matchedPlots.length > 1
        ? `Multiple plots matched (${matchedPlots.map((p) => p.plot_name).join(', ')}). Which plot is this entry for?`
        : 'Which plot is this entry for? Please pick a plot before saving.'
    );
  }
  if (/(खर्च|spent|cost|रुपये|₹)/i.test(clean) && expenseRupees === null) {
    clarificationQuestions.push('An expense was mentioned, but the rupee amount was unclear. Please enter the exact ₹ amount.');
  }

  return {
    transcript: clean,
    requiresConfirmation: true,
    needsClarification: clarificationQuestions.length > 0,
    clarificationQuestion: clarificationQuestions[0] || null,
    resolvedPlotId: resolvedPlot?.id || null,
    resolvedPlotName: resolvedPlot?.plot_name || null,
    extractedEvents
  };
}
