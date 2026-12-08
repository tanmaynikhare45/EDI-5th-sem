// backend/src/routes/assistantRoutes.js
const express = require('express');
const { protect } = require('../middleware/authMiddleware');
const { chatWithMedicalRecords } = require('../controllers/recordsAssistantController');

const router = express.Router();

router.post('/records-chat', protect, chatWithMedicalRecords);

module.exports = router;
