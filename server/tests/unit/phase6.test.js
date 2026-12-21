import test from 'node:test';
import assert from 'node:assert/strict';
import { parseVoiceDiaryTranscript, transcribeAudioWithGroq } from '../../src/services/voiceService.js';
import { computeLedgerSummary } from '../../src/services/operationsLedgerService.js';

test('Marathi example voice phrase parses Field A, 2 hours irrigation and ₹1,200 fertiliser for confirmation', () => {
  const plots = [
    { id: 10, plot_name: 'Plot A' },
    { id: 11, plot_name: 'Plot B' }
  ];
  const parsed = parseVoiceDiaryTranscript(
    'आज Field A मध्ये दोन तास पाणी दिले आणि खतासाठी बाराशे रुपये खर्च झाले.',
    { plots }
  );

  assert.equal(parsed.requiresConfirmation, true);
  assert.equal(parsed.needsClarification, false);
  assert.equal(parsed.resolvedPlotId, 10);
  assert.equal(parsed.extractedEvents.length, 2);
  assert.equal(parsed.extractedEvents[0].operationType, 'irrigation');
  assert.equal(parsed.extractedEvents[0].quantityValue, 2);
  assert.equal(parsed.extractedEvents[1].operationType, 'fertiliser');
  assert.equal(parsed.extractedEvents[1].costRupees, 1200);
});

test('Marathi phrase with Devanagari numerals (२ तास, १२०० रुपये) parses cleanly', () => {
  const plots = [{ id: 10, plot_name: 'Plot A' }];
  const parsed = parseVoiceDiaryTranscript(
    'आज Field A मध्ये २ तास पाणी दिले आणि खतासाठी १२०० रुपये खर्च झाले.',
    { plots }
  );
  assert.equal(parsed.resolvedPlotId, 10);
  assert.equal(parsed.extractedEvents.length, 2);
  assert.equal(parsed.extractedEvents[0].quantityValue, 2);
  assert.equal(parsed.extractedEvents[1].costRupees, 1200);
});

test('Ambiguous plot triggers a clarification question instead of guessing', () => {
  const plots = [
    { id: 10, plot_name: 'Plot A' },
    { id: 11, plot_name: 'Plot B' }
  ];
  const parsed = parseVoiceDiaryTranscript('खतासाठी ५०० रुपये खर्च झाले.', { plots });
  assert.equal(parsed.needsClarification, true);
  assert.equal(parsed.resolvedPlotId, null);
  assert.match(parsed.clarificationQuestion, /which plot/i);
});

test('Missing GROQ_API_KEY returns honest unavailable state instead of fake transcription', async () => {
  const res = await transcribeAudioWithGroq({
    buffer: Buffer.from('test'),
    env: { integrations: { groqApiKey: '' } }
  });
  assert.equal(res.transcribed, false);
  assert.equal(res.provider, 'unavailable');
});

test('Integer paise ledger summary excludes voided rows and computes exact net position', () => {
  const summary = computeLedgerSummary(
    [
      { tx_direction: 'expense', amount_paise: 120000, paid_paise: 120000, outstanding_paise: 0, is_voided: 0, plot_name: 'Plot A' },
      { tx_direction: 'expense', amount_paise: 50000, paid_paise: 50000, outstanding_paise: 0, is_voided: 1, plot_name: 'Plot A' },
      { tx_direction: 'income', amount_paise: 300000, paid_paise: 200000, outstanding_paise: 100000, is_voided: 0, plot_name: 'Plot A' }
    ],
    400000
  );

  assert.equal(summary.spentSoFarPaise, 120000);
  assert.equal(summary.incomeReceivedPaise, 200000);
  assert.equal(summary.outstandingIncomePaise, 100000);
  assert.equal(summary.netRecordedPositionPaise, 80000);
  assert.equal(summary.estimatedRemainingCostPaise, 280000);
});
