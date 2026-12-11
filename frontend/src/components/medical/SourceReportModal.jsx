import React, { useEffect, useState } from 'react';
import { X, ExternalLink, Download, Loader2, FileText, AlertCircle } from 'lucide-react';
import api from '../../utils/api';

const SourceReportModal = ({ record, onClose }) => {
  const [blobUrl, setBlobUrl] = useState('');
  const [mimeType, setMimeType] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!record?._id) return undefined;
    let active = true;
    let createdUrl = '';

    const loadSource = async () => {
      setLoading(true);
      setError('');
      try {
        const res = await api.get(`/medical-records/${record._id}/source`, {
          responseType: 'blob',
        });
        if (!active) return;
        const type = res.headers['content-type'] || record.sourceFile?.mimeType || 'application/pdf';
        createdUrl = URL.createObjectURL(new Blob([res.data], { type }));
        setMimeType(type);
        setBlobUrl(createdUrl);
      } catch (err) {
        if (!active) return;
        setError(
          err.response?.status === 404
            ? 'No original file is stored for this record (e.g., manual entry).'
            : 'Unable to load the original source report.'
        );
      } finally {
        if (active) setLoading(false);
      }
    };

    loadSource();
    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [record]);

  if (!record) return null;

  const isPdf = mimeType.includes('pdf') || record.sourceFile?.originalName?.toLowerCase().endsWith('.pdf');

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <FileText className="w-5 h-5 text-teal-600 shrink-0" />
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                {record.title} ({record.reportDate})
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {record.sourceFile?.originalName || 'Original Source Report'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {blobUrl && (
              <>
                <a
                  href={blobUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open Tab</span>
                </a>
                <a
                  href={blobUrl}
                  download={record.sourceFile?.originalName || `report-${record.reportDate}`}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download</span>
                </a>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close source viewer"
              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto p-4 bg-slate-50 dark:bg-slate-950 flex items-center justify-center min-h-[420px]">
          {loading ? (
            <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
              <Loader2 className="w-5 h-5 animate-spin text-teal-600" />
              <span>Loading original document...</span>
            </div>
          ) : error ? (
            <div className="max-w-md p-5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          ) : isPdf ? (
            <iframe
              src={blobUrl}
              title={`Source report ${record.title}`}
              className="w-full h-[65vh] rounded-xl border border-slate-200 dark:border-slate-800 bg-white"
            />
          ) : (
            <img
              src={blobUrl}
              alt={record.sourceFile?.originalName || record.title}
              className="max-w-full max-h-[65vh] object-contain rounded-xl border border-slate-200 dark:border-slate-800"
            />
          )}
        </div>
      </div>
    </div>
  );
};

export default SourceReportModal;
