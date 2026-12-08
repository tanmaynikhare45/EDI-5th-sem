// backend/src/controllers/medicalRecordController.js
const asyncHandler = require('express-async-handler');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const MedicalRecord = require('../models/MedicalRecord');
const { isMongoConnected } = require('../config/db');
const localMedicalRecordStore = require('../utils/localMedicalRecordStore');
const {
  processUploadedMedicalFile,
  computeStatus,
} = require('../services/medicalExtractionService');
const {
  compareTwoReports,
  buildTimelineData,
} = require('../services/medicalComparisonService');

const UPLOADS_DIR = path.resolve(__dirname, '../../uploads/medical-records');

function normalizeMeasurements(inputMeasurements, markAllVerified = false) {
  if (!Array.isArray(inputMeasurements)) return [];

  return inputMeasurements
    .filter((m) => m && m.label && m.value !== '' && m.value !== null && m.value !== undefined)
    .map((m) => {
      const numericValue = Number(m.value);
      if (Number.isNaN(numericValue)) return null;

      const refMin =
        m.referenceMin !== undefined && m.referenceMin !== null && m.referenceMin !== ''
          ? Number(m.referenceMin)
          : null;
      const refMax =
        m.referenceMax !== undefined && m.referenceMax !== null && m.referenceMax !== ''
          ? Number(m.referenceMax)
          : null;

      const safeMin = refMin !== null && !Number.isNaN(refMin) ? refMin : null;
      const safeMax = refMax !== null && !Number.isNaN(refMax) ? refMax : null;
      const verified = markAllVerified ? true : Boolean(m.verified);

      return {
        id: m.id || crypto.randomUUID(),
        canonicalKey: String(m.canonicalKey || m.label.toLowerCase().replace(/[^a-z0-9]+/g, '_')),
        label: String(m.label).trim(),
        rawLabel: String(m.rawLabel || ''),
        value: numericValue,
        unit: String(m.unit || '').trim(),
        referenceRange:
          String(m.referenceRange || '').trim() ||
          (safeMin !== null && safeMax !== null ? `${safeMin} - ${safeMax}` : ''),
        referenceMin: safeMin,
        referenceMax: safeMax,
        status: computeStatus(numericValue, safeMin, safeMax),
        confidence: m.confidence || 'manual',
        needsVerification: verified ? false : Boolean(m.needsVerification),
        verified,
        sourceLine: String(m.sourceLine || ''),
      };
    })
    .filter(Boolean);
}

/**
 * @desc    Upload a PDF/JPG/PNG medical document and extract text + candidate values (draft)
 * @route   POST /api/medical-records/extract
 * @access  Private
 */
const extractMedicalDocument = asyncHandler(async (req, res) => {
  if (!req.file) {
    res.status(400);
    throw new Error('Please upload a PDF, JPG, or PNG medical report.');
  }

  const draft = await processUploadedMedicalFile(req.file);

  res.status(200).json({
    success: true,
    draft,
  });
});

/**
 * @desc    Save verified/edited medical record to MongoDB (or local store fallback)
 * @route   POST /api/medical-records
 * @access  Private
 */
const createMedicalRecord = asyncHandler(async (req, res) => {
  const {
    title,
    reportType,
    reportDate,
    labName,
    extractionMethod,
    rawText,
    sourceFile,
    extractionMetadata,
    measurements,
    markVerified,
    notes,
  } = req.body;

  if (!reportDate) {
    res.status(400);
    throw new Error('Report date is required.');
  }

  const normalizedMeasurements = normalizeMeasurements(measurements, Boolean(markVerified));
  if (normalizedMeasurements.length === 0) {
    res.status(400);
    throw new Error('Please include at least one valid measurement before saving.');
  }

  const anyNeedsVerification = normalizedMeasurements.some((m) => m.needsVerification && !m.verified);

  const payload = {
    title: String(title || 'Laboratory Report').trim(),
    reportType: String(reportType || 'Laboratory Report').trim(),
    reportDate: String(reportDate).trim(),
    labName: String(labName || '').trim(),
    extractionMethod: String(extractionMethod || 'manual'),
    rawText: String(rawText || ''),
    sourceFile: sourceFile && typeof sourceFile === 'object' ? sourceFile : {},
    extractionMetadata:
      extractionMetadata && typeof extractionMetadata === 'object' ? extractionMetadata : {},
    measurements: normalizedMeasurements,
    needsVerification: anyNeedsVerification,
    verifiedAt: anyNeedsVerification ? null : new Date().toISOString(),
    notes: String(notes || '').trim(),
  };

  let created;
  if (isMongoConnected()) {
    created = await MedicalRecord.create({
      userId: req.user._id,
      ...payload,
    });
  } else {
    created = localMedicalRecordStore.createRecordForUser(req.user._id, payload);
  }

  res.status(201).json({
    success: true,
    record: created,
  });
});

/**
 * @desc    Get all medical records for authenticated user
 * @route   GET /api/medical-records
 * @access  Private
 */
const getMedicalRecords = asyncHandler(async (req, res) => {
  let records;
  if (isMongoConnected()) {
    records = await MedicalRecord.find({ userId: req.user._id }).sort({ reportDate: -1, createdAt: -1 });
  } else {
    records = localMedicalRecordStore.getRecordsByUser(req.user._id);
  }

  res.status(200).json({
    success: true,
    count: records.length,
    records,
  });
});

