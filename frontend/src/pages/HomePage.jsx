import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  FileUp,
  Activity,
  Bot,
  ScanLine,
  Leaf,
  FileCheck2,
  AlertCircle,
  ArrowRight,
  Stethoscope,
  Sparkles,
} from 'lucide-react';
import AppShell from '../components/layout/AppShell';
import { useAuth } from '../context/AuthContext';
import api from '../utils/api';

const HomePage = () => {
  const { user } = useAuth();
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const loadSummary = async () => {
      try {
        const res = await api.get('/medical-records');
        if (active) {
          setRecords(Array.isArray(res.data?.records) ? res.data.records : []);
        }
      } catch (err) {
        if (active) {
          setError(err.response?.data?.message || 'Unable to load medical records summary.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    loadSummary();
    return () => {
      active = false;
    };
  }, []);

  const totalMeasurements = records.reduce(
    (sum, r) => sum + (Array.isArray(r.measurements) ? r.measurements.length : 0),
    0
  );
  const verifiedRecordsCount = records.filter((r) => !r.needsVerification).length;
  const pendingVerificationCount = records.filter((r) => r.needsVerification).length;

  return (
    <AppShell
      title="AyuNexus AI Dashboard"
      subtitle="Multimodal Health Intelligence & Personalized Ayurvedic Wellness Platform"
      actions={
        <Link
          to="/medical-records"
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold shadow-xs transition-colors"
        >
          <FileUp className="w-4 h-4" />
          <span>Upload Lab Report</span>
        </Link>
      }
    >
      {/* Top Hero Banner */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 mb-6 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-teal-50 text-teal-700 border border-teal-200 text-xs font-semibold mb-2">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Welcome back, {user?.username || 'Member'}</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
              Unified Clinical Document Intelligence &amp; Ayurvedic Wellness
            </h2>
            <p className="text-sm text-slate-600 mt-1 max-w-2xl">
              Upload lab reports for OCR extraction and biomarker tracking, compare changes over time,
              query your verified records with AI, or explore your separate Ayurvedic wellness profile.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Link
              to="/medical-records"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold transition-colors"
            >
              <FileUp className="w-4 h-4" />
              <span>Upload Report</span>
            </Link>
            <Link
              to="/ai-assistant"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-sm font-semibold transition-colors"
            >
              <Bot className="w-4 h-4" />
              <span>Ask Records AI</span>
            </Link>
          </div>
        </div>
      </div>

      {/* Live Clinical Summary Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Saved Reports
            </span>
            <FileCheck2 className="w-4 h-4 text-teal-600" />
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-2">
            {loading ? '—' : records.length}
          </p>
          <p className="text-xs text-slate-500 mt-1">Associated with your account</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Verified Records
            </span>
            <Activity className="w-4 h-4 text-blue-600" />
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-2">
            {loading ? '—' : verifiedRecordsCount}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {totalMeasurements} total extracted measurements
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Needs Verification
            </span>
            <AlertCircle className="w-4 h-4 text-amber-500" />
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-2">
            {loading ? '—' : pendingVerificationCount}
          </p>
          <p className="text-xs text-slate-500 mt-1">Review uncertain OCR fields</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Ayurvedic Dosha
            </span>
            <Leaf className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-2 truncate">
            {user?.bodyType || 'Not Assessed'}
          </p>
          <Link
            to="/dosha-quiz"
            className="text-xs font-medium text-teal-700 hover:underline mt-1 inline-block"
          >
            {user?.bodyType ? 'Retake Dosha Quiz' : 'Take Dosha Quiz'}
          </Link>
        </div>
      </div>

      {/* Primary Platform Modules */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
        <Link
          to="/medical-records"
          className="bg-white rounded-2xl border border-slate-200 p-5 hover:border-teal-300 transition-colors group"
        >
          <div className="w-10 h-10 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-700 mb-3">
            <FileUp className="w-5 h-5" />
          </div>
          <h3 className="text-base font-bold text-slate-900 group-hover:text-teal-700">
            Medical Document Intelligence
          </h3>
          <p className="text-xs text-slate-600 mt-1 leading-relaxed">
            Upload PDF, JPG, or PNG lab reports. Extract values with PDF parsing &amp; OpenCV OCR, review, edit, and verify.
          </p>
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 mt-3">
            Open Module <ArrowRight className="w-3.5 h-3.5" />
          </span>
        </Link>

        <Link
          to="/health-timeline"
          className="bg-white rounded-2xl border border-slate-200 p-5 hover:border-blue-300 transition-colors group"
        >
          <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-700 mb-3">
            <Activity className="w-5 h-5" />
          </div>
          <h3 className="text-base font-bold text-slate-900 group-hover:text-blue-700">
            Health Timeline &amp; Comparison
          </h3>
          <p className="text-xs text-slate-600 mt-1 leading-relaxed">
            Inspect chronological lab history, compare compatible units across two reports, and visualize biomarker trends.
          </p>
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 mt-3">
            View Timeline <ArrowRight className="w-3.5 h-3.5" />
          </span>
        </Link>

        <Link
          to="/ai-assistant"
          className="bg-white rounded-2xl border border-slate-200 p-5 hover:border-teal-300 transition-colors group"
        >
          <div className="w-10 h-10 rounded-xl bg-cyan-50 border border-cyan-200 flex items-center justify-center text-cyan-700 mb-3">
            <Bot className="w-5 h-5" />
          </div>
          <h3 className="text-base font-bold text-slate-900 group-hover:text-cyan-700">
            Report-Grounded AI Assistant
          </h3>
          <p className="text-xs text-slate-600 mt-1 leading-relaxed">
            Ask questions about your verified records with explicit report citations and strict abstention when data is absent.
          </p>
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-cyan-700 mt-3">
            Open Assistant <ArrowRight className="w-3.5 h-3.5" />
          </span>
        </Link>

        <Link
          to="/xray-research"
          className="bg-white rounded-2xl border border-slate-200 p-5 hover:border-slate-300 transition-colors group"
        >
          <div className="w-10 h-10 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-700 mb-3">
            <ScanLine className="w-5 h-5" />
          </div>
          <h3 className="text-base font-bold text-slate-900 group-hover:text-slate-700">
            Chest X-ray Research Prototype
          </h3>
          <p className="text-xs text-slate-600 mt-1 leading-relaxed">
            Experimental chest X-ray upload, OpenCV contrast enhancement, and research model status (non-diagnostic).
          </p>
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 mt-3">
            Open Research Lab <ArrowRight className="w-3.5 h-3.5" />
          </span>
        </Link>

        <Link
          to="/ayurvedic-wellness"
          className="bg-white rounded-2xl border border-slate-200 p-5 hover:border-emerald-300 transition-colors group"
        >
          <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700 mb-3">
            <Leaf className="w-5 h-5" />
          </div>
          <h3 className="text-base font-bold text-slate-900 group-hover:text-emerald-700">
            Ayurvedic Wellness Hub
          </h3>
          <p className="text-xs text-slate-600 mt-1 leading-relaxed">
            Dedicated traditional wellness space: Dosha Quiz, symptom ML insights, nutrition analyzer, and personalized plans.
          </p>
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 mt-3">
            Explore Wellness <ArrowRight className="w-3.5 h-3.5" />
          </span>
        </Link>

        <Link
          to="/health-risk-assessment"
          className="bg-white rounded-2xl border border-slate-200 p-5 hover:border-teal-300 transition-colors group"
        >
          <div className="w-10 h-10 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-700 mb-3">
            <Stethoscope className="w-5 h-5" />
          </div>
          <h3 className="text-base font-bold text-slate-900 group-hover:text-teal-700">
            Lifestyle Health-Risk Screening
          </h3>
          <p className="text-xs text-slate-600 mt-1 leading-relaxed">
            Deterministic lifestyle &amp; wellness scoring preserved from AyuCare with category breakdowns.
          </p>
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 mt-3">
            Open Screening <ArrowRight className="w-3.5 h-3.5" />
          </span>
        </Link>
      </div>

      {/* Recent Medical Records */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-base font-bold text-slate-900">Recent Medical Records</h3>
            <p className="text-xs text-slate-500">Latest uploaded and verified clinical reports</p>
          </div>
          <Link
            to="/medical-records"
            className="text-xs font-semibold text-teal-700 hover:underline"
          >
            Manage all
          </Link>
        </div>

        {loading ? (
          <p className="text-sm text-slate-500 py-6 text-center">Loading medical records...</p>
        ) : error ? (
          <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
            {error}
          </div>
        ) : records.length === 0 ? (
          <div className="py-8 text-center border border-dashed border-slate-200 rounded-xl bg-slate-50/50">
            <p className="text-sm font-semibold text-slate-700">No medical records saved yet</p>
            <p className="text-xs text-slate-500 mt-1 mb-4">
              Upload a lab report (PDF, JPG, PNG) to extract biomarkers and build your health timeline.
            </p>
            <Link
              to="/medical-records"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-teal-600 text-white text-xs font-semibold hover:bg-teal-700"
            >
              <FileUp className="w-4 h-4" />
              Upload First Report
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500 uppercase">
                  <th className="py-2.5 pr-4 font-semibold">Report</th>
                  <th className="py-2.5 pr-4 font-semibold">Date</th>
                  <th className="py-2.5 pr-4 font-semibold">Measurements</th>
                  <th className="py-2.5 pr-4 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {records.slice(0, 5).map((rec) => (
                  <tr key={rec._id} className="hover:bg-slate-50/70">
                    <td className="py-3 pr-4">
                      <p className="font-semibold text-slate-800">{rec.title}</p>
                      <p className="text-xs text-slate-500">
                        {rec.sourceFile?.originalName || rec.labName || 'Manual entry'}
                      </p>
                    </td>
                    <td className="py-3 pr-4 text-xs text-slate-600 whitespace-nowrap">
                      {rec.reportDate}
                    </td>
                    <td className="py-3 pr-4 text-xs text-slate-700">
                      {rec.measurements?.length || 0} biomarkers
                    </td>
                    <td className="py-3 pr-4">
                      {rec.needsVerification ? (
                        <span className="inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                          Needs Verification
                        </span>
                      ) : (
                        <span className="inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          Verified
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </AppShell>
  );
};

export default HomePage;
