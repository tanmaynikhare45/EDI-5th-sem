import React, { useEffect, useState } from 'react';
import {
  ScanLine,
  Upload,
  AlertTriangle,
  Info,
  Loader2,
  CheckCircle2,
  ShieldAlert,
} from 'lucide-react';
import AppShell from '../components/layout/AppShell';
import api from '../utils/api';

const XrayResearchPage = () => {
  const [statusInfo, setStatusInfo] = useState(null);
  const [selectedFile, setSelectedFile] = useState(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  useEffect(() => {
    const fetchStatus = async () => {
      try {
        const res = await api.get('/xray-research/status');
        setStatusInfo(res.data);
      } catch {
        setStatusInfo({
          prototypeMode: true,
          modelAvailable: false,
          gradCamAvailable: false,
          message: 'Operating in OpenCV preprocessing & quality-inspection prototype mode.',
        });
      }
    };
    fetchStatus();
  }, []);

  const handleFileSelect = (file) => {
    setError('');
    if (!file) return;
    const allowed = ['.png', '.jpg', '.jpeg'];
    if (!allowed.some((ext) => file.name.toLowerCase().endsWith(ext))) {
      setError('Please upload a PNG or JPG chest X-ray image.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError('Image exceeds the 10 MB limit.');
      return;
    }
    setSelectedFile(file);
  };

  const handleInspect = async (e) => {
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
      const res = await api.post('/xray-research/analyze', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setResult(res.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to inspect X-ray image.');
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <AppShell
      title="Chest X-ray Research Prototype"
      subtitle="Experimental OpenCV preprocessing & image quality inspection — strictly non-diagnostic"
    >
      {/* Experimental Warning Banner */}
      <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 mb-6 flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
        <div>
          <p className="text-sm font-bold text-amber-900">
            Experimental Research Prototype — Not for Medical Diagnosis
          </p>
          <p className="text-xs text-amber-800 mt-1">
            {statusInfo?.message ||
              'No clinically validated chest X-ray classifier is loaded. Predictions and Grad-CAM heatmaps are disabled rather than simulated.'}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mb-6">
        {/* Upload Form */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6">
          <h2 className="text-base font-bold text-slate-900 mb-1">Upload Chest Radiograph (PNG / JPG)</h2>
          <p className="text-xs text-slate-500 mb-4">
            Generates OpenCV grayscale inspection, CLAHE contrast enhancement, Sobel structural edge map, and image quality telemetry.
          </p>

          <form onSubmit={handleInspect} className="space-y-4">
            <label className="flex flex-col items-center justify-center w-full border-2 border-dashed border-slate-300 hover:border-blue-400 rounded-2xl p-6 bg-slate-50/60 cursor-pointer transition-colors">
              <Upload className="w-7 h-7 text-blue-600 mb-2" />
              <p className="text-sm font-semibold text-slate-800">
                {selectedFile ? selectedFile.name : 'Choose a PNG or JPG X-ray image'}
              </p>
              <p className="text-xs text-slate-500 mt-1">Max 10 MB • Not stored permanently</p>
              <input
                type="file"
                accept=".png,.jpg,.jpeg,image/png,image/jpeg"
                className="hidden"
                onChange={(e) => handleFileSelect(e.target.files?.[0])}
              />
            </label>

            {error && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={!selectedFile || analyzing}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-semibold"
            >
              {analyzing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Running OpenCV Inspection...</span>
                </>
              ) : (
                <>
                  <ScanLine className="w-4 h-4" />
                  <span>Run Preprocessing &amp; Quality Check</span>
                </>
              )}
            </button>
          </form>
        </div>

        {/* Model Readiness Card */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-slate-700" />
            <h2 className="text-base font-bold text-slate-900">Model &amp; Grad-CAM Status</h2>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200">
              <span className="font-semibold text-slate-700">Diagnostic CXR Classifier</span>
              <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 font-semibold">
                {statusInfo?.modelAvailable ? 'Experimental Loaded' : 'Not Loaded (Prototype)'}
              </span>
            </div>
            <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200">
              <span className="font-semibold text-slate-700">Grad-CAM Saliency Map</span>
              <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200 font-semibold">
                Requires Compatible Model
              </span>
            </div>
            <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200">
              <span className="font-semibold text-slate-700">OpenCV CLAHE &amp; Quality Telemetry</span>
              <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold">
                Active
              </span>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200 text-xs text-blue-900 flex items-start gap-2">
            <Info className="w-4 h-4 shrink-0 mt-0.5 text-blue-700" />
            <span>
              The existing symptom-text scikit-learn model is intentionally isolated to Ayurvedic/symptom insights and is never used for X-ray inference.
            </span>
          </div>
        </div>
      </div>

      {/* Inspection Output */}
      {result && (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <h3 className="text-base font-bold text-slate-900">OpenCV Radiograph Preprocessing Previews</h3>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-xs font-semibold">
                Experimental Research Output — Not Diagnostic
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="border border-slate-200 rounded-xl p-3 bg-slate-50">
                <p className="text-xs font-semibold text-slate-700 mb-2">Original (Grayscale)</p>
                <img
                  src={result.previews?.original}
                  alt="Original radiograph preview"
                  className="w-full h-64 object-contain bg-slate-900 rounded-lg"
                />
              </div>
              <div className="border border-slate-200 rounded-xl p-3 bg-slate-50">
                <p className="text-xs font-semibold text-slate-700 mb-2">CLAHE Contrast Enhanced</p>
                <img
                  src={result.previews?.claheEnhanced}
                  alt="CLAHE enhanced preview"
                  className="w-full h-64 object-contain bg-slate-900 rounded-lg"
                />
              </div>
              <div className="border border-slate-200 rounded-xl p-3 bg-slate-50">
                <p className="text-xs font-semibold text-slate-700 mb-2">Sobel Structural Edge Map</p>
                <img
                  src={result.previews?.structuralEdges}
                  alt="Structural edge map"
                  className="w-full h-64 object-contain bg-slate-900 rounded-lg"
                />
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-6">
            <h3 className="text-base font-bold text-slate-900 mb-3">Image Telemetry &amp; Quality Checks</h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <p className="text-[11px] text-slate-500">Resolution</p>
                <p className="text-sm font-bold text-slate-900">
                  {result.telemetry?.width} × {result.telemetry?.height}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <p className="text-[11px] text-slate-500">Mean Intensity</p>
                <p className="text-sm font-bold text-slate-900">{result.telemetry?.meanIntensity}</p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <p className="text-[11px] text-slate-500">Contrast (Std Dev)</p>
                <p className="text-sm font-bold text-slate-900">{result.telemetry?.contrastStd}</p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <p className="text-[11px] text-slate-500">Laplacian Sharpness</p>
                <p className="text-sm font-bold text-slate-900">{result.telemetry?.sharpnessVariance}</p>
              </div>
            </div>

            <div className="space-y-1.5">
              {(result.telemetry?.qualityNotes || []).map((note, idx) => (
                <div key={idx} className="flex items-center gap-2 text-xs text-slate-700">
                  <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0" />
                  <span>{note}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
};

export default XrayResearchPage;
