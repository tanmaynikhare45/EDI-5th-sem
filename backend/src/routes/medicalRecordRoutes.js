// backend/src/routes/medicalRecordRoutes.js
const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { protect } = require('../middleware/authMiddleware');
const {
  extractMedicalDocument,
  createMedicalRecord,
  getMedicalRecords,
  getMedicalRecordById,
  updateMedicalRecord,
  deleteMedicalRecord,
  getMedicalTimeline,
  compareMedicalRecords,
  getMedicalRecordSourceFile,
} = require('../controllers/medicalRecordController');

const router = express.Router();

const UPLOADS_DIR = path.resolve(__dirname, '../../uploads/medical-records');
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
]);
const ALLOWED_EXTENSIONS = new Set(['.pdf', '.jpg', '.jpeg', '.png']);
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, UPLOADS_DIR);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    cb(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: MAX_FILE_SIZE_BYTES },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext) || !ALLOWED_MIME_TYPES.has(file.mimetype)) {
      return cb(new Error('Unsupported file type. Please upload a PDF, JPG, or PNG file.'));
    }
    cb(null, true);
  },
});

const handleUpload = (req, res, next) => {
  upload.single('report')(req, res, (err) => {
    if (err) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({
          success: false,
          message: 'File exceeds the maximum allowed size of 10 MB.',
        });
      }
      return res.status(400).json({
        success: false,
        message: err.message || 'File upload validation failed.',
      });
    }
    next();
  });
};

router.post('/extract', protect, handleUpload, extractMedicalDocument);
router.get('/timeline', protect, getMedicalTimeline);
router.get('/compare', protect, compareMedicalRecords);
router.route('/').get(protect, getMedicalRecords).post(protect, createMedicalRecord);
router.get('/:id/source', protect, getMedicalRecordSourceFile);
router
  .route('/:id')
  .get(protect, getMedicalRecordById)
  .put(protect, updateMedicalRecord)
  .delete(protect, deleteMedicalRecord);

module.exports = router;
