// backend/src/controllers/geminiController.js
// Google Gemini AI chatbot
const { GoogleGenAI } = require('@google/genai');
const asyncHandler = require('express-async-handler');

// Candidate models in order of priority (using current correct model names)
const DEFAULT_MODELS = [
  'gemini-3.8-flash',
  'gemini-2.0-flash',
  process.env.GEMINI_MODEL,
  'gemini-1.5-flash',
  'gemini-1.5-pro',
].filter(Boolean);

const AYUBOT_SYSTEM_INSTRUCTION =
  process.env.CHATBOT_SYSTEM_PROMPT ||
  `You are AyuBot, an expert, compassionate Ayurvedic health and wellness assistant for the AyuCare platform.
Your expertise includes:
|- Ayurvedic medicine (Ayurveda), Doshas (Vata, Pitta, Kapha), Prakriti, and Vikriti.
|- Home remedies, herbs (like Tulsi, Ashwagandha, Turmeric, Ginger, Triphala, Giloy, etc.), decoctions (Kashaya/Kadha), and dietary advice (Ahara).
|- Lifestyle practices (Dinacharya, Ritucharya), Yoga, and Pranayama.
|- The AyuCare platform features: Dosha Quiz, Ayurvedic Insights, Knowledge Hub, Fitness & Wellness, AI Health Compass, Indian Health Recipes
Guidelines:
1. Provide practical, clear, structured Ayurvedic guidance and home remedies tailored to the user's symptoms or questions.
2. Clearly mention when symptoms (like very high fever, severe breathlessness, or persistent illness) require immediate consultation with a qualified medical professional or Ayurvedic doctor.
3. Keep your tone warm, respectful (begin with "Namaste" when appropriate), informative, and concise.
4. Respond in the same language the user uses (English, Hindi, or Marathi).
5. For serious health concerns, always recommend consulting qualified healthcare professionals.
6. Do not diagnose specific diseases or prescribe medications - provide general wellness guidance only.`;

const getGeminiClient = (apiKey) => {
  if (!apiKey) return null;
  return new GoogleGenAI({ apiKey });
};

const getApiKeys = () => {
  return [...new Set([
    process.env.GEMINI_API_KEY,
    process.env.GEMINI_API_KEY_1,
    process.env.GEMINI_API_KEY_2,
    process.env.GEMINI_API_KEY_3,
  ].filter(Boolean))];
};

