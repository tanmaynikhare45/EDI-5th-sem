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
} from 'lucide-react';
import AppShell from '../components/layout/AppShell';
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

  const activeSeries = seriesList.find((s) => s.seriesId === selectedSeriesId) || seriesList[0];

  const chartData = activeSeries
    ? {
        labels: activeSeries.points.map((p) => p.reportDate),
        datasets: [
          {
            label: `${activeSeries.label}${activeSeries.unit ? ` (${activeSeries.unit})` : ''}`,
            data: activeSeries.points.map((p) => p.value),
            borderColor: '#0d9488',
            backgroundColor: 'rgba(13, 148, 136, 0.1)',
            tension: 0.25,
            fill: true,
            pointRadius: 5,
            pointBackgroundColor: activeSeries.points.map((p) =>
              p.status === 'high' ? '#e11d48' : p.status === 'low' ? '#d97706' : '#0d9488'
            ),
          },
        ],
      }
    : null;

  return (
    <AppShell
      title="Health Timeline & Report Comparison"
      subtitle="Track chronological biomarker trends and compare compatible units across two reports"
      actions={
        <Link
          to="/medical-records"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold"
        >
          <FileUp className="w-4 h-4" />
          <span>Upload Report</span>
        </Link>
      }
    >
      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
          Loading health timeline...
        </div>
      ) : error ? (
        <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 text-xs text-rose-700">
          {error}
        </div>
      ) : timeline.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center">
          <p className="text-base font-bold text-slate-800">No medical reports in your timeline yet</p>
          <p className="text-xs text-slate-500 mt-1 mb-4">
            Upload and verify at least one report to view trends, or two reports to compare changes over time.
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
          {/* Biomarker Trend Chart */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">Biomarker Trend Chart</h2>
                <p className="text-xs text-slate-500">
                  Only compatible units are plotted together on the same chart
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

          {/* Two-Report Comparison */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6">
            <div className="flex items-center gap-2 mb-4">
              <GitCompare className="w-5 h-5 text-blue-600" />
              <div>
                <h2 className="text-base font-bold text-slate-900">Compare Two Reports</h2>
                <p className="text-xs text-slate-500">
                  Compares compatible biomarkers and units side-by-side with transparent change rules
                </p>
              </div>
            </div>

            {timeline.length < 2 ? (
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
                Upload and save at least two medical reports with different dates to enable side-by-side report comparison.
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
                  <div className="space-y-4">
                    <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200 text-xs text-blue-900 flex items-start gap-2">
                      <Info className="w-4 h-4 shrink-0 mt-0.5 text-blue-700" />
                      <div>
                        <span className="font-semibold">
                          {comparison.earlierReport.title} ({comparison.earlierReport.reportDate})
                        </span>{' '}
                        →{' '}
                        <span className="font-semibold">
                          {comparison.laterReport.title} ({comparison.laterReport.reportDate})
                        </span>
                        <p className="text-[11px] text-blue-800 mt-0.5">{comparison.disclaimer}</p>
                      </div>
                    </div>

                    {comparison.comparisons.length === 0 ? (
                      <p className="text-xs text-slate-500 py-4">
                        No overlapping compatible biomarkers found between these two reports.
                      </p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-sm">
                          <thead>
                            <tr className="border-b border-slate-200 text-xs text-slate-500 uppercase">
                              <th className="py-2 pr-3 font-semibold">Biomarker</th>
                              <th className="py-2 pr-3 font-semibold">Previous</th>
                              <th className="py-2 pr-3 font-semibold">Latest</th>
                              <th className="py-2 pr-3 font-semibold">Absolute Change</th>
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

                    {comparison.incompatible.length > 0 && (
                      <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
                        <p className="font-semibold mb-1">
                          Skipped due to incompatible or missing units:
                        </p>
                        <ul className="list-disc pl-5 space-y-0.5">
                          {comparison.incompatible.map((inc, idx) => (
                            <li key={idx}>
                              {inc.label}: {inc.reason}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>

          {/* Chronological Timeline List */}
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
                        {item.labName && <p className="text-xs text-slate-500">{item.labName}</p>}
                      </div>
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
    </AppShell>
  );
};

export default HealthTimelinePage;
