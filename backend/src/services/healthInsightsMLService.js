// backend/src/services/healthInsightsMLService.js
// Service to communicate with the trained Machine Learning inference model

const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const { resolvePythonBin } = require('../utils/pythonRunner');

const PROJECT_ROOT = path.resolve(__dirname, '../../../');
const PYTHON_SCRIPT_PATH = path.join(PROJECT_ROOT, 'ml', 'predict.py');
const ARTIFACTS_DIR = path.join(PROJECT_ROOT, 'ml', 'artifacts');
const VOCAB_PATH = path.join(ARTIFACTS_DIR, 'symptoms_vocabulary.json');
const METADATA_PATH = path.join(ARTIFACTS_DIR, 'model_metadata.json');

/**
 * Run inference via the saved ML pipeline
 * @param {Object} input - { symptoms, age_group, condition_type, severity }
 * @returns {Promise<Object>}
 */
const runMLInference = (input) => {
  return new Promise((resolve, reject) => {
    if (!fs.existsSync(PYTHON_SCRIPT_PATH)) {
      return reject(new Error('ML inference engine not found. Ensure ml/predict.py exists.'));
    }

    const pythonBin = resolvePythonBin();
    const pyProcess = spawn(pythonBin, [PYTHON_SCRIPT_PATH], {
      cwd: PROJECT_ROOT,
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    let stdoutData = '';
    let stderrData = '';

    const timer = setTimeout(() => {
      pyProcess.kill();
      reject(new Error('ML inference timed out after 35 seconds.'));
    }, 35000);

    pyProcess.stdout.on('data', (chunk) => {
      stdoutData += chunk.toString();
    });

    pyProcess.stderr.on('data', (chunk) => {
      stderrData += chunk.toString();
    });

    pyProcess.on('error', (err) => {
      clearTimeout(timer);
      reject(new Error(`Failed to launch Python ML process: ${err.message}`));
    });

    pyProcess.on('close', (code) => {
      clearTimeout(timer);
      if (code !== 0) {
        return reject(
          new Error(`ML inference process exited with code ${code}. Stderr: ${stderrData || 'None'}`)
        );
      }

      try {
        const trimmed = (stdoutData || '').trim();
        if (!trimmed) {
          return reject(new Error('ML inference process produced empty output.'));
        }
        const parsed = JSON.parse(trimmed);
        if (!parsed || parsed.success === false) {
          return reject(new Error(parsed?.error || 'ML inference failed.'));
        }
        resolve(parsed);
      } catch (err) {
        reject(new Error(`Unable to parse ML output JSON: ${err.message}. Raw: ${stdoutData}`));
      }
    });

    // Write sanitized JSON input to Python stdin
    try {
      pyProcess.stdin.write(JSON.stringify(input));
      pyProcess.stdin.end();
    } catch (writeErr) {
      clearTimeout(timer);
      reject(new Error(`Failed to write to ML stdin: ${writeErr.message}`));
    }
  });
};

/**
 * Fetch available symptom vocabulary and feature choices for frontend controls
 */
const getVocabulary = () => {
  if (fs.existsSync(VOCAB_PATH)) {
    const raw = fs.readFileSync(VOCAB_PATH, 'utf-8');
    return JSON.parse(raw);
  }
  return {
    symptoms: [
      'bloating', 'gas', 'abdominal fullness', 'cough', 'dry cough', 'throat irritation',
      'headache', 'tightness around head', 'pressure sensation', 'joint pain', 'stiffness',
      'muscle soreness', 'fatigue', 'tiredness', 'low energy', 'difficulty falling asleep',
      'acid reflux', 'heartburn', 'sour taste', 'constipation', 'hard stools', 'dry skin',
      'acne', 'pimples', 'clear nasal discharge', 'sneezing', 'stress', 'irritability'
    ],
    age_groups: ['Young Adult (18-35)', 'General Adult (36-50)', 'Middle-aged (51-64)', 'Older Adult (65+)'],
    condition_types: ['Acute (< 1 week)', 'Acute/Recurrent (Frequent flares)', 'Chronic (> 3 months)', 'Recurrent'],
    severities: ['Mild (Manageable at home)', 'Mild-to-Moderate (Noticeable impact)', 'Moderate (Interferes with daily routine)']
  };
};

/**
 * Fetch model metadata & validation benchmark metrics
 */
const getModelMetadata = () => {
  if (fs.existsSync(METADATA_PATH)) {
    const raw = fs.readFileSync(METADATA_PATH, 'utf-8');
    return JSON.parse(raw);
  }
  return {
    model_name: 'Logistic Regression with L2 Regularization',
    status: 'Ready',
    train_samples: 800,
    test_samples: 200,
  };
};

module.exports = {
  runMLInference,
  getVocabulary,
  getModelMetadata,
};
