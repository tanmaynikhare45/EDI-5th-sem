import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bot,
  Send,
  FileCheck2,
  ShieldAlert,
  FileText,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import AppShell from '../components/layout/AppShell';
import api from '../utils/api';

const SUGGESTED_QUESTIONS = [
  'Summarize my latest verified lab report values.',
  'What is my latest hemoglobin level?',
  'What are my glucose and cholesterol values?',
  'What is my Vitamin D level?',
];

const AIAssistantPage = () => {
  const [records, setRecords] = useState([]);
  const [loadingRecords, setLoadingRecords] = useState(true);
  const [messages, setMessages] = useState([
    {
      sender: 'bot',
      text: 'Hello! I am the AyuNexus AI Clinical Records Assistant. I answer questions strictly from your saved medical records, cite the exact source report, and abstain when a measurement is not in your records.',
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
        setRecords(Array.isArray(res.data?.records) ? res.data.records : []);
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
      const res = await api.post('/assistant/records-chat', { message: q });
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

  const verifiedCount = records.filter((r) => !r.needsVerification).length;

  return (
    <AppShell
      title="Report-Grounded AI Health Assistant"
      subtitle="Answers strictly from your verified medical records with explicit report citations"
      actions={
        <Link
          to="/ayurvedic-wellness"
          className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-xl hover:bg-emerald-100"
        >
          Ayurvedic Wellness Hub
        </Link>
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

          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <div className="flex items-center gap-2 mb-2">
              <ShieldAlert className="w-5 h-5 text-blue-600" />
              <h2 className="text-sm font-bold text-slate-900">Strict Grounding Rules</h2>
            </div>
            <ul className="text-xs text-slate-600 space-y-1.5 list-disc pl-4">
              <li>Retrieves values only from your saved records.</li>
              <li>Cites the exact supporting report title and date.</li>
              <li>Abstains when records do not contain the answer.</li>
              <li>Keeps clinical lab answers separate from Ayurvedic advice.</li>
            </ul>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2.5">
              Try Grounded Prompts
            </h3>
            <div className="space-y-2">
              {SUGGESTED_QUESTIONS.map((q) => (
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
        <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 flex flex-col h-[580px] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-700">
                <Bot className="w-4 h-4" />
              </div>
              <div>
                <p className="text-sm font-bold text-slate-900">Clinical Records Assistant</p>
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
                        Supporting Reports:
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {msg.citations.map((cit) => (
                          <span
                            key={cit.recordId}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-teal-50 border border-teal-200 text-teal-800 text-[11px] font-medium"
                          >
                            <FileText className="w-3 h-3" />
                            <span>
                              {cit.title} ({cit.reportDate})
                            </span>
                          </span>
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
                  <span>Retrieving matching values from your records...</span>
                </div>
              </div>
            )}
          </div>

          <form onSubmit={handleSubmit} className="p-4 border-t border-slate-200 bg-white flex gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about a lab value, report date, or trend in your saved records..."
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
    </AppShell>
  );
};

export default AIAssistantPage;
