// backend/src/controllers/wellnessController.js
const asyncHandler = require('express-async-handler');
const { GoogleGenAI } = require('@google/genai');
const User = require('../models/User');
const WellnessLog = require('../models/WellnessLog');
const { usesMongoStorage } = require('../config/db');
const localUserStore = require('../utils/localUserStore');
const localWellnessStore = require('../utils/localWellnessStore');
const { analyzeMealDeterministically } = require('../services/nutritionKnowledgeBase');

const CANDIDATE_MODELS = [
  process.env.GEMINI_MODEL,
  'gemini-2.5-flash',
  'gemini-3.6-flash',
  'gemini-2.0-flash',
  'gemini-1.5-flash',
].filter(Boolean);

const getGeminiClient = () => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  return new GoogleGenAI({ apiKey });
};

// Helper to fetch freshest user document
const getFullUser = async (userId) => {
  if (usesMongoStorage()) {
    return await User.findById(userId).select('-password');
  }
  return localUserStore.findUserById(userId);
};

/**
 * @desc    Analyze food via text input or image upload
 * @route   POST /api/wellness/food-analyze
 * @access  Private
 */
const analyzeFood = asyncHandler(async (req, res) => {
  const { text, image, mimeType } = req.body;
  const user = await getFullUser(req.user._id);

  if (!text && !image) {
    res.status(400);
    throw new Error('Please provide meal description text or an image.');
  }

  const userProfile = {
    age: user?.age || null,
    bodyType: user?.bodyType || 'Tridoshic',
    diet: user?.diet || 'Vegetarian',
    activityLevel: user?.activityLevel || 'Moderate',
    healthGoals: user?.healthGoals || 'General Vitality & Balance',
  };

  let analysisResult = null;
  const client = getGeminiClient();

  if (client) {
    const promptInstructions = `You are the AI Nutrition & Food Analysis Specialist for the AyuCare health and wellness platform.
Analyze the user's meal input (text and/or image) and return structured nutritional estimates and Ayurvedic wellness guidance.

User Context:
- Ayurvedic Body Type (Dosha): ${userProfile.bodyType}
- Dietary Preference: ${userProfile.diet}
- Primary Health Goal: ${userProfile.healthGoals}

STRICT SAFETY & MEDICAL RULES:
1. All nutritional values (calories, protein, carbohydrates, fat, fiber) MUST be presented as ESTIMATES, not exact clinical measurements.
2. DO NOT make unsupported medical claims. DO NOT diagnose diseases or food allergies.
3. Keep tone constructive, educational, and grounded in Ayurvedic nutrition (Ahara) and modern nutritional science.

RESPONSE FORMAT:
You MUST return ONLY valid JSON matching this schema:
{
  "foods": ["Detected or entered food item 1", "Food item 2"],
  "calories": 450,
  "protein": 18,
  "carbs": 60,
  "fat": 14,
  "fiber": 6,
  "observations": ["Nutritional observation 1", "Observation 2"],
  "mealBalance": "Brief 1-3 word assessment e.g. Well-Balanced / Carbohydrate Heavy / Light",
  "suggestions": ["Actionable nutritional suggestion 1", "Actionable suggestion 2"],
  "personalizedRecommendations": ["Guidance tailored to user's ${userProfile.bodyType} dosha and goals"],
  "disclaimer": "Nutritional figures are ESTIMATES based on standard ingredient composition models. This is educational wellness guidance, not clinical medical advice or diagnosis."
}`;

    for (const modelName of [...new Set(CANDIDATE_MODELS)]) {
      try {
        console.log(`[WellnessController] Analyzing food via ${modelName}...`);
        const contents = [];

        if (image && typeof image === 'string') {
          // Clean base64 data url prefix if present
          const base64Data = image.includes(',') ? image.split(',')[1] : image;
          const detectedMime = mimeType || (image.startsWith('data:image/png') ? 'image/png' : 'image/jpeg');
          contents.push({
            inlineData: {
              mimeType: detectedMime,
              data: base64Data,
            },
          });
        }

        const userPrompt = text
          ? `Meal description provided by user: "${text}". Please identify foods, estimate nutritional content, and provide wellness analysis.`
          : 'Please inspect the uploaded food image, identify the dishes/ingredients, estimate nutrition, and provide wellness analysis.';

        contents.push({ text: userPrompt });

        const response = await client.models.generateContent({
          model: modelName,
          contents: [{ role: 'user', parts: contents }],
          config: {
            systemInstruction: promptInstructions,
            responseMimeType: 'application/json',
          },
        });

        const rawText = response.text ? response.text.trim() : '';
        if (rawText) {
          const parsed = JSON.parse(rawText);
          if (parsed && Array.isArray(parsed.foods) && typeof parsed.calories === 'number') {
            analysisResult = {
              foods: parsed.foods.map(String),
              calories: Math.round(parsed.calories),
              protein: Math.round(Number(parsed.protein) || 0),
              carbs: Math.round(Number(parsed.carbs) || 0),
              fat: Math.round(Number(parsed.fat) || 0),
              fiber: Math.round(Number(parsed.fiber) || 0),
              observations: Array.isArray(parsed.observations) ? parsed.observations.map(String) : [],
              mealBalance: String(parsed.mealBalance || 'Moderately Balanced'),
              suggestions: Array.isArray(parsed.suggestions) ? parsed.suggestions.map(String) : [],
              personalizedRecommendations: Array.isArray(parsed.personalizedRecommendations) ? parsed.personalizedRecommendations.map(String) : [],
              disclaimer: 'Nutritional figures are ESTIMATES. This is educational wellness analysis, not clinical medical advice or diagnosis.',
            };
            break;
          }
        }
      } catch (err) {
        console.warn(`[WellnessController] Gemini food analysis failed on ${modelName}:`, err.message);
      }
    }
  }

  // Deterministic fallback if AI is offline or failed
  if (!analysisResult) {
    console.log('[WellnessController] Using deterministic nutritional knowledge base fallback.');
    analysisResult = analyzeMealDeterministically(text || 'Wholesome Healthy Meal', userProfile);
  }

  // Save analysis to meal history
  const savedEntry = {
    foods: analysisResult.foods,
    foodSummary: analysisResult.foods.join(', '),
    calories: analysisResult.calories,
    protein: analysisResult.protein,
    carbs: analysisResult.carbs,
    fat: analysisResult.fat,
    fiber: analysisResult.fiber,
    mealBalance: analysisResult.mealBalance,
  };

  if (usesMongoStorage()) {
    const today = new Date().toISOString().split('T')[0];
    await WellnessLog.findOneAndUpdate(
      { userId: req.user._id, date: today },
      {
        $push: {
          meals: {
            foodName: savedEntry.foodSummary,
            calories: savedEntry.calories,
            protein: savedEntry.protein,
            carbs: savedEntry.carbs,
            fat: savedEntry.fat,
            fiber: savedEntry.fiber,
          },
        },
      },
      { upsert: true, new: true }
    );
  } else {
    localWellnessStore.saveAnalyzedMeal(req.user._id, savedEntry);
  }

  res.status(200).json({
    success: true,
    data: analysisResult,
  });
});

