# AyuCare AI

AyuCare AI is a full-stack health and wellness application that combines medical-record organization, report OCR, health timelines, AI-assisted record queries, Ayurvedic wellness tools, and an experimental chest X-ray research feature.

> **Important:** This project is an educational prototype. It is not a medical device and must not be used to diagnose, treat, or rule out a medical condition. Users should review extracted values and consult qualified healthcare professionals for medical decisions.

## Contents

- [Features](#features)
- [Technology](#technology)
- [Architecture](#architecture)
- [Requirements](#requirements)
- [Setup](#setup)
- [Run the application](#run-the-application)
- [Tests and builds](#tests-and-builds)
- [API overview](#api-overview)
- [Data and privacy](#data-and-privacy)
- [Known limitations](#known-limitations)
- [Repository layout](#repository-layout)

## Features

### Medical records and OCR

- Upload PDF, JPG, and PNG medical reports (maximum 10 MB).
- Extract embedded text from digital PDFs. Scanned PDFs and images use Tesseract OCR; OpenCV can preprocess images by upscaling, denoising, enhancing contrast, and sharpening text.
- Identify supported laboratory measurements, units, dates, and reference ranges.
- Review and correct the extraction draft before saving it as a medical record.
- Update, verify, compare, and delete records.

### Health timeline and comparison

- View saved reports chronologically.
- Plot compatible biomarker values over time.
- Compare two reports and show value changes and reference-range context.
- Exclude incompatible or missing units from comparisons.

### Report-grounded assistant

- Ask questions about the authenticated user's saved records.
- Include references to supporting report titles and dates.
- Keep record-based responses separate from general wellness guidance.

### Health and Ayurvedic wellness tools

- Symptom-based Health Insights, using the local ML pipeline and optional Gemini AI fallback.
- Health and wellness risk assessment.
- Personalized wellness plans and daily tracking.
- Food and nutrition analysis with estimated values.
- Existing AyuCare features, including dosha and wellness pages.

### Chest X-ray Research Lab

- Send authenticated JPG, JPEG, or PNG images to the local FastAPI service running TorchXRayVision DenseNet121 (`densenet121-res224-all`).
- Display all 18 model findings, sorted by raw score.
- Save X-ray result metadata and findings for authenticated users in MongoDB.
- The uploaded X-ray image is temporary and is removed after inference.

> X-ray scores are raw, uncalibrated model outputs. They are not probabilities, diagnoses, or clinical recommendations. This feature is for research and demonstration only.

## Technology

- **Frontend:** React, Vite, Tailwind CSS, React Router, Axios, Chart.js, Lucide, Framer Motion, and React Three Fiber.
- **Backend:** Node.js, Express, Mongoose, MongoDB, Multer, `pdf-parse`, Tesseract.js, and JWT authentication.
- **OCR preprocessing:** Python and OpenCV (`opencv-python-headless`).
- **X-ray inference:** FastAPI, PyTorch, and TorchXRayVision, running locally on CPU.
- **AI integrations:** Google Gemini through `@google/genai` when a Gemini API key is configured.

## Architecture

```text
React / Vite (127.0.0.1:5173)
        │ /api proxy
        ▼
Express API (127.0.0.1:5001) ───── MongoDB Atlas or local MongoDB
        │
        ├── Tesseract.js + Python/OpenCV for report extraction
        ├── Local ML pipeline and optional Gemini API
        └── Authenticated multipart request
                 ▼
          FastAPI / TorchXRayVision (127.0.0.1:8001)
```

The Express API loads environment variables from `backend/.env` using an absolute path. It connects to MongoDB before accepting requests. If MongoDB is selected but unavailable, the backend exits instead of switching to local files.

## Requirements

- Node.js and npm.
- Python 3 and pip.
- MongoDB Atlas, or a local MongoDB server.
- Python packages for the X-ray service and OpenCV preprocessing.
- A Gemini API key only if you want to use Gemini-backed features.

## Setup

### 1. Install JavaScript dependencies

Run this from the repository root:

```bash
npm run install:all
```

### 2. Configure the backend

Create local environment files from the sanitized examples:

**PowerShell:**

```powershell
Copy-Item backend/.env.example backend/.env
Copy-Item frontend/.env.example frontend/.env
```

**macOS/Linux/Git Bash:**

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

Edit `backend/.env` and configure:

```dotenv
STORAGE_MODE=mongodb
MONGO_URI=mongodb+srv://<database-user>:<password>@<cluster-host>/ayunexus_ai?retryWrites=true&w=majority
JWT_SECRET=<long-random-secret>
```

For MongoDB Atlas, create a database user and allow your development IP address in Atlas Network Access. URL-encode special characters in the database user's password before placing it in the URI. Never commit `backend/.env` or publish its contents.

To use the included local MongoDB container instead, start it with `npm run db:up` and set:

```dotenv
STORAGE_MODE=mongodb
MONGO_URI=mongodb://127.0.0.1:27017/ayuraksha
```

The local-file development store is opt-in. To use it, set `STORAGE_MODE=local` in `backend/.env`. It is disabled in production. Switching between local files and MongoDB does not migrate data automatically.

Optional settings in `backend/.env`:

| Variable | Purpose |
| --- | --- |
| `PORT` | Express port; defaults to `5001`. |
| `CLIENT_URL` | Additional allowed frontend origin for CORS. |
| `GEMINI_API_KEY` | Enables Gemini-backed assistant and wellness features. |
| `GEMINI_MODEL` | Gemini model name used by applicable features. |
| `PYTHON_BIN` | Python executable for OpenCV preprocessing. On Windows, point it to `xray-ml-service/venv/Scripts/python.exe`. |
| `SEED_DEMO_USER` | Set to `true` to create the optional demo user in MongoDB. Keep disabled unless needed for local development. |

`backend/.env` is ignored by Git. The committed `.env.example` files contain placeholders only.

### 3. Set up Python services

Create the X-ray service virtual environment:

**Windows PowerShell:**

```powershell
cd xray-ml-service
python -m venv venv
.\venv\Scripts\Activate.ps1
python -m pip install fastapi uvicorn python-multipart torch torchvision torchxrayvision pillow scikit-image numpy opencv-python-headless
```

**macOS/Linux:**

```bash
cd xray-ml-service
python3 -m venv venv
source venv/bin/activate
python -m pip install fastapi uvicorn python-multipart torch torchvision torchxrayvision pillow scikit-image numpy opencv-python-headless
```

If using the X-ray virtual environment for OCR preprocessing, set `PYTHON_BIN` in `backend/.env` to that environment's Python executable. For example:

```dotenv
PYTHON_BIN=D:\path\to\AyuNexus\xray-ml-service\venv\Scripts\python.exe
```

The first model startup may need to download TorchXRayVision weights. Ensure the Python service can access its model weights before using X-ray inference.

## Run the application

Start each service in its own terminal.

### Terminal 1: MongoDB (only if using local MongoDB)

From the repository root:

```bash
npm run db:up
```

### Terminal 2: X-ray inference service

From `xray-ml-service`:

**Windows PowerShell:**

```powershell
.\venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8001
```

**macOS/Linux:**

```bash
./venv/bin/python -m uvicorn main:app --host 127.0.0.1 --port 8001
```

The service exposes `GET /health` and `POST /predict`. It is intended to be accessed through the protected Express API.

### Terminal 3: Express backend

From the repository root:

```bash
npm run dev:backend
```

The backend runs at `http://127.0.0.1:5001`. A successful MongoDB connection is logged during startup.

### Terminal 4: React frontend

From the repository root:

```bash
npm run dev:frontend
```

Open [http://127.0.0.1:5173](http://127.0.0.1:5173).

Alternatively, `npm run dev` from the repository root starts the frontend and backend together. Start the X-ray service separately if you need X-ray inference.

## Tests and builds

Run the backend tests:

```bash
npm test --prefix backend
```

Run the frontend linter and production build:

```bash
npm run lint --prefix frontend
npm run build
```

The frontend build output is written to `frontend/dist/` and is ignored by Git.

## API overview

All API routes are prefixed with `/api`. The Vite development server proxies `/api` requests to Express.

| Area | Routes | Access |
| --- | --- | --- |
| Authentication | `/auth/register`, `/auth/login`, `/auth/profile` | Registration/login public; profile protected |
| Medical records | `/medical-records`, `/medical-records/extract`, `/medical-records/timeline`, `/medical-records/compare`, `/medical-records/:id` | Protected; records scoped to the authenticated owner |
| Record assistant | `/assistant/records-chat` | Protected |
| Health Insights | `/health-insights/predict`, `/health-insights/options`, `/health-insights/model-info`, `/health-insights/history`, `/health-insights/history/:id` | Prediction supports optional authentication; history and delete require authentication |
| Health-risk assessment | `/health-risk-assessment`, `/health-risk-assessment/latest` | Optional authentication |
| Wellness | `/wellness/food-analyze`, `/wellness/plan`, `/wellness/tracking`, `/wellness/stats`, `/wellness/report-data` | Protected |
| X-ray research | `/xray-research/status`, `/xray-research/predict`, `/xray-research/history`, `/xray-research/history/:id` | Protected; PNG/JPG/JPEG up to 10 MB |

The X-ray `/analyze` route remains as a compatibility alias for `/predict`.

## Data and privacy

- MongoDB collections are managed through Mongoose models, including users, medical records, wellness logs, Health Insights, and X-ray reports.
- Medical records and stored report metadata are associated with the authenticated user. API queries apply user ownership filters.
- Medical report source files are stored on the backend filesystem under `backend/uploads/medical-records/`; MongoDB stores the record and file metadata. Back up this directory separately if you need to retain original files.
- X-ray prediction results and source-file metadata are stored for authenticated users. The uploaded X-ray image is temporary and removed after inference.
- Guest Health Insights are not stored as user history.
- Local JSON data is not imported into MongoDB automatically. Back up existing data and plan a migration separately before changing storage modes.
- Do not commit `.env` files, API keys, database credentials, user records, uploaded reports, or model weights.

## Known limitations

- OCR quality depends on image quality and report layout. Review and correct extracted values before saving.
- The OpenCV preprocessing step requires a working Python interpreter with `opencv-python-headless` installed. If it is unavailable, OCR can fall back to Tesseract on the original image.
- Health Insights and nutrition outputs are educational estimates and have not been established as clinical tools.
- TorchXRayVision scores are uncalibrated model outputs and may not generalize to every scanner, population, or image type. The X-ray feature is research-only and not diagnostic.
- Uploaded medical source files are stored locally by the backend; multi-instance or cloud deployments should use durable, access-controlled object storage.
- Existing local-file data is preserved when switching modes but is not automatically visible in MongoDB.

## Repository layout

```text
backend/              Express API, Mongoose models, OCR and backend tests
  src/controllers/    API controllers
  src/middleware/     JWT authentication and error handling
  src/models/         MongoDB/Mongoose models
  src/routes/         API routes
  src/services/       OCR, AI, ML and wellness services
  test/               Node.js backend tests
  uploads/            Runtime medical report files (Git-ignored)
frontend/             React/Vite user interface
  src/pages/           Application pages
  src/components/      Shared UI components
xray-ml-service/      FastAPI TorchXRayVision service
ml/                   Existing symptom/health ML assets and scripts
```

## License

See [LICENSE](LICENSE).
