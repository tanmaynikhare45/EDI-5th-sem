// backend/src/utils/pythonRunner.js
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

let cachedPythonBin = null;

function isRunnablePython(binPath) {
  try {
    const res = spawnSync(binPath, ['--version'], {
      encoding: 'utf8',
      timeout: 3000,
      windowsHide: true,
    });
    return res.status === 0;
  } catch {
    return false;
  }
}

function resolvePythonBin() {
  if (cachedPythonBin) return cachedPythonBin;

  const localAppData = process.env.LOCALAPPDATA || '';
  const candidates = [
    process.env.PYTHON_BIN,
    localAppData ? path.join(localAppData, 'Programs', 'Python', 'Python313', 'python.exe') : null,
    localAppData ? path.join(localAppData, 'Programs', 'Python', 'Python312', 'python.exe') : null,
    localAppData ? path.join(localAppData, 'Programs', 'Python', 'Python310', 'python.exe') : null,
    'python',
    'python3',
  ].filter(Boolean);

  for (const candidate of candidates) {
    if (candidate.includes(path.sep) && !fs.existsSync(candidate)) {
      continue;
    }
    if (isRunnablePython(candidate)) {
      cachedPythonBin = candidate;
      return cachedPythonBin;
    }
  }

  cachedPythonBin = 'python';
  return cachedPythonBin;
}

module.exports = { resolvePythonBin };