/**
 * Deterministic Fallback Generator for Personalized Wellness Plan
 */
function generateDeterministicWellnessPlan(profile = {}, assessment = null) {
  const dosha = (profile.bodyType || 'Tridoshic').toLowerCase();
  const diet = (profile.diet || 'Vegetarian').toLowerCase();
  const goal = profile.healthGoals || 'Vitality & Balance';

  // Tailor routines based on Dosha
  let morningDrink = 'Warm water with lemon and a pinch of ginger to stimulate Agni';
  let morningYoga = '15 minutes of Sun Salutations (Surya Namaskar) followed by Nadi Shodhana pranayama';
  let breakfast = 'Warm spiced oatmeal with soaked almonds and stewed apple';
  let lunch = 'Fresh whole wheat chapatis, steamed basmati rice, moong dal tadka, and seasonal zucchini sabzi';
  let eveningSnack = 'Warm herbal ginger-tulsi tea with a handful of roasted lotus seeds (Makhana)';
  let eveningActivity = '20-minute restorative walk in fresh air or gentle stretching';
  let dinner = 'Light nourishing vegetable khichdi or warm pumpkin soup with cumin';
  let sleepRoutine = 'Digital curfew at 21:30, apply warm sesame or brahmi oil to soles of feet, sleep by 22:30';

  if (dosha.includes('vata')) {
    morningDrink = 'Warm water with a spoonful of raw honey and crushed fennel';
    morningYoga = 'Gentle grounding yoga (Tadasana, Vrikshasana) with slow, rhythmic breathing';
    breakfast = 'Warm ragi porridge or whole grain toast with warm almond butter and cardamom';
    dinner = 'Warm sweet potato and lentil stew with a teaspoon of pure ghee';
  } else if (dosha.includes('pitta')) {
    morningDrink = 'Cool-room temperature water infused with mint and coriander seeds';
    morningYoga = 'Cooling Chandra Namaskar (Moon Salutation) and Sheetali cooling pranayama';
    breakfast = 'Soaked rolled oats with chia seeds, sweet blueberries, and pumpkin seeds';
    lunch = 'Steamed basmati rice, cooling cucumber raita, green moong dal, and steamed asparagus';
    dinner = 'Mung bean crepe (Cheela) with fresh mint chutney and steamed greens';
  } else if (dosha.includes('kapha')) {
    morningDrink = 'Warm water with half-teaspoon triphala or fresh ginger and raw honey';
    morningYoga = 'Invigorating brisk Surya Namaskar (8-10 rounds) and Kapalabhati pranayama';
    breakfast = 'Spiced vegetable poha with mustard seeds and curry leaves or light fruit salad';
    lunch = 'Millet roti with spiced black chana dal and bitter greens';
    dinner = 'Spiced clear vegetable broth with roasted cumin and steamed broccoli';
  }

  // Adjust for non-vegetarian
  if (diet.includes('non-veg')) {
    lunch += ' (or grilled herb chicken/fish)';
  }

  return {
    dailyPlan: {
      morning: {
        timeRange: '06:00 - 08:30',
        hydration: morningDrink,
        activity: morningYoga,
        breakfastSuggestion: breakfast,
      },
      afternoon: {
        timeRange: '12:00 - 14:00',
        lunchSuggestion: lunch,
        hydration: 'Room-temperature water sipped between bites, avoid ice-cold drinks',
        activity: '100 steps mindful stroll (Shatapawali) post-meal to facilitate digestion',
      },
      evening: {
        timeRange: '17:00 - 18:30',
        snackSuggestion: eveningSnack,
        activity: eveningActivity,
      },
      night: {
        timeRange: '19:30 - 22:30',
        dinnerSuggestion: dinner,
        relaxation: 'Mindful journaling or reading; disconnect from smartphone screens 45 mins prior to sleep',
        sleepRoutine: sleepRoutine,
      },
    },
    weeklyGoals: {
      nutritionGoal: 'Prioritize freshly cooked, warm meals; minimize reheated or processed foods.',
      activityGoal: 'Complete at least 150 minutes of moderate movement or mindful yoga across the week.',
      hydrationGoal: 'Maintain consistent 2.0 to 2.5 Liters of pure water spaced evenly throughout daylight hours.',
      sleepGoal: 'Establish a regular 7–8 hour restorative sleep schedule honoring circadian rhythms.',
      wellnessGoal: `Cultivate daily harmony aligned with your primary goal: "${goal}".`,
    },
    ayurvedicGuidance: `Based on your ${profile.bodyType || 'individual'} constitution, aligning with nature's daily rhythms (Dinacharya) supports optimal vitality (Ojas) and balanced digestion (Agni).`,
    generatedAt: new Date().toISOString(),
  };
}