/**
 * @desc    Get single medical record for authenticated user
 * @route   GET /api/medical-records/:id
 * @access  Private
 */
const getMedicalRecordById = asyncHandler(async (req, res) => {
  let record;
  if (isMongoConnected()) {
    record = await MedicalRecord.findOne({ _id: req.params.id, userId: req.user._id });
  } else {
    record = localMedicalRecordStore.getRecordByIdForUser(req.params.id, req.user._id);
  }

  if (!record) {
    res.status(404);
    throw new Error('Medical record not found');
  }

  res.status(200).json({
    success: true,
    record,
  });
});

/**
 * @desc    Update/verify an existing medical record
 * @route   PUT /api/medical-records/:id
 * @access  Private
 */
const updateMedicalRecord = asyncHandler(async (req, res) => {
  const { title, reportType, reportDate, labName, measurements, markVerified, notes } = req.body;

  const existing = isMongoConnected()
    ? await MedicalRecord.findOne({ _id: req.params.id, userId: req.user._id })
    : localMedicalRecordStore.getRecordByIdForUser(req.params.id, req.user._id);

  if (!existing) {
    res.status(404);
    throw new Error('Medical record not found');
  }

  const nextMeasurements =
    measurements !== undefined
      ? normalizeMeasurements(measurements, Boolean(markVerified))
      : existing.measurements;

  const anyNeedsVerification = nextMeasurements.some((m) => m.needsVerification && !m.verified);

  const updates = {
    title: title !== undefined ? String(title).trim() : existing.title,
    reportType: reportType !== undefined ? String(reportType).trim() : existing.reportType,
    reportDate: reportDate !== undefined ? String(reportDate).trim() : existing.reportDate,
    labName: labName !== undefined ? String(labName).trim() : existing.labName,
    notes: notes !== undefined ? String(notes).trim() : existing.notes,
    measurements: nextMeasurements,
    needsVerification: anyNeedsVerification,
    verifiedAt: anyNeedsVerification ? null : existing.verifiedAt || new Date().toISOString(),
  };

  let updated;
  if (isMongoConnected()) {
    updated = await MedicalRecord.findOneAndUpdate(
      { _id: req.params.id, userId: req.user._id },
      { $set: updates },
      { new: true }
    );
  } else {
    updated = localMedicalRecordStore.updateRecordForUser(req.params.id, req.user._id, updates);
  }

  res.status(200).json({
    success: true,
    record: updated,
  });
});

/**
 * @desc    Delete a medical record owned by the authenticated user
 * @route   DELETE /api/medical-records/:id
 * @access  Private
 */
const deleteMedicalRecord = asyncHandler(async (req, res) => {
  let removed;
  if (isMongoConnected()) {
    removed = await MedicalRecord.findOneAndDelete({ _id: req.params.id, userId: req.user._id });
  } else {
    removed = localMedicalRecordStore.deleteRecordForUser(req.params.id, req.user._id);
  }

  if (!removed) {
    res.status(404);
    throw new Error('Medical record not found');
  }

  if (removed.sourceFile?.storedFilename) {
    const storedPath = path.join(UPLOADS_DIR, path.basename(removed.sourceFile.storedFilename));
    if (fs.existsSync(storedPath)) {
      fs.unlink(storedPath, () => {});
    }
  }

  res.status(200).json({
    success: true,
    message: 'Medical record deleted',
  });
});

/**
 * @desc    Get chronological health timeline and compatible biomarker series
 * @route   GET /api/medical-records/timeline
 * @access  Private
 */
const getMedicalTimeline = asyncHandler(async (req, res) => {
  const records = isMongoConnected()
    ? await MedicalRecord.find({ userId: req.user._id }).sort({ reportDate: 1, createdAt: 1 })
    : localMedicalRecordStore.getRecordsByUser(req.user._id);

  const data = buildTimelineData(records);
  res.status(200).json({
    success: true,
    ...data,
  });
});

/**
 * @desc    Compare two medical records belonging to the authenticated user
 * @route   GET /api/medical-records/compare?baseId=...&targetId=...
 * @access  Private
 */
const compareMedicalRecords = asyncHandler(async (req, res) => {
  const { baseId, targetId } = req.query;
  if (!baseId || !targetId) {
    res.status(400);
    throw new Error('Both baseId and targetId query parameters are required.');
  }
  if (baseId === targetId) {
    res.status(400);
    throw new Error('Please select two different reports to compare.');
  }

  let baseRecord;
  let targetRecord;

  if (isMongoConnected()) {
    [baseRecord, targetRecord] = await Promise.all([
      MedicalRecord.findOne({ _id: baseId, userId: req.user._id }),
      MedicalRecord.findOne({ _id: targetId, userId: req.user._id }),
    ]);
  } else {
    baseRecord = localMedicalRecordStore.getRecordByIdForUser(baseId, req.user._id);
    targetRecord = localMedicalRecordStore.getRecordByIdForUser(targetId, req.user._id);
  }

  if (!baseRecord || !targetRecord) {
    res.status(404);
    throw new Error('One or both selected medical records were not found.');
  }

  const comparison = compareTwoReports(baseRecord, targetRecord);
  res.status(200).json({
    success: true,
    comparison,
  });
});

module.exports = {
  extractMedicalDocument,
  createMedicalRecord,
  getMedicalRecords,
  getMedicalRecordById,
  updateMedicalRecord,
  deleteMedicalRecord,
  getMedicalTimeline,
  compareMedicalRecords,
};
