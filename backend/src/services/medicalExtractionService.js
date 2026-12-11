// backend/src/services/medicalExtractionService.js
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');
const { PDFParse } = require('pdf-parse');
const { createWorker } = require('tesseract.js');
const engData = require('@tesseract.js-data/eng');
const { resolvePythonBin } = require('../utils/pythonRunner');

const PREPROCESS_SCRIPT = path.resolve(__dirname, '../../scripts/preprocess_ocr.py');
const TESSDATA_CACHE_DIR = path.resolve(__dirname, '../../data/tessdata');

const BIOMARKER_CATALOG = [
  {
    canonicalKey: 'hemoglobin',
    label: 'Hemoglobin (Hb)',
    aliases: ['hemoglobin', 'haemoglobin', 'hb', 'hgb'],
    defaultUnit: 'g/dL',
    allowedUnits: ['g/dl', 'gm/dl', 'g/l', 'mmol/l'],
    plausibleRange: [2, 250],
  },
  {
    canonicalKey: 'glucose_fasting',
    label: 'Fasting Blood Glucose',
    aliases: ['fasting blood glucose', 'fasting glucose', 'fbs', 'blood glucose fasting', 'glucose fasting', 'fasting blood sugar'],
    defaultUnit: 'mg/dL',
    allowedUnits: ['mg/dl', 'mmol/l'],
    plausibleRange: [20, 900],
  },
  {
    canonicalKey: 'glucose_pp',
    label: 'Postprandial Blood Glucose',
    aliases: ['postprandial glucose', 'post prandial blood sugar', 'ppbs', 'glucose pp', 'pp blood glucose', '2 hr glucose'],
    defaultUnit: 'mg/dL',
    allowedUnits: ['mg/dl', 'mmol/l'],
    plausibleRange: [20, 900],
  },
  {
    canonicalKey: 'glucose_random',
    label: 'Blood Glucose (Random)',
    aliases: ['random blood glucose', 'random blood sugar', 'rbs', 'blood glucose', 'blood sugar', 'glucose'],
    defaultUnit: 'mg/dL',
    allowedUnits: ['mg/dl', 'mmol/l'],
    plausibleRange: [20, 900],
  },
  {
    canonicalKey: 'hba1c',
    label: 'HbA1c',
    aliases: ['hba1c', 'hb a1c', 'glycated hemoglobin', 'glycosylated haemoglobin', 'a1c'],
    defaultUnit: '%',
    allowedUnits: ['%', 'mmol/mol'],
    plausibleRange: [3, 150],
  },
  {
    canonicalKey: 'total_cholesterol',
    label: 'Total Cholesterol',
    aliases: ['total cholesterol', 'cholesterol total', 'serum cholesterol', 'cholesterol'],
    defaultUnit: 'mg/dL',
    allowedUnits: ['mg/dl', 'mmol/l'],
    plausibleRange: [40, 800],
  },
  {
    canonicalKey: 'ldl_cholesterol',
    label: 'LDL Cholesterol',
    aliases: ['ldl cholesterol', 'ldl-c', 'ldl', 'low density lipoprotein'],
    defaultUnit: 'mg/dL',
    allowedUnits: ['mg/dl', 'mmol/l'],
    plausibleRange: [10, 500],
  },
  {
    canonicalKey: 'hdl_cholesterol',
    label: 'HDL Cholesterol',
    aliases: ['hdl cholesterol', 'hdl-c', 'hdl', 'high density lipoprotein'],
    defaultUnit: 'mg/dL',
    allowedUnits: ['mg/dl', 'mmol/l'],
    plausibleRange: [10, 200],
  },
  {
    canonicalKey: 'triglycerides',
    label: 'Triglycerides',
    aliases: ['triglycerides', 'triglyceride', 'tg', 'serum triglycerides'],
    defaultUnit: 'mg/dL',
    allowedUnits: ['mg/dl', 'mmol/l'],
    plausibleRange: [15, 2500],
  },
  {
    canonicalKey: 'wbc',
    label: 'WBC Count',
    aliases: ['wbc count', 'total wbc', 'white blood cell', 'total leucocyte count', 'tlc', 'wbc', 'leukocytes'],
    defaultUnit: 'cells/uL',
    allowedUnits: ['cells/ul', '10^3/ul', 'k/ul', '/cumm', 'thou/ul', '10^9/l', 'cells/cumm'],
    plausibleRange: [0.5, 200000],
  },
  {
    canonicalKey: 'rbc',
    label: 'RBC Count',
    aliases: ['rbc count', 'total rbc', 'red blood cell', 'rbc', 'erythrocytes'],
    defaultUnit: 'million/uL',
    allowedUnits: ['million/ul', '10^6/ul', 'm/ul', 'mill/cumm', '10^12/l'],
    plausibleRange: [1, 15],
  },
  {
    canonicalKey: 'platelets',
    label: 'Platelet Count',
    aliases: ['platelet count', 'platelets', 'plt', 'thrombocytes'],
    defaultUnit: '10^3/uL',
    allowedUnits: ['10^3/ul', 'k/ul', '/cumm', 'lakhs/cumm', '10^9/l', 'cells/ul'],
    plausibleRange: [5, 2000000],
  },
  {
    canonicalKey: 'tsh',
    label: 'TSH (Thyroid Stimulating Hormone)',
    aliases: ['thyroid stimulating hormone', 'tsh', 's. tsh', 'serum tsh'],
    defaultUnit: 'uIU/mL',
    allowedUnits: ['uiu/ml', 'miu/l', 'uiu/ml', 'mu/l'],
    plausibleRange: [0.005, 200],
  },
  {
    canonicalKey: 'creatinine',
    label: 'Serum Creatinine',
    aliases: ['serum creatinine', 'creatinine', 's. creatinine'],
    defaultUnit: 'mg/dL',
    allowedUnits: ['mg/dl', 'umol/l'],
    plausibleRange: [0.1, 1500],
  },
  {
    canonicalKey: 'urea',
    label: 'Blood Urea',
    aliases: ['blood urea', 'serum urea', 'urea', 'bun', 'blood urea nitrogen'],
    defaultUnit: 'mg/dL',
    allowedUnits: ['mg/dl', 'mmol/l'],
    plausibleRange: [1, 400],
  },
  {
    canonicalKey: 'alt',
    label: 'ALT (SGPT)',
    aliases: ['sgpt', 'alt', 'alanine aminotransferase', 'alanine transaminase', 'sgpt (alt)'],
    defaultUnit: 'U/L',
    allowedUnits: ['u/l', 'iu/l'],
    plausibleRange: [1, 5000],
  },
  {
    canonicalKey: 'ast',
    label: 'AST (SGOT)',
    aliases: ['sgot', 'ast', 'aspartate aminotransferase', 'aspartate transaminase', 'sgot (ast)'],
    defaultUnit: 'U/L',
    allowedUnits: ['u/l', 'iu/l'],
    plausibleRange: [1, 5000],
  },
  {
    canonicalKey: 'bilirubin_total',
    label: 'Total Bilirubin',
    aliases: ['total bilirubin', 'bilirubin total', 'serum bilirubin', 'bilirubin'],
    defaultUnit: 'mg/dL',
    allowedUnits: ['mg/dl', 'umol/l'],
    plausibleRange: [0.05, 100],
  },
  {
    canonicalKey: 'vitamin_d',
    label: 'Vitamin D (25-OH)',
    aliases: ['vitamin d', '25-oh vitamin d', 'vit d', '25 hydroxy vitamin d'],
    defaultUnit: 'ng/mL',
    allowedUnits: ['ng/ml', 'nmol/l'],
    plausibleRange: [1, 500],
  },
  {
    canonicalKey: 'vitamin_b12',
    label: 'Vitamin B12',
    aliases: ['vitamin b12', 'vit b12', 'cobalamin', 'b12'],
    defaultUnit: 'pg/mL',
    allowedUnits: ['pg/ml', 'pmol/l'],
    plausibleRange: [20, 5000],
  },
  {
    canonicalKey: 'uric_acid',
    label: 'Uric Acid',
    aliases: ['uric acid', 'serum uric acid'],
    defaultUnit: 'mg/dL',
    allowedUnits: ['mg/dl', 'umol/l'],
    plausibleRange: [0.5, 1000],
  },
];

