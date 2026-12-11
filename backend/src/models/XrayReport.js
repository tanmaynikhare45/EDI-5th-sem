const mongoose = require('mongoose');

const findingSchema = new mongoose.Schema(
  {
    finding: { type: String, required: true },
    score: { type: Number, required: true },
  },
  { _id: false }
);

const xrayReportSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    modelName: { type: String, required: true },
    device: { type: String, default: 'cpu' },
    scoreType: { type: String, required: true },
    findings: { type: [findingSchema], required: true },
    disclaimer: { type: String, required: true },
    sourceFile: {
      originalName: { type: String, default: '' },
      mimeType: { type: String, default: '' },
      size: { type: Number, default: 0 },
    },
  },
  { timestamps: true }
);

xrayReportSchema.index({ userId: 1, createdAt: -1 });

module.exports = mongoose.model('XrayReport', xrayReportSchema);
