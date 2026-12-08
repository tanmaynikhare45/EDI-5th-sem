import sys
import os
import json
import base64
import cv2
import numpy as np


def encode_png_b64(img_array):
    ok, buf = cv2.imencode(".png", img_array)
    if not ok:
        raise ValueError("Failed to encode processed PNG")
    return "data:image/png;base64," + base64.b64encode(buf.tobytes()).decode("ascii")


def inspect_xray(input_path, model_path):
    img = cv2.imread(input_path, cv2.IMREAD_UNCHANGED)
    if img is None:
        raise ValueError("Could not decode uploaded image")

    height, width = img.shape[:2]
    channels = 1 if len(img.shape) == 2 else img.shape[2]

    if channels == 1:
        gray = img
    elif channels == 4:
        gray = cv2.cvtColor(img, cv2.COLOR_BGRA2GRAY)
    else:
        gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)

    # Resize previews to max 512px width for fast, clean UI inspection
    max_dim = 512
    scale = min(1.0, float(max_dim) / max(height, width))
    if scale < 1.0:
        preview_gray = cv2.resize(
            gray,
            (max(1, int(width * scale)), max(1, int(height * scale))),
            interpolation=cv2.INTER_AREA,
        )
    else:
        preview_gray = gray

    # Real OpenCV image telemetry
    mean_intensity = float(np.mean(gray))
    contrast_std = float(np.std(gray))
    sharpness_var = float(cv2.Laplacian(gray, cv2.CV_64F).var())
    min_val, max_val = int(np.min(gray)), int(np.max(gray))

    # CLAHE contrast enhancement
    clahe = cv2.createCLAHE(clipLimit=2.5, tileGridSize=(8, 8))
    enhanced = clahe.apply(preview_gray)

    # Sobel gradient magnitude for structural boundary visualization
    gx = cv2.Sobel(enhanced, cv2.CV_64F, 1, 0, ksize=3)
    gy = cv2.Sobel(enhanced, cv2.CV_64F, 0, 1, ksize=3)
    mag = np.sqrt(gx ** 2 + gy ** 2)
    mag_norm = np.uint8(np.clip((mag / (np.max(mag) + 1e-6)) * 255.0, 0, 255))

    # Heuristic grayscale check for color images
    is_near_grayscale = True
    if channels >= 3:
        bgr = img[:, :, :3].astype(np.int16)
        rg_diff = np.mean(np.abs(bgr[:, :, 2] - bgr[:, :, 1]))
        gb_diff = np.mean(np.abs(bgr[:, :, 1] - bgr[:, :, 0]))
        is_near_grayscale = bool(rg_diff < 8.0 and gb_diff < 8.0)

    model_exists = os.path.exists(model_path)

    quality_notes = []
    if width < 224 or height < 224:
        quality_notes.append("Resolution is below 224x224 px; higher-resolution radiographs are recommended.")
    if contrast_std < 30.0:
        quality_notes.append("Low tonal contrast detected; CLAHE enhancement applied in preview.")
    if not is_near_grayscale:
        quality_notes.append("Image contains significant RGB color channels; chest radiographs are typically grayscale.")
    if not quality_notes:
        quality_notes.append("Image meets basic resolution and tonal contrast checks for research preprocessing.")

    return {
        "success": True,
        "prototypeMode": True,
        "modelAvailable": model_exists,
        "gradCamAvailable": False,
        "modelStatus": (
            "No clinically validated chest X-ray diagnostic weights are installed in ml/artifacts. "
            "Predictions and Grad-CAM heatmaps are intentionally disabled rather than fabricated."
        ),
        "telemetry": {
            "width": int(width),
            "height": int(height),
            "channels": int(channels),
            "nearGrayscale": is_near_grayscale,
            "meanIntensity": round(mean_intensity, 2),
            "contrastStd": round(contrast_std, 2),
            "dynamicRange": [min_val, max_val],
            "sharpnessVariance": round(sharpness_var, 2),
            "qualityNotes": quality_notes,
        },
        "previews": {
            "original": encode_png_b64(preview_gray),
            "claheEnhanced": encode_png_b64(enhanced),
            "structuralEdges": encode_png_b64(mag_norm),
        },
        "disclaimer": (
            "Experimental Research Prototype Only — Not Diagnostic. Do not use for clinical decision-making."
        ),
    }


if __name__ == "__main__":
    if len(sys.argv) < 3:
        print(json.dumps({"success": False, "error": "Usage: xray_research_inspect.py <image_path> <model_path>"}))
        sys.exit(1)
    try:
        result = inspect_xray(sys.argv[1], sys.argv[2])
        print(json.dumps(result))
    except Exception as exc:
        print(json.dumps({"success": False, "error": str(exc)}))
        sys.exit(1)
