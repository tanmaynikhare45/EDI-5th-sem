// backend/src/controllers/recordsAssistantController.js
const asyncHandler = require('express-async-handler');
const { GoogleGenAI } = require('@google/genai');
const MedicalRecord = require('../models/MedicalRecord');
const { isMongoConnected } = require('../config/db');
const localMedicalRecordStore = require('../utils/localMedicalRecordStore');
const { BIOMARKER_CATALOG } = require('../services/medicalExtractionService');

const CANDIDATE_MODELS = [
  process.env.GEMINI_MODEL,
  'gemini-2.5-flash',
  'gemini-2.0-flash',
  'gemini-1.5-flash',
].filter(Boolean);

function getApiKeys() {
  return [
    process.env.GEMINI_API_KEY,
    process.env.GEMINI_API_KEY_1,
    process.env.GEMINI_API_KEY_2,
    process.env.GEMINI_API_KEY_3,
  ].filter(Boolean);
}

function findMentionedBiomarkers(question) {
  const lower = String(question || '').toLowerCase();
  const matched = [];

  for (const bio of BIOMARKER_CATALOG) {
    if (bio.aliases.some((alias) => lower.includes(alias)) || lower.includes(bio.label.toLowerCase())) {
      matched.push(bio);
    }
  }
  return matched;
}

function retrieveRelevantRecords(question, records) {
  const lower = String(question || '').toLowerCase();
  const mentionedBios = findMentionedBiomarkers(lower);
  const isSummaryQuery =
    /\b(summar|all|latest|recent|overview|report|records|history|values|results|flagged|abnormal|compare|trend|change)\b/i.test(
      lower
    );

  // Extract keywords (>3 chars) excluding common stopwords
  const stopwords = new Set([
    'what', 'when', 'where', 'which', 'have', 'does', 'with', 'from', 'about',
    'your', 'mine', 'my', 'latest', 'report', 'reports', 'record', 'records',
    'value', 'values', 'level', 'levels', 'normal', 'high', 'low', 'tell', 'show',
  ]);
  const queryTokens = lower
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !stopwords.has(w));

  const matchedCitations = [];
  const matchedEntries = [];

  for (const rec of records) {
    const recMeasurements = rec.measurements || [];
    const matchedForRec = [];

    for (const m of recMeasurements) {
      const mLabelLower = (m.label || '').toLowerCase();
      const mKey = m.canonicalKey || '';

      const bioMatch = mentionedBios.some((b) => b.canonicalKey === mKey);
      const tokenMatch = queryTokens.some((tok) => mLabelLower.includes(tok) || mKey.includes(tok));

      if (bioMatch || tokenMatch || (isSummaryQuery && mentionedBios.length === 0 && queryTokens.length === 0)) {
        matchedForRec.push(m);
      }
    }

    const titleOrRawMatch =
      queryTokens.length > 0 &&
      queryTokens.some(
        (tok) =>
          (rec.title || '').toLowerCase().includes(tok) ||
          (rec.labName || '').toLowerCase().includes(tok)
      );

    if (matchedForRec.length > 0 || (isSummaryQuery && mentionedBios.length === 0) || titleOrRawMatch) {
      const itemsToInclude = matchedForRec.length > 0 ? matchedForRec : recMeasurements;
      if (itemsToInclude.length > 0) {
        matchedCitations.push({
          recordId: rec._id,
          title: rec.title,
          reportDate: rec.reportDate,
          sourceFile: rec.sourceFile?.originalName || '',
          verified: !rec.needsVerification,
        });
        matchedEntries.push({
          record: rec,
          measurements: itemsToInclude,
        });
      }
    }
  }

  return {
    mentionedBios,
    isSummaryQuery,
    queryTokens,
    matchedCitations,
    matchedEntries,
  };
}

function buildDeterministicGroundedReply(question, records, retrieval) {
  if (records.length === 0) {
    return {
      abstained: true,
      reply:
        'I cannot answer this yet because you have no saved medical records in your account. Please upload a PDF, JPG, or PNG lab report and verify the extracted values first.',
      citations: [],
    };
  }

  if (retrieval.matchedEntries.length === 0) {
    const requestedNames =
      retrieval.mentionedBios.length > 0
        ? retrieval.mentionedBios.map((b) => b.label).join(', ')
        : 'the requested measurement or topic';
    return {
      abstained: true,
      reply: `Your saved medical records do not contain measurements for ${requestedNames}. I am abstaining rather than guessing. You can check your saved reports under Medical Records or upload a report containing those measurements.`,
      citations: [],
    };
  }

  const lines = [];
  if (retrieval.mentionedBios.length > 0) {
    lines.push('Here is what your saved medical records show:');
  } else {
    lines.push('Summary from your saved medical records:');
  }

  for (const entry of retrieval.matchedEntries.slice(0, 5)) {
    const rec = entry.record;
    const verifyTag = rec.needsVerification ? 'Unverified Draft' : 'Verified';
    const sourceLabel = `[${rec.title} — ${rec.reportDate}${rec.sourceFile?.originalName ? ` (${rec.sourceFile.originalName})` : ''} | ${verifyTag}]`;

    const measurementsText = entry.measurements
      .map((m) => {
        const rangePart = m.referenceRange ? ` (Ref: ${m.referenceRange})` : '';
        const statusPart = m.status && m.status !== 'unknown' ? ` [${m.status.toUpperCase()}]` : '';
        return `${m.label}: ${m.value} ${m.unit}${rangePart}${statusPart}`.trim();
      })
      .join('; ');

    lines.push(`• ${sourceLabel}: ${measurementsText}`);
  }

  lines.push(
    '\nNote: This summary strictly reflects the values stored in your uploaded reports and is for informational review with your physician—not a medical diagnosis.'
  );

  return {
    abstained: false,
    reply: lines.join('\n'),
    citations: retrieval.matchedCitations,
  };
}

