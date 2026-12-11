
import torch
import torchxrayvision as xrv

print("Loading TorchXRayVision DenseNet121...", flush=True)

model = xrv.models.DenseNet(
    weights="densenet121-res224-all"
)

model.eval()

print("\nSUCCESS: Model loaded!", flush=True)
print("PyTorch version:", torch.__version__)
print("Number of findings:", len(model.pathologies))

print("\nSupported findings:")
for finding in model.pathologies:
    print("-", finding)
