from contextlib import asynccontextmanager
import io
import os
from typing import Any, Dict, List

from fastapi import FastAPI, File, HTTPException, UploadFile
import numpy as np
from PIL import Image, UnidentifiedImageError
import torch
import torchvision
import torchxrayvision as xrv

MODEL_WEIGHTS = "densenet121-res224-all"
MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024  # 10 MB
ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png"}
ALLOWED_MIME_TYPES = {"image/jpeg", "image/jpg", "image/png"}

NON_DIAGNOSTIC_DISCLAIMER = (
    "Research-only output: TorchXRayVision DenseNet121 raw scores are uncalibrated model outputs, "
    "NOT calibrated clinical probabilities and NOT a medical diagnosis."
)

model_state: Dict[str, Any] = {
    "model": None,
    "device": "cpu",
    "weights": MODEL_WEIGHTS,
    "pathologies": [],
    "loaded": False,
    "error": None,
}


def load_xray_model() -> None:
    try:
        device = torch.device("cpu")
        model = xrv.models.DenseNet(weights=MODEL_WEIGHTS)
        model.eval()
        model.to(device)

        model_state["model"] = model
        model_state["device"] = str(device)
        model_state["pathologies"] = list(model.pathologies)
        model_state["loaded"] = True
        model_state["error"] = None
    except Exception as exc:
        model_state["model"] = None
        model_state["loaded"] = False
        model_state["error"] = str(exc)
        raise


@asynccontextmanager
async def lifespan(_app: FastAPI):
    load_xray_model()
    yield
    model_state["model"] = None
    model_state["loaded"] = False


app = FastAPI(
    title="AyuNexus AI Chest X-ray Research Service",
    description="Internal TorchXRayVision DenseNet121 inference service (CPU, non-diagnostic).",
    version="1.0.0",
    lifespan=lifespan,
)


def preprocess_xray_bytes(image_bytes: bytes) -> torch.Tensor:
    try:
        with Image.open(io.BytesIO(image_bytes)) as pil_img:
            pil_img.load()
            gray_img = pil_img.convert("L")
            img_np = np.array(gray_img, dtype=np.float32)
    except (UnidentifiedImageError, OSError, ValueError) as exc:
        raise HTTPException(status_code=400, detail=f"Invalid or corrupted image file: {exc}") from exc

    if img_np.ndim != 2 or img_np.shape[0] < 16 or img_np.shape[1] < 16:
        raise HTTPException(status_code=400, detail="Image dimensions are too small for X-ray analysis.")

    # Official TorchXRayVision preprocessing: normalize [-1024, 1024], channel-first, center crop, resize 224x224
    normalized = xrv.datasets.normalize(img_np, maxval=255)
    channel_first = normalized[None, :, :]  # (1, H, W)
    transform = torchvision.transforms.Compose(
        [
            xrv.datasets.XRayCenterCrop(),
            xrv.datasets.XRayResizer(224),
        ]
    )
    resized = transform(channel_first)
    tensor = torch.from_numpy(resized).unsqueeze(0).to(torch.float32)  # (1, 1, 224, 224)
    return tensor


@app.get("/health")
def health_check() -> Dict[str, Any]:
    if not model_state["loaded"] or model_state["model"] is None:
        return {
            "status": "degraded",
            "model_loaded": False,
            "model_name": model_state["weights"],
            "device": model_state["device"],
            "num_findings": 0,
            "supported_findings": [],
            "error": model_state["error"],
        }

    return {
        "status": "ok",
        "model_loaded": True,
        "model_name": model_state["weights"],
        "device": model_state["device"],
        "pytorch_version": torch.__version__,
        "torchxrayvision_version": xrv.__version__,
        "num_findings": len(model_state["pathologies"]),
        "supported_findings": model_state["pathologies"],
        "disclaimer": NON_DIAGNOSTIC_DISCLAIMER,
    }


@app.post("/predict")
async def predict_xray(file: UploadFile = File(...)) -> Dict[str, Any]:
    if not model_state["loaded"] or model_state["model"] is None:
        raise HTTPException(status_code=503, detail="Chest X-ray model is not loaded.")

    filename = file.filename or ""
    ext = os.path.splitext(filename)[1].lower()
    content_type = (file.content_type or "").lower()

    if ext not in ALLOWED_EXTENSIONS or (content_type and content_type not in ALLOWED_MIME_TYPES):
        raise HTTPException(
            status_code=400,
            detail="Unsupported file type. Only JPG, JPEG, and PNG images are accepted.",
        )

    image_bytes = await file.read()
    if not image_bytes:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")

    if len(image_bytes) > MAX_FILE_SIZE_BYTES:
        raise HTTPException(
            status_code=400,
            detail="File exceeds the maximum allowed size of 10 MB.",
        )

    input_tensor = preprocess_xray_bytes(image_bytes)

    try:
        model = model_state["model"]
        with torch.no_grad():
            outputs = model(input_tensor.to(model_state["device"]))
        raw_scores = outputs[0].detach().cpu().numpy().tolist()
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Model inference failed: {exc}") from exc

    findings: List[Dict[str, Any]] = []
    for label, score in zip(model_state["pathologies"], raw_scores):
        findings.append(
            {
                "finding": label,
                "score": round(float(score), 6),
            }
        )

    findings.sort(key=lambda item: item["score"], reverse=True)

    return {
        "success": True,
        "model_name": model_state["weights"],
        "device": model_state["device"],
        "num_findings": len(findings),
        "score_type": "raw_uncalibrated_model_output",
        "score_explanation": (
            "Scores are raw TorchXRayVision DenseNet121 model outputs (not calibrated probabilities "
            "and not clinical diagnoses)."
        ),
        "findings": findings,
        "disclaimer": NON_DIAGNOSTIC_DISCLAIMER,
    }