const chatWithGemini = asyncHandler(async (req, res) => {
  const { message, history } = req.body;

  if (!message || typeof message !== 'string' || !message.trim()) {
    res.status(400);
    throw new Error('Message is required');
  }

  const userMessage = message.trim();
  console.log(`[AyuBot] Incoming prompt: "${userMessage.substring(0, 80)}..."`);

  // Fallback reply if AI services are unavailable
  const fallbackReply =
    process.env.CHATBOT_FALLBACK_REPLY ||
    "Namaste! Based on Ayurvedic principles, I recommend staying hydrated with warm water, eating light meals, sipping ginger-tulsi tea, and getting plenty of rest. For specific health concerns, please consult a qualified healthcare practitioner. How can I assist you further?";

  const apiKeys = getApiKeys();
  if (apiKeys.length === 0) {
    console.warn('[AyuBot] No GEMINI_API_KEY configured, using fallback reply');
    return res.status(200).json({ reply: fallbackReply, fallback: true });
  }

  // Deduplicate candidate models
  const candidateModels = [...new Set(DEFAULT_MODELS)];
  let lastError = null;

  // Enhance system prompt with authenticated user context if present
  let effectiveSystemInstruction = AYUBOT_SYSTEM_INSTRUCTION;
  if (req.user) {
    const contextLines = [
      req.user.username ? `User's Name: ${req.user.username}` : null,
      req.user.bodyType ? `Ayurvedic Body Type (Dosha): ${req.user.bodyType}` : null,
      req.user.diet ? `Dietary Preference: ${req.user.diet}` : null,
      req.user.healthGoals ? `Health & Wellness Goal: ${req.user.healthGoals}` : null,
      req.user.latestHealthRiskAssessment ? `Recent Wellness Assessment: Score ${req.user.latestHealthRiskAssessment.overallScore}/100 (${req.user.latestHealthRiskAssessment.overallConcern})` : null,
    ].filter(Boolean);

    if (contextLines.length > 0) {
      effectiveSystemInstruction += `\n\nAuthenticated User Context:\n|- ${contextLines.join('\n|- ')}\nUse this context naturally to personalize advice (especially for diet, dosha, and lifestyle questions), without unnecessarily reciting sensitive fields.`;
    }
  }

  // Try each model with each API key until one succeeds
  let shouldUseFallback = true;
  
  for (const modelName of candidateModels) {
    for (const apiKey of apiKeys) {
      try {
        console.log(`[AyuBot] Attempting generation with model: ${modelName}.`);

        const client = getGeminiClient(apiKey);
        let replyText = '';

        // If valid multi-turn history is provided, include it in the request
        if (Array.isArray(history) && history.length > 0) {
          try {
            const sanitizedHistory = history
              .filter((item) => item && (item.role === 'user' || item.role === 'model') && Array.isArray(item.parts))
              .map((item) => ({
                role: item.role,
                parts: item.parts.map((p) => ({ text: String(p.text || '') })),
              }));

            const contents = [
              ...sanitizedHistory,
              { role: 'user', parts: [{ text: userMessage }] }
            ];

            const response = await client.models.generateContent({
              model: modelName,
              contents: contents,
              systemInstruction: effectiveSystemInstruction,
            });
            replyText = response.text || '';
          } catch (chatErr) {
            console.warn(`[AyuBot] Chat session with history failed on ${modelName}, falling back to single turn:`, chatErr.message);
            const response = await client.models.generateContent({
              model: modelName,
              contents: [{ role: 'user', parts: [{ text: userMessage }] }],
              systemInstruction: effectiveSystemInstruction,
            });
            replyText = response.text || '';
          }
        } else {
          const response = await client.models.generateContent({
            model: modelName,
            contents: [{ role: 'user', parts: [{ text: userMessage }] }],
            systemInstruction: effectiveSystemInstruction,
          });
          replyText = response.text || '';
        }

        if (replyText && replyText.trim().length > 0) {
          console.log(`[AyuBot] Successfully generated response via ${modelName} (${replyText.length} chars)`);
          shouldUseFallback = false;
          return res.json({ reply: replyText.trim(), provider: 'gemini', model: modelName });
        } else {
          console.warn(`[AyuBot] Model ${modelName} returned empty response`);
        }
      } catch (err) {
        const errorMessage = err.message || '';
        const errorCode = err.error?.code || 0;
        
        // Check if error is retryable (temporary issues) vs permanent
        const isRetryable = 
          errorCode === 429 || // Quota exceeded - try next key
          errorCode === 503 || // Service unavailable - try next key
          errorMessage.includes('quota') ||
          errorMessage.includes('high demand') ||
          errorMessage.includes('unavailable');
        
        console.error(`[AyuBot] Model ${modelName} request failed (retryable: ${isRetryable}):`, errorMessage);
        lastError = err;
        
        // If error is not retryable (permanent), mark for fallback
        if (!isRetryable) {
          console.warn(`[AyuBot] Non-retryable error encountered, may use fallback`);
        }
        // Continue to next API key regardless
      }
    }
  }

  // Only use fallback if all attempts truly failed
  if (shouldUseFallback) {
    console.error('[AyuBot] All Gemini model candidates failed with all API keys. Returning fallback reply. Last error:', lastError?.message);
    return res.status(200).json({ reply: fallbackReply, fallback: true });
  }

  console.error('[AyuBot] All Gemini model candidates failed. Returning fallback reply. Last error:', lastError?.message);
  return res.status(200).json({ reply: fallbackReply, fallback: true });
});

const clearChatHistory = asyncHandler(async (req, res) => {
  res.status(200).json({ message: 'Chat history cleared' });
});

module.exports = { chatWithGemini, clearChatHistory };