/**
 * @desc    Ask questions grounded strictly in authenticated user's verified medical records
 * @route   POST /api/assistant/records-chat
 * @access  Private
 */
const chatWithMedicalRecords = asyncHandler(async (req, res) => {
  const { message } = req.body;
  if (!message || typeof message !== 'string' || !message.trim()) {
    res.status(400);
    throw new Error('Question message is required.');
  }

  const question = message.trim();

  const records = isMongoConnected()
    ? await MedicalRecord.find({ userId: req.user._id }).sort({ reportDate: -1, createdAt: -1 })
    : localMedicalRecordStore.getRecordsByUser(req.user._id);

  // Separate verified vs all records; prefer verified records if available, else include with explicit status
  const verifiedRecords = records.filter((r) => !r.needsVerification);
  const recordsForGrounding = verifiedRecords.length > 0 ? verifiedRecords : records;

  const retrieval = retrieveRelevantRecords(question, recordsForGrounding);

  // Strict abstention if no records or no matching biomarker/data in records
  if (recordsForGrounding.length === 0 || retrieval.matchedEntries.length === 0) {
    const deterministic = buildDeterministicGroundedReply(question, recordsForGrounding, retrieval);
    return res.status(200).json({
      success: true,
      provider: 'deterministic_grounded',
      abstained: deterministic.abstained,
      reply: deterministic.reply,
      citations: deterministic.citations,
      recordsEvaluated: recordsForGrounding.length,
    });
  }

  const apiKeys = getApiKeys();
  if (apiKeys.length > 0) {
    const compactContext = retrieval.matchedEntries.map((entry) => ({
      reportId: entry.record._id,
      title: entry.record.title,
      reportDate: entry.record.reportDate,
      labName: entry.record.labName || '',
      sourceFile: entry.record.sourceFile?.originalName || '',
      verified: !entry.record.needsVerification,
      measurements: entry.measurements.map((m) => ({
        label: m.label,
        value: m.value,
        unit: m.unit,
        referenceRange: m.referenceRange || '',
        status: m.status,
      })),
    }));

    const systemInstruction = `You are the AyuNexus AI Clinical Records Assistant.
RULES:
1. Answer ONLY using the JSON medical records provided below.
2. Always cite the exact report title and reportDate (e.g., "[Report Title — YYYY-MM-DD]") that supports each value.
3. If the records do not contain the exact information requested, ABSTAIN explicitly and state which data is missing.
4. NEVER fabricate numbers, reference ranges, dates, or citations.
5. NEVER provide a medical diagnosis or prescribe treatment.
6. NEVER mix Ayurvedic recommendations into modern medical report interpretation.
7. Be concise, factual, and transparent.

USER MEDICAL RECORDS CONTEXT:
${JSON.stringify(compactContext, null, 2)}`;

    for (const modelName of [...new Set(CANDIDATE_MODELS)]) {
      for (const apiKey of apiKeys) {
        try {
          const client = new GoogleGenAI({ apiKey });
          const response = await client.models.generateContent({
            model: modelName,
            contents: [{ role: 'user', parts: [{ text: question }] }],
            systemInstruction,
          });
          const text = (response.text || '').trim();
          if (text) {
            return res.status(200).json({
              success: true,
              provider: `gemini (${modelName})`,
              abstained: false,
              reply: text,
              citations: retrieval.matchedCitations,
              recordsEvaluated: recordsForGrounding.length,
            });
          }
        } catch (err) {
          console.warn(`[RecordsAssistant] Gemini attempt failed (${modelName}):`, err.message);
        }
      }
    }
  }

  // Deterministic grounded fallback (zero hallucination)
  const fallback = buildDeterministicGroundedReply(question, recordsForGrounding, retrieval);
  return res.status(200).json({
    success: true,
    provider: 'deterministic_grounded',
    abstained: fallback.abstained,
    reply: fallback.reply,
    citations: fallback.citations,
    recordsEvaluated: recordsForGrounding.length,
  });
});

module.exports = {
  chatWithMedicalRecords,
};
