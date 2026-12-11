// backend/src/controllers/healthInsightsController.js
// Handles Health Insights requests using the trained ML model with intelligent Gemini AI fallback

const asyncHandler = require('express-async-handler');
const mongoose = require('mongoose');
const { runMLInference, getVocabulary, getModelMetadata } = require('../services/healthInsightsMLService');
const { generateGeminiHealthInsights } = require('../services/geminiHealthInsightsService');
const { getConditionDosAndDonts } = require('../services/conditionDosAndDonts');
const { getProductRecommendations } = require('../services/skinProductRecommendations');
const HealthInsight = require('../models/HealthInsight');
const { usesMongoStorage } = require('../config/db');

const persistInsightForUser = async (req, input, prediction) => {
  if (!usesMongoStorage() || !req.user?._id) return;
  await HealthInsight.create({
    userId: req.user._id,
    symptoms: input.symptoms,
    ageGroup: input.age_group,
    conditionType: input.condition_type,
    severity: input.severity,
    source: prediction.source || (input.force_ai ? 'gemini_ai' : 'ml_pipeline'),
    prediction,
  });
};

/**
 * @desc    Predict health condition, probabilities, and integrative insights via ML model or Gemini AI
 * @route   POST /api/health-insights/predict
 * @access  Public / Optional Auth
 */
const predictHealth = asyncHandler(async (req, res) => {
  const { symptoms, age_group, condition_type, severity, force_ai } = req.body;

  // Validation
  if (!symptoms || (Array.isArray(symptoms) && symptoms.length === 0) || (typeof symptoms === 'string' && !symptoms.trim())) {
    res.status(400);
    throw new Error('Please provide at least one symptom for health prediction.');
  }

  // Format payload
  const payload = {
    symptoms: Array.isArray(symptoms) ? symptoms : symptoms.split(',').map(s => s.trim()),
    age_group: age_group || 'general adult',
    condition_type: condition_type || 'acute/recurrent',
    severity: severity || 'mild',
    force_ai: force_ai === true,
  };

  const userContext = req.user ? { id: req.user._id || req.user.id, username: req.user.username } : null;

  // 1. If user explicitly requests Gemini AI insights
  if (force_ai === true) {
    console.log(`[HealthInsights] Force AI requested by user for symptoms: ${payload.symptoms.join(', ')}`);
    try {
      const aiResult = await generateGeminiHealthInsights(payload);
      const productRecs = getProductRecommendations(aiResult.predicted_condition, aiResult.category);
      const result = {
        success: true,
        timestamp: new Date().toISOString(),
        user: userContext,
        ...aiResult,
        product_recommendations: productRecs,
      };
      await persistInsightForUser(req, payload, result);
      return res.status(200).json(result);
    } catch (aiErr) {
      console.error(`[HealthInsights] Direct Gemini generation failed: ${aiErr.message}`);
      res.status(500);
      throw new Error(`AI health insight generation failed: ${aiErr.message}`);
    }
  }

  // 2. Try offline ML model inference first
  let mlResult = null;
  let mlFailed = false;

  try {
    mlResult = await runMLInference(payload);
  } catch (err) {
    console.warn(`[HealthInsights] Offline ML inference failed (${err.message}). Triggering Gemini AI fallback...`);
    mlFailed = true;
  }

  // 3. Check if ML model is NOT able to give output:
  // - ML process threw an error
  // - Predicted condition is "Insufficient Information"
  // - Zero contributing factors matched training vocabulary
  // - Confidence score is very low (< 30%)
  const isInsufficient = !mlResult ||
    mlFailed ||
    mlResult.predicted_condition === 'Insufficient Information' ||
    !mlResult.contributing_factors ||
    mlResult.contributing_factors.length === 0 ||
    Number(mlResult.confidence_score) < 30;

  if (isInsufficient) {
    console.log(
      `[HealthInsights] ML model unable to give confident prediction for input (condition: "${mlResult?.predicted_condition}", confidence: ${mlResult?.confidence_score}%). Triggering Gemini AI fallback...`
    );

    try {
      const aiResult = await generateGeminiHealthInsights(payload);
      const productRecs = getProductRecommendations(aiResult.predicted_condition, aiResult.category);
      const result = {
        success: true,
        timestamp: new Date().toISOString(),
        user: userContext,
        ...aiResult,
        product_recommendations: productRecs,
      };
      await persistInsightForUser(req, payload, result);
      return res.status(200).json(result);
    } catch (aiErr) {
      console.error(`[HealthInsights] Both ML and Gemini fallback failed: ${aiErr.message}`);
      // If even Gemini failed and we have an ML result, return the ML result with disclaimer
      if (mlResult) {
        const fallbackDos = getConditionDosAndDonts(mlResult.predicted_condition, mlResult.category, {
          ...mlResult.ayurvedic_insights,
          ...mlResult.modern_medical_insights,
          ...mlResult.safety_and_triage
        });
        const productRecs = getProductRecommendations(mlResult.predicted_condition, mlResult.category);
        const result = {
          success: true,
          timestamp: new Date().toISOString(),
          user: userContext,
          source: 'ml_pipeline',
          ...mlResult,
          what_to_do: mlResult.what_to_do || fallbackDos.what_to_do,
          what_not_to_do: mlResult.what_not_to_do || fallbackDos.what_not_to_do,
          product_recommendations: productRecs,
        };
        await persistInsightForUser(req, payload, result);
        return res.status(200).json(result);
      }
      res.status(500);
      throw new Error(`Clinical prediction failed: ${aiErr.message}`);
    }
  }

  // 4. ML model gave a confident prediction from the dataset
  const dosAndDonts = getConditionDosAndDonts(mlResult.predicted_condition, mlResult.category, {
    ...mlResult.ayurvedic_insights,
    ...mlResult.modern_medical_insights,
    ...mlResult.safety_and_triage
  });
  const productRecs = getProductRecommendations(mlResult.predicted_condition, mlResult.category);

  const result = {
    success: true,
    timestamp: new Date().toISOString(),
    user: userContext,
    source: 'ml_pipeline',
    ...mlResult,
    what_to_do: (mlResult.what_to_do && mlResult.what_to_do.length >= 4) ? mlResult.what_to_do : dosAndDonts.what_to_do,
    what_not_to_do: (mlResult.what_not_to_do && mlResult.what_not_to_do.length >= 4) ? mlResult.what_not_to_do : dosAndDonts.what_not_to_do,
    product_recommendations: productRecs,
  };
  await persistInsightForUser(req, payload, result);
  return res.status(200).json(result);
});