/**
 * @desc    Generate or update personalized wellness plan
 * @route   POST /api/wellness/plan
 * @access  Private
 */
const generateWellnessPlan = asyncHandler(async (req, res) => {
  const user = await getFullUser(req.user._id);

  const profile = {
    age: user?.age || null,
    gender: user?.gender || '',
    height: user?.height || null,
    weight: user?.weight || null,
    activityLevel: user?.activityLevel || 'Moderately Active',
    diet: user?.diet || 'Vegetarian',
    bodyType: user?.bodyType || 'Vata-Pitta',
    healthGoals: user?.healthGoals || 'General Vitality & Balance',
  };

  const assessment = user?.latestHealthRiskAssessment || null;
  let plan = null;
  const client = getGeminiClient();

  if (client) {
    const systemInstruction = `You are the Lead Ayurvedic Wellness Architect for AyuCare.
Generate a deeply personalized, dynamic DAILY WELLNESS PLAN and WEEKLY GOALS.

User Profile:
- Age: ${profile.age || 'Adult'}
- Gender: ${profile.gender || 'Not specified'}
- Height: ${profile.height ? profile.height + ' cm' : 'Not specified'}
- Weight: ${profile.weight ? profile.weight + ' kg' : 'Not specified'}
- Ayurvedic Constitution (Dosha): ${profile.bodyType || 'Tridoshic'}
- Dietary Preference: ${profile.diet}
- Activity Level: ${profile.activityLevel}
- Primary Health Goals: ${profile.healthGoals}
${assessment ? `- Lifestyle Assessment Score: ${assessment.overallScore}/100 (${assessment.overallConcern})` : ''}

CRITICAL RULES:
1. Ground suggestions in Ayurvedic Dinacharya (daily biological rhythm) suited to the user's Dosha and goals.
2. Provide specific, delicious, practical food suggestions respecting their dietary preference.
3. No extreme medical or therapeutic cures; use general wellness language.

RESPONSE FORMAT:
Return ONLY valid JSON:
{
  "dailyPlan": {
    "morning": {
      "timeRange": "06:00 - 08:30",
      "hydration": "Specific morning drink with rationale",
      "activity": "Specific morning movement/yoga/breathing",
      "breakfastSuggestion": "Wholesome meal suggestion"
    },
    "afternoon": {
      "timeRange": "12:00 - 14:00",
      "lunchSuggestion": "Primary midday meal suggestion",
      "hydration": "Midday hydration tip",
      "activity": "Post-meal recommendation"
    },
    "evening": {
      "timeRange": "17:00 - 18:30",
      "snackSuggestion": "Light snack/tea suggestion",
      "activity": "Evening exercise or wind-down"
    },
    "night": {
      "timeRange": "19:30 - 22:30",
      "dinnerSuggestion": "Light dinner suggestion",
      "relaxation": "Evening relaxation ritual",
      "sleepRoutine": "Pre-sleep restorative routine"
    }
  },
  "weeklyGoals": {
    "nutritionGoal": "Specific target for the week",
    "activityGoal": "Specific movement target for the week",
    "hydrationGoal": "Hydration target",
    "sleepGoal": "Sleep consistency target",
    "wellnessGoal": "Mindfulness or lifestyle goal"
  },
  "ayurvedicGuidance": "A warm 2-sentence synthesis of how this plan balances the user's constitution."
}`;

    for (const modelName of [...new Set(CANDIDATE_MODELS)]) {
      try {
        console.log(`[WellnessController] Generating plan with ${modelName}...`);
        const response = await client.models.generateContent({
          model: modelName,
          contents: [{ role: 'user', parts: [{ text: 'Generate my complete personalized Ayurvedic wellness plan based on my profile.' }] }],
          config: {
            systemInstruction,
            responseMimeType: 'application/json',
          },
        });

        const rawText = response.text ? response.text.trim() : '';
        if (rawText) {
          const parsed = JSON.parse(rawText);
          if (parsed && parsed.dailyPlan && parsed.weeklyGoals) {
            plan = {
              ...parsed,
              generatedAt: new Date().toISOString(),
            };
            break;
          }
        }
      } catch (err) {
        console.warn(`[WellnessController] Plan generation failed on ${modelName}:`, err.message);
      }
    }
  }

  if (!plan) {
    console.log('[WellnessController] Using deterministic personalized plan generator.');
    plan = generateDeterministicWellnessPlan(profile, assessment);
  }

  // Persist plan to user record
  if (usesMongoStorage()) {
    await User.findByIdAndUpdate(req.user._id, { wellnessPlan: plan });
  } else {
    localWellnessStore.savePlan(req.user._id, plan);
    localUserStore.updateUserProfile(req.user._id, { wellnessPlan: plan });
  }

  res.status(200).json({
    success: true,
    data: plan,
  });
});

