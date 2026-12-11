// backend/src/controllers/xrayResearchController.js
const asyncHandler = require('express-async-handler');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const { resolvePythonBin } = require('../utils/pythonRunner');
const XrayReport = require('../models/XrayReport');
const { usesMongoStorage } = require('../config/db');
const mongoose = require('mongoose');

const XRAY_SCRIPT = path.resolve(__dirname, '../../scripts/xray_research_inspect.py');
const XRAY_MODEL_PATH = path.resolve(__dirname, '../../../ml/artifacts/chest_xray_model.pt');
const XRAY_SERVICE_URL = (process.env.XRAY_SERVICE_URL || 'http://127.0.0.1:8001').replace(/\/$/, '');

const RESEARCH_DISCLAIMER =
  'Experimental Research Only — Not Diagnostic. TorchXRayVision DenseNet121 raw scores are uncalibrated model outputs, not probabilities or medical diagnoses.';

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

async function fetchFastApiHealth() {
  const response = await fetch(`${XRAY_SERVICE_URL}/health`, {
    method: 'GET',
    signal: AbortSignal.timeout(4000),
  });
  if (!response.ok) {
    throw new Error(`FastAPI health check returned HTTP ${response.status}`);
  }
  return await response.json();
}

async function forwardToFastApiPredict(file) {
  const fileBuffer = await fs.promises.readFile(file.path);
  const formData = new FormData();
  const mime = file.mimetype || 'image/png';
  formData.append('file', new Blob([fileBuffer], { type: mime }), file.originalname || 'xray.png');

  const response = await fetch(`${XRAY_SERVICE_URL}/predict`, {
    method: 'POST',
    body: formData,
    signal: AbortSignal.timeout(45000),
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const err = new Error(payload?.detail || payload?.message || `X-ray ML service error (HTTP ${response.status})`);
    err.statusCode = response.status;
    throw err;
  }
  if (
    !payload?.success ||
    !Array.isArray(payload.findings) ||
    payload.findings.length !== 18 ||
    payload.findings.some((item) => !item?.finding || !Number.isFinite(Number(item.score)))
  ) {
    throw new Error('X-ray ML service returned an invalid prediction response.');
  }
  return payload;
}

/**
 * @desc    Check TorchXRayVision DenseNet121 FastAPI service and model status
 * @route   GET /api/xray-research/status
 * @access  Private
 */
const getXrayResearchStatus = asyncHandler(async (req, res) => {
  try {
    const health = await fetchFastApiHealth();
    const modelAvailable = Boolean(health?.model_loaded);
    return res.status(200).json({
      success: true,
      serviceAvailable: true,
      prototypeMode: !modelAvailable,
      modelAvailable,
      modelName: health?.model_name || 'densenet121-res224-all',
      device: health?.device || 'cpu',
      numFindings: health?.num_findings || 0,
      supportedFindings: health?.supported_findings || [],
      gradCamAvailable: false,
      supportedFormats: ['PNG', 'JPG', 'JPEG'],
      message: modelAvailable
        ? `TorchXRayVision (${health.model_name}) loaded on ${health.device} with ${health.num_findings} supported findings.`
        : 'Chest X-ray ML service is running, but the DenseNet121 model is not loaded.',
      disclaimer: health?.disclaimer || RESEARCH_DISCLAIMER,
    });
  } catch (err) {
    return res.status(200).json({
      success: true,
      serviceAvailable: false,
      prototypeMode: true,
      modelAvailable: false,
      modelName: 'densenet121-res224-all',
      device: 'cpu',
      numFindings: 0,
      supportedFindings: [],
      gradCamAvailable: false,
      supportedFormats: ['PNG', 'JPG', 'JPEG'],
      message:
        'Chest X-ray ML service (127.0.0.1:8001) is currently offline. Start xray-ml-service to run DenseNet121 inference.',
      serviceError: err.message,
      disclaimer: RESEARCH_DISCLAIMER,
    });
  }
});

const getXrayReportHistory = asyncHandler(async (req, res) => {
  if (!usesMongoStorage()) {
    return res.status(200).json({ success: true, reports: [] });
  }

  const reports = await XrayReport.find({ userId: req.user._id })
    .select('modelName device scoreType findings disclaimer sourceFile createdAt')
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();

  return res.status(200).json({
    success: true,
    reports: reports.map((report) => ({
      _id: String(report._id),
      model_name: report.modelName,
      device: report.device,
      num_findings: report.findings.length,
      score_type: report.scoreType,
      findings: report.findings,
      disclaimer: report.disclaimer,
      sourceFile: report.sourceFile,
      createdAt: report.createdAt,
    })),
  });
});

const deleteXrayReportHistoryItem = asyncHandler(async (req, res) => {
  if (!usesMongoStorage() || !mongoose.Types.ObjectId.isValid(req.params.id)) {
    res.status(404);
    throw new Error('X-ray report not found.');
  }

  const deleted = await XrayReport.findOneAndDelete({
    _id: req.params.id,
    userId: req.user._id,
  });
  if (!deleted) {
    res.status(404);
    throw new Error('X-ray report not found.');
  }

  return res.status(200).json({ success: true, id: String(deleted._id) });
});

/**
 * @desc    Validate user X-ray upload, forward to FastAPI DenseNet121 service, and attach OpenCV inspection
 * @route   POST /api/xray-research/predict
 * @access  Private
 */
const analyzeXrayResearch = asyncHandler(async (req, res) => {
  if (!req.file) {
    res.status(400);
    throw new Error('Please upload a PNG, JPG, or JPEG chest X-ray image.');
  }

  try {
    let mlResult;
    try {
      mlResult = await forwardToFastApiPredict(req.file);
    } catch (err) {
      const isUnavailable =
        !err.statusCode &&
        (err.name === 'TimeoutError' ||
          err.name === 'AbortError' ||
          err.code === 'ECONNREFUSED' ||
          err.cause?.code === 'ECONNREFUSED' ||
          String(err.message || '').toLowerCase().includes('fetch failed'));

      if (isUnavailable) {
        return res.status(503).json({
          success: false,
          serviceUnavailable: true,
          message:
            'Chest X-ray ML service (127.0.0.1:8001) is unavailable. Please start xray-ml-service and retry.',
        });
      }

      res.status(err.statusCode || 502);
      throw new Error(err.message || 'Chest X-ray ML inference failed.');
    }

    // Preserve existing OpenCV preprocessing inspection as supplementary visual telemetry
    let opencvInspection = null;
    try {
      opencvInspection = await runXrayInspect(req.file.path);
    } catch (cvErr) {
      console.warn('[XrayResearch] OpenCV supplementary inspection skipped:', cvErr.message);
    }

    let reportId = null;
    if (usesMongoStorage()) {
      const report = await XrayReport.create({
        userId: req.user._id,
        modelName: mlResult.model_name,
        device: mlResult.device,
        scoreType: mlResult.score_type,
        findings: mlResult.findings,
        disclaimer: mlResult.disclaimer || RESEARCH_DISCLAIMER,
        sourceFile: {
          originalName: req.file.originalname,
          mimeType: req.file.mimetype,
          size: req.file.size,
        },
      });
      reportId = report._id;
    }

    return res.status(200).json({
      success: true,
      prototypeMode: false,
      modelAvailable: true,
      model_name: mlResult.model_name,
      device: mlResult.device,
      num_findings: mlResult.num_findings,
      score_type: mlResult.score_type,
      score_explanation: mlResult.score_explanation,
      findings: mlResult.findings || [],
      reportId,
      disclaimer: mlResult.disclaimer || RESEARCH_DISCLAIMER,
      telemetry: opencvInspection?.telemetry || null,
      previews: opencvInspection?.previews || null,
      analyzedBy: req.user
        ? { userId: req.user._id || req.user.id, username: req.user.username }
        : null,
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
  getXrayReportHistory,
  deleteXrayReportHistoryItem,
  analyzeXrayResearch,
};
