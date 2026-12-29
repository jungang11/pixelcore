"""선택 설치한 CPU 모델만 사용한다. 그림은 로컬에 남는다."""
import hashlib
import pathlib
import sys
import urllib.request

command, file, digest, *args = sys.argv[1:]
model = pathlib.Path(file)
if command == "fetch":
    with urllib.request.urlopen(args[0], timeout=120) as response, model.open("xb") as out:
        while chunk := response.read(1024 * 1024):
            out.write(chunk)
with model.open("rb") as stream:
    if hashlib.file_digest(stream, "sha256").hexdigest() != digest:
        sys.exit("Invalid model SHA-256. Remove matte and reinstall.")
if command == "fetch":
    sys.exit(0)

import numpy as np
import onnxruntime as ort
from PIL import Image

options = ort.SessionOptions()
options.intra_op_num_threads = 2
options.inter_op_num_threads = 1
net = ort.InferenceSession(str(model), sess_options=options, providers=["CPUExecutionProvider"])
port = net.get_inputs()[0]
size = port.shape[-1] if isinstance(port.shape[-1], int) else 1024
image = Image.open(args[0]).convert("RGB")
w, h = image.size
scale = size / max(w, h)
nw, nh = max(1, round(w * scale)), max(1, round(h * scale))
x, y = (size - nw) // 2, (size - nh) // 2
canvas = Image.new("RGB", (size, size))
canvas.paste(image.resize((nw, nh), Image.Resampling.BILINEAR), (x, y))
tensor = np.asarray(canvas, dtype=np.float32).transpose(2, 0, 1)[None] / 255
result = net.run(None, {port.name: tensor})[0][0, 0, y:y+nh, x:x+nw]
mask = Image.fromarray((np.clip(result, 0, 1) * 255).round().astype(np.uint8))
with open(args[1], "xb") as out:
    mask.resize((w, h), Image.Resampling.BILINEAR).save(out, format="PNG")