function runOpenCVPreprocess(inputPath, outputPath) {
  return new Promise((resolve) => {
    if (!fs.existsSync(PREPROCESS_SCRIPT)) {
      return resolve({ success: false, error: 'OpenCV script missing' });
    }
    const pythonBin = resolvePythonBin();
    const proc = spawn(pythonBin, [PREPROCESS_SCRIPT, inputPath, outputPath], {
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      proc.kill();
      resolve({ success: false, error: 'OpenCV preprocessing timed out' });
    }, 20000);

    proc.stdout.on('data', (d) => { stdout += d.toString(); });
    proc.stderr.on('data', (d) => { stderr += d.toString(); });
    proc.on('error', (err) => {
      clearTimeout(timer);
      resolve({ success: false, error: err.message });
    });
    proc.on('close', (code) => {
      clearTimeout(timer);
      if (code !== 0) {
        return resolve({ success: false, error: stderr || `Exit code ${code}` });
      }
      try {
        resolve(JSON.parse(stdout.trim()));
      } catch {
        resolve({ success: false, error: 'Invalid OpenCV output' });
      }
    });
  });
}

async function runTesseractOCR(imagePath) {
  let workerError = null;
  const worker = await createWorker(engData.code || 'eng', 1, {
    langPath: engData.langPath,
    gzip: engData.gzip !== undefined ? engData.gzip : true,
    cacheMethod: 'none',
    logger: () => {},
    errorHandler: (err) => {
      workerError = err;
    },
  });
  try {
    if (workerError) throw workerError;
    const result = await worker.recognize(imagePath);
    if (workerError) throw workerError;
    return {
      text: result?.data?.text || '',
      confidence: typeof result?.data?.confidence === 'number' ? result.data.confidence : null,
    };
  } finally {
    await worker.terminate().catch(() => {});
  }
}