/**
 * @desc    Get user's current wellness plan
 * @route   GET /api/wellness/plan
 * @access  Private
 */
const getWellnessPlan = asyncHandler(async (req, res) => {
  let plan = null;

  if (usesMongoStorage()) {
    const user = await User.findById(req.user._id).select('wellnessPlan');
    plan = user?.wellnessPlan || null;
  } else {
    plan = localWellnessStore.getPlan(req.user._id);
    if (!plan) {
      const user = localUserStore.findUserById(req.user._id);
      plan = user?.wellnessPlan || null;
    }
  }

  res.status(200).json({
    success: true,
    data: plan,
  });
});

/**
 * @desc    Log today's wellness tracking entry
 * @route   POST /api/wellness/tracking
 * @access  Private
 */
const logTrackingEntry = asyncHandler(async (req, res) => {
  const {
    date,
    weight,
    waterIntake,
    sleepHours,
    activityMinutes,
    exerciseCompleted,
    wellnessGoal,
    wellnessScore,
    notes,
  } = req.body;

  const targetDate = date || new Date().toISOString().split('T')[0];

  let log = null;

  if (usesMongoStorage()) {
    const updatePayload = {
      updatedAt: new Date(),
    };
    if (weight !== undefined) updatePayload.weight = weight === '' ? null : Number(weight);
    if (waterIntake !== undefined) updatePayload.waterIntake = Number(waterIntake);
    if (sleepHours !== undefined) updatePayload.sleepHours = Number(sleepHours);
    if (activityMinutes !== undefined) updatePayload.activityMinutes = Number(activityMinutes);
    if (exerciseCompleted !== undefined) updatePayload.exerciseCompleted = Boolean(exerciseCompleted);
    if (wellnessGoal !== undefined) updatePayload.wellnessGoal = String(wellnessGoal);
    if (wellnessScore !== undefined) updatePayload.wellnessScore = Number(wellnessScore);
    if (notes !== undefined) updatePayload.notes = String(notes);

    log = await WellnessLog.findOneAndUpdate(
      { userId: req.user._id, date: targetDate },
      { $set: updatePayload },
      { upsert: true, new: true }
    );

    // Also update weight in user profile if provided
    if (weight) {
      await User.findByIdAndUpdate(req.user._id, { weight: Number(weight) });
    }
  } else {
    log = localWellnessStore.upsertLog(req.user._id, {
      date: targetDate,
      weight,
      waterIntake,
      sleepHours,
      activityMinutes,
      exerciseCompleted,
      wellnessGoal,
      wellnessScore,
      notes,
    });
    if (weight) {
      localUserStore.updateUserProfile(req.user._id, { weight: Number(weight) });
    }
  }

  res.status(200).json({
    success: true,
    data: log,
  });
});

