import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler,
} from 'chart.js';
import { Line } from 'react-chartjs-2';
import {
  GitCompare,
  Calendar,
  AlertTriangle,
  TrendingUp,
  TrendingDown,
  Minus,
  FileUp,
  Info,
  ExternalLink,
  Bot,
  Send,
  Loader2,
  FileText,
  AlertCircle,
  ArrowRight,
  Scale,
} from 'lucide-react';
import AppShell from '../components/layout/AppShell';
import SourceReportModal from '../components/medical/SourceReportModal';
import api from '../utils/api';
import { useTheme } from '../context/ThemeContext';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler
);

const QUICK_COMPARISON_PROMPTS = [
  'Summarize the changes between these two reports.',
  'Which measurements were skipped, missing, or had incompatible units?',
  'Explain any flagged changes between the reports.',
];

const HealthTimelinePage = () => {
  const { isDark } = useTheme();
  const [timeline, setTimeline] = useState([]);
  const [seriesList, setSeriesList] = useState([]);
  const [selectedSeriesId, setSelectedSeriesId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Two-report comparison state
  const [baseId, setBaseId] = useState('');
  const [targetId, setTargetId] = useState('');
  const [comparison, setComparison] = useState(null);
  const [comparing, setComparing] = useState(false);
  const [compareError, setCompareError] = useState('');
  const [viewMode, setViewMode] = useState('cards'); // 'cards' | 'table'

  // Source modal
  const [sourceModalRecord, setSourceModalRecord] = useState(null);

  // Embedded comparison AI Q&A state
  const [qaInput, setQaInput] = useState('');
  const [qaSending, setQaSending] = useState(false);
  const [qaMessages, setQaMessages] = useState([]);

  useEffect(() => {
    const fetchTimeline = async () => {
      setLoading(true);
      setError('');
      try {
        const res = await api.get('/medical-records/timeline');
        const tl = res.data?.timeline || [];
        const series = res.data?.biomarkerSeries || [];
        setTimeline(tl);
        setSeriesList(series);

        if (series.length > 0) {
          setSelectedSeriesId(series[0].seriesId);
        }
        if (tl.length >= 2) {
          setBaseId(tl[0]._id);
          setTargetId(tl[tl.length - 1]._id);
        } else if (tl.length === 1) {
          setBaseId(tl[0]._id);
        }
      } catch (err) {
        setError(err.response?.data?.message || 'Unable to load health timeline.');
      } finally {
        setLoading(false);
      }
    };
    fetchTimeline();
  }, []);

  useEffect(() => {
    if (!baseId || !targetId || baseId === targetId) {
      setComparison(null);
      return;
    }

    const runCompare = async () => {
      setComparing(true);
      setCompareError('');
      try {
        const res = await api.get(
          `/medical-records/compare?baseId=${encodeURIComponent(baseId)}&targetId=${encodeURIComponent(targetId)}`
        );
        setComparison(res.data?.comparison || null);
      } catch (err) {
        setCompareError(err.response?.data?.message || 'Comparison failed.');
      } finally {
        setComparing(false);
      }
    };
    runCompare();
  }, [baseId, targetId]);

  const handleAskComparison = async (questionText) => {
    const q = String(questionText || '').trim();
    if (!q || qaSending) return;

    setQaInput('');
    setQaMessages((prev) => [...prev, { sender: 'user', text: q }]);
    setQaSending(true);

    try {
      const res = await api.post('/assistant/records-chat', {
        message: q,
        baseId,
        targetId,
      });
      setQaMessages((prev) => [
        ...prev,
        {
          sender: 'bot',
          text: res.data?.reply || 'No response returned.',
          citations: res.data?.citations || [],
          abstained: Boolean(res.data?.abstained),
        },
      ]);
    } catch (err) {
      setQaMessages((prev) => [
        ...prev,
        {
          sender: 'bot',
          text: err.response?.data?.message || 'Unable to query comparison right now.',
          citations: [],
          abstained: true,
        },
      ]);
    } finally {
      setQaSending(false);
    }
  };

  const openSourceById = (recordId) => {
    const found = timeline.find((item) => String(item._id) === String(recordId));
    if (found) {
      setSourceModalRecord(found);
    }
  };

  const activeSeries = seriesList.find((s) => s.seriesId === selectedSeriesId) || seriesList[0];

  const chartData = activeSeries
    ? {
        labels: activeSeries.points.map((p) => p.reportDate),
        datasets: [
          {
            label: `${activeSeries.label}${activeSeries.unit ? ` (${activeSeries.unit})` : ''}`,
            data: activeSeries.points.map((p) => p.value),
            borderColor: '#0d9488',
            backgroundColor: isDark ? 'rgba(45, 212, 191, 0.14)' : 'rgba(13, 148, 136, 0.1)',
            tension: 0.25,
            fill: true,
            pointRadius: 6,
            pointHoverRadius: 8,
            pointBackgroundColor: activeSeries.points.map((p) =>
              p.status === 'high' ? '#e11d48' : p.status === 'low' ? '#d97706' : '#0d9488'
            ),
          },
        ],
      }
    : null;

  const missingEntries = comparison
    ? [...(comparison.missingFromEarlier || []), ...(comparison.missingFromLater || [])]
    : [];

  return (
    <AppShell
      title="Longitudinal Medical Report Intelligence"
      subtitle="Compare reports across dates, normalize compatible units, inspect source documents, and ask cited AI questions"
      actions={
        <div className="flex items-center gap-2">
          {baseId && targetId && baseId !== targetId && (
            <Link
              to={`/ai-assistant?baseId=${encodeURIComponent(baseId)}&targetId=${encodeURIComponent(targetId)}`}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100 text-xs font-semibold"
            >
              <Bot className="w-4 h-4" />
              <span>Full AI Assistant</span>
            </Link>
          )}
          <Link
            to="/medical-records"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold"
          >
            <FileUp className="w-4 h-4" />
            <span>Upload Report</span>
          </Link>
        </div>
      }
    >
      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
          Loading longitudinal medical timeline...
        </div>
      ) : error ? (
        <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 text-xs text-rose-700">
          {error}
        </div>
      ) : timeline.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center">
          <p className="text-base font-bold text-slate-800">No medical reports in your timeline yet</p>
          <p className="text-xs text-slate-500 mt-1 mb-4">
            Upload and verify two medical reports from different dates to unlock longitudinal comparison and trend charts.
          </p>
          <Link
            to="/medical-records"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-teal-600 text-white text-xs font-semibold hover:bg-teal-700"
          >
            <FileUp className="w-4 h-4" />
            <span>Go to Medical Records</span>
          </Link>
        </div>
      ) : (
        <div className="space-y-6">
          {/* 1. Two-Report Comparison & Analytics */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-700">
                  <GitCompare className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900">Longitudinal Report Comparison</h2>
                  <p className="text-xs text-slate-500">
                    Automatically matches overlapping biomarkers and compares only compatible or safely normalized units
                  </p>
                </div>
              </div>

              {comparison && (
                <div className="inline-flex rounded-xl border border-slate-200 p-0.5 bg-slate-50 self-start">
                  <button
                    type="button"
                    onClick={() => setViewMode('cards')}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                      viewMode === 'cards'
                        ? 'bg-white text-teal-700 shadow-xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    Cards
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('table')}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                      viewMode === 'table'
                        ? 'bg-white text-teal-700 shadow-xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    Table
                  </button>
                </div>
              )}
            </div>

            {timeline.length < 2 ? (
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <span>
                  Upload and verify a second medical report from a different date to enable longitudinal comparison.
                </span>
                <Link
                  to="/medical-records"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-600 text-white font-semibold shrink-0"
                >
                  <FileUp className="w-3.5 h-3.5" />
                  <span>Upload Second Report</span>
                </Link>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Report A</label>
                    <select
                      value={baseId}
                      onChange={(e) => setBaseId(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium bg-white"
                    >
                      {timeline.map((r) => (
                        <option key={r._id} value={r._id}>
                          {r.reportDate} — {r.title}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Report B</label>
                    <select
                      value={targetId}
                      onChange={(e) => setTargetId(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium bg-white"
                    >
                      {timeline.map((r) => (
                        <option key={r._id} value={r._id}>
                          {r.reportDate} — {r.title}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {baseId === targetId && (
                  <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-xl p-3">
                    Select two different reports to compare.
                  </p>
                )}

                {compareError && (
                  <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl p-3">
                    {compareError}
                  </p>
                )}

                {comparing && <p className="text-xs text-slate-500 py-4">Comparing reports...</p>}

                {comparison && !comparing && (
                  <div className="space-y-5">
                    {/* Source Report Header Pair + Open Source Actions */}
                    <div className="grid grid-cols-1 md:grid-cols-11 gap-3 items-center">
                      <div className="md:col-span-5 p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                            Earlier Report • {comparison.earlierReport.reportDate}
                          </span>
                          <p className="text-sm font-bold text-slate-900 truncate">
                            {comparison.earlierReport.title}
                          </p>
                          <p className="text-[11px] text-slate-500 truncate">
                            {comparison.earlierReport.sourceFile?.originalName || comparison.earlierReport.labName || 'Saved record'}
                          </p>
                        </div>
                        {comparison.earlierReport.sourceFile?.storedFilename && (
                          <button
                            type="button"
                            onClick={() => openSourceById(comparison.earlierReport._id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100 text-xs font-semibold shrink-0"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>Source</span>
                          </button>
                        )}
                      </div>

                      <div className="hidden md:flex md:col-span-1 justify-center text-slate-400">
                        <ArrowRight className="w-5 h-5" />
                      </div>

                      <div className="md:col-span-5 p-3.5 rounded-xl bg-teal-50/50 border border-teal-200 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-teal-700">
                            Latest Report • {comparison.laterReport.reportDate}
                          </span>
                          <p className="text-sm font-bold text-slate-900 truncate">
                            {comparison.laterReport.title}
                          </p>
                          <p className="text-[11px] text-slate-500 truncate">
                            {comparison.laterReport.sourceFile?.originalName || comparison.laterReport.labName || 'Saved record'}
                          </p>
                        </div>
                        {comparison.laterReport.sourceFile?.storedFilename && (
                          <button
                            type="button"
                            onClick={() => openSourceById(comparison.laterReport._id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100 text-xs font-semibold shrink-0"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>Source</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Summary Metrics Strip */}
                    <div className="grid grid-cols-3 gap-3">
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                        <p className="text-[11px] font-semibold uppercase text-slate-500">Comparable</p>
                        <p className="text-lg font-bold text-teal-700">{comparison.comparableCount}</p>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                        <p className="text-[11px] font-semibold uppercase text-slate-500">Incompatible Units</p>
                        <p className="text-lg font-bold text-amber-700">{comparison.incompatibleCount}</p>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                        <p className="text-[11px] font-semibold uppercase text-slate-500">Single-Report Only</p>
                        <p className="text-lg font-bold text-slate-700">{missingEntries.length}</p>
                      </div>
                    </div>

                    {/* Non-diagnostic Disclaimer */}
                    <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200 text-xs text-blue-900 flex items-start gap-2">
                      <Info className="w-4 h-4 shrink-0 mt-0.5 text-blue-700" />
                      <span>{comparison.disclaimer}</span>
                    </div>

                    {/* Comparable Measurements: Cards OR Table */}
                    {comparison.comparisons.length === 0 ? (
                      <p className="text-xs text-slate-500 py-4">
                        No overlapping compatible biomarkers found between these two reports.
                      </p>
                    ) : viewMode === 'cards' ? (
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {comparison.comparisons.map((row) => (
                          <div
                            key={row.canonicalKey}
                            className="p-4 rounded-xl border border-slate-200 bg-slate-50/40 flex flex-col justify-between gap-3"
                          >
                            <div>
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <h3 className="text-sm font-bold text-slate-900">{row.label}</h3>
                                  {row.referenceRange && (
                                    <p className="text-[11px] text-slate-500">Ref: {row.referenceRange}</p>
                                  )}
                                </div>
                                <span
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold ${
                                    row.absoluteChange > 0
                                      ? 'bg-blue-50 text-blue-700 border border-blue-200'
                                      : row.absoluteChange < 0
                                      ? 'bg-teal-50 text-teal-700 border border-teal-200'
                                      : 'bg-slate-100 text-slate-600 border border-slate-200'
                                  }`}
                                >
                                  {row.absoluteChange > 0 ? (
                                    <TrendingUp className="w-3 h-3" />
                                  ) : row.absoluteChange < 0 ? (
                                    <TrendingDown className="w-3 h-3" />
                                  ) : (
                                    <Minus className="w-3 h-3" />
                                  )}
                                  {row.absoluteChange > 0 ? '+' : ''}
                                  {row.absoluteChange} {row.unit}
                                  {row.percentChange !== null && (
                                    <span>
                                      ({row.percentChange > 0 ? '+' : ''}
                                      {row.percentChange}%)
                                    </span>
                                  )}
                                </span>
                              </div>

                              <div className="grid grid-cols-2 gap-2 mt-3">
                                <div className="p-2.5 rounded-lg bg-white border border-slate-200">
                                  <p className="text-[10px] uppercase font-semibold text-slate-400">
                                    {comparison.earlierReport.reportDate}
                                  </p>
                                  <p className="text-sm font-bold text-slate-700">
                                    {row.previousValue} {row.unit}
                                  </p>
                                  {row.unitConverted && (
                                    <p className="text-[10px] text-slate-400">Raw: {row.previousRaw}</p>
                                  )}
                                </div>
                                <div className="p-2.5 rounded-lg bg-white border border-slate-200">
                                  <p className="text-[10px] uppercase font-semibold text-teal-600">
                                    {comparison.laterReport.reportDate}
                                  </p>
                                  <p className="text-sm font-bold text-slate-900">
                                    {row.latestValue} {row.unit}
                                  </p>
                                  {row.unitConverted && (
                                    <p className="text-[10px] text-slate-400">Raw: {row.latestRaw}</p>
                                  )}
                                </div>
                              </div>

                              {row.unitConverted && row.normalizationNote && (
                                <div className="mt-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-cyan-50 border border-cyan-200 text-cyan-700 text-[11px]">
                                  <Scale className="w-3 h-3 shrink-0" />
                                  <span>{row.normalizationNote}</span>
                                </div>
                              )}
                            </div>

                            {row.flags.length > 0 && (
                              <div className="space-y-1 pt-2 border-t border-slate-200/70">
                                {row.flags.map((f, i) => (
                                  <div
                                    key={i}
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium mr-1 ${
                                      f.severity === 'attention'
                                        ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                        : f.severity === 'warning'
                                        ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                        : 'bg-blue-50 text-blue-700 border border-blue-200'
                                    }`}
                                  >
                                    <AlertTriangle className="w-3 h-3 shrink-0" />
                                    <span>{f.message}</span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-sm">
                          <thead>
                            <tr className="border-b border-slate-200 text-xs text-slate-500 uppercase">
                              <th className="py-2 pr-3 font-semibold">Biomarker</th>
                              <th className="py-2 pr-3 font-semibold">
                                Previous ({comparison.earlierReport.reportDate})
                              </th>
                              <th className="py-2 pr-3 font-semibold">
                                Latest ({comparison.laterReport.reportDate})
                              </th>
                              <th className="py-2 pr-3 font-semibold">Absolute &amp; % Change</th>
                              <th className="py-2 font-semibold">Transparent Flags</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {comparison.comparisons.map((row) => (
                              <tr key={row.canonicalKey}>
                                <td className="py-3 pr-3">
                                  <p className="font-semibold text-slate-800 text-xs">{row.label}</p>
                                  {row.referenceRange && (
                                    <p className="text-[11px] text-slate-400">Ref: {row.referenceRange}</p>
                                  )}
                                  {row.unitConverted && (
                                    <p className="text-[10px] text-cyan-700">{row.normalizationNote}</p>
                                  )}
                                </td>
                                <td className="py-3 pr-3 text-xs text-slate-600">
                                  {row.previousValue} {row.unit}
                                </td>
                                <td className="py-3 pr-3 text-xs font-bold text-slate-900">
                                  {row.latestValue} {row.unit}
                                </td>
                                <td className="py-3 pr-3 text-xs">
                                  <span
                                    className={`inline-flex items-center gap-1 font-semibold ${
                                      row.absoluteChange > 0
                                        ? 'text-blue-700'
                                        : row.absoluteChange < 0
                                        ? 'text-teal-700'
                                        : 'text-slate-500'
                                    }`}
                                  >
                                    {row.absoluteChange > 0 ? (
                                      <TrendingUp className="w-3.5 h-3.5" />
                                    ) : row.absoluteChange < 0 ? (
                                      <TrendingDown className="w-3.5 h-3.5" />
                                    ) : (
                                      <Minus className="w-3.5 h-3.5" />
                                    )}
                                    {row.absoluteChange > 0 ? '+' : ''}
                                    {row.absoluteChange} {row.unit}
                                    {row.percentChange !== null && (
                                      <span className="text-slate-400 font-normal">
                                        ({row.percentChange > 0 ? '+' : ''}
                                        {row.percentChange}%)
                                      </span>
                                    )}
                                  </span>
                                </td>
                                <td className="py-3">
                                  {row.flags.length === 0 ? (
                                    <span className="text-[11px] text-slate-400">No rule flags</span>
                                  ) : (
                                    <div className="space-y-1">
                                      {row.flags.map((f, i) => (
                                        <span
                                          key={i}
                                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium mr-1 ${
                                            f.severity === 'attention'
                                              ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                              : f.severity === 'warning'
                                              ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                              : 'bg-blue-50 text-blue-700 border border-blue-200'
                                          }`}
                                        >
                                          <AlertTriangle className="w-3 h-3 shrink-0" />
                                          {f.message}
                                        </span>
                                      ))}
                                    </div>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {/* Missing or Incompatible Measurements Explanation */}
                    {(comparison.incompatible.length > 0 || missingEntries.length > 0) && (
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        {comparison.incompatible.length > 0 && (
                          <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                            <p className="font-bold mb-1.5 flex items-center gap-1.5">
                              <AlertTriangle className="w-4 h-4 shrink-0" />
                              <span>Excluded Due to Incompatible or Missing Units</span>
                            </p>
                            <p className="text-[11px] text-amber-800 mb-2">
                              Values on different or unconvertible clinical scales are never mixed or guessed.
                            </p>
                            <ul className="list-disc pl-4 space-y-1">
                              {comparison.incompatible.map((inc, idx) => (
                                <li key={idx}>
                                  <strong>{inc.label}</strong> ({inc.previousValue} {inc.previousUnit || 'none'} vs{' '}
                                  {inc.latestValue} {inc.latestUnit || 'none'}): {inc.reason}
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {missingEntries.length > 0 && (
                          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700">
                            <p className="font-bold mb-1.5 flex items-center gap-1.5 text-slate-900">
                              <Info className="w-4 h-4 text-blue-600 shrink-0" />
                              <span>Measurements Present in Only One Report</span>
                            </p>
                            <p className="text-[11px] text-slate-500 mb-2">
                              Absent values are never interpolated or filled in.
                            </p>
                            <ul className="list-disc pl-4 space-y-1">
                              {missingEntries.map((mis, idx) => (
                                <li key={idx}>{mis.reason}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>

          {/* 2. Interactive Biomarker Timeline Chart */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">Interactive Biomarker Timeline Chart</h2>
                <p className="text-xs text-slate-500">
                  Plots chronological measurements sharing compatible units (red = high, amber = low, teal = normal/other)
                </p>
              </div>
              {seriesList.length > 0 && (
                <select
                  value={selectedSeriesId}
                  onChange={(e) => setSelectedSeriesId(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 bg-white focus:border-teal-500 outline-none"
                >
                  {seriesList.map((s) => (
                    <option key={s.seriesId} value={s.seriesId}>
                      {s.label} {s.unit ? `(${s.unit})` : ''} — {s.points.length} pt{s.points.length === 1 ? '' : 's'}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {chartData && activeSeries?.points?.length > 0 ? (
              <div className="h-64">
                <Line
                  data={chartData}
                  options={{
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                      legend: {
                        display: true,
                        position: 'top',
                        labels: { color: isDark ? '#e2e8f0' : '#334155' },
                      },
                      tooltip: {
                        callbacks: {
                          afterLabel: (ctx) => {
                            const pt = activeSeries.points[ctx.dataIndex];
                            if (!pt) return [];
                            const extra = [`Report: ${pt.reportTitle}`];
                            if (pt.rawUnit && pt.rawUnit !== activeSeries.unit) {
                              extra.push(`Original: ${pt.rawValue} ${pt.rawUnit}`);
                            }
                            if (pt.referenceRange) {
                              extra.push(`Reference: ${pt.referenceRange}`);
                            }
                            return extra;
                          },
                        },
                      },
                    },
                    scales: {
                      x: {
                        ticks: { color: isDark ? '#94a3b8' : '#475569' },
                        grid: { color: isDark ? 'rgba(148, 163, 184, 0.12)' : 'rgba(15, 23, 42, 0.06)' },
                      },
                      y: {
                        beginAtZero: false,
                        ticks: { color: isDark ? '#94a3b8' : '#475569' },
                        grid: { color: isDark ? 'rgba(148, 163, 184, 0.12)' : 'rgba(15, 23, 42, 0.06)' },
                      },
                    },
                  }}
                />
              </div>
            ) : (
              <p className="text-xs text-slate-500 py-8 text-center">
                No numeric biomarker series available to chart.
              </p>
            )}
          </div>

          {/* 3. Ask AI Assistant About This Comparison */}
          {comparison && (
            <div className="bg-white rounded-2xl border border-slate-200 p-6">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-700">
                    <Bot className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-slate-900">Ask AI About This Comparison</h2>
                    <p className="text-xs text-slate-500">
                      Cites supporting reports and values; abstains if a requested measurement is missing
                    </p>
                  </div>
                </div>
                <Link
                  to={`/ai-assistant?baseId=${encodeURIComponent(baseId)}&targetId=${encodeURIComponent(targetId)}`}
                  className="text-xs font-semibold text-blue-700 hover:underline"
                >
                  Open in Full Assistant →
                </Link>
              </div>

              <div className="flex flex-wrap gap-2 mb-4">
                {QUICK_COMPARISON_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    disabled={qaSending}
                    onClick={() => handleAskComparison(prompt)}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 hover:border-teal-300 bg-slate-50 text-xs font-medium text-slate-700 transition-colors"
                  >
                    {prompt}
                  </button>
                ))}
              </div>

              {qaMessages.length > 0 && (
                <div className="space-y-3 mb-4 max-h-80 overflow-y-auto p-3 rounded-xl bg-slate-50 border border-slate-200">
                  {qaMessages.map((msg, idx) => (
                    <div
                      key={idx}
                      className={`flex ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[90%] rounded-xl px-3.5 py-2.5 text-xs ${
                          msg.sender === 'user'
                            ? 'bg-teal-600 text-white'
                            : 'bg-white border border-slate-200 text-slate-800'
                        }`}
                      >
                        {msg.sender === 'bot' && msg.abstained && (
                          <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-semibold mb-1.5">
                            <AlertCircle className="w-3 h-3" />
                            <span>Abstained</span>
                          </div>
                        )}
                        <p className="whitespace-pre-wrap leading-relaxed">{msg.text}</p>
                        {msg.sender === 'bot' && msg.citations?.length > 0 && (
                          <div className="mt-2 pt-2 border-t border-slate-100 flex flex-wrap gap-1.5">
                            {msg.citations.map((cit) => (
                              <button
                                key={cit.recordId}
                                type="button"
                                onClick={() => openSourceById(cit.recordId)}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-teal-50 border border-teal-200 text-teal-800 text-[11px] font-medium hover:bg-teal-100"
                              >
                                <FileText className="w-3 h-3" />
                                <span>
                                  {cit.title} ({cit.reportDate})
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                  {qaSending && (
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-teal-600" />
                      <span>Analyzing compared reports...</span>
                    </div>
                  )}
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleAskComparison(qaInput);
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={qaInput}
                  onChange={(e) => setQaInput(e.target.value)}
                  placeholder="Ask about changes, units, or specific biomarkers between these reports..."
                  disabled={qaSending}
                  className="flex-1 px-3.5 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm focus:border-teal-500 outline-none"
                />
                <button
                  type="submit"
                  disabled={qaSending || !qaInput.trim()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-xs sm:text-sm font-semibold"
                >
                  <Send className="w-4 h-4" />
                  <span>Ask</span>
                </button>
              </form>
            </div>
          )}

          {/* 4. Chronological Timeline List */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6">
            <div className="flex items-center gap-2 mb-4">
              <Calendar className="w-5 h-5 text-teal-600" />
              <h2 className="text-base font-bold text-slate-900">Chronological History</h2>
            </div>

            <div className="relative pl-5 border-l-2 border-teal-200 space-y-5">
              {timeline.map((item) => (
                <div key={item._id} className="relative">
                  <span className="w-3 h-3 rounded-full bg-teal-600 border-2 border-white absolute -left-[27px] top-1.5" />
                  <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/40">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="text-xs font-bold text-teal-700">{item.reportDate}</span>
                        <h3 className="text-sm font-bold text-slate-900">{item.title}</h3>
                        <p className="text-xs text-slate-500">
                          {item.labName ? `${item.labName} • ` : ''}
                          {item.sourceFile?.originalName || 'Manual entry'}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {item.sourceFile?.storedFilename && (
                          <button
                            type="button"
                            onClick={() => setSourceModalRecord(item)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100 text-[11px] font-semibold"
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span>Open Source</span>
                          </button>
                        )}
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                            item.needsVerification
                              ? 'bg-amber-50 text-amber-700 border-amber-200'
                              : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          }`}
                        >
                          {item.needsVerification ? 'Needs Verification' : 'Verified'}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2 mt-3">
                      {(item.measurements || []).map((m) => (
                        <span
                          key={m.id || m.label}
                          className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-xs text-slate-700"
                        >
                          <span className="font-semibold">{m.label}:</span> {m.value} {m.unit}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {sourceModalRecord && (
        <SourceReportModal
          record={sourceModalRecord}
          onClose={() => setSourceModalRecord(null)}
        />
      )}
    </AppShell>
  );
};

export default HealthTimelinePage;
