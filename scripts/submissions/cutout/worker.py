"""Automatic cut-out inference for specimen submissions (plan section 6.1).

Run by `scripts/lib/cutout.ts`, never by hand:

    python -I worker.py <job.json>

The job names the models directory, the models to run and, per photo, the
input file, the output prefix and the output size. For each photo and model
it writes `<prefix>.<model>.png`: the foreground probability as 8-bit grey
at the output size, for the photo rotated upright by its EXIF orientation.
It prints one JSON line per photo with each model's seconds.

Both models must fit GitHub's private runner (8 GB), so the largest steps run
in pieces and the caller starts one process per model.

Only inference lives here. Checks, the owner's policy and image writing are
TypeScript (`src/domain/submissions/cutout.ts`), shared with the future
hosted workflow.

Models (`models.json` beside this file lists files, revisions and checksums):

- `birefnet-dynamic`: BiRefNet Dynamic (PyTorch) as the owner's 3D masking
  pipeline runs it: a coarse pass at 768 px, a crop to probability >= 0.35
  plus a 22% margin (the whole frame when the crop would cover >= 86% of
  it), then a pass at up to 2,304 px per side, aspect preserved.
- `birefnet-general`, `birefnet-lite`: the official ONNX exports, run at
  1,024 x 1,024 with the photo stretched, as upstream does.
"""

import json
import sys
import time
from pathlib import Path

import numpy as np
from PIL import Image, ImageOps

Image.MAX_IMAGE_PIXELS = 120_000_000

MEAN = np.array((0.485, 0.456, 0.406), dtype=np.float32)
STD = np.array((0.229, 0.224, 0.225), dtype=np.float32)


def normalized(image: Image.Image, size: tuple[int, int]) -> np.ndarray:
    """CHW float32, ImageNet-normalized, at `size` (width, height)."""
    pixels = np.asarray(image.resize(size, Image.Resampling.LANCZOS), dtype=np.float32) / 255.0
    return ((pixels - MEAN) / STD).transpose(2, 0, 1)


def resized_plane(prob: np.ndarray, size: tuple[int, int]) -> np.ndarray:
    if prob.shape == (size[1], size[0]):
        return prob
    image = Image.fromarray(np.clip(prob * 65535, 0, 65535).astype(np.uint16))
    return np.asarray(image.resize(size, Image.Resampling.BILINEAR), dtype=np.float32) / 65535.0


class OnnxModel:
    def __init__(self, path: Path) -> None:
        import onnxruntime as ort

        # ONNX Runtime's speed-ups cost gigabytes the hosted runner does not
        # have, and save almost no time here.
        options = ort.SessionOptions()
        options.graph_optimization_level = ort.GraphOptimizationLevel.ORT_DISABLE_ALL
        options.enable_cpu_mem_arena = False
        options.enable_mem_pattern = False
        self.session = ort.InferenceSession(str(path), options, providers=["CPUExecutionProvider"])
        self.input = self.session.get_inputs()[0].name

    def predict(self, image: Image.Image) -> np.ndarray:
        tensor = normalized(image, (1024, 1024))[None]
        logits = self.session.run(None, {self.input: tensor})[-1][0, 0]
        prob = 1.0 / (1.0 + np.exp(-logits.astype(np.float32)))
        return resized_plane(prob, image.size)


def use_less_memory(model) -> None:
    """Run BiRefNet's largest steps in pieces, with the same result.

    As written, the detailed pass needs more memory than the hosted runner's
    8 GB. The model's code is pinned by checksum (`models.json`), so the steps
    replaced here cannot change unnoticed.
    """
    import torch
    import torch.nn.functional as F

    # 1. Swin's windows and tokens are independent, so take some at a time.
    def windowed(attend, size=128):
        def forward(x, mask=None):
            if len(x) <= size:
                return attend(x, mask)
            masks = [None] * len(x) if mask is None else mask.split(size)
            return torch.cat([attend(part, m) for part, m in zip(x.split(size), masks)])

        return forward

    def tokenwise(layer, size=32768):
        return lambda x: torch.cat([layer(part) for part in x.split(size, dim=1)], dim=1)

    # 2. A convolution sums over its input channels, so add groups of them up.
    # The deformable one needs channels x kernel area x photo of scratch space.
    code = sys.modules[type(model).__module__]
    whole = code.deform_conv2d

    def grouped(input, offset, weight, bias=None, size=8, **options):
        parts = zip(input.split(size, dim=1), weight.split(size, dim=1))
        total = sum(whole(part, offset, w, None, **options) for part, w in parts)
        return total if bias is None else total + bias.view(1, -1, 1, 1)

    code.deform_conv2d = grouped

    def pyramid(aspp):
        """ASPPDeformable: mix each branch as it is made, not all five at once."""

        def forward(x):
            branches = [aspp.aspp1, *aspp.aspp_deforms, aspp.global_avg_pool]
            weights = aspp.conv1.weight.split(aspp.in_channelster, dim=1)
            # The pooled branch is one value per channel, so it broadcasts.
            total = sum(F.conv2d(branch(x), w) for branch, w in zip(branches, weights, strict=True))
            return aspp.dropout(aspp.relu(aspp.bn1(total)))

        return forward

    for module in model.modules():
        kind = type(module).__name__
        if kind == "WindowAttention":
            module.forward = windowed(module.forward)
        elif kind == "SwinTransformerBlock":
            module.mlp.forward = tokenwise(module.mlp.forward)
        elif kind == "ASPPDeformable":
            module.forward = pyramid(module)

    # 3. The last step enlarges 96 channels to the photo's size, adds 24 more
    # and mixes them into one. Enlarging and mixing can swap places, so mix
    # first and enlarge a single channel.
    class Mixed(torch.nn.Module):
        def __init__(self, block, weight, bias):
            super().__init__()
            self.block, self.weight, self.bias = block, weight, bias

        def forward(self, x):
            return F.conv2d(self.block(x), self.weight, self.bias)

    class Sum(torch.nn.Module):
        def forward(self, x):
            return x.sum(1, keepdim=True)

    decoder = model.decoder
    (mix,) = decoder.conv_out1
    assert mix.kernel_size == (1, 1)
    detail = decoder.ipt_blk1.conv_out.out_channels
    large, small = mix.weight.split([mix.in_channels - detail, detail], dim=1)
    decoder.decoder_block1 = Mixed(decoder.decoder_block1, large, mix.bias)
    decoder.ipt_blk1 = Mixed(decoder.ipt_blk1, small, None)
    decoder.conv_out1 = Sum()


