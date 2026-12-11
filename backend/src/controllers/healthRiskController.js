// backend/src/controllers/healthRiskController.js
// Controller for Health & Wellness Risk Assessment

const asyncHandler = require('express-async-handler');
const { performHealthRiskAssessment } = require('../services/healthRiskAssessmentService');
const User = require('../models/User');
const { usesMongoStorage } = require('../config/db');
const localUserStore = require('../utils/localUserStore');

// In-memory cache of latest assessment for quick fallback/guest retrieval
let latestGlobalAssessment = null;

/**
 * @desc    Submit wellness assessment and receive deterministic scores + AI insights
 * @route   POST /api/health-risk-assessment
 * @access  Public / Optional Auth
 */
const submitAssessment = asyncHandler(async (req, res) => {
  const {
    age,
    height,
    weight,
    healthGoal,
    sleepHours,
    exerciseFrequency,
    waterIntake,
    sedentaryHours,
    fruitVeggieFrequency,
    mealRegularity,
    stressLevel,
    energyLevel,
    healthConcerns,
    noConcerns,
  } = req.body;

  // Validation
  const parsedAge = Number(age);
  const parsedHeight = Number(height);
  const parsedWeight = Number(weight);

  if (!age || isNaN(parsedAge) || parsedAge < 13 || parsedAge > 120) {
    res.status(400);
    throw new Error('Please provide a valid age between 13 and 120 years.');
  }

  if (!height || isNaN(parsedHeight) || parsedHeight < 50 || parsedHeight > 280) {
    res.status(400);
    throw new Error('Please provide a valid height between 50 and 280 cm.');
  }

  if (!weight || isNaN(parsedWeight) || parsedWeight < 20 || parsedWeight > 350) {
    res.status(400);
    throw new Error('Please provide a valid weight between 20 and 350 kg.');
  }

  // Sanitize user context (e.g., if user has completed dosha quiz)
  const userContext = {
    userId: req.user?._id || req.user?.id || null,
    username: req.user?.username || null,
    dosha: req.user?.bodyType || req.body.userDosha || null,
  };

  const assessmentResult = await performHealthRiskAssessment(
    {
      age: parsedAge,
      height: parsedHeight,
      weight: parsedWeight,
      healthGoal: String(healthGoal || 'General Vitality & Balance').trim(),
      sleepHours: String(sleepHours || '7-9').trim(),
      exerciseFrequency: String(exerciseFrequency || '3-4').trim(),
      waterIntake: String(waterIntake || '2-3').trim(),
      sedentaryHours: String(sedentaryHours || '3-5').trim(),
      fruitVeggieFrequency: String(fruitVeggieFrequency || 'most-days').trim(),
      mealRegularity: String(mealRegularity || 'mostly-regular').trim(),
      stressLevel: String(stressLevel || 'moderate').trim(),
      energyLevel: String(energyLevel || 'good').trim(),
      healthConcerns: String(healthConcerns || '').trim(),
      noConcerns: Boolean(noConcerns),
    },
    userContext
  );

  latestGlobalAssessment = assessmentResult;

  // Persist assessment to user record if authenticated
  if (req.user && req.user._id) {
    if (usesMongoStorage()) {
      await User.findByIdAndUpdate(req.user._id, {
        latestHealthRiskAssessment: assessmentResult,
      });
    } else {
      localUserStore.saveUserAssessment(req.user._id, assessmentResult);
    }
  }

  return res.status(200).json({
    success: true,
    data: assessmentResult,
  });
});

/**
 * @desc    Get user's latest assessment result
 * @route   GET /api/health-risk-assessment/latest
 * @access  Public / Optional Auth
 */
const getLatestAssessment = asyncHandler(async (req, res) => {
  let latest = null;

  if (req.user && req.user._id) {
    if (usesMongoStorage()) {
      const user = await User.findById(req.user._id).select('latestHealthRiskAssessment');
      latest = user?.latestHealthRiskAssessment || null;
    } else {
      latest = localUserStore.getUserAssessment(req.user._id);
    }
  }

  if (!latest && !req.user) {
    latest = latestGlobalAssessment;
  }

  if (!latest) {
    return res.status(200).json({
      success: true,
      data: null,
      message: 'No previous assessment found.',
    });
  }

  return res.status(200).json({
    success: true,
    data: latest,
  });
});

module.exports = {
  submitAssessment,
  getLatestAssessment,
};
