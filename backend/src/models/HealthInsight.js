const mongoose = require('mongoose');

const healthInsightSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    symptoms: { type: [String], required: true },
    ageGroup: { type: String, default: 'general adult' },
    conditionType: { type: String, default: 'acute/recurrent' },
    severity: { type: String, default: 'mild' },
    source: { type: String, default: 'ml_pipeline' },
    prediction: { type: mongoose.Schema.Types.Mixed, required: true },
  },
  { timestamps: true }
);

healthInsightSchema.index({ userId: 1, createdAt: -1 });

module.exports = mongoose.model('HealthInsight', healthInsightSchema);
