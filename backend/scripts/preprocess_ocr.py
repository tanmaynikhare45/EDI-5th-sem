import sys
import json
import os
import cv2
import numpy as np


def preprocess_for_ocr(input_path, output_path):
    img = cv2.imread(input_path)
    if img is None:
        raise ValueError(f"Could not read image at {input_path}")

    orig_h, orig_w = img.shape[:2]
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)

    # Measure sharpness (Laplacian variance) before enhancement
    blur_score = float(cv2.Laplacian(gray, cv2.CV_64F).var())

    # Upscale small scans so OCR reads small lab table fonts reliably
    scale = 1.0
    if max(orig_h, orig_w) < 1400:
        scale = min(2.0, 1600.0 / max(orig_h, orig_w))
        gray = cv2.resize(gray, None, fx=scale, fy=scale, interpolation=cv2.INTER_CUBIC)

    # Mild denoising preserving text edges
    denoised = cv2.fastNlMeansDenoising(gray, None, h=8, templateWindowSize=7, searchWindowSize=21)

    # Local contrast enhancement (CLAHE) for uneven scan lighting
    clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
    enhanced = clahe.apply(denoised)

    # Gentle sharpening kernel
    kernel = np.array([[0, -0.5, 0], [-0.5, 3.0, -0.5], [0, -0.5, 0]], dtype=np.float32)
    sharpened = cv2.filter2D(enhanced, -1, kernel)

    cv2.imwrite(output_path, sharpened)

    return {
        "success": True,
        "output_path": output_path,
        "original_width": int(orig_w),
        "original_height": int(orig_h),
        "scale_applied": round(scale, 2),
        "blur_variance": round(blur_score, 2),
        "low_sharpness": blur_score < 60.0,
    }


if __name__ == "__main__":
    if len(sys.argv) < 3:
        print(json.dumps({"success": False, "error": "Usage: preprocess_ocr.py <input> <output>"}))
        sys.exit(1)

    try:
        stats = preprocess_for_ocr(sys.argv[1], sys.argv[2])
        print(json.dumps(stats))
    except Exception as exc:
        print(json.dumps({"success": False, "error": str(exc)}))
        sys.exit(1)
