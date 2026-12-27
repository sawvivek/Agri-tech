import React, { useEffect, useRef, useState } from 'react';
import {
  Mic,
  Square,
  Volume2,
  BookOpen,
  IndianRupee,
  HeartPulse,
  MessageSquare,
  CheckCircle2,
  Plus,
  AlertTriangle,
  Edit3,
  Ban
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { apiRequest } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';

function formatRs(paise) {
  if (paise === null || paise === undefined) return 'Not defined';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2
  }).format(Number(paise) / 100);
}

const SAMPLE_MARATHI_PHRASE = 'आज Field A मध्ये दोन तास पाणी दिले आणि खतासाठी बाराशे रुपये खर्च झाले.';

export function DiaryLedgerPage() {
  const { t, i18n } = useTranslation();
  const { health } = useAuth();
  const [tab, setTab] = useState('diary'); // 'diary' | 'ledger' | 'health' | 'assistant'
  const [data, setData] = useState(null);
  const [plots, setPlots] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [confirmVoidId, setConfirmVoidId] = useState(null);

  // Voice & Diary
  const [voiceText, setVoiceText] = useState('');
  const [voiceLang, setVoiceLang] = useState('auto');
  const [recording, setRecording] = useState(false);
  const [voiceProviderNote, setVoiceProviderNote] = useState('');
  const [parsedDraft, setParsedDraft] = useState(null);
  const [draftPlotId, setDraftPlotId] = useState('');
  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);

  // Manual operation form
  const [opType, setOpType] = useState('irrigation');
  const [opPlotId, setOpPlotId] = useState('');
  const [opQty, setOpQty] = useState('');
  const [opUnit, setOpUnit] = useState('hours');
  const [opCostRs, setOpCostRs] = useState('');
  const [opNotes, setOpNotes] = useState('');

  // Ledger form & edit
  const [txDir, setTxDir] = useState('expense');
  const [txCat, setTxCat] = useState('fertiliser');
  const [txPlotId, setTxPlotId] = useState('');
  const [txAmountRs, setTxAmountRs] = useState('');
  const [txNotes, setTxNotes] = useState('');
  const [editingTxId, setEditingTxId] = useState(null);
  const [editAmountRs, setEditAmountRs] = useState('');

  // Crop health form
  const [chPlotId, setChPlotId] = useState('');
  const [chCrop, setChCrop] = useState('Soybean');
  const [chStage, setChStage] = useState('Vegetative');
  const [chSymptom, setChSymptom] = useState('');
  const [chSeverity, setChSeverity] = useState('mild');
  const [chPhotoPath, setChPhotoPath] = useState('');

  // Assistant
  const [question, setQuestion] = useState('');
  const [assistantReply, setAssistantReply] = useState(null);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [opsRes, farmRes] = await Promise.all([
        apiRequest('/api/operations'),
        apiRequest('/api/farm/profile')
      ]);
      setData(opsRes);
      const pl = farmRes?.plots || [];
      setPlots(pl);
      if (pl.length && !opPlotId) {
        setOpPlotId(String(pl[0].id));
        setTxPlotId(String(pl[0].id));
        setChPlotId(String(pl[0].id));
      }
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const parseTranscript = async (textToParse) => {
    setErrorMsg('');
    try {
      const res = await apiRequest('/api/operations/voice/parse', {
        method: 'POST',
        body: { transcript: textToParse }
      });
      setParsedDraft(res);
      setDraftPlotId(res.resolvedPlotId ? String(res.resolvedPlotId) : (plots[0]?.id ? String(plots[0].id) : ''));
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const handleToggleRecording = async () => {
    setErrorMsg('');
    if (recording) {
      mediaRecorderRef.current?.stop();
      setRecording(false);
      return;
    }

    const groqConfigured = Boolean(health?.optionalIntegrations?.groqVoiceConfigured);
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;

    // If Groq key is absent and browser Web Speech API is supported, use browser speech recognition cleanly
    if (!groqConfigured && SpeechRec) {
      try {
        const rec = new SpeechRec();
        rec.lang = i18n.language === 'hi' ? 'hi-IN' : i18n.language === 'en' ? 'en-IN' : 'mr-IN';
        rec.interimResults = false;
        rec.maxAlternatives = 1;
        setRecording(true);
        setVoiceProviderNote('Listening via browser speech recognition (no Groq key configured)...');
        rec.onresult = (event) => {
          const text = event.results?.[0]?.[0]?.transcript || '';
          setVoiceText(text);
          setVoiceProviderNote('Captured via browser speech recognition — verify and confirm before saving.');
          if (text) parseTranscript(text);
        };
        rec.onerror = () => {
          setVoiceProviderNote('Browser speech capture could not complete. Type or use the sample Marathi phrase below.');
        };
        rec.onend = () => setRecording(false);
        rec.start();
        return;
      } catch (_e) {
        setRecording(false);
      }
    }

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setVoiceProviderNote('Microphone recording is unavailable in this browser. Use text input or sample phrase below.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((tr) => tr.stop());
        try {
          const mime = recorder.mimeType || 'audio/webm';
          const ext = mime.includes('ogg') ? 'ogg' : mime.includes('mp4') ? 'mp4' : 'webm';
          const blob = new Blob(chunksRef.current, { type: mime });
          const formData = new FormData();
          formData.append('audio', blob, `diary.${ext}`);
          if (voiceLang !== 'auto') {
            formData.append('language', voiceLang);
          }
          const sttRes = await apiRequest('/api/operations/voice/transcribe', {
            method: 'POST',
            body: formData,
            isFormData: true
          });
          if (sttRes.transcribed) {
            setVoiceText(sttRes.transcript);
            setVoiceProviderNote(`Transcribed by Groq (${sttRes.model}) — please confirm before saving.`);
            setParsedDraft(sttRes.parsed);
            setDraftPlotId(sttRes.parsed?.resolvedPlotId ? String(sttRes.parsed.resolvedPlotId) : '');
          } else {
            setVoiceProviderNote(sttRes.reason || 'Groq speech-to-text is unavailable; enter or dictate text below.');
          }
        } catch (err) {
          setErrorMsg(err.message);
        }
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch (_err) {
      setVoiceProviderNote('Microphone permission declined. Type or test the sample phrase below.');
    }
  };

  const handleConfirmParsedVoice = async () => {
    if (!parsedDraft?.extractedEvents?.length) return;
    setErrorMsg('');
    try {
      let latest = data;
      for (const ev of parsedDraft.extractedEvents) {
        latest = await apiRequest('/api/operations/operations', {
          method: 'POST',
          body: {
            operationType: ev.operationType,
            plotId: draftPlotId ? Number(draftPlotId) : ev.plotId,
            cropName: ev.cropName || null,
            season: 'Kharif',
            status: 'completed',
            quantityValue: ev.quantityValue,
            quantityUnit: ev.quantityUnit,
            quantityOrigin: ev.quantityOrigin,
            costRupees: ev.costRupees,
            ledgerCategory: ev.ledgerCategory,
            notes: ev.summary,
            voiceTranscript: parsedDraft.transcript,
            voiceLanguage: 'mr'
          }
        });
      }
      setData(latest);
      setParsedDraft(null);
      setVoiceText('');
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const handleManualOperation = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      const updated = await apiRequest('/api/operations/operations', {
        method: 'POST',
        body: {
          operationType: opType,
          plotId: opPlotId ? Number(opPlotId) : null,
          season: 'Kharif',
          status: 'completed',
          quantityValue: opQty !== '' ? Number(opQty) : null,
          quantityUnit: opQty !== '' ? opUnit : null,
          quantityOrigin: opQty !== '' ? 'farmer_reported' : 'unknown',
          costRupees: opCostRs !== '' ? Number(opCostRs) : null,
          notes: opNotes
        }
      });
      setData(updated);
      setOpQty('');
      setOpCostRs('');
      setOpNotes('');
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const handleAddLedgerTx = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      const updated = await apiRequest('/api/operations/ledger', {
        method: 'POST',
        body: {
          txDirection: txDir,
          category: txCat,
          plotId: txPlotId ? Number(txPlotId) : null,
          amountRupees: Number(txAmountRs),
          notes: txNotes
        }
      });
      setData(updated);
      setTxAmountRs('');
      setTxNotes('');
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const handleSaveTxEdit = async (txId) => {
    try {
      const updated = await apiRequest(`/api/operations/ledger/${txId}`, {
        method: 'PUT',
        body: { amountRupees: Number(editAmountRs) }
      });
      setData(updated);
      setEditingTxId(null);
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const handleVoidTx = async (txId) => {
    setErrorMsg('');
    try {
      const updated = await apiRequest(`/api/operations/ledger/${txId}`, {
        method: 'PUT',
        body: { voidTransaction: true }
      });
      setData(updated);
      setConfirmVoidId(null);
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const handleUploadPhoto = async (file) => {
    if (!file) return;
    setErrorMsg('');
    try {
      const form = new FormData();
      form.append('file', file);
      const res = await apiRequest('/api/operations/upload', { method: 'POST', body: form, isFormData: true });
      setChPhotoPath(res.path);
    } catch (err) {
      setErrorMsg(err.message || 'Upload failed.');
    }
  };

  const handleAddCropHealth = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      const updated = await apiRequest('/api/operations/crop-health', {
        method: 'POST',
        body: {
          plotId: Number(chPlotId),
          cropName: chCrop,
          cropStage: chStage,
          symptomText: chSymptom,
          observedSeverity: chSeverity,
          photoPath: chPhotoPath || null
        }
      });
      setData(updated);
      setChSymptom('');
      setChPhotoPath('');
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const handleAskAssistant = async (qText) => {
    const query = (qText || question).trim();
    if (!query) return;
    setQuestion(query);
    setErrorMsg('');
    try {
      const res = await apiRequest('/api/operations/assistant', {
        method: 'POST',
        body: { question: query, language: i18n.language }
      });
      setAssistantReply(res);
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const [speaking, setSpeaking] = useState(false);
  const ttsAudioRef = useRef(null);

  const stopSpeech = () => {
    if (ttsAudioRef.current) {
      ttsAudioRef.current.pause();
      ttsAudioRef.current = null;
    }
    if (window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
    setSpeaking(false);
  };

  const speakText = async (text) => {
    if (speaking) {
      stopSpeech();
      return;
    }
    setSpeaking(true);
    try {
      const res = await fetch('/api/operations/voice/speak', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text })
      });
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('audio/')) {
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const audio = new Audio(url);
        ttsAudioRef.current = audio;
        audio.onended = () => {
          URL.revokeObjectURL(url);
          setSpeaking(false);
        };
        await audio.play();
        return;
      }
    } catch (_err) {
      // Fallback to browser synthesis
    }
    if (window.speechSynthesis) {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.onend = () => setSpeaking(false);
      window.speechSynthesis.speak(utter);
    } else {
      setSpeaking(false);
    }
  };

  if (loading) return <div className="p-6 text-center text-inkMuted">{t('app.loading')}</div>;

  const summary = data?.ledgerSummary || {};

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-extrabold">{t('nav.diary')}</h1>
        <StatusBadge
          variant={health?.optionalIntegrations?.groqVoiceConfigured ? 'favourable' : 'info'}
          label={health?.optionalIntegrations?.groqVoiceConfigured ? 'Groq Voice & Assistant Active' : 'Manual / Browser Speech Mode (Groq Key Optional)'}
        />
      </div>

      {/* Module tabs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {[
          { id: 'diary', label: t('diary.tabDiary'), Icon: BookOpen },
          { id: 'ledger', label: t('diary.tabLedger'), Icon: IndianRupee },
          { id: 'health', label: t('diary.tabHealth'), Icon: HeartPulse },
          { id: 'assistant', label: t('diary.tabAssistant'), Icon: MessageSquare }
        ].map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border text-xs sm:text-sm font-bold ${
              tab === id ? 'bg-brand text-white border-brand' : 'bg-card border-borderLine text-ink'
            }`}
          >
            <Icon className="w-4 h-4 shrink-0" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {errorMsg && (
        <div role="alert" className="p-3 rounded-xl border border-[var(--accent-red)] bg-[var(--badge-red-bg)] text-sm">
          {errorMsg}
        </div>
      )}

      {tab === 'diary' && (
        <div className="space-y-5">
          {/* Voice Diary Card */}
          <section className="p-5 rounded-2xl hero-surface border border-borderLine card-border space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-bold text-base">Multilingual Voice / Text Diary (Requires Confirmation)</h2>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Voice language"
                  value={voiceLang}
                  onChange={(e) => setVoiceLang(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-borderLine bg-surface text-xs font-semibold min-h-0"
                >
                  <option value="auto">Auto-detect</option>
                  <option value="mr">मराठी (Marathi)</option>
                  <option value="hi">हिन्दी (Hindi)</option>
                  <option value="en">English</option>
                </select>
                <button
                  type="button"
                  onClick={() => {
                    setVoiceText(SAMPLE_MARATHI_PHRASE);
                    parseTranscript(SAMPLE_MARATHI_PHRASE);
                  }}
                  className="px-3 py-1.5 rounded-lg krushi-btn-secondary text-xs font-semibold min-h-0"
                >
                  Load Marathi Sample Phrase
                </button>
              </div>
            </div>
            {voiceProviderNote && <p className="text-xs text-[var(--accent-amber)]">{voiceProviderNote}</p>}

            <div className="flex flex-col sm:flex-row gap-2">
              <button
                type="button"
                onClick={handleToggleRecording}
                className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl font-bold text-sm transition-all ${
                  recording
                    ? 'bg-[var(--accent-red)] text-white animate-pulse ring-2 ring-[var(--accent-red)]/40'
                    : 'krushi-btn-secondary text-ink'
                }`}
              >
                {recording ? <Square className="w-4 h-4" /> : <Mic className="w-4 h-4 text-brand" />}
                <span>{recording ? 'Stop Recording' : 'Record Voice'}</span>
              </button>
              <input
                type="text"
                value={voiceText}
                onChange={(e) => setVoiceText(e.target.value)}
                placeholder="Type or dictate (Marathi / Hindi / English)..."
                className="flex-1 px-3 py-2.5 rounded-xl border border-borderLine bg-surface text-sm krushi-input"
              />
              <button
                type="button"
                onClick={() => parseTranscript(voiceText)}
                disabled={!voiceText.trim()}
                className="px-4 py-2.5 rounded-xl krushi-btn-primary text-sm font-bold disabled:opacity-50"
              >
                Extract Details
              </button>
            </div>

            {parsedDraft && (
              <div className="p-4 rounded-xl bg-card border-2 border-brand space-y-3 text-sm card-border">
                <div className="flex items-center justify-between gap-2">
                  <strong>Review Extracted Fields Before Saving</strong>
                  <StatusBadge variant="attention" label="Confirmation Required" />
                </div>
                {parsedDraft.needsClarification && (
                  <p className="text-xs text-[var(--accent-amber)] font-semibold flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{parsedDraft.clarificationQuestion}</span>
                  </p>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <div>
                    <label htmlFor="draft-plot" className="block font-semibold mb-1">Confirm Plot</label>
                    <select
                      id="draft-plot"
                      value={draftPlotId}
                      onChange={(e) => setDraftPlotId(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-lg border border-borderLine bg-surface krushi-input"
                    >
                      {plots.map((p) => (
                        <option key={p.id} value={p.id}>{p.plot_name}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <ul className="space-y-1.5 text-xs">
                  {parsedDraft.extractedEvents.map((ev, idx) => (
                    <li key={idx} className="p-2.5 rounded-lg bg-surface border border-borderLine border-l-4 border-l-brand">
                      <strong>{ev.operationType.toUpperCase()}</strong>: {ev.summary}
                      {ev.costRupees !== null ? ` — Expense: ₹${ev.costRupees}` : ''}
                    </li>
                  ))}
                </ul>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleConfirmParsedVoice}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl krushi-btn-primary text-xs font-bold"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Confirm &amp; Save to Farm Diary</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setParsedDraft(null)}
                    className="px-3 py-2 rounded-xl krushi-btn-secondary text-xs font-semibold"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* Manual Operation Entry */}
          <form onSubmit={handleManualOperation} className="p-5 rounded-2xl bg-card border border-borderLine card-border space-y-3">
            <h2 className="font-bold text-base">Manual Operation Entry</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-sm">
              <select value={opType} onChange={(e) => setOpType(e.target.value)} className="px-3 py-2 rounded-xl border border-borderLine bg-surface">
                <option value="irrigation">Irrigation</option>
                <option value="fertiliser">Fertiliser</option>
                <option value="sowing">Sowing</option>
                <option value="weeding">Weeding</option>
                <option value="spraying">Spraying (record only)</option>
                <option value="labour">Labour</option>
                <option value="machinery">Machinery</option>
                <option value="harvesting">Harvesting</option>
              </select>
              <select value={opPlotId} onChange={(e) => setOpPlotId(e.target.value)} className="px-3 py-2 rounded-xl border border-borderLine bg-surface">
                <option value="">Farm-wide</option>
                {plots.map((p) => (
                  <option key={p.id} value={p.id}>{p.plot_name}</option>
                ))}
              </select>
              <input type="number" step="0.1" placeholder="Quantity / Hours (optional)" value={opQty} onChange={(e) => setOpQty(e.target.value)} className="px-3 py-2 rounded-xl border border-borderLine bg-surface" />
              <input type="text" placeholder="Unit (hours, kg)" value={opUnit} onChange={(e) => setOpUnit(e.target.value)} className="px-3 py-2 rounded-xl border border-borderLine bg-surface" />
              <input type="number" step="1" min="0" placeholder="Expense ₹ (optional)" value={opCostRs} onChange={(e) => setOpCostRs(e.target.value)} className="px-3 py-2 rounded-xl border border-borderLine bg-surface" />
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input type="text" placeholder="Notes" value={opNotes} onChange={(e) => setOpNotes(e.target.value)} className="flex-1 px-3 py-2 rounded-xl border border-borderLine bg-surface text-sm" />
              <button type="submit" className="inline-flex items-center justify-center gap-1.5 px-5 py-2 rounded-xl bg-brand text-white text-sm font-bold">
                <Plus className="w-4 h-4" />
                <span>Save Operation</span>
              </button>
            </div>
          </form>

          {/* Operations Timeline */}
          <section className="space-y-2">
            <h2 className="font-bold text-base">Operation Timeline ({data?.operations?.length || 0})</h2>
            {!data?.operations?.length ? (
              <p className="text-sm text-inkMuted">No operations logged yet.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {data.operations.map((op) => (
                  <article
                    key={op.id}
                    className={`p-3.5 rounded-xl bg-card border border-borderLine border-l-4 ${
                      op.status === 'due' || op.status === 'delayed'
                        ? 'border-l-[var(--accent-amber)]'
                        : 'border-l-brand'
                    } card-interactive text-xs space-y-1`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <StatusBadge variant={op.status === 'due' || op.status === 'delayed' ? 'attention' : 'info'} label={`${op.operation_type.toUpperCase()} • ${op.status}`} />
                      <span className="text-inkMuted">{op.data_origin === 'demo_synthetic' ? 'Sample' : op.quantity_origin}</span>
                    </div>
                    <div className="font-bold text-sm">
                      {op.plot_name || 'Farm-wide'} {op.crop_name ? `— ${op.crop_name}` : ''}
                    </div>
                    {op.notes && <p className="text-inkMuted">{op.notes}</p>}
                    <div className="flex justify-between text-[11px] text-inkMuted pt-1">
                      <span>{op.quantity_value ? `${op.quantity_value} ${op.quantity_unit || ''}` : 'Quantity unknown'}</span>
                      <span>{op.cost_paise ? formatRs(op.cost_paise) : 'No expense recorded'}</span>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {tab === 'ledger' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-xl bg-card border border-borderLine border-l-4 border-l-[var(--accent-amber)] card-interactive">
              <div className="text-xs text-inkMuted">Spent So Far</div>
              <div className="text-lg font-extrabold">{formatRs(summary.spentSoFarPaise || 0)}</div>
            </div>
            <div className="p-3.5 rounded-xl bg-card border border-borderLine border-l-4 border-l-[var(--accent-green)] card-interactive">
              <div className="text-xs text-inkMuted">Income Received</div>
              <div className="text-lg font-extrabold text-brand">{formatRs(summary.incomeReceivedPaise || 0)}</div>
            </div>
            <div className="p-3.5 rounded-xl bg-card border border-borderLine border-l-4 border-l-[var(--accent-blue)] card-interactive">
              <div className="text-xs text-inkMuted">Outstanding Receivable</div>
              <div className="text-lg font-extrabold">{formatRs(summary.outstandingIncomePaise || 0)}</div>
            </div>
            <div className="p-3.5 rounded-xl bg-card border border-borderLine border-l-4 border-l-brand card-interactive">
              <div className="text-xs text-inkMuted">Net Recorded Position</div>
              <div className="text-lg font-extrabold">{formatRs(summary.netRecordedPositionPaise || 0)}</div>
            </div>
          </div>

          <form onSubmit={handleAddLedgerTx} className="p-4 rounded-2xl bg-card border border-borderLine grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-sm">
            <select value={txDir} onChange={(e) => setTxDir(e.target.value)} className="px-3 py-2 rounded-xl border border-borderLine bg-surface">
              <option value="expense">Expense</option>
              <option value="income">Income</option>
              <option value="advance">Advance</option>
              <option value="deduction">Deduction</option>
            </select>
            <select value={txCat} onChange={(e) => setTxCat(e.target.value)} className="px-3 py-2 rounded-xl border border-borderLine bg-surface">
              <option value="fertiliser">Fertiliser</option>
              <option value="seeds">Seeds</option>
              <option value="labour">Labour</option>
              <option value="irrigation">Irrigation</option>
              <option value="pesticides">Pesticides</option>
              <option value="machinery">Machinery</option>
              <option value="transport">Transport</option>
              <option value="storage">Storage</option>
              <option value="sale_proceeds">Sale Proceeds</option>
              <option value="other">Other</option>
            </select>
            <select value={txPlotId} onChange={(e) => setTxPlotId(e.target.value)} className="px-3 py-2 rounded-xl border border-borderLine bg-surface">
              <option value="">Unallocated</option>
              {plots.map((p) => (
                <option key={p.id} value={p.id}>{p.plot_name}</option>
              ))}
            </select>
            <input type="number" step="0.01" min="1" required placeholder="Amount (₹)" value={txAmountRs} onChange={(e) => setTxAmountRs(e.target.value)} className="px-3 py-2 rounded-xl border border-borderLine bg-surface" />
            <input type="text" placeholder="Note" value={txNotes} onChange={(e) => setTxNotes(e.target.value)} className="px-3 py-2 rounded-xl border border-borderLine bg-surface" />
            <div className="sm:col-span-2 lg:col-span-5">
              <button type="submit" className="px-5 py-2 rounded-xl bg-brand text-white font-bold text-sm">
                Add Ledger Transaction
              </button>
            </div>
          </form>

          <div className="space-y-2">
            {!data?.transactions?.length && (
              <p className="text-sm text-inkMuted">No ledger transactions recorded yet.</p>
            )}
            {(data?.transactions || []).map((tx) => (
              <div key={tx.id} className={`p-3 rounded-xl bg-card border border-borderLine flex flex-wrap items-center justify-between gap-2 text-xs ${tx.is_voided ? 'opacity-50 line-through' : ''}`}>
                <div>
                  <strong className="text-sm">{tx.category.toUpperCase()}</strong> ({tx.tx_direction}) — {tx.plot_name || 'Unallocated'}
                  <p className="text-inkMuted">{tx.notes || tx.counterparty || ''} • {String(tx.tx_date).slice(0, 10)}</p>
                </div>
                <div className="flex items-center gap-2">
                  {editingTxId === tx.id ? (
                    <>
                      <input
                        type="number"
                        value={editAmountRs}
                        onChange={(e) => setEditAmountRs(e.target.value)}
                        className="w-24 px-2 py-1 rounded border border-borderLine bg-surface min-h-0"
                      />
                      <button type="button" onClick={() => handleSaveTxEdit(tx.id)} className="px-2 py-1 rounded bg-brand text-white font-bold min-h-0">Save</button>
                    </>
                  ) : (
                    <>
                      <span className="font-extrabold text-sm">{formatRs(tx.amount_paise)}</span>
                      {!tx.is_voided && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingTxId(tx.id);
                              setEditAmountRs(String(Number(tx.amount_paise) / 100));
                            }}
                            className="p-1.5 rounded border border-borderLine min-h-0"
                            aria-label="Edit transaction"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmVoidId(tx.id)}
                            className="p-1.5 rounded border border-[var(--accent-red)] text-[var(--accent-red)] min-h-0"
                            aria-label="Void transaction"
                          >
                            <Ban className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </>
                  )}
                </div>
                {confirmVoidId === tx.id && (
                  <div className="w-full pt-2 mt-1 border-t border-borderLine flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[var(--accent-red)] font-semibold">{t('diary.voidConfirm')}</span>
                    <div className="flex gap-2">
                      <button type="button" onClick={() => handleVoidTx(tx.id)} className="px-2.5 py-1 rounded bg-[var(--accent-red)] text-white font-bold min-h-0">
                        {t('app.confirm')}
                      </button>
                      <button type="button" onClick={() => setConfirmVoidId(null)} className="px-2.5 py-1 rounded border border-borderLine min-h-0">
                        {t('app.cancel')}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'health' && (
        <div className="space-y-5">
          {plots.length === 0 ? (
            <div className="p-4 rounded-2xl bg-card border border-borderLine text-sm text-inkMuted">
              Add at least one plot in Onboarding or My Farm Profile before logging plot-linked crop-health observations.
            </div>
          ) : (
            <form onSubmit={handleAddCropHealth} className="p-4 rounded-2xl bg-card border border-borderLine space-y-3 text-sm">
              <h2 className="font-bold text-base">Record Crop-Health Observation (No Unverified Diagnosis or Dosage)</h2>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                <select value={chPlotId} onChange={(e) => setChPlotId(e.target.value)} className="px-3 py-2 rounded-xl border border-borderLine bg-surface" required>
                  {plots.map((p) => (
                    <option key={p.id} value={p.id}>{p.plot_name}</option>
                  ))}
                </select>
                <input type="text" required value={chCrop} onChange={(e) => setChCrop(e.target.value)} placeholder="Crop" className="px-3 py-2 rounded-xl border border-borderLine bg-surface" />
                <input type="text" value={chStage} onChange={(e) => setChStage(e.target.value)} placeholder="Growth stage" className="px-3 py-2 rounded-xl border border-borderLine bg-surface" />
                <select value={chSeverity} onChange={(e) => setChSeverity(e.target.value)} className="px-3 py-2 rounded-xl border border-borderLine bg-surface">
                  <option value="mild">Mild (farmer-observed)</option>
                  <option value="moderate">Moderate</option>
                  <option value="severe">Severe</option>
                  <option value="unknown">Unknown</option>
                </select>
              </div>
              <textarea required rows={2} value={chSymptom} onChange={(e) => setChSymptom(e.target.value)} placeholder="Describe visible leaf/stem/pod symptom..." className="w-full px-3 py-2 rounded-xl border border-borderLine bg-surface" />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <input type="file" accept="image/*" onChange={(e) => handleUploadPhoto(e.target.files?.[0])} className="text-xs" />
                  {chPhotoPath && <StatusBadge variant="favourable" label="Photo attached ✓" />}
                </div>
                <button type="submit" className="px-5 py-2 rounded-xl bg-brand text-white font-bold">
                  Save Observation
                </button>
              </div>
            </form>
          )}

          <div className="space-y-3">
            {!data?.cropHealth?.length && (
              <p className="text-sm text-inkMuted">No crop-health observations recorded yet.</p>
            )}
            {(data?.cropHealth || []).map((item) => (
              <article key={item.id} className="p-4 rounded-2xl bg-card border border-borderLine space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <strong className="text-sm">{item.plot_name} — {item.crop_name} ({item.crop_stage || 'Stage n/a'})</strong>
                  <StatusBadge variant="attention" label={`Severity: ${item.observed_severity}`} />
                </div>
                <p><strong>Observed Symptom:</strong> {item.symptom_text}</p>
                <p className="p-2.5 rounded-lg bg-surface border border-borderLine text-inkMuted">
                  <strong>Safe Next Steps:</strong> {item.advisory_guidance}
                </p>
              </article>
            ))}
          </div>
        </div>
      )}

      {tab === 'assistant' && (
        <div className="p-5 rounded-2xl bg-card border border-borderLine space-y-4">
          <h2 className="font-bold text-base">Ask About Your Saved Farm Records</h2>
          <div className="flex flex-wrap gap-2">
            {[
              'What work is pending for my soybean plot?',
              'How much have I spent on Plot A?',
              'What changed since I approved my plan?'
            ].map((sampleQ) => (
              <button
                key={sampleQ}
                type="button"
                onClick={() => handleAskAssistant(sampleQ)}
                className="px-3 py-1.5 rounded-lg border border-borderLine bg-surface text-xs font-semibold hover:bg-muted min-h-0"
              >
                {sampleQ}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask a question about your plots, pending work, or spending..."
              className="flex-1 px-3 py-2.5 rounded-xl border border-borderLine bg-surface text-sm"
            />
            <button type="button" onClick={() => handleAskAssistant()} className="px-4 py-2.5 rounded-xl bg-brand text-white text-sm font-bold">
              Ask
            </button>
          </div>

          {assistantReply && (
            <div className="p-4 rounded-xl bg-surface border border-borderLine space-y-2 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <strong>Answer (Scoped strictly to your farm)</strong>
                  <StatusBadge
                    variant={assistantReply.assistantMode === 'deterministic_plus_groq_grounded' ? 'favourable' : 'info'}
                    label={assistantReply.assistantMode === 'deterministic_plus_groq_grounded' ? 'Farm Records + Groq Grounded' : 'Deterministic Farm Records'}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => speakText(assistantReply.answer)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-borderLine bg-card text-xs font-semibold min-h-0"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>{speaking ? 'Stop' : 'Read Aloud'}</span>
                </button>
              </div>
              <p>{assistantReply.answer}</p>
              <p className="text-xs text-inkMuted">{assistantReply.limitations}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
