// backend/src/controllers/recordsAssistantController.js
const asyncHandler = require('express-async-handler');
const { GoogleGenAI } = require('@google/genai');
const MedicalRecord = require('../models/MedicalRecord');
const { usesMongoStorage } = require('../config/db');
const localMedicalRecordStore = require('../utils/localMedicalRecordStore');
const { BIOMARKER_CATALOG } = require('../services/medicalExtractionService');
const { compareTwoReports } = require('../services/medicalComparisonService');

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

function isComparisonIntent(question) {
  // The UI keeps a comparison pair selected for convenience. A pair alone must
  // not turn every chat message into a full report comparison.
  return /\b(compare|compared|comparing|comparison|change|changes|changed|difference|differences|differ|different|trend|trends|shift|shifts|improve|improved|improvement|worsen|worsened|increase|increased|decrease|decreased|previous|between|missing|incompatible|normalize|normalized|delta|progress|longitudinal)\b/i.test(
    String(question || '')
  );
}

function isRecordQuestion(question, retrieval) {
  return retrieval.mentionedBios.length > 0 ||
    /\b(report|reports|record|records|lab|labs|test result|test results|measurement|measurements|biomarker|my results|my levels)\b/i.test(String(question || ''));
}

function buildGeneralHealthFallback(question) {
  const fatigue = /\b(tired|fatigue|exhausted|low energy)\b/i.test(question);
  return {
    abstained: false,
    citations: [],
    reply: fatigue
      ? 'Feeling tired can have many causes, including poor sleep, stress, dehydration, recent illness, medication effects, or health conditions. Your message alone is not enough to identify a cause, and I cannot diagnose it. If it persists, worsens, or affects daily life, consider discussing it with a healthcare professional. Seek urgent care for severe shortness of breath, chest pain, fainting, confusion, or sudden weakness. How long have you been feeling this way, and have you noticed other symptoms? I can also help review specific values from your saved reports if you ask about them.'
      : 'I can help with general, non-diagnostic health information. I do not have enough information to assess your personal situation; share a little more context, or ask about a specific value in your saved reports for a cited, record-based answer. For urgent or severe symptoms, contact a healthcare professional or emergency service.',
  };
}