/**
 * @desc    Get tracking logs for authenticated user
 * @route   GET /api/wellness/tracking
 * @access  Private
 */
const getTrackingLogs = asyncHandler(async (req, res) => {
  const limit = parseInt(req.query.limit, 10) || 30;
  let logs = [];

  if (usesMongoStorage()) {
    logs = await WellnessLog.find({ userId: req.user._id })
      .sort({ date: 1 })
      .limit(limit);
  } else {
    logs = localWellnessStore.getLogsByUser(req.user._id)
      .reverse() // chronologically ascending for charts
      .slice(-limit);
  }

  res.status(200).json({
    success: true,
    data: logs,
  });
});

/**
 * @desc    Get aggregated stats, BMI, streaks, and recent activities
 * @route   GET /api/wellness/stats
 * @access  Private
 */
const getWellnessStats = asyncHandler(async (req, res) => {
  const user = await getFullUser(req.user._id);

  let logs = [];
  if (usesMongoStorage()) {
    logs = await WellnessLog.find({ userId: req.user._id }).sort({ date: -1 }).limit(14);
  } else {
    logs = localWellnessStore.getLogsByUser(req.user._id).slice(0, 14);
  }

  // Calculate BMI if height and weight available
  let bmi = null;
  let bmiCategory = 'Not calculated';
  const heightCm = Number(user?.height);
  const weightKg = Number(user?.weight || (logs[0]?.weight));

  if (heightCm > 50 && weightKg > 20) {
    const heightM = heightCm / 100;
    bmi = Math.round((weightKg / (heightM * heightM)) * 10) / 10;
    if (bmi < 18.5) bmiCategory = 'Underweight';
    else if (bmi < 25) bmiCategory = 'Normal balance';
    else if (bmi < 30) bmiCategory = 'Overweight';
    else bmiCategory = 'Elevated';
  }

  // Aggregates over tracked logs
  const validWater = logs.filter((l) => l.waterIntake > 0);
  const avgWater = validWater.length
    ? Math.round((validWater.reduce((sum, l) => sum + l.waterIntake, 0) / validWater.length) * 10) / 10
    : null;

  const validSleep = logs.filter((l) => l.sleepHours > 0);
  const avgSleep = validSleep.length
    ? Math.round((validSleep.reduce((sum, l) => sum + l.sleepHours, 0) / validSleep.length) * 10) / 10
    : null;

  const totalActivity = logs.reduce((sum, l) => sum + (l.activityMinutes || 0), 0);

  // Recent activity feed compiled from real user data
  const activities = [];

  if (user?.latestHealthRiskAssessment?.calculatedAt) {
    activities.push({
      type: 'assessment',
      title: 'Health & Wellness Assessment Completed',
      subtitle: `Overall Lifestyle Score: ${user.latestHealthRiskAssessment.overallScore}/100`,
      date: user.latestHealthRiskAssessment.calculatedAt,
    });
  }

  if (user?.wellnessPlan?.generatedAt) {
    activities.push({
      type: 'plan',
      title: 'Personalized Wellness Plan Generated',
      subtitle: `Customized for ${user.bodyType || 'your'} constitution and goals`,
      date: user.wellnessPlan.generatedAt,
    });
  }

  logs.forEach((log) => {
    if (log.waterIntake > 0 || log.sleepHours > 0 || log.activityMinutes > 0) {
      activities.push({
        type: 'log',
        title: `Wellness Log Recorded (${log.date})`,
        subtitle: `💧 ${log.waterIntake || 0}L | 💤 ${log.sleepHours || 0}h | 🏃 ${log.activityMinutes || 0}m`,
        date: log.updatedAt || log.date,
      });
    }
    if (Array.isArray(log.meals) && log.meals.length > 0) {
      log.meals.forEach((m) => {
        activities.push({
          type: 'meal',
          title: `Meal Analyzed: ${m.foodName.substring(0, 40)}`,
          subtitle: `~${m.calories || 0} kcal | P: ${m.protein || 0}g | C: ${m.carbs || 0}g`,
          date: m.analyzedAt || log.date,
        });
      });
    }
  });

  activities.sort((a, b) => new Date(b.date) - new Date(a.date));

  // Generate rule-based wellness summary based only on actual stored data
  let wellnessSummary = 'Start logging your daily water, sleep, and activity to receive personalized trends.';
  if (logs.length > 0) {
    const summaryPoints = [];
    if (avgWater !== null) {
      if (avgWater >= 2.0) summaryPoints.push(`Hydration is well-maintained at an average of ${avgWater}L/day.`);
      else summaryPoints.push(`Hydration tracking shows ~${avgWater}L/day (aim for 2.0–2.5L).`);
    }
    if (avgSleep !== null) {
      if (avgSleep >= 7.0 && avgSleep <= 9.0) summaryPoints.push(`Sleep consistency is restorative (~${avgSleep} hours/night).`);
      else summaryPoints.push(`Sleep duration averages ${avgSleep} hours (7–8 hours recommended).`);
    }
    if (totalActivity > 60) {
      summaryPoints.push(`Physical movement is active with ${totalActivity} total tracked minutes.`);
    }
    if (summaryPoints.length > 0) {
      wellnessSummary = summaryPoints.join(' ');
    }
  }

  res.status(200).json({
    success: true,
    data: {
      weight: weightKg || null,
      bmi,
      bmiCategory,
      avgWater,
      avgSleep,
      totalActivity,
      logsCount: logs.length,
      wellnessSummary,
      recentActivities: activities.slice(0, 8),
    },
  });
});

