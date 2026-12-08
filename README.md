# AyuNexus AI — Multimodal Health Intelligence & Personalized Ayurvedic Wellness Platform

AyuNexus AI upgrades the existing AyuCare full-stack application with **Medical Document Intelligence (PDF & OpenCV+OCR extraction)**, **Chronological Health Timeline & Unit-Safe Report Comparison**, a **Report-Grounded Clinical AI Assistant**, an **Experimental Chest X-ray Research Prototype**, and a dedicated **Ayurvedic Wellness Hub**—while preserving all existing AyuCare features, authentication, and ML pipelines.

---

## Key Capabilities

### 1. Medical Document Intelligence (`/medical-records`)
- Upload **PDF, JPG, or PNG** lab reports (validated for MIME type, extension, and 10 MB max size).
- **Digital PDFs**: Extracted via `pdf-parse`; scanned PDFs automatically fall back to page rendering + OCR.
- **Scanned Images**: Preprocessed with Python **OpenCV** (`backend/scripts/preprocess_ocr.py` — grayscale conversion, upscaling, denoising, CLAHE contrast enhancement, sharpening) followed by offline **Tesseract OCR** (`tesseract.js` + `@tesseract.js-data/eng`).
- **Structured Extraction & Verification**: Extracts clearly labelled measurements (Hemoglobin, Fasting/PP/Random Glucose, HbA1c, Lipid Panel, CBC, TSH, Creatinine, Urea, LFTs, Vitamin D/B12, Uric Acid), units, reference ranges, and report date. Uncertain fields are flagged `Needs Verification`; users review and edit all values before saving to MongoDB (with local JSON fallback when MongoDB is offline), strictly scoped to the authenticated user.

### 2. Health Timeline & Report Comparison (`/health-timeline`)
- Chronological timeline of saved reports.
- **Biomarker Trend Charts** (`Chart.js`) plotting compatible units only.
- **Two-Report Comparison**: Side-by-side previous vs. latest value, absolute change, percent change, and transparent non-diagnostic rule flags (>=15% shift or outside extracted reference range). Measurements with incompatible or missing units are explicitly excluded and reported.

### 3. Report-Grounded AI Health Assistant (`/ai-assistant`)
- Queries strictly against the authenticated user's saved medical records (`/api/assistant/records-chat`).
- Cites supporting report titles and dates, abstains when records do not contain the requested measurement, and keeps modern lab interpretation strictly separate from Ayurvedic recommendations.
- Existing general Ayurvedic wellness chatbot (`AyuBot`) remains available separately.

### 4. Chest X-ray Research Prototype (`/xray-research`)
- Clearly labelled **Experimental Research Prototype — Not Diagnostic**.
- Validates PNG/JPG radiographs and runs OpenCV grayscale inspection, CLAHE contrast enhancement, Sobel structural edge mapping, and image quality telemetry.
- Reports model & Grad-CAM readiness honestly (`modelAvailable: false` when no validated chest X-ray model is loaded; never simulates diagnoses or heatmaps).

### 5. Dedicated Ayurvedic Wellness Hub (`/ayurvedic-wellness`)
- Preserves all existing AyuCare features: Dosha Quiz (`/dosha-quiz`), Ayurvedic Insights (`/ayurvedic-insights`), Symptom ML Health Insights (`/health-insights`), Food & Nutrition Analyzer (`/wellness/food-analyzer`), Personalized Wellness Plan (`/wellness/plan`), Fitness & Wellness (`/fitness-wellness`), Knowledge Hub (`/knowledge-hub`), AI Health Compass (`/ai-health-compass`), and Health-Risk Assessment (`/health-risk-assessment`).

---

## Tech Stack

- **Frontend**: React 19, Vite, Tailwind CSS, React Router, Chart.js (`react-chartjs-2`), Lucide Icons, Axios
- **Backend**: Node.js, Express 5, Multer, `pdf-parse`, `tesseract.js`, MongoDB / Mongoose (with automatic local JSON store fallback)
- **AI / ML & CV**: Python 3 (`scikit-learn`, `joblib`, `opencv-python`, `numpy`, `pandas`), Google `@google/genai` (optional via `GEMINI_API_KEY`)

---

## Setup & Running Locally

### 1. Install Dependencies
```bash
npm run install:all
```

### 2. Environment Configuration
Copy `.env.example` if customizing ports, MongoDB, or Gemini API keys:
```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```
- Backend runs on `http://127.0.0.1:5001` by default (matching `frontend/vite.config.js` `/api` proxy).
- If `MONGO_URI` is not set or MongoDB is unreachable, the backend automatically uses local file stores in `backend/data/`.
- A demo user is automatically seeded (`kush@gmail.com` / `12345678`).

### 3. Start Backend & Frontend
```bash
# Terminal 1 (Backend on port 5001)
npm run dev:backend

# Terminal 2 (Frontend on port 5173)
npm run dev:frontend
```

### 4. Production Build Check
```bash
npm run build
```