async function extractTextFromImage(imagePath) {
  const ext = path.extname(imagePath) || '.png';
  const preprocessedPath = imagePath.replace(ext, `_ocr_prep.png`);

  const prepStats = await runOpenCVPreprocess(imagePath, preprocessedPath);
  const ocrInputPath = prepStats.success && fs.existsSync(preprocessedPath) ? preprocessedPath : imagePath;

  try {
    const ocrResult = await runTesseractOCR(ocrInputPath);
    return {
      text: ocrResult.text,
      ocrConfidence: ocrResult.confidence,
      opencvApplied: Boolean(prepStats.success),
      opencvStats: prepStats,
      method: prepStats.success ? 'opencv+tesseract_ocr' : 'tesseract_ocr',
    };
  } finally {
    if (preprocessedPath !== imagePath && fs.existsSync(preprocessedPath)) {
      fs.unlink(preprocessedPath, () => {});
    }
  }
}

async function extractTextFromPdf(filePath) {
  const buffer = fs.readFileSync(filePath);
  const parser = new PDFParse({ data: buffer });

  try {
    const textResult = await parser.getText();
    const cleanText = (textResult?.text || '').replace(/\s+/g, ' ').trim();

    if (cleanText.length >= 30) {
      return {
        text: textResult.text || '',
        pages: textResult.total || 1,
        ocrConfidence: 98,
        opencvApplied: false,
        method: 'pdf_digital_text',
      };
    }

    // Fallback for scanned PDF: render first up to 3 pages as images and OCR them
    const screenshotRes = await parser.getScreenshot({ scale: 2, first: 3 });
    const pageTexts = [];
    const confidences = [];
    let anyOpenCV = false;

    for (let i = 0; i < (screenshotRes?.pages?.length || 0); i++) {
      const page = screenshotRes.pages[i];
      if (!page?.data) continue;
      const tmpImgPath = `${filePath}_page_${i + 1}.png`;
      fs.writeFileSync(tmpImgPath, Buffer.from(page.data));
      try {
        const pageOcr = await extractTextFromImage(tmpImgPath);
        if (pageOcr.text) pageTexts.push(pageOcr.text);
        if (typeof pageOcr.ocrConfidence === 'number') confidences.push(pageOcr.ocrConfidence);
        if (pageOcr.opencvApplied) anyOpenCV = true;
      } finally {
        if (fs.existsSync(tmpImgPath)) fs.unlink(tmpImgPath, () => {});
      }
    }

    const avgConf = confidences.length
      ? Math.round(confidences.reduce((a, b) => a + b, 0) / confidences.length)
      : null;

    return {
      text: pageTexts.join('\n\n'),
      pages: textResult?.total || pageTexts.length || 1,
      ocrConfidence: avgConf,
      opencvApplied: anyOpenCV,
      method: anyOpenCV ? 'scanned_pdf_opencv+tesseract_ocr' : 'scanned_pdf_ocr',
    };
  } finally {
    await parser.destroy().catch(() => {});
  }
}