/**
 * @desc    Get consolidated data for the AI Health & Wellness Report
 * @route   GET /api/wellness/report-data
 * @access  Private
 */
const getHealthReportData = asyncHandler(async (req, res) => {
  const user = await getFullUser(req.user._id);

  let logs = [];
  if (usesMongoStorage()) {
    logs = await WellnessLog.find({ userId: req.user._id }).sort({ date: -1 }).limit(14);
  } else {
    logs = localWellnessStore.getLogsByUser(req.user._id).slice(0, 14);
  }

  const assessment = user?.latestHealthRiskAssessment || null;
  const plan = user?.wellnessPlan || null;

  // Extract recent meals from logs
  const recentMeals = [];
  logs.forEach((log) => {
    if (Array.isArray(log.meals)) {
      log.meals.forEach((m) => {
        recentMeals.push({
          date: log.date,
          foodName: m.foodName,
          calories: m.calories,
          protein: m.protein,
          carbs: m.carbs,
          fat: m.fat,
          fiber: m.fiber,
        });
      });
    }
  });

  res.status(200).json({
    success: true,
    data: {
      user: {
        username: user?.username || 'User',
        email: user?.email || '',
        age: user?.age || null,
        gender: user?.gender || '',
        height: user?.height || null,
        weight: user?.weight || (logs[0]?.weight || null),
        diet: user?.diet || '',
        activityLevel: user?.activityLevel || '',
        healthGoals: user?.healthGoals || '',
        bodyType: user?.bodyType || '',
      },
      assessment: assessment,
      wellnessPlan: plan,
      recentMeals: recentMeals.slice(0, 6),
      logsCount: logs.length,
      trackedStats: {
        recentDays: logs.length,
        avgSleep: logs.filter((l) => l.sleepHours > 0).length
          ? Math.round((logs.reduce((s, l) => s + (l.sleepHours || 0), 0) / logs.filter((l) => l.sleepHours > 0).length) * 10) / 10
          : null,
        avgWater: logs.filter((l) => l.waterIntake > 0).length
          ? Math.round((logs.reduce((s, l) => s + (l.waterIntake || 0), 0) / logs.filter((l) => l.waterIntake > 0).length) * 10) / 10
          : null,
        totalActivityMinutes: logs.reduce((s, l) => s + (l.activityMinutes || 0), 0),
      },
      generatedDate: new Date().toISOString(),
    },
  });
});

module.exports = {
  analyzeFood,
  generateWellnessPlan,
  getWellnessPlan,
  logTrackingEntry,
  getTrackingLogs,
  getWellnessStats,
  getHealthReportData,
};