function retrieveRelevantRecords(question, records) {
  const lower = String(question || '').toLowerCase();
  const mentionedBios = findMentionedBiomarkers(lower);
  const isSummaryQuery =
    /\b(summarize|summary|all|latest|recent|overview|report|reports|record|records|history|values|results|flagged|abnormal|compare|compared|comparing|comparison|trend|trends|change|changes|changed|missing|incompatible)\b/i.test(
      lower
    );

  const stopwords = new Set([
    'what', 'when', 'where', 'which', 'have', 'does', 'with', 'from', 'about',
    'your', 'mine', 'my', 'latest', 'report', 'reports', 'record', 'records',
    'value', 'values', 'level', 'levels', 'normal', 'high', 'low', 'tell', 'show',
    'compare', 'comparison', 'change', 'changed', 'changes', 'between', 'both',
    'previous', 'missing', 'incompatible', 'units', 'unit', 'explain', 'were',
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
          hasSourceFile: Boolean(rec.sourceFile?.storedFilename),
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

function buildComparisonContext(records, baseId, targetId) {
  if (records.length < 2) return null;

  let recA = null;
  let recB = null;

  if (baseId && targetId && baseId !== targetId) {
    recA = records.find((r) => String(r._id) === String(baseId));
    recB = records.find((r) => String(r._id) === String(targetId));
  }

  if (!recA || !recB) {
    // Default to chronological second-to-latest vs latest (or earliest vs latest)
    const chronological = [...records].sort(
      (a, b) => new Date(a.reportDate || a.createdAt) - new Date(b.reportDate || b.createdAt)
    );
    recA = chronological[0];
    recB = chronological[chronological.length - 1];
  }

  if (!recA || !recB || String(recA._id) === String(recB._id)) return null;
  return compareTwoReports(recA, recB);
}

function buildComparisonCitations(comparison) {
  if (!comparison) return [];
  return [comparison.earlierReport, comparison.laterReport].map((rep) => ({
    recordId: rep._id,
    title: rep.title,
    reportDate: rep.reportDate,
    sourceFile: rep.sourceFile?.originalName || '',
    hasSourceFile: Boolean(rep.sourceFile?.storedFilename),
    verified: true,
  }));
}

function buildDeterministicComparisonReply(question, comparison, retrieval) {
  const lower = String(question || '').toLowerCase();
  const mentionedBios = retrieval.mentionedBios;

  // Filter comparison rows if user asked about a specific biomarker
  let rows = comparison.comparisons || [];
  let incompRows = comparison.incompatible || [];
  let missingRows = [
    ...(comparison.missingFromEarlier || []),
    ...(comparison.missingFromLater || []),
  ];

  if (mentionedBios.length > 0) {
    const keys = new Set(mentionedBios.map((b) => b.canonicalKey));
    rows = rows.filter((r) => keys.has(r.canonicalKey));
    incompRows = incompRows.filter((r) => keys.has(r.canonicalKey));
    missingRows = missingRows.filter((r) => keys.has(r.canonicalKey));

    if (rows.length === 0 && incompRows.length === 0 && missingRows.length === 0) {
      const requestedNames = mentionedBios.map((b) => b.label).join(', ');
      return {
        abstained: true,
        reply: `Neither "${comparison.earlierReport.title}" (${comparison.earlierReport.reportDate}) nor "${comparison.laterReport.title}" (${comparison.laterReport.reportDate}) contains measurements for ${requestedNames}. I am abstaining rather than guessing.`,
        citations: [],
      };
    }
  }

  const lines = [
    `Comparison between [${comparison.earlierReport.title} — ${comparison.earlierReport.reportDate}] and [${comparison.laterReport.title} — ${comparison.laterReport.reportDate}]:`,
  ];

  if (rows.length > 0) {
    lines.push('\nCompatible Measurements:');
    for (const r of rows) {
      const sign = r.absoluteChange > 0 ? '+' : '';
      const pct = r.percentChange !== null ? ` (${sign}${r.percentChange}%)` : '';
      const norm = r.unitConverted ? ` [${r.normalizationNote}]` : '';
      const flagText = r.flags.length ? ` — Flags: ${r.flags.map((f) => f.message).join('; ')}` : '';
      lines.push(
        `• ${r.label}: ${r.previousValue} ${r.unit} (${comparison.earlierReport.reportDate}) → ${r.latestValue} ${r.unit} (${comparison.laterReport.reportDate}) | Change: ${sign}${r.absoluteChange} ${r.unit}${pct}${norm}${flagText}`
      );
    }
  } else if (!/\b(missing|incompatib)\b/i.test(lower)) {
    lines.push('\nNo overlapping measurements with compatible units were found between these two reports.');
  }

  if (incompRows.length > 0) {
    lines.push('\nIncompatible / Uncomparable Measurements (Not Compared):');
    for (const inc of incompRows) {
      lines.push(
        `• ${inc.label}: ${inc.previousValue} ${inc.previousUnit || '(no unit)'} vs ${inc.latestValue} ${inc.latestUnit || '(no unit)'} — ${inc.reason}`
      );
    }
  }

  if (missingRows.length > 0) {
    lines.push('\nMeasurements Present in Only One Report:');
    for (const mis of missingRows) {
      lines.push(`• ${mis.label}: ${mis.reason}`);
    }
  }

  lines.push(
    '\nNote: Numerical changes and flags reflect extracted values and transparent rules for physician review—not a medical diagnosis.'
  );

  return {
    abstained: false,
    reply: lines.join('\n'),
    citations: buildComparisonCitations(comparison),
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
 * @desc    Ask questions grounded strictly in authenticated user's verified medical records & comparisons
 * @route   POST /api/assistant/records-chat
 * @access  Private
 */
const chatWithMedicalRecords = asyncHandler(async (req, res) => {
  const { message, baseId, targetId } = req.body;
  if (!message || typeof message !== 'string' || !message.trim()) {
    res.status(400);
    throw new Error('Question message is required.');
  }

  const question = message.trim();

  const records = usesMongoStorage()
    ? await MedicalRecord.find({ userId: req.user._id }).sort({ reportDate: -1, createdAt: -1 })
    : localMedicalRecordStore.getRecordsByUser(req.user._id);

  const verifiedRecords = records.filter((r) => !r.needsVerification);
  const recordsForGrounding = verifiedRecords.length > 0 ? verifiedRecords : records;

  const retrieval = retrieveRelevantRecords(question, recordsForGrounding);
  const wantsComparison = isComparisonIntent(question);
  const asksAboutRecords = isRecordQuestion(question, retrieval);
  const comparison = wantsComparison ? buildComparisonContext(recordsForGrounding, baseId, targetId) : null;

  // Check if user specifically asked about missing/incompatible/comparison across 2 reports
  if (wantsComparison && recordsForGrounding.length < 2) {
    return res.status(200).json({
      success: true,
      provider: 'deterministic_grounded',
      abstained: true,
      reply:
        'A longitudinal comparison requires at least two saved medical reports from different dates. Currently you have ' +
        `${recordsForGrounding.length} record${recordsForGrounding.length === 1 ? '' : 's'}. Please upload and verify a second report first.`,
      citations: retrieval.matchedCitations,
      recordsEvaluated: recordsForGrounding.length,
    });
  }

  // Strict abstention if no records or (not a comparison and no matching biomarker/data)
  if (asksAboutRecords && (recordsForGrounding.length === 0 || (!comparison && retrieval.matchedEntries.length === 0))) {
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

  // If comparison mode and deterministic check finds specific asked biomarker missing from both compared reports, abstain early
  if (comparison && retrieval.mentionedBios.length > 0) {
    const deterministicCmpCheck = buildDeterministicComparisonReply(question, comparison, retrieval);
    if (deterministicCmpCheck.abstained) {
      return res.status(200).json({
        success: true,
        provider: 'deterministic_grounded',
        abstained: true,
        reply: deterministicCmpCheck.reply,
        citations: [],
        recordsEvaluated: recordsForGrounding.length,
      });
    }
  }

  const activeCitations = comparison ? buildComparisonCitations(comparison) : retrieval.matchedCitations;

  const apiKeys = getApiKeys();
  if (apiKeys.length > 0) {
    const compactContext = {
      records: retrieval.matchedEntries.map((entry) => ({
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
      })),
      ...(comparison ? { reportComparison: comparison } : {}),
    };

    const systemInstruction = `You are the AyuCare AI Health Assistant. The user may ask general health questions or questions about their saved reports.
RULES:
1. For general health questions, provide concise, useful, cautious, non-diagnostic information. You may use general health knowledge, but do not claim it came from the user's records.
2. Use the JSON records only when the question asks about the user's reports, values, or history. Cite the exact report title and reportDate supporting each user-specific value.
3. Only compare reports when the user explicitly asks to compare, describe changes, or asks about trends. A selected comparison pair alone is not a request to compare.
4. When answering comparisons, quote exact previousValue, latestValue, absoluteChange, percentChange, and any unit normalizationNote; explain missing or incompatible measurements only when relevant.
5. If a requested report value is absent from the supplied records, say it is not present and do not guess.
6. NEVER fabricate user-specific values, reference ranges, dates, or citations.
7. NEVER diagnose, prescribe treatment, or present report changes as diagnoses. For severe or urgent symptoms, recommend prompt professional care.
8. NEVER mix Ayurvedic recommendations into modern medical report interpretation.

USER MEDICAL RECORDS & COMPARISON CONTEXT:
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
              citations: activeCitations,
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
  const fallback = comparison
    ? buildDeterministicComparisonReply(question, comparison, retrieval)
    : asksAboutRecords
      ? buildDeterministicGroundedReply(question, recordsForGrounding, retrieval)
      : buildGeneralHealthFallback(question);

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
