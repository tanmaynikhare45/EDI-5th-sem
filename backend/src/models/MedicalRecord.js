// backend/src/models/MedicalRecord.js
const mongoose = require('mongoose');

const measurementSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    canonicalKey: { type: String, default: 'custom' },
    label: { type: String, required: true, trim: true },
    rawLabel: { type: String, default: '' },
    value: { type: Number, required: true },
    unit: { type: String, default: '', trim: true },
    referenceRange: { type: String, default: '' },
    referenceMin: { type: Number, default: null },
    referenceMax: { type: Number, default: null },
    status: {
      type: String,
      enum: ['normal', 'low', 'high', 'unknown'],
      default: 'unknown',
    },
    confidence: {
      type: String,
      enum: ['high', 'medium', 'low', 'manual'],
      default: 'medium',
    },
    needsVerification: { type: Boolean, default: true },
    verified: { type: Boolean, default: false },
    sourceLine: { type: String, default: '' },
  },
  { _id: false }
);

const medicalRecordSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      default: 'Lab Report',
    },
    reportType: {
      type: String,
      default: 'Laboratory Report',
      trim: true,
    },
    reportDate: {
      type: String,
      required: true,
    },
    labName: {
      type: String,
      default: '',
      trim: true,
    },
    extractionMethod: {
      type: String,
      default: 'manual',
    },
    rawText: {
      type: String,
      default: '',
    },
    sourceFile: {
      originalName: { type: String, default: '' },
      storedFilename: { type: String, default: '' },
      mimeType: { type: String, default: '' },
      size: { type: Number, default: 0 },
      uploadedAt: { type: String, default: '' },
    },
    extractionMetadata: {
      type: Object,
      default: {},
    },
    measurements: {
      type: [measurementSchema],
      default: [],
    },
    needsVerification: {
      type: Boolean,
      default: true,
    },
    verifiedAt: {
      type: String,
      default: null,
    },
    notes: {
      type: String,
      default: '',
    },
  },
  {
    timestamps: true,
  }
);

medicalRecordSchema.index({ userId: 1, reportDate: -1 });

const MedicalRecord = mongoose.model('MedicalRecord', medicalRecordSchema);

module.exports = MedicalRecord;