/**
 * @desc    Get symptom vocabulary & clinical choices for input form
 * @route   GET /api/health-insights/options
 * @access  Public
 */
const getHealthOptions = asyncHandler(async (req, res) => {
  const data = getVocabulary();
  res.status(200).json({
    success: true,
    ...data,
  });
});

/**
 * @desc    Get ML model metadata, architecture, and validation metrics
 * @route   GET /api/health-insights/model-info
 * @access  Public
 */
const getModelInfo = asyncHandler(async (req, res) => {
  const meta = getModelMetadata();
  res.status(200).json({
    success: true,
    ...meta,
  });
});

const getHealthInsightHistory = asyncHandler(async (req, res) => {
  if (!usesMongoStorage()) {
    return res.status(200).json({ success: true, insights: [] });
  }

  const insights = await HealthInsight.find({ userId: req.user._id })
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();

  return res.status(200).json({ success: true, insights });
});

const deleteHealthInsightHistoryItem = asyncHandler(async (req, res) => {
  if (!usesMongoStorage() || !mongoose.Types.ObjectId.isValid(req.params.id)) {
    res.status(404);
    throw new Error('Health insight history item not found.');
  }

  const deleted = await HealthInsight.findOneAndDelete({
    _id: req.params.id,
    userId: req.user._id,
  });
  if (!deleted) {
    res.status(404);
    throw new Error('Health insight history item not found.');
  }

  return res.status(200).json({ success: true, id: String(deleted._id) });
});

module.exports = {
  predictHealth,
  getHealthOptions,
  getModelInfo,
  getHealthInsightHistory,
  deleteHealthInsightHistoryItem,
};
