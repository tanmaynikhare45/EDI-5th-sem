import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  FileUp,
  CheckCircle2,
  AlertTriangle,
  Plus,
  Trash2,
  Eye,
  FileText,
  Save,
  Loader2,
  Search,
  GitCompare,
  ExternalLink,
} from 'lucide-react';
import AppShell from '../components/layout/AppShell';
import SourceReportModal from '../components/medical/SourceReportModal';
import api from '../utils/api';

const EMPTY_MEASUREMENT = () => ({
  id: `manual-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  canonicalKey: 'custom',
  label: '',
  value: '',
  unit: '',
  referenceRange: '',
  referenceMin: '',
  referenceMax: '',
  confidence: 'manual',
  needsVerification: false,
  verified: true,
  sourceLine: '',
});

const STATUS_BADGE = {
  normal: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  low: 'bg-amber-50 text-amber-700 border-amber-200',
  high: 'bg-rose-50 text-rose-700 border-rose-200',
  unknown: 'bg-slate-100 text-slate-600 border-slate-200',
};

const MedicalRecordsPage = () => {
  const [selectedFile, setSelectedFile] = useState(null);
  const [extracting, setExtracting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [extractError, setExtractError] = useState('');
  const [saveMessage, setSaveMessage] = useState('');

  // Draft being reviewed/edited before saving (or editing an existing saved record)
  const [draft, setDraft] = useState(null);
  const [editingRecordId, setEditingRecordId] = useState(null);
  const [showRawText, setShowRawText] = useState(false);

  // Saved records history
  const [records, setRecords] = useState([]);
  const [loadingRecords, setLoadingRecords] = useState(true);
  const [recordsError, setRecordsError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewingRecord, setViewingRecord] = useState(null);
  const [sourceModalRecord, setSourceModalRecord] = useState(null);

  const fetchRecords = async () => {
    setLoadingRecords(true);
    setRecordsError('');
    try {
      const res = await api.get('/medical-records');
      setRecords(Array.isArray(res.data?.records) ? res.data.records : []);
    } catch (err) {
      setRecordsError(err.response?.data?.message || 'Failed to load medical records.');
    } finally {
      setLoadingRecords(false);
    }
  };

  useEffect(() => {
    fetchRecords();
  }, []);

  const validateAndSelectFile = (file) => {
    setExtractError('');
    setSaveMessage('');
    if (!file) return;

    const allowedExts = ['.pdf', '.jpg', '.jpeg', '.png'];
    const lowerName = file.name.toLowerCase();
    const hasAllowedExt = allowedExts.some((ext) => lowerName.endsWith(ext));
    if (!hasAllowedExt) {
      setExtractError('Unsupported file format. Please select a PDF, JPG, or PNG file.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setExtractError('File exceeds the 10 MB limit.');
      return;
    }
    setSelectedFile(file);
  };

  const handleExtract = async (e) => {
    e.preventDefault();
    if (!selectedFile) {
      setExtractError('Please select a medical report file first.');
      return;
    }

    setExtracting(true);
    setExtractError('');
    setSaveMessage('');
    setEditingRecordId(null);

    try {
      const formData = new FormData();
      formData.append('report', selectedFile);

      const res = await api.post('/medical-records/extract', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        timeout: 120000,
      });

      if (res.data?.draft) {
        setDraft({
          ...res.data.draft,
          notes: '',
          measurements: (res.data.draft.measurements || []).map((m) => ({
            ...m,
            referenceMin: m.referenceMin ?? '',
            referenceMax: m.referenceMax ?? '',
          })),
        });
      }
    } catch (err) {
      setExtractError(
        err.response?.data?.message || err.message || 'Failed to extract text from document.'
      );
    } finally {
      setExtracting(false);
    }
  };

  const handleStartManualEntry = () => {
    setExtractError('');
    setSaveMessage('');
    setEditingRecordId(null);
    setDraft({
      title: 'Manual Lab Report',
      reportType: 'Laboratory Report',
      reportDate: new Date().toISOString().split('T')[0],
      labName: '',
      extractionMethod: 'manual',
      rawText: '',
      sourceFile: {},
      extractionMetadata: {},
      measurements: [EMPTY_MEASUREMENT()],
      notes: '',
    });
  };

  const updateMeasurementField = (idx, field, value) => {
    setDraft((prev) => {
      const next = [...prev.measurements];
      next[idx] = { ...next[idx], [field]: value };
      return { ...prev, measurements: next };
    });
  };

  const addMeasurementRow = () => {
    setDraft((prev) => ({
      ...prev,
      measurements: [...prev.measurements, EMPTY_MEASUREMENT()],
    }));
  };

  const removeMeasurementRow = (idx) => {
    setDraft((prev) => ({
      ...prev,
      measurements: prev.measurements.filter((_, i) => i !== idx),
    }));
  };

  const handleSaveDraft = async (markVerified) => {
    if (!draft) return;
    setExtractError('');
    setSaveMessage('');

    const validMeasurements = draft.measurements.filter(
      (m) => m.label.trim() && m.value !== '' && !Number.isNaN(Number(m.value))
    );

    if (validMeasurements.length === 0) {
      setExtractError('Add at least one measurement with a valid label and numeric value.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        ...draft,
        measurements: validMeasurements,
        markVerified,
      };

      if (editingRecordId) {
        await api.put(`/medical-records/${editingRecordId}`, payload);
        setSaveMessage('Medical record updated and saved.');
      } else {
        await api.post('/medical-records', payload);
        setSaveMessage('Medical record saved to your profile.');
      }

      setDraft(null);
      setEditingRecordId(null);
      setSelectedFile(null);
      await fetchRecords();
    } catch (err) {
      setExtractError(err.response?.data?.message || 'Failed to save medical record.');
    } finally {
      setSaving(false);
    }
  };

  const handleEditSavedRecord = (record) => {
    setEditingRecordId(record._id);
    setSaveMessage('');
    setExtractError('');
    setDraft({
      title: record.title,
      reportType: record.reportType || 'Laboratory Report',
      reportDate: record.reportDate,
      labName: record.labName || '',
      extractionMethod: record.extractionMethod || 'manual',
      rawText: record.rawText || '',
      sourceFile: record.sourceFile || {},
      extractionMetadata: record.extractionMetadata || {},
      notes: record.notes || '',
      measurements: (record.measurements || []).map((m) => ({
        ...m,
        referenceMin: m.referenceMin ?? '',
        referenceMax: m.referenceMax ?? '',
      })),
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDeleteRecord = async (id) => {
    try {
      await api.delete(`/medical-records/${id}`);
      setRecords((prev) => prev.filter((r) => r._id !== id));
      if (viewingRecord?._id === id) setViewingRecord(null);
    } catch (err) {
      setRecordsError(err.response?.data?.message || 'Failed to delete record.');
    }
  };

  const filteredRecords = records.filter((rec) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      rec.title?.toLowerCase().includes(q) ||
      rec.labName?.toLowerCase().includes(q) ||
      rec.sourceFile?.originalName?.toLowerCase().includes(q) ||
      rec.measurements?.some((m) => m.label.toLowerCase().includes(q))
    );
  });

  return (
    <AppShell
      title="Medical Records & Document Intelligence"
      subtitle="Upload lab reports (PDF, JPG, PNG), review OCR extractions, and save verified biomarkers"
      actions={
        <div className="flex items-center gap-2">
          {records.length >= 2 && (
            <Link
              to="/health-timeline"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
            >
              <GitCompare className="w-4 h-4" />
              <span>Compare Reports</span>
            </Link>
          )}
          <button
            type="button"
            onClick={handleStartManualEntry}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
          >
            <Plus className="w-4 h-4 text-teal-600" />
            <span>Manual Entry</span>
          </button>
        </div>
      }
    >
      {/* Longitudinal Workflow Banner when 2+ reports exist */}
      {records.length >= 2 && (
        <div className="mb-6 p-4 rounded-2xl bg-teal-50 border border-teal-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <GitCompare className="w-5 h-5 text-teal-700 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-bold text-slate-900">
                {records.length} medical reports ready for longitudinal analysis
              </p>
              <p className="text-xs text-slate-600 mt-0.5">
                Compare overlapping biomarkers, normalize compatible units, inspect timeline charts, and query the AI assistant with citations.
              </p>
            </div>
          </div>
          <Link
            to="/health-timeline"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold shrink-0"
          >
            <GitCompare className="w-4 h-4" />
            <span>Open Longitudinal Comparison</span>
          </Link>
        </div>
      )}

      {/* Upload Card */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 mb-6 shadow-xs">
        <form onSubmit={handleExtract} className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900">1. Upload Medical Report</h2>
              <p className="text-xs text-slate-500">
                Supports digital PDFs, scanned PDFs, JPG, and PNG (max 10 MB). Images are preprocessed with OpenCV before OCR.
              </p>
            </div>
          </div>

          <label className="flex flex-col items-center justify-center w-full border-2 border-dashed border-slate-300 hover:border-teal-400 rounded-2xl p-6 bg-slate-50/60 cursor-pointer transition-colors">
            <FileUp className="w-8 h-8 text-teal-600 mb-2" />
            <p className="text-sm font-semibold text-slate-800">
              {selectedFile ? selectedFile.name : 'Click to choose a lab report (PDF, JPG, PNG)'}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              {selectedFile
                ? `${(selectedFile.size / 1024).toFixed(1)} KB • Ready to extract`
                : 'Extracted values are never auto-saved without your review'}
            </p>
            <input
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
              className="hidden"
              onChange={(e) => validateAndSelectFile(e.target.files?.[0])}
            />
          </label>

          {extractError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
              {extractError}
            </div>
          )}

          {saveMessage && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-700 font-medium flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4" />
              <span>{saveMessage}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={!selectedFile || extracting}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-sm font-semibold transition-colors"
            >
              {extracting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Extracting &amp; Parsing...</span>
                </>
              ) : (
                <>
                  <FileText className="w-4 h-4" />
                  <span>Extract Report Values</span>
                </>
              )}
            </button>
            {selectedFile && !extracting && (
              <button
                type="button"
                onClick={() => setSelectedFile(null)}
                className="text-xs text-slate-500 hover:text-slate-700 font-medium"
              >
                Clear file
              </button>
            )}
          </div>
        </form>
      </div>

      {/* Review & Verification Editor */}
      {draft && (
        <div className="bg-white rounded-2xl border border-teal-200 p-6 mb-6 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-100">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                2. {editingRecordId ? 'Edit & Verify Saved Record' : 'Review & Verify Extracted Values'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Method: <span className="font-semibold text-slate-700">{draft.extractionMethod}</span>
                {draft.extractionMetadata?.ocrConfidence !== null &&
                  draft.extractionMetadata?.ocrConfidence !== undefined && (
                    <> • OCR Confidence: {Math.round(draft.extractionMetadata.ocrConfidence)}%</>
                  )}
                {draft.extractionMetadata?.opencvApplied && <> • OpenCV Enhanced</>}
              </p>
            </div>
            {draft.rawText && (
              <button
                type="button"
                onClick={() => setShowRawText(!showRawText)}
                className="text-xs font-semibold text-blue-700 hover:underline self-start sm:self-auto"
              >
                {showRawText ? 'Hide Raw Extracted Text' : 'Inspect Raw Extracted Text'}
              </button>
            )}
          </div>

          {draft.needsVerification && (
            <div className="mt-4 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Some measurements or units were flagged as uncertain (or none were automatically matched). Please verify values against your original report before saving.
              </span>
            </div>
          )}

          {showRawText && draft.rawText && (
            <pre className="mt-4 p-3 rounded-xl bg-slate-900 text-slate-100 text-xs overflow-x-auto max-h-56 whitespace-pre-wrap">
              {draft.rawText}
            </pre>
          )}

          {/* Metadata Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Report Title</label>
              <input
                type="text"
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:border-teal-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Report Date</label>
              <input
                type="date"
                value={draft.reportDate}
                onChange={(e) => setDraft({ ...draft, reportDate: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:border-teal-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Lab / Facility</label>
              <input
                type="text"
                placeholder="Optional"
                value={draft.labName}
                onChange={(e) => setDraft({ ...draft, labName: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:border-teal-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Notes</label>
              <input
                type="text"
                placeholder="Fasting / context notes"
                value={draft.notes}
                onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:border-teal-500 outline-none"
              />
            </div>
          </div>

          {/* Measurements Table */}
          <div className="mt-5 overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500 uppercase">
                  <th className="py-2 pr-2 font-semibold">Biomarker</th>
                  <th className="py-2 pr-2 font-semibold">Value</th>
                  <th className="py-2 pr-2 font-semibold">Unit</th>
                  <th className="py-2 pr-2 font-semibold">Ref Min</th>
                  <th className="py-2 pr-2 font-semibold">Ref Max</th>
                  <th className="py-2 pr-2 font-semibold">Check</th>
                  <th className="py-2 font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {draft.measurements.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-4 text-center text-xs text-slate-500">
                      No measurements detected automatically. Click &ldquo;Add Measurement&rdquo; to enter values from the report.
                    </td>
                  </tr>
                ) : (
                  draft.measurements.map((m, idx) => (
                    <tr key={m.id || idx}>
                      <td className="py-2 pr-2 min-w-[170px]">
                        <input
                          type="text"
                          value={m.label}
                          placeholder="e.g. Hemoglobin (Hb)"
                          onChange={(e) => updateMeasurementField(idx, 'label', e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs"
                        />
                      </td>
                      <td className="py-2 pr-2 w-24">
                        <input
                          type="number"
                          step="any"
                          value={m.value}
                          placeholder="Value"
                          onChange={(e) => updateMeasurementField(idx, 'value', e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs"
                        />
                      </td>
                      <td className="py-2 pr-2 w-28">
                        <input
                          type="text"
                          value={m.unit}
                          placeholder="g/dL, mg/dL"
                          onChange={(e) => updateMeasurementField(idx, 'unit', e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs"
                        />
                      </td>
                      <td className="py-2 pr-2 w-20">
                        <input
                          type="number"
                          step="any"
                          value={m.referenceMin}
                          placeholder="Min"
                          onChange={(e) => updateMeasurementField(idx, 'referenceMin', e.target.value)}
                          className="w-full px-2 py-1.5 rounded-lg border border-slate-200 text-xs"
                        />
                      </td>
                      <td className="py-2 pr-2 w-20">
                        <input
                          type="number"
                          step="any"
                          value={m.referenceMax}
                          placeholder="Max"
                          onChange={(e) => updateMeasurementField(idx, 'referenceMax', e.target.value)}
                          className="w-full px-2 py-1.5 rounded-lg border border-slate-200 text-xs"
                        />
                      </td>
                      <td className="py-2 pr-2">
                        <label className="inline-flex items-center gap-1.5 text-xs">
                          <input
                            type="checkbox"
                            checked={!m.needsVerification || m.verified}
                            onChange={(e) => {
                              updateMeasurementField(idx, 'verified', e.target.checked);
                              updateMeasurementField(idx, 'needsVerification', !e.target.checked);
                            }}
                          />
                          <span className={m.needsVerification && !m.verified ? 'text-amber-700 font-semibold' : 'text-emerald-700'}>
                            {m.needsVerification && !m.verified ? 'Review' : 'OK'}
                          </span>
                        </label>
                      </td>
                      <td className="py-2">
                        <button
                          type="button"
                          onClick={() => removeMeasurementRow(idx)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50"
                          title="Remove row"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={addMeasurementRow}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Plus className="w-4 h-4 text-teal-600" />
              <span>Add Measurement</span>
            </button>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setDraft(null);
                  setEditingRecordId(null);
                }}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSaveDraft(false)}
                className="px-4 py-2 rounded-xl border border-teal-200 bg-teal-50 text-teal-800 text-xs font-semibold hover:bg-teal-100 disabled:opacity-50"
              >
                Save Draft Status
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSaveDraft(true)}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                <span>{saving ? 'Saving...' : 'Verify & Save Record'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Saved Medical Records History */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">Saved Medical Records</h2>
            <p className="text-xs text-slate-500">
              {records.length} record{records.length === 1 ? '' : 's'} stored securely for your account
            </p>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search report or biomarker..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs focus:border-teal-500 outline-none"
            />
          </div>
        </div>

        {loadingRecords ? (
          <div className="py-10 text-center text-sm text-slate-500">Loading saved records...</div>
        ) : recordsError ? (
          <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
            {recordsError}
          </div>
        ) : filteredRecords.length === 0 ? (
          <div className="py-10 text-center border border-dashed border-slate-200 rounded-xl bg-slate-50/50">
            <p className="text-sm font-semibold text-slate-700">No medical records match your view</p>
            <p className="text-xs text-slate-500 mt-1">
              Upload a report above or click Manual Entry to record verified lab measurements.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredRecords.map((rec) => (
              <div
                key={rec._id}
                className="p-4 rounded-xl border border-slate-200 hover:border-teal-200 transition-colors"
              >
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-bold text-slate-900">{rec.title}</h3>
                      {rec.needsVerification ? (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                          Needs Verification
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          Verified
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Date: <span className="font-medium text-slate-700">{rec.reportDate}</span>
                      {rec.labName && <> • {rec.labName}</>}
                      {rec.sourceFile?.originalName && <> • File: {rec.sourceFile.originalName}</>}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {rec.sourceFile?.storedFilename && (
                      <button
                        type="button"
                        onClick={() => setSourceModalRecord(rec)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-blue-200 bg-blue-50 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Open Source</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setViewingRecord(viewingRecord?._id === rec._id ? null : rec)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>{viewingRecord?._id === rec._id ? 'Hide' : 'Details'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleEditSavedRecord(rec)}
                      className="px-2.5 py-1.5 rounded-lg border border-teal-200 bg-teal-50 text-xs font-semibold text-teal-700 hover:bg-teal-100"
                    >
                      Edit / Verify
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteRecord(rec._id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                      title="Delete record"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Measurement Chips */}
                <div className="flex flex-wrap gap-2 mt-3">
                  {(rec.measurements || []).map((m) => (
                    <span
                      key={m.id || m.label}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs ${
                        STATUS_BADGE[m.status] || STATUS_BADGE.unknown
                      }`}
                    >
                      <span className="font-semibold">{m.label}:</span>
                      <span>
                        {m.value} {m.unit}
                      </span>
                    </span>
                  ))}
                </div>

                {viewingRecord?._id === rec._id && (
                  <div className="mt-4 pt-3 border-t border-slate-100 text-xs text-slate-600 space-y-2">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <div>
                        <span className="font-semibold text-slate-700">Extraction:</span>{' '}
                        {rec.extractionMethod}
                      </div>
                      <div>
                        <span className="font-semibold text-slate-700">Verified At:</span>{' '}
                        {rec.verifiedAt ? new Date(rec.verifiedAt).toLocaleString() : 'Pending'}
                      </div>
                      <div>
                        <span className="font-semibold text-slate-700">Notes:</span>{' '}
                        {rec.notes || 'None'}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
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

export default MedicalRecordsPage;
