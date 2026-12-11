// backend/src/routes/xrayRoutes.js
const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { protect } = require('../middleware/authMiddleware');
const {
  getXrayResearchStatus,
  getXrayReportHistory,
  deleteXrayReportHistoryItem,
  analyzeXrayResearch,
} = require('../controllers/xrayResearchController');

const router = express.Router();

const XRAY_UPLOADS_DIR = path.resolve(__dirname, '../../uploads/xray-temp');
if (!fs.existsSync(XRAY_UPLOADS_DIR)) {
  fs.mkdirSync(XRAY_UPLOADS_DIR, { recursive: true });
}

const ALLOWED_MIME = new Set(['image/jpeg', 'image/jpg', 'image/png']);
const ALLOWED_EXT = new Set(['.jpg', '.jpeg', '.png']);

const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, XRAY_UPLOADS_DIR),
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase();
      cb(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`);
    },
  }),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!ALLOWED_EXT.has(ext) || !ALLOWED_MIME.has(file.mimetype)) {
      return cb(new Error('Unsupported file type. Please upload a PNG or JPG image.'));
    }
    cb(null, true);
  },
});

const handleXrayUpload = (req, res, next) => {
  upload.single('xray')(req, res, (err) => {
    if (err) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({
          success: false,
          message: 'File exceeds the maximum allowed size of 10 MB.',
        });
      }
      return res.status(400).json({
        success: false,
        message: err.message || 'X-ray image validation failed.',
      });
    }
    next();
  });
};

router.get('/status', protect, getXrayResearchStatus);
router.get('/history', protect, getXrayReportHistory);
router.delete('/history/:id', protect, deleteXrayReportHistoryItem);
router.post('/analyze', protect, handleXrayUpload, analyzeXrayResearch);
router.post('/predict', protect, handleXrayUpload, analyzeXrayResearch);

module.exports = router;
