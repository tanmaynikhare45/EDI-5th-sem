import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Bot,
  Send,
  FileCheck2,
  ShieldAlert,
  FileText,
  Loader2,
  AlertCircle,
  GitCompare,
  ExternalLink,
} from 'lucide-react';
import AppShell from '../components/layout/AppShell';
import SourceReportModal from '../components/medical/SourceReportModal';
import api from '../utils/api';

const SINGLE_REPORT_QUESTIONS = [
  'I have been feeling very tired. What could be some common causes?',
  'Summarize my latest verified lab report values.',
  'What is my latest hemoglobin level?',
  'What is my Vitamin D level?',
];

const COMPARISON_QUESTIONS = [
  'Compare my two selected reports and summarize the changes.',
  'Which measurements were missing or had incompatible units between reports?',
  'How did my glucose and hemoglobin change between reports?',
];

const AIAssistantPage = () => {
  const [searchParams] = useSearchParams();
  const [records, setRecords] = useState([]);
  const [loadingRecords, setLoadingRecords] = useState(true);
  const [baseId, setBaseId] = useState(searchParams.get('baseId') || '');
  const [targetId, setTargetId] = useState(searchParams.get('targetId') || '');
  const [sourceModalRecord, setSourceModalRecord] = useState(null);

  const [messages, setMessages] = useState([
    {
      sender: 'bot',
      text: 'Hello! I can answer general, non-diagnostic health questions and help explain your saved medical reports. I cite your reports when I use their values, and compare reports only when you ask for a comparison.',
      citations: [],
      abstained: false,
    },
  ]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    const loadRecords = async () => {
      try {
        const res = await api.get('/medical-records');
        const list = Array.isArray(res.data?.records) ? res.data.records : [];
        setRecords(list);

        if (list.length >= 2) {
          const sorted = [...list].sort(
            (a, b) => new Date(a.reportDate || a.createdAt) - new Date(b.reportDate || b.createdAt)
          );
          setBaseId((prev) => prev || sorted[0]._id);
          setTargetId((prev) => prev || sorted[sorted.length - 1]._id);
        }
      } catch {
        setRecords([]);
      } finally {
        setLoadingRecords(false);
      }
    };
    loadRecords();
  }, []);

  const sendQuestion = async (questionText) => {
    const q = String(questionText || '').trim();
    if (!q || sending) return;

    setInput('');
    setMessages((prev) => [...prev, { sender: 'user', text: q }]);
    setSending(true);

    try {
      const payload = { message: q };
      if (baseId && targetId && baseId !== targetId) {
        payload.baseId = baseId;
        payload.targetId = targetId;
      }
      const res = await api.post('/assistant/records-chat', payload);
      setMessages((prev) => [
        ...prev,
        {
          sender: 'bot',
          text: res.data?.reply || 'No response received.',
          citations: res.data?.citations || [],
          abstained: Boolean(res.data?.abstained),
          provider: res.data?.provider || '',
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          sender: 'bot',
          text: err.response?.data?.message || 'Unable to query medical records right now.',
          citations: [],
          abstained: true,
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    sendQuestion(input);
  };

  const openCitationSource = (cit) => {
    const matched = records.find((r) => String(r._id) === String(cit.recordId));
    setSourceModalRecord(
      matched || {
        _id: cit.recordId,
        title: cit.title,
        reportDate: cit.reportDate,
        sourceFile: { originalName: cit.sourceFile },
      }
    );
  };

  const verifiedCount = records.filter((r) => !r.needsVerification).length;
  const promptList = [
    ...SINGLE_REPORT_QUESTIONS,
    ...(records.length >= 2 ? COMPARISON_QUESTIONS : []),
  ];

  return (
    <AppShell
      title="Report-Grounded AI Health Assistant"
      subtitle="General health information plus cited answers from your saved reports and comparisons when requested"
      actions={
        <div className="flex items-center gap-2">
          <Link
            to="/health-timeline"
            className="text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 px-3 py-1.5 rounded-xl hover:bg-blue-100"
          >
            Timeline &amp; Compare
          </Link>
          <Link
            to="/ayurvedic-wellness"
            className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-xl hover:bg-emerald-100"
          >
            Ayurvedic Hub
          </Link>
        </div>
      }
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Context & Guardrails Panel */}
        <div className="lg:col-span-4 space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <div className="flex items-center gap-2 mb-2">
              <FileCheck2 className="w-5 h-5 text-teal-600" />
              <h2 className="text-sm font-bold text-slate-900">Grounded Record Context</h2>
            </div>
            {loadingRecords ? (
              <p className="text-xs text-slate-500">Checking saved records...</p>
            ) : (
              <div className="space-y-2 text-xs text-slate-600">
                <p>
                  Total Saved Reports: <strong className="text-slate-900">{records.length}</strong>
                </p>
                <p>
                  Verified Reports: <strong className="text-emerald-700">{verifiedCount}</strong>
                </p>
                {records.length === 0 && (
                  <Link
                    to="/medical-records"
                    className="inline-block mt-2 text-xs font-semibold text-teal-700 hover:underline"
                  >
                    Upload &amp; verify a report first →
                  </Link>
                )}
              </div>
            )}
          </div>

          {records.length >= 2 && (
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <div className="flex items-center gap-2">
                <GitCompare className="w-4 h-4 text-blue-600" />
                <h2 className="text-sm font-bold text-slate-900">Active Comparison Pair</h2>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">Report A</label>
                <select
                  value={baseId}
                  onChange={(e) => setBaseId(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
                >
                  {records.map((r) => (
                    <option key={r._id} value={r._id}>
                      {r.reportDate} — {r.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">Report B</label>
                <select
                  value={targetId}
                  onChange={(e) => setTargetId(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
                >
                  {records.map((r) => (
                    <option key={r._id} value={r._id}>
                      {r.reportDate} — {r.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <div className="flex items-center gap-2 mb-2">
              <ShieldAlert className="w-5 h-5 text-blue-600" />
              <h2 className="text-sm font-bold text-slate-900">How answers are grounded</h2>
            </div>
            <ul className="text-xs text-slate-600 space-y-1.5 list-disc pl-4">
              <li>Answers general health questions with cautious, non-diagnostic information.</li>
              <li>Uses and cites your saved reports when you ask about your own values.</li>
              <li>Compares the selected reports only when you ask to compare or describe changes.</li>
              <li>Never presents report changes as diagnoses or mixes Ayurvedic advice here.</li>
            </ul>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2.5">
              Try asking
            </h3>
            <div className="space-y-2">
              {promptList.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => sendQuestion(q)}
                  disabled={sending}
                  className="w-full text-left px-3 py-2 rounded-xl border border-slate-200 hover:border-teal-300 hover:bg-teal-50/40 text-xs font-medium text-slate-700 transition-colors"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Chat Area */}
        <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 flex flex-col h-[600px] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-700">
                <Bot className="w-4 h-4" />
              </div>
              <div>
                <p className="text-sm font-bold text-slate-900">Clinical Records &amp; Comparison Assistant</p>
                <p className="text-[11px] text-slate-500">Citation-backed &amp; non-diagnostic</p>
              </div>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-slate-50/60">
            {messages.map((msg, idx) => (
              <div
                key={idx}
                className={`flex ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm ${
                    msg.sender === 'user'
                      ? 'bg-teal-600 text-white rounded-br-xs'
                      : 'bg-white border border-slate-200 text-slate-800 rounded-bl-xs shadow-xs'
                  }`}
                >
                  {msg.sender === 'bot' && msg.abstained && (
                    <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold mb-2">
                      <AlertCircle className="w-3 h-3" />
                      <span>Abstained — Data Not Found in Records</span>
                    </div>
                  )}

                  <p className="whitespace-pre-wrap leading-relaxed text-xs sm:text-sm">{msg.text}</p>

                  {msg.sender === 'bot' && msg.citations && msg.citations.length > 0 && (
                    <div className="mt-3 pt-2.5 border-t border-slate-100">
                      <p className="text-[11px] font-semibold text-slate-500 mb-1.5">
                        Supporting Reports (click to view source):
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {msg.citations.map((cit) => (
                          <button
                            key={cit.recordId}
                            type="button"
                            onClick={() => openCitationSource(cit)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-teal-50 border border-teal-200 text-teal-800 hover:bg-teal-100 text-[11px] font-medium"
                          >
                            <FileText className="w-3 h-3" />
                            <span>
                              {cit.title} ({cit.reportDate})
                            </span>
                            {cit.hasSourceFile && <ExternalLink className="w-2.5 h-2.5 ml-0.5" />}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))}

            {sending && (
              <div className="flex justify-start">
                <div className="bg-white border border-slate-200 rounded-2xl px-4 py-3 text-xs text-slate-500 flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-teal-600" />
                  <span>Preparing an answer and checking relevant report details...</span>
                </div>
              </div>
            )}
          </div>

          <form onSubmit={handleSubmit} className="p-4 border-t border-slate-200 bg-white flex gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about lab values, longitudinal changes, or missing/incompatible units..."
              disabled={sending}
              className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-teal-500 outline-none"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-sm font-semibold"
            >
              <Send className="w-4 h-4" />
              <span>Ask</span>
            </button>
          </form>
        </div>
      </div>

      {sourceModalRecord && (
        <SourceReportModal
          record={sourceModalRecord}
          onClose={() => setSourceModalRecord(null)}
        />
      )}
    </AppShell>
  );
};

export default AIAssistantPage;
