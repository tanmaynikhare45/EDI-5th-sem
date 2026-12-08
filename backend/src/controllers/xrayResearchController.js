// backend/src/controllers/xrayResearchController.js
const asyncHandler = require('express-async-handler');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const { resolvePythonBin } = require('../utils/pythonRunner');

const XRAY_SCRIPT = path.resolve(__dirname, '../../scripts/xray_research_inspect.py');
const XRAY_MODEL_PATH = path.resolve(__dirname, '../../../ml/artifacts/chest_xray_model.pt');

function runXrayInspect(imagePath) {
  return new Promise((resolve, reject) => {
    if (!fs.existsSync(XRAY_SCRIPT)) {
      return reject(new Error('X-ray inspection script not found.'));
    }
    const pythonBin = resolvePythonBin();
    const proc = spawn(pythonBin, [XRAY_SCRIPT, imagePath, XRAY_MODEL_PATH], {
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });

    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      proc.kill();
      reject(new Error('X-ray preprocessing timed out.'));
    }, 30000);

    proc.stdout.on('data', (d) => { stdout += d.toString(); });
    proc.stderr.on('data', (d) => { stderr += d.toString(); });
    proc.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
    proc.on('close', (code) => {
      clearTimeout(timer);
      if (code !== 0) {
        return reject(new Error(stderr || `X-ray script failed with code ${code}`));
      }
      try {
        const parsed = JSON.parse(stdout.trim());
        if (!parsed.success) {
          return reject(new Error(parsed.error || 'X-ray inspection failed.'));
        }
        resolve(parsed);
      } catch (e) {
        reject(new Error(`Unable to parse X-ray inspection output: ${e.message}`));
      }
    });
  });
}

/**
 * @desc    Check whether a verified Chest X-ray diagnostic model is loaded
 * @route   GET /api/xray-research/status
 * @access  Private
 */
const getXrayResearchStatus = asyncHandler(async (req, res) => {
  const modelAvailable = fs.existsSync(XRAY_MODEL_PATH);
  res.status(200).json({
    success: true,
    prototypeMode: !modelAvailable,
    modelAvailable,
    gradCamAvailable: false,
    supportedFormats: ['PNG', 'JPG', 'JPEG'],
    message: modelAvailable
      ? 'Experimental chest X-ray model loaded (non-diagnostic).'
      : 'No clinically validated chest X-ray model is loaded. Running in OpenCV preprocessing & quality-inspection prototype mode.',
    disclaimer: 'Experimental Research Prototype — Not for medical diagnosis.',
  });
});

/**
 * @desc    Upload chest X-ray image for OpenCV preprocessing & research inspection
 * @route   POST /api/xray-research/analyze
 * @access  Private
 */
const analyzeXrayResearch = asyncHandler(async (req, res) => {
  if (!req.file) {
    res.status(400);
    throw new Error('Please upload a PNG or JPG chest X-ray image.');
  }

  try {
    const result = await runXrayInspect(req.file.path);
    res.status(200).json({
      ...result,
      sourceFile: {
        originalName: req.file.originalname,
        mimeType: req.file.mimetype,
        size: req.file.size,
      },
    });
  } finally {
    if (req.file?.path && fs.existsSync(req.file.path)) {
      fs.unlink(req.file.path, () => {});
    }
  }
});

module.exports = {
  getXrayResearchStatus,
  analyzeXrayResearch,
};