function normalizeDateString(rawDate) {
  if (!rawDate) return null;
  const cleaned = rawDate.trim();

  // YYYY-MM-DD or YYYY/MM/DD
  let m = cleaned.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (m) {
    const [, y, mo, d] = m;
    return `${y}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }

  // DD-MM-YYYY or DD/MM/YYYY
  m = cleaned.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (m) {
    const [, d, mo, y] = m;
    const monthNum = Number(mo);
    const dayNum = Number(d);
    if (monthNum >= 1 && monthNum <= 12 && dayNum >= 1 && dayNum <= 31) {
      return `${y}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`;
    }
  }

  // DD Mon YYYY or Mon DD, YYYY
  const parsed = new Date(cleaned);
  if (!Number.isNaN(parsed.getTime()) && parsed.getFullYear() >= 1990 && parsed.getFullYear() <= 2035) {
    return parsed.toISOString().split('T')[0];
  }

  return null;
}

function extractReportMetadata(rawText) {
  const lines = String(rawText || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  let reportDate = null;
  const dateLabelRegex = /(?:report\s*date|collected\s*on|sample\s*date|date\s*of\s*report|date)\s*[:\-]?\s*([0-9]{1,4}[-/][0-9]{1,2}[-/][0-9]{2,4}|[0-9]{1,2}\s+[A-Za-z]{3,9}\s+[0-9]{4}|[A-Za-z]{3,9}\s+[0-9]{1,2},?\s+[0-9]{4})/i;
  for (const line of lines) {
    const match = line.match(dateLabelRegex);
    if (match) {
      const normalized = normalizeDateString(match[1]);
      if (normalized) {
        reportDate = normalized;
        break;
      }
    }
  }

  if (!reportDate) {
    const anyDateRegex = /\b(\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]\d{4})\b/;
    for (const line of lines.slice(0, 25)) {
      const match = line.match(anyDateRegex);
      if (match) {
        const normalized = normalizeDateString(match[1]);
        if (normalized) {
          reportDate = normalized;
          break;
        }
      }
    }
  }

  let labName = '';
  const labRegex = /([A-Za-z0-9&.\s]{3,50}(?:diagnostics|laboratory|labs|pathology|medical\s+center|hospital|clinic))/i;
  for (const line of lines.slice(0, 10)) {
    const match = line.match(labRegex);
    if (match) {
      labName = match[1].trim();
      break;
    }
  }

  return { reportDate, labName };
}

function parseReferenceRange(textAfterValue) {
  if (!textAfterValue) return { referenceRange: '', referenceMin: null, referenceMax: null };

  // Match "13.0 - 17.0" or "(13.0-17.0)" or OCR em-dash / tilde / "to"
  const rangeMatch = textAfterValue.match(/(\d+(?:\.\d+)?)\s*(?:-|–|—|~|\bto\b)\s*(\d+(?:\.\d+)?)/i);
  if (rangeMatch) {
    const min = Number(rangeMatch[1]);
    const max = Number(rangeMatch[2]);
    if (!Number.isNaN(min) && !Number.isNaN(max) && max >= min) {
      return {
        referenceRange: `${min} - ${max}`,
        referenceMin: min,
        referenceMax: max,
      };
    }
  }

  // Match "< 200" or "<= 200"
  const upperMatch = textAfterValue.match(/(?:<=?|below|less\s+than)\s*(\d+(?:\.\d+)?)/i);
  if (upperMatch) {
    const max = Number(upperMatch[1]);
    if (!Number.isNaN(max)) {
      return {
        referenceRange: `< ${max}`,
        referenceMin: null,
        referenceMax: max,
      };
    }
  }

  // Match "> 40" or ">= 40"
  const lowerMatch = textAfterValue.match(/(?:>=?|above|greater\s+than)\s*(\d+(?:\.\d+)?)/i);
  if (lowerMatch) {
    const min = Number(lowerMatch[1]);
    if (!Number.isNaN(min)) {
      return {
        referenceRange: `> ${min}`,
        referenceMin: min,
        referenceMax: null,
      };
    }
  }

  return { referenceRange: '', referenceMin: null, referenceMax: null };
}

function computeStatus(value, refMin, refMax) {
  if (typeof value !== 'number' || Number.isNaN(value)) return 'unknown';
  if (refMin !== null && value < refMin) return 'low';
  if (refMax !== null && value > refMax) return 'high';
  if (refMin !== null || refMax !== null) return 'normal';
  return 'unknown';
}

function extractStructuredMeasurements(rawText, extractionStats = {}) {
  const lines = String(rawText || '')
    .split(/\r?\n/)
    .map((l) => l.replace(/\t+/g, '  ').trim())
    .filter((l) => l.length >= 3);

  const measurements = [];
  const seenKeys = new Set();

  const unitPattern = '(g\\/dL|gm\\/dL|g\\/L|mg\\/dL|mmol\\/L|mmol\\/mol|%|cells\\/uL|cells\\/cumm|10\\^3\\/uL|10\\^6\\/uL|K\\/uL|M\\/uL|mill\\/cumm|lakhs\\/cumm|\\/cumm|thou\\/uL|10\\^9\\/L|10\\^12\\/L|uIU\\/mL|mIU\\/L|mU\\/L|umol\\/L|U\\/L|IU\\/L|ng\\/mL|nmol\\/L|pg\\/mL|pmol\\/L|mmHg)';

  for (const line of lines) {
    const lowerLine = line.toLowerCase();

    for (const biomarker of BIOMARKER_CATALOG) {
      if (seenKeys.has(biomarker.canonicalKey)) continue;

      let matchedAlias = null;
      let aliasEndIndex = -1;

      for (const alias of biomarker.aliases) {
        const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const aliasRegex = new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, 'i');
        const m = aliasRegex.exec(lowerLine);
        if (m) {
          matchedAlias = alias;
          aliasEndIndex = m.index + m[0].length;
          break;
        }
      }

      if (!matchedAlias) continue;

      // Look for value after the biomarker name on the same line
      const tail = line.slice(Math.max(0, aliasEndIndex - 1));
      const valueRegex = new RegExp(
        `^[^0-9\\n]{0,35}?(\\d+(?:\\.\\d+)?)\\s*(?:${unitPattern})?(.*)$`,
        'i'
      );
      const valMatch = tail.match(valueRegex);
      if (!valMatch) continue;

      const numericValue = Number(valMatch[1]);
      if (Number.isNaN(numericValue)) continue;

      const rawUnit = (valMatch[2] || '').trim();
      const restOfLine = (valMatch[3] || '').trim();
      const { referenceRange, referenceMin, referenceMax } = parseReferenceRange(restOfLine);

      const [minPlaus, maxPlaus] = biomarker.plausibleRange;
      const isPlausible = numericValue >= minPlaus && numericValue <= maxPlaus;
      const unitRecognized = rawUnit
        ? biomarker.allowedUnits.includes(rawUnit.toLowerCase())
        : false;

      let confidence = 'high';
      let needsVerification = false;

      if (!isPlausible) {
        confidence = 'low';
        needsVerification = true;
      } else if (!rawUnit || !unitRecognized) {
        confidence = 'medium';
        needsVerification = true;
      } else if (
        typeof extractionStats.ocrConfidence === 'number' &&
        extractionStats.ocrConfidence < 75
      ) {
        confidence = 'medium';
        needsVerification = true;
      } else if (extractionStats.opencvStats?.low_sharpness) {
        confidence = 'medium';
        needsVerification = true;
      }

      const status = computeStatus(numericValue, referenceMin, referenceMax);

      measurements.push({
        id: crypto.randomUUID(),
        canonicalKey: biomarker.canonicalKey,
        label: biomarker.label,
        rawLabel: matchedAlias,
        value: numericValue,
        unit: rawUnit || '',
        referenceRange,
        referenceMin,
        referenceMax,
        status,
        confidence,
        needsVerification,
        verified: false,
        sourceLine: line.slice(0, 180),
      });

      seenKeys.add(biomarker.canonicalKey);
      break;
    }
  }

  return measurements;
}

async function processUploadedMedicalFile(file) {
  if (!file || !file.path) {
    throw new Error('Uploaded file is missing');
  }

  const ext = path.extname(file.originalname || '').toLowerCase();
  const isPdf = ext === '.pdf' || file.mimetype === 'application/pdf';

  let extractionResult;
  if (isPdf) {
    extractionResult = await extractTextFromPdf(file.path);
  } else {
    extractionResult = await extractTextFromImage(file.path);
  }

  const rawText = extractionResult.text || '';
  const metadata = extractReportMetadata(rawText);
  const measurements = extractStructuredMeasurements(rawText, extractionResult);

  const anyUncertain =
    measurements.length === 0 ||
    measurements.some((m) => m.needsVerification) ||
    (typeof extractionResult.ocrConfidence === 'number' && extractionResult.ocrConfidence < 75);

  return {
    title: path.basename(file.originalname, ext).replace(/[_-]+/g, ' ').trim() || 'Uploaded Medical Report',
    reportType: 'Laboratory Report',
    reportDate: metadata.reportDate || new Date().toISOString().split('T')[0],
    dateDetectedFromDocument: Boolean(metadata.reportDate),
    labName: metadata.labName || '',
    extractionMethod: extractionResult.method,
    rawText,
    sourceFile: {
      originalName: file.originalname,
      storedFilename: path.basename(file.path),
      mimeType: file.mimetype,
      size: file.size,
      uploadedAt: new Date().toISOString(),
    },
    extractionMetadata: {
      ocrConfidence: extractionResult.ocrConfidence ?? null,
      opencvApplied: Boolean(extractionResult.opencvApplied),
      opencvStats: extractionResult.opencvStats || null,
      pages: extractionResult.pages || 1,
      extractedMeasurementCount: measurements.length,
    },
    measurements,
    needsVerification: anyUncertain,
  };
}

function resolveCanonicalKey(label, existingKey) {
  if (existingKey && existingKey !== 'custom') {
    const known = BIOMARKER_CATALOG.find((b) => b.canonicalKey === existingKey);
    if (known) return known.canonicalKey;
  }

  const lower = String(label || '').trim().toLowerCase();
  if (!lower) return 'custom';

  for (const bio of BIOMARKER_CATALOG) {
    if (lower === bio.label.toLowerCase()) return bio.canonicalKey;
    for (const alias of bio.aliases) {
      const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, 'i');
      if (regex.test(lower)) return bio.canonicalKey;
    }
  }

  return lower.replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'custom';
}

module.exports = {
  processUploadedMedicalFile,
  extractStructuredMeasurements,
  computeStatus,
  resolveCanonicalKey,
  BIOMARKER_CATALOG,
};
