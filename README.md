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

### 4. Chest X-ray Research Lab (`/xray-research`)
- Powered by an internal **FastAPI + TorchXRayVision DenseNet121 (`densenet121-res224-all`)** CPU inference service (`xray-ml-service/main.py` on `127.0.0.1:8001`).
- Accessed strictly through the JWT-protected Express API (`/api/xray-research/status`, `/api/xray-research/analyze`) with JPG/JPEG/PNG and 10 MB validation.
- Applies TorchXRayVision's official preprocessing (grayscale conversion, `[-1024, 1024]` normalization, center crop, and 224×224 resize) and returns all 18 findings sorted by raw uncalibrated model score, alongside supplementary OpenCV preprocessing previews.
- Explicitly labelled as **research-only and non-diagnostic**.

### 5. Dedicated Ayurvedic Wellness Hub (`/ayurvedic-wellness`)
- Preserves all existing AyuCare features: Dosha Quiz (`/dosha-quiz`), Ayurvedic Insights (`/ayurvedic-insights`), Symptom ML Health Insights (`/health-insights`), Food & Nutrition Analyzer (`/wellness/food-analyzer`), Personalized Wellness Plan (`/wellness/plan`), Fitness & Wellness (`/fitness-wellness`), Knowledge Hub (`/knowledge-hub`), AI Health Compass (`/ai-health-compass`), and Health-Risk Assessment (`/health-risk-assessment`).

---

## Tech Stack

- **Frontend**: React 19, Vite, Tailwind CSS, React Router, Chart.js (`react-chartjs-2`), Lucide Icons, Axios
- **Backend**: Node.js, Express 5, Multer, `pdf-parse`, `tesseract.js`, MongoDB / Mongoose (with automatic local JSON store fallback)
- **AI / ML & CV**: Python 3 (`scikit-learn`, `joblib`, `opencv-python`, `numpy`, `pandas`), FastAPI + PyTorch + TorchXRayVision (`densenet121-res224-all`), Google `@google/genai` (optional via `GEMINI_API_KEY`)

---

## Setup & Running Locally

### 1. Install Dependencies
```bash
npm run install:all
```

### 2. Environment Configuration
Create `backend/.env` from `backend/.env.example` and set the Atlas connection string there. The backend loads this file by absolute path, regardless of which directory you start it from:
```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```
- Backend runs on `http://127.0.0.1:5001` by default (matching `frontend/vite.config.js` `/api` proxy).
- Set `STORAGE_MODE=mongodb` and a valid `MONGO_URI` in `backend/.env`; MongoDB is the primary store for users, medical records, health insights, X-ray reports, wellness logs, and health-risk assessments.
- MongoDB connection failures stop backend startup. The backend never switches to local files after a MongoDB error.
- To explicitly use JSON files during local development, set `STORAGE_MODE=local` in `backend/.env`. This does not migrate or delete any existing local data. Switching to MongoDB also does not automatically import local JSON records.
- To seed the optional demo user into MongoDB, set `SEED_DEMO_USER=true`; otherwise users are created through registration.

### 3. Setup Python X-ray ML Service (`xray-ml-service`)
If not already created, set up the virtual environment and install packages:
```powershell
cd xray-ml-service
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install fastapi uvicorn python-multipart torch torchvision torchxrayvision pillow scikit-image numpy opencv-python-headless
```

### 4. Start X-ray ML Service, Backend & Frontend
```powershell
# Terminal 1 (TorchXRayVision FastAPI service on 127.0.0.1:8001)
cd xray-ml-service
.\venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8001

# Terminal 2 (Express Backend on port 5001)
npm run dev:backend

# Terminal 3 (Vite Frontend on port 5173)
npm run dev:frontend
```

### 5. Production Build Check
```bash
npm run build
```
