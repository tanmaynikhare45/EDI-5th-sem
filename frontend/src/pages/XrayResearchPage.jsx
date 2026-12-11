import React, { useCallback, useEffect, useState } from 'react';
import {
  ScanLine,
  Upload,
  AlertTriangle,
  Info,
  Loader2,
  CheckCircle2,
  ShieldAlert,
  Cpu,
  BarChart3,
  RefreshCw,
  History,
  Trash2,
} from 'lucide-react';
import AppShell from '../components/layout/AppShell';
import api from '../utils/api';

const XrayResearchPage = () => {
  const [statusInfo, setStatusInfo] = useState(null);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [sortOrder, setSortOrder] = useState('desc'); // 'desc' | 'asc' | 'alpha'
  const [history, setHistory] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [historyError, setHistoryError] = useState('');
  const [deletingReportId, setDeletingReportId] = useState(null);

  const fetchStatus = useCallback(async () => {
    setLoadingStatus(true);
    try {
      const res = await api.get('/xray-research/status');
      setStatusInfo(res.data);
    } catch {
      setStatusInfo({
        serviceAvailable: false,
        prototypeMode: true,
        modelAvailable: false,
        modelName: 'densenet121-res224-all',
        numFindings: 0,
        message: 'Unable to check Chest X-ray ML service status.',
      });
    } finally {
      setLoadingStatus(false);
    }
  }, []);

  const fetchHistory = useCallback(async () => {
    setLoadingHistory(true);
    setHistoryError('');
    try {
      const response = await api.get('/xray-research/history');
      setHistory(Array.isArray(response.data?.reports) ? response.data.reports : []);
    } catch (err) {
      setHistoryError(err.response?.data?.message || 'Unable to load saved X-ray reports.');
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  useEffect(() => {
    fetchStatus();
    fetchHistory();
  }, [fetchStatus, fetchHistory]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleFileSelect = (file) => {
    setError('');
    setResult(null);
    if (!file) return;
    const allowed = ['.png', '.jpg', '.jpeg'];
    const extensionAllowed = allowed.some((ext) => file.name.toLowerCase().endsWith(ext));
    const mimeAllowed = ['image/png', 'image/jpeg', 'image/jpg'].includes(file.type);
    if (!extensionAllowed || !mimeAllowed) {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setSelectedFile(null);
      setPreviewUrl('');
      setError('Unsupported file type. Please upload a PNG, JPG, or JPEG chest X-ray image.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setSelectedFile(null);
      setPreviewUrl('');
      setError('Image exceeds the 10 MB maximum size limit.');
      return;
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const handleAnalyze = async (e) => {
    e.preventDefault();
    if (!selectedFile) {
      setError('Please choose a chest X-ray image first.');
      return;
    }
    setAnalyzing(true);
    setError('');
    setResult(null);

    try {
      const formData = new FormData();
      formData.append('xray', selectedFile);
      const res = await api.post('/xray-research/predict', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        timeout: 60000,
      });
      setResult(res.data);
      fetchHistory();
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.message ||
          'Failed to analyze chest X-ray image.'
      );
    } finally {
      setAnalyzing(false);
    }
  };

  const handleViewHistory = (report) => {
    setResult({
      ...report,
      reportId: report._id,
      score_explanation: 'Saved raw TorchXRayVision model scores. These are not calibrated probabilities or diagnoses.',
      previews: null,
      telemetry: null,
    });
    setError('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDeleteReport = async (id) => {
    if (!window.confirm('Delete this saved X-ray report? This cannot be undone.')) return;
    setDeletingReportId(id);
    setHistoryError('');
    try {
      await api.delete(`/xray-research/history/${id}`);
      setHistory((items) => items.filter((item) => item._id !== id));
      if (String(result?.reportId) === String(id)) setResult(null);
    } catch (err) {
      setHistoryError(err.response?.data?.message || 'Unable to delete this X-ray report.');
    } finally {
      setDeletingReportId(null);
    }
  };

  const rawFindings = Array.isArray(result?.findings) ? result.findings : [];
  const findings = [...rawFindings].sort((a, b) => {
    if (sortOrder === 'asc') return Number(a.score) - Number(b.score);
    if (sortOrder === 'alpha') return String(a.finding).localeCompare(String(b.finding));
    return Number(b.score) - Number(a.score);
  });
  const maxAbsScore = findings.reduce(
    (max, item) => Math.max(max, Math.abs(Number(item.score) || 0)),
    0.0001
  );

  return (
    <AppShell
      title="Chest X-ray Research Lab"
      subtitle="TorchXRayVision DenseNet121 (densenet121-res224-all) — Research-only, non-diagnostic"
      actions={
        <button
          type="button"
          onClick={fetchStatus}
          disabled={loadingStatus}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loadingStatus ? 'animate-spin' : ''}`} />
          <span>Refresh Model Status</span>
        </button>
      }
    >
      {/* Research Disclaimer Banner */}
      <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 mb-6 flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
        <div>
          <p className="text-sm font-bold text-amber-900">
            Research-Only Model Output — Not a Medical Diagnosis
          </p>
          <p className="text-xs text-amber-800 mt-1">
            {statusInfo?.disclaimer ||
              'TorchXRayVision DenseNet121 outputs are raw, uncalibrated model scores across 18 findings—not calibrated clinical probabilities or diagnostic decisions.'}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mb-6">
        {/* Upload & Preview Form */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6">
          <h2 className="text-base font-bold text-slate-900 mb-1">
            Upload Chest Radiograph (JPG, JPEG, PNG)
          </h2>
          <p className="text-xs text-slate-500 mb-4">
            Preprocessed via TorchXRayVision (grayscale, [-1024, 1024] normalization, center crop, 224×224 resize) on CPU.
          </p>

          <form onSubmit={handleAnalyze} className="space-y-4">
            <label className="flex flex-col items-center justify-center w-full border-2 border-dashed border-slate-300 hover:border-teal-400 rounded-2xl p-6 bg-slate-50/60 cursor-pointer transition-colors">
              {previewUrl ? (
                <div className="flex flex-col items-center gap-3 w-full">
                  <img
                    src={previewUrl}
                    alt="Selected X-ray preview"
                    className="max-h-56 rounded-xl border border-slate-200 bg-slate-900 object-contain"
                  />
                  <div className="text-center">
                    <p className="text-sm font-semibold text-slate-800">{selectedFile?.name}</p>
                    <p className="text-xs text-slate-500">
                      {(selectedFile.size / 1024).toFixed(1)} KB • Click to replace image
                    </p>
                  </div>
                </div>
              ) : (
                <>
                  <Upload className="w-8 h-8 text-teal-600 mb-2" />
                  <p className="text-sm font-semibold text-slate-800">
                    Choose a JPG, JPEG, or PNG chest X-ray image
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Max 10 MB • Sent to local Python ML service via protected Express API
                  </p>
                </>
              )}
              <input
                type="file"
                accept=".png,.jpg,.jpeg,image/png,image/jpeg"
                className="hidden"
                onChange={(e) => handleFileSelect(e.target.files?.[0])}
              />
            </label>

            {error && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
                {error}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                disabled={!selectedFile || analyzing}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-sm font-semibold transition-colors"
              >
                {analyzing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Analyzing X-ray...</span>
                  </>
                ) : (
                  <>
                    <ScanLine className="w-4 h-4" />
                    <span>Analyze X-ray</span>
                  </>
                )}
              </button>
              {selectedFile && !analyzing && (
                <button
                  type="button"
                  onClick={() => {
                    if (previewUrl) URL.revokeObjectURL(previewUrl);
                    setSelectedFile(null);
                    setPreviewUrl('');
                    setResult(null);
                    setError('');
                  }}
                  className="text-xs font-medium text-slate-500 hover:text-slate-700"
                >
                  Clear image
                </button>
              )}
            </div>
          </form>
        </div>

        {/* Service & Model Status Panel */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-teal-600" />
            <h2 className="text-base font-bold text-slate-900">Inference Service Status</h2>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200">
              <span className="font-semibold text-slate-700">TorchXRayVision Service</span>
              {loadingStatus ? (
                <span className="text-slate-500">Checking...</span>
              ) : statusInfo?.serviceAvailable && statusInfo?.modelAvailable ? (
                <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold">
                  Online (CPU)
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 font-semibold">
                  Offline
                </span>
              )}
            </div>

            <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200">
              <span className="font-semibold text-slate-700">Model Weights</span>
              <span className="font-mono text-[11px] font-semibold text-slate-800">
                {statusInfo?.modelName || 'densenet121-res224-all'}
              </span>
            </div>

            <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200">
              <span className="font-semibold text-slate-700">Supported Findings</span>
              <span className="font-semibold text-slate-800">
                {statusInfo?.numFindings || 18} classes
              </span>
            </div>
          </div>

          <p className="text-xs text-slate-600 leading-relaxed">
            {statusInfo?.message}
          </p>

          <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200 text-xs text-blue-900 flex items-start gap-2">
            <Info className="w-4 h-4 shrink-0 mt-0.5 text-blue-700" />
            <span>
              The Python service binds privately to <code className="font-mono">127.0.0.1:8001</code> and is only accessed through the authenticated Express endpoint.
            </span>
          </div>
        </div>
      </div>

      <section className="bg-white rounded-2xl border border-slate-200 p-5 mb-6" aria-labelledby="xray-history-title">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div className="flex items-center gap-2">
            <History className="w-5 h-5 text-teal-600" />
            <div>
              <h2 id="xray-history-title" className="text-base font-bold text-slate-900">My Saved X-ray Reports</h2>
              <p className="text-xs text-slate-500">Latest 50 reports for your account</p>
            </div>
          </div>
          <button type="button" onClick={fetchHistory} disabled={loadingHistory} className="text-xs font-semibold text-teal-700 hover:text-teal-900 disabled:opacity-50">
            {loadingHistory ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>

        {loadingHistory && history.length === 0 ? (
          <div className="text-sm text-slate-500">Loading saved reports…</div>
        ) : history.length === 0 ? (
          <p className="text-sm text-slate-500">No saved reports yet. Completed analyses will appear here.</p>
        ) : (
          <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
            {history.map((report) => (
              <div key={report._id} className="flex items-center gap-2 p-3 rounded-xl border border-slate-200 bg-slate-50/70">
                <button type="button" onClick={() => handleViewHistory(report)} className="min-w-0 flex-1 text-left">
                  <span className="block text-sm font-bold text-slate-800 truncate">{report.sourceFile?.originalName || 'Chest X-ray report'}</span>
                  <span className="block text-xs text-slate-600">{report.model_name} · {report.num_findings} findings</span>
                  <span className="block text-[11px] text-slate-500 mt-1">{new Date(report.createdAt).toLocaleString()}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteReport(report._id)}
                  disabled={deletingReportId === report._id}
                  aria-label="Delete saved X-ray report"
                  title="Delete saved report"
                  className="shrink-0 p-2 rounded-lg text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                >
                  {deletingReportId === report._id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                </button>
              </div>
            ))}
          </div>
        )}
        {historyError && <p role="alert" className="mt-3 text-xs text-rose-700">{historyError}</p>}
      </section>

      {/* Empty State before first analysis */}
      {!result && !analyzing && (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-8 text-center">
          <Cpu className="w-8 h-8 text-slate-400 mx-auto mb-2" />
          <p className="text-sm font-bold text-slate-800">Ready for X-ray Research Analysis</p>
          <p className="text-xs text-slate-500 mt-1 max-w-xl mx-auto">
            Upload a chest radiograph above and click <strong>Analyze X-ray</strong> to inspect all 18 raw TorchXRayVision DenseNet121 scores sorted by magnitude alongside OpenCV preprocessing previews.
          </p>
        </div>
      )}

      {/* Results Display */}
      {result && (
        <div className="space-y-6">
          {/* All 18 Findings Sorted by Raw Score */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <BarChart3 className="w-5 h-5 text-teal-600" />
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    All {result.num_findings || findings.length} Model Findings (Sorted by Raw Score)
                  </h3>
                  <p className="text-xs text-slate-500">
                    Model: <span className="font-mono font-semibold">{result.model_name}</span> • Device:{' '}
                    <span className="uppercase font-semibold">{result.device}</span>
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 self-start">
                <select
                  aria-label="Sort findings"
                  value={sortOrder}
                  onChange={(e) => setSortOrder(e.target.value)}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700"
                >
                  <option value="desc">Sort: Highest Score</option>
                  <option value="asc">Sort: Lowest Score</option>
                  <option value="alpha">Sort: Finding (A–Z)</option>
                </select>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-xs font-semibold">
                  Uncalibrated Raw Output — Not Diagnostic
                </span>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200 text-xs text-blue-900 mb-4 flex items-start gap-2">
              <Info className="w-4 h-4 shrink-0 mt-0.5 text-blue-700" />
              <span>{result.score_explanation || result.disclaimer}</span>
            </div>

            <div className="space-y-2.5">
              {findings.map((item, idx) => {
                const scoreVal = Number(item.score) || 0;
                const widthPct = Math.min(100, Math.max(2, (Math.abs(scoreVal) / maxAbsScore) * 100));
                return (
                  <div
                    key={item.finding}
                    className="p-3 rounded-xl border border-slate-200 bg-slate-50/50"
                  >
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="font-semibold text-slate-800">
                        {idx + 1}. {item.finding}
                      </span>
                      <span className="font-mono font-bold text-slate-900">
                        {scoreVal.toFixed(6)}
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          idx < 3 ? 'bg-teal-600' : 'bg-blue-500'
                        }`}
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Preserved OpenCV Previews & Telemetry */}
          {result.previews && (
            <div className="bg-white rounded-2xl border border-slate-200 p-6">
              <h3 className="text-base font-bold text-slate-900 mb-4">
                Supplementary OpenCV Preprocessing Previews
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
                <div className="border border-slate-200 rounded-xl p-3 bg-slate-50">
                  <p className="text-xs font-semibold text-slate-700 mb-2">Original (Grayscale)</p>
                  <img
                    src={result.previews.original}
                    alt="Original radiograph preview"
                    className="w-full h-56 object-contain bg-slate-900 rounded-lg"
                  />
                </div>
                <div className="border border-slate-200 rounded-xl p-3 bg-slate-50">
                  <p className="text-xs font-semibold text-slate-700 mb-2">CLAHE Contrast Enhanced</p>
                  <img
                    src={result.previews.claheEnhanced}
                    alt="CLAHE enhanced preview"
                    className="w-full h-56 object-contain bg-slate-900 rounded-lg"
                  />
                </div>
                <div className="border border-slate-200 rounded-xl p-3 bg-slate-50">
                  <p className="text-xs font-semibold text-slate-700 mb-2">Sobel Structural Edge Map</p>
                  <img
                    src={result.previews.structuralEdges}
                    alt="Structural edge map"
                    className="w-full h-56 object-contain bg-slate-900 rounded-lg"
                  />
                </div>
              </div>

              {result.telemetry && (
                <div className="space-y-1.5">
                  {(result.telemetry.qualityNotes || []).map((note, idx) => (
                    <div key={idx} className="flex items-center gap-2 text-xs text-slate-700">
                      <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0" />
                      <span>{note}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </AppShell>
  );
};

export default XrayResearchPage;
