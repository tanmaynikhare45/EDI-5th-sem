// backend/src/routes/healthInsightsRoutes.js
// Routes for Machine Learning-powered Health Insights

const express = require('express');
const { protect } = require('../middleware/authMiddleware');
const {
  predictHealth,
  getHealthOptions,
  getModelInfo,
  getHealthInsightHistory,
  deleteHealthInsightHistoryItem,
} = require('../controllers/healthInsightsController');
const { optionalProtect } = require('../middleware/authMiddleware');

const router = express.Router();

router.post('/predict', optionalProtect, predictHealth);
router.get('/history', protect, getHealthInsightHistory);
router.delete('/history/:id', protect, deleteHealthInsightHistoryItem);
router.get('/options', getHealthOptions);
router.get('/model-info', getModelInfo);

module.exports = router;
