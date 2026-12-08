// backend/src/utils/localMedicalRecordStore.js
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DATA_DIR = path.join(__dirname, '../../data');
const RECORDS_FILE = path.join(DATA_DIR, 'medical_records.json');

function ensureFile() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(RECORDS_FILE)) {
    fs.writeFileSync(RECORDS_FILE, '[]', 'utf8');
  }
}

function loadRecords() {
  ensureFile();
  try {
    const raw = fs.readFileSync(RECORDS_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveRecords(records) {
  ensureFile();
  fs.writeFileSync(RECORDS_FILE, JSON.stringify(records, null, 2), 'utf8');
}

function getRecordsByUser(userId) {
  return loadRecords()
    .filter((r) => String(r.userId) === String(userId))
    .sort((a, b) => new Date(b.reportDate || b.createdAt) - new Date(a.reportDate || a.createdAt));
}

function getRecordByIdForUser(recordId, userId) {
  return (
    loadRecords().find(
      (r) => String(r._id) === String(recordId) && String(r.userId) === String(userId)
    ) || null
  );
}

function createRecordForUser(userId, payload) {
  const records = loadRecords();
  const now = new Date().toISOString();
  const record = {
    _id: crypto.randomUUID(),
    userId: String(userId),
    ...payload,
    createdAt: now,
    updatedAt: now,
  };
  records.push(record);
  saveRecords(records);
  return record;
}

function updateRecordForUser(recordId, userId, updates) {
  const records = loadRecords();
  const idx = records.findIndex(
    (r) => String(r._id) === String(recordId) && String(r.userId) === String(userId)
  );
  if (idx === -1) return null;

  records[idx] = {
    ...records[idx],
    ...updates,
    userId: String(userId),
    _id: records[idx]._id,
    updatedAt: new Date().toISOString(),
  };
  saveRecords(records);
  return records[idx];
}

function deleteRecordForUser(recordId, userId) {
  const records = loadRecords();
  const idx = records.findIndex(
    (r) => String(r._id) === String(recordId) && String(r.userId) === String(userId)
  );
  if (idx === -1) return null;

  const [removed] = records.splice(idx, 1);
  saveRecords(records);
  return removed;
}

module.exports = {
  getRecordsByUser,
  getRecordByIdForUser,
  createRecordForUser,
  updateRecordForUser,
  deleteRecordForUser,
};