class DynamicModel:
    def __init__(self, directory: Path) -> None:
        import torch
        from transformers import AutoModelForImageSegmentation

        self.torch = torch
        self.model = (
            AutoModelForImageSegmentation.from_pretrained(
                str(directory), trust_remote_code=True, local_files_only=True
            )
            .eval()
            .float()
        )
        use_less_memory(self.model)

    def scaled(self, image: Image.Image, side: int) -> np.ndarray:
        torch = self.torch
        import torch.nn.functional as F

        width, height = image.size
        scale = min(1.0, side / max(width, height))
        size = (max(1, round(width * scale)), max(1, round(height * scale)))
        tensor = torch.from_numpy(normalized(image, size).copy())
        pad_w, pad_h = (-size[0]) % 32, (-size[1]) % 32
        if pad_w or pad_h:
            tensor = F.pad(tensor, (0, pad_w, 0, pad_h), value=0.0)
        with torch.inference_mode():
            out = self.model(tensor.unsqueeze(0))
            pred = out[-1] if isinstance(out, (tuple, list)) else out
            if isinstance(pred, (tuple, list)):
                pred = pred[-1]
            pred = torch.sigmoid(pred.float())
            if pred.shape[-2:] != tensor.shape[-2:]:
                pred = F.interpolate(pred, size=tensor.shape[-2:], mode="bilinear", align_corners=False)
        return resized_plane(pred[0, 0, : size[1], : size[0]].numpy(), image.size)

    def predict(self, image: Image.Image) -> np.ndarray:
        width, height = image.size
        coarse = self.scaled(image, 768)
        ys, xs = np.nonzero(coarse >= 0.35)
        box = (0, 0, width, height)
        if len(xs):
            x0, x1, y0, y1 = int(xs.min()), int(xs.max()) + 1, int(ys.min()), int(ys.max()) + 1
            dx, dy = max(32, round((x1 - x0) * 0.22)), max(32, round((y1 - y0) * 0.22))
            crop = (max(0, x0 - dx), max(0, y0 - dy), min(width, x1 + dx), min(height, y1 + dy))
            if (crop[2] - crop[0]) * (crop[3] - crop[1]) < 0.86 * width * height:
                box = crop
        full = np.zeros((height, width), dtype=np.float32)
        full[box[1] : box[3], box[0] : box[2]] = self.scaled(image.crop(box), 2304)
        return full


def load_model(name: str, directory: Path, catalogue: dict):
    entry = catalogue[name]
    path = directory / entry["path"]
    if entry["runtime"] == "onnx":
        return OnnxModel(path)
    if entry["runtime"] == "torch":
        return DynamicModel(path)
    raise ValueError(f"Unknown runtime for {name}")


def main() -> None:
    job = json.loads(Path(sys.argv[1]).read_text())
    catalogue = json.loads((Path(__file__).with_name("models.json")).read_text())["models"]
    directory = Path(job["models_dir"])
    models = {name: load_model(name, directory, catalogue) for name in job["models"]}
    for photo in job["photos"]:
        source = ImageOps.exif_transpose(Image.open(photo["input"])).convert("RGB")
        size = (photo["width"], photo["height"])
        seconds = {}
        for name, model in models.items():
            started = time.perf_counter()
            prob = model.predict(source)
            seconds[name] = round(time.perf_counter() - started, 2)
            plane = resized_plane(prob, size)
            Image.fromarray(np.round(np.clip(plane, 0, 1) * 255).astype(np.uint8)).save(
                f"{photo['output']}.{name}.png"
            )
        print(json.dumps({"output": photo["output"], "seconds": seconds}), flush=True)


if __name__ == "__main__":
    main()
