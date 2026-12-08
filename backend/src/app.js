const express = require('express');
const cors = require('cors');
const authRoutes = require('./routes/authRoutes');
const chatbotRoutes = require('./routes/geminiRoutes');
const healthRiskRoutes = require('./routes/healthRiskRoutes');
const wellnessRoutes = require('./routes/wellnessRoutes');
const healthInsightsRoutes = require('./routes/healthInsightsRoutes');
const medicalRecordRoutes = require('./routes/medicalRecordRoutes');
const assistantRoutes = require('./routes/assistantRoutes');
const xrayRoutes = require('./routes/xrayRoutes');
const { errorHandler, notFound } = require('./middleware/errorMiddleware');

const app = express();

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ limit: '10mb', extended: true }));

const allowedOrigin = (origin, callback) => {
  if (!origin) {
    return callback(null, true);
  }
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
    return callback(null, true);
  }
  const extra = process.env.CLIENT_URL;
  if (extra && origin === extra) {
    return callback(null, true);
  }
  return callback(new Error(`Not allowed by CORS: ${origin}`));
};

app.use(cors({
  origin: allowedOrigin,
  credentials: true,
}));

app.get('/', (req, res) => {
  res.send('AyuNexus AI Backend API is running!');
});

app.use('/api/auth', authRoutes);
app.use('/api/chatbot', chatbotRoutes);
app.use('/api/health-risk-assessment', healthRiskRoutes);
app.use('/api/wellness', wellnessRoutes);
app.use('/api/health-insights', healthInsightsRoutes);
app.use('/api/medical-records', medicalRecordRoutes);
app.use('/api/assistant', assistantRoutes);
app.use('/api/xray-research', xrayRoutes);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
