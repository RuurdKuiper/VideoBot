"""Generate original deterministic, small capture-quality fixtures.

Requires NumPy and ffmpeg/ffprobe. No external assets, API calls, or private files.
Only writes tests/fixtures/quality/. Pixel/motion inputs are deterministic;
encoded bytes may vary with the installed FFmpeg/x264 version.
"""
from __future__ import annotations

import json
import math
import subprocess
from pathlib import Path

import numpy as np


ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "tests" / "fixtures" / "quality"
WIDTH, HEIGHT, FPS, SECONDS = 320, 180, 18, 6
FRAME_COUNT = FPS * SECONDS
WORLD_WIDTH, WORLD_HEIGHT = 512, 288
SEED = 20261128


def rectangle(image, x, y, width, height, color):
    x0, y0 = max(0, int(x)), max(0, int(y))
    x1, y1 = min(image.shape[1], int(x + width)), min(image.shape[0], int(y + height))
    if x1 > x0 and y1 > y0:
        image[y0:y1, x0:x1] = color


def make_world():
    rng = np.random.default_rng(SEED)
    y, x = np.mgrid[:WORLD_HEIGHT, :WORLD_WIDTH]
    image = np.zeros((WORLD_HEIGHT, WORLD_WIDTH, 3), dtype=np.float32)
    blend = np.clip(y / 115, 0, 1)[..., None]
    image[:] = np.array([69, 117, 151]) * (1 - blend) + np.array([145, 177, 183]) * blend
    # Jagged ridges and textured ground produce useful registration features.
    ridge = 105 - 38 * np.exp(-((x - 150) / 65) ** 2) - 24 * np.exp(-((x - 340) / 55) ** 2)
    mountain = (y >= ridge) & (y < 135)
    image[mountain] = [66, 95, 94]
    ground = y >= 132
    texture = rng.normal(0, 8, (WORLD_HEIGHT, WORLD_WIDTH))
    checker = ((x // 11 + y // 9) % 2) * 12 - 6
    soil = np.stack([104 + checker + texture, 112 + checker + texture, 67 + checker + texture], axis=-1)
    image[ground] = soil[ground]
    # Field hut, fence, marker boards, rock clusters, and trees.
    rectangle(image, 222, 119, 91, 57, [156, 125, 76])
    roof = (x >= 215) & (x < 322) & (y >= 104 + np.abs(x - 268) * .25) & (y < 123)
    image[roof] = [79, 57, 43]
    for wx in [233, 260, 287]:
        rectangle(image, wx, 133, 15, 17, [35, 60, 71])
        rectangle(image, wx + 6, 133, 2, 17, [211, 197, 141])
        rectangle(image, wx, 140, 15, 2, [211, 197, 141])
    rectangle(image, 267, 153, 15, 23, [73, 55, 39])
    for fx in range(105, 420, 22):
        rectangle(image, fx, 184, 3, 33, [60, 58, 34])
    rectangle(image, 105, 190, 315, 2, [178, 160, 103])
    rectangle(image, 105, 204, 315, 2, [178, 160, 103])
    for tx, ty in [(148, 101), (358, 96), (398, 117)]:
        rectangle(image, tx, ty, 5, 61, [80, 66, 44])
        canopy = ((x - tx - 2) / 24) ** 2 + ((y - ty - 7) / 31) ** 2 < 1
        image[canopy] = [49, 91, 49]
        branch = canopy & ((x // 4 + y // 5) % 3 == 0)
        image[branch] = [78, 119, 57]
    rectangle(image, 177, 157, 20, 26, [205, 199, 151])
    for by in range(162, 180, 5):
        rectangle(image, 181, by, 12, 2, [55, 70, 49])
    for _ in range(48):
        rx, ry = rng.integers(90, 425), rng.integers(146, 246)
        rectangle(image, rx, ry, rng.integers(3, 8), rng.integers(2, 5),
                  [int(v) for v in rng.integers(73, 160, 3)])
    return np.clip(image, 0, 255).astype(np.uint8)


WORLD = make_world()
JITTER = np.random.default_rng(SEED + 1).uniform(-12, 12, (FRAME_COUNT // 2 + 2, 2))


def camera(kind, frame):
    t = frame / FPS
    if kind == "smooth-pan":
        return 81 + t * 5, 54.0
    if kind in ("shaky", "shaky-ends-steady-middle"):
        if kind == "shaky-ends-steady-middle" and 1.5 <= t < 4.5:
            return 96.0, 54.0
        phase = frame / 2
        i, fraction = int(phase), phase % 1
        offset = JITTER[i] * (1 - fraction) + JITTER[i + 1] * fraction
        return 96 + float(offset[0]), 54 + float(offset[1])
    return 96.0, 54.0


def image_frame(kind, frame):
    t = frame / FPS
    image = WORLD.copy()
    # A moving subject is present even with a fixed camera.
    sx = 187 + 23 * math.sin(t * 1.15)
    sy = 173 + 3 * math.cos(t * 1.4)
    if kind == "moving-subject":
        sx, sy = 215 + 70 * math.sin(t * 1.4), 172
        rectangle(image, sx, sy, 54, 25, [203, 102, 44])
        rectangle(image, sx + 4, sy + 4, 39, 8, [45, 78, 89])
        rectangle(image, sx + 7, sy + 22, 9, 7, [32, 39, 32])
        rectangle(image, sx + 37, sy + 22, 9, 7, [32, 39, 32])
    else:
        rectangle(image, sx, sy, 13, 7, [199, 108, 54])
        rectangle(image, sx + 9, sy - 3, 5, 5, [210, 141, 74])
        rectangle(image, sx + 2, sy + 5, 2, 5, [53, 51, 37])
        rectangle(image, sx + 9, sy + 5, 2, 5, [53, 51, 37])
    # Fractional crop avoids artificial one-pixel stepping in the smooth pan.
    cx, cy = camera(kind, frame)
    ix, iy, dx, dy = int(cx), int(cy), cx % 1, cy % 1
    top = image[iy:iy + HEIGHT, ix:ix + WIDTH].astype(np.float32) * (1 - dx)
    top += image[iy:iy + HEIGHT, ix + 1:ix + WIDTH + 1] * dx
    bottom = image[iy + 1:iy + HEIGHT + 1, ix:ix + WIDTH].astype(np.float32) * (1 - dx)
    bottom += image[iy + 1:iy + HEIGHT + 1, ix + 1:ix + WIDTH + 1] * dx
    result = top * (1 - dy) + bottom * dy
    if kind == "dark":
        result *= .17
    elif kind == "overexposed":
        result = result * 2.5 + 55
    return np.clip(result, 0, 255).astype(np.uint8)


def encode(kind):
    file = OUT / (kind + ".mp4")
    command = ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y",
               "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{WIDTH}x{HEIGHT}",
               "-r", str(FPS), "-i", "pipe:0", "-an"]
    if kind == "blurred":
        command += ["-vf", "gblur=sigma=2.7"]
    command += ["-c:v", "libx264", "-crf", "18", "-preset", "veryfast",
                "-pix_fmt", "yuv420p", "-movflags", "+faststart",
                "-metadata", "creation_time=2026-11-28T12:00:00Z", str(file)]
    process = subprocess.Popen(command, stdin=subprocess.PIPE)
    try:
        for frame in range(FRAME_COUNT):
            process.stdin.write(image_frame(kind, frame).tobytes())
    finally:
        process.stdin.close()
    if process.wait():
        raise RuntimeError("FFmpeg failed for " + kind)
    return file


def probe(file):
    return json.loads(subprocess.check_output(
        ["ffprobe", "-v", "quiet", "-show_streams", "-show_format", "-of", "json", str(file)]))


def decoded_frames(file):
    raw = subprocess.check_output(["ffmpeg", "-v", "error", "-i", str(file),
                                   "-f", "rawvideo", "-pix_fmt", "rgb24", "pipe:1"])
    return np.frombuffer(raw, dtype=np.uint8).reshape((-1, HEIGHT, WIDTH, 3))


def brightness_and_sharpness(frame):
    gray = frame.astype(np.float32).mean(axis=2) / 255
    laplacian = 4 * gray[1:-1, 1:-1] - gray[:-2, 1:-1] - gray[2:, 1:-1] - gray[1:-1, :-2] - gray[1:-1, 2:]
    return {"meanBrightness": round(float(gray.mean()), 6),
            "laplacianVariance": round(float(laplacian.var()), 8)}


def motion_measure(frames):
    # Measure global image translation on a reduced texture-rich crop.
    gray = frames[::6, ::2, ::2].astype(np.float32).mean(axis=3)
    shifts, errors = [], []
    margin = 12
    for a, b in zip(gray, gray[1:]):
        reference = a[margin:-margin, margin:-margin]
        best = (float("inf"), 0, 0)
        for dy in range(-10, 11):
            for dx in range(-10, 11):
                candidate = b[margin + dy:b.shape[0] - margin + dy,
                              margin + dx:b.shape[1] - margin + dx]
                error = float(np.abs(reference - candidate).mean())
                if error < best[0]:
                    best = (error, dx, dy)
        errors.append(best[0])
        shifts.append([best[1] * 2, best[2] * 2])
    velocity = np.array(shifts, dtype=np.float32)
    return {"meanTranslationPixelsPerThirdSecond": round(float(np.linalg.norm(velocity, axis=1).mean()), 4),
            "meanTranslationChangePixels": round(float(np.linalg.norm(np.diff(velocity, axis=0), axis=1).mean()), 4),
            "meanRegistrationError": round(float(np.mean(errors)), 4)}


def write_stills():
    base = image_frame("steady", 0).tobytes()
    for name, size in [("reference.jpg", "320:180"), ("low-resolution.jpg", "80:45")]:
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24",
                        "-s", f"{WIDTH}x{HEIGHT}", "-i", "pipe:0", "-frames:v", "1",
                        "-vf", "scale=" + size, "-q:v", "2", "-update", "1", str(OUT / name)],
                       input=base, check=True)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    kinds = ["steady", "smooth-pan", "shaky", "blurred", "dark", "overexposed",
             "moving-subject", "shaky-ends-steady-middle"]
    rows = []
    decoded = {}
    steady_frames = None
    for kind in kinds:
        file = encode(kind)
        metadata = probe(file)
        stream = next(s for s in metadata["streams"] if s["codec_type"] == "video")
        assert stream["codec_name"] == "h264"
        assert (stream["width"], stream["height"]) == (WIDTH, HEIGHT)
        assert abs(float(stream["duration"]) - SECONDS) < .001
        frames = decoded_frames(file)
        assert len(frames) == FRAME_COUNT
        first = brightness_and_sharpness(frames[0])
        row = {"file": file.name, "width": WIDTH, "height": HEIGHT, "fps": FPS,
               "duration": float(stream["duration"]), "codec": stream["codec_name"],
               "audio": False, "bytes": file.stat().st_size, "measuredFirstFrame": first}
        if kind in ("steady", "smooth-pan", "shaky", "moving-subject", "shaky-ends-steady-middle"):
            row["measuredMotion"] = motion_measure(frames)
            row["cameraGroundTruth"] = [{"time": round(i / FPS, 6), "x": round(camera(kind, i)[0], 4),
                                        "y": round(camera(kind, i)[1], 4)} for i in range(FRAME_COUNT)]
        if kind == "shaky-ends-steady-middle":
            row["groundTruthRanges"] = [
                {"start": 0, "end": 1.5, "camera": "jerky"},
                {"start": 1.5, "end": 4.5, "camera": "stationary"},
                {"start": 4.5, "end": 6, "camera": "jerky"}]
            row["suggestedSteadyCore"] = {"start": 2, "end": 4}
            core_start, core_end = FPS * 2, FPS * 4
            difference = float(np.abs(frames[core_start:core_end].astype(np.int16)
                                      - steady_frames[core_start:core_end].astype(np.int16)).mean())
            assert difference < 3
            row["steadyCoreMeanAbsolutePixelDifferenceFromSteady"] = round(difference, 4)
        if kind == "steady":
            steady_frames = frames
        rows.append(row)
        decoded[kind] = first
    write_stills()
    assert decoded["blurred"]["laplacianVariance"] < decoded["steady"]["laplacianVariance"] * .15
    assert decoded["dark"]["meanBrightness"] < .12
    assert decoded["overexposed"]["meanBrightness"] > .8
    motion = {r["file"]: r.get("measuredMotion") for r in rows}
    assert motion["shaky.mp4"]["meanTranslationChangePixels"] > motion["smooth-pan.mp4"]["meanTranslationChangePixels"] * 3
    assert motion["moving-subject.mp4"]["meanTranslationChangePixels"] < motion["shaky.mp4"]["meanTranslationChangePixels"] * .3
    total = sum(r["bytes"] for r in rows)
    assert total < 5 * 1024 * 1024
    manifest = {"generator": "scripts/generate-quality-fixtures.py", "seed": SEED,
                "license": "CC0-1.0", "worldDimensions": [WORLD_WIDTH, WORLD_HEIGHT],
                "cameraCropBase": [96, 54], "videoBytes": total, "fixtures": rows,
                "stills": [{"file": "reference.jpg", "width": 320, "height": 180},
                           {"file": "low-resolution.jpg", "width": 80, "height": 45}]}
    (OUT / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
    print(json.dumps({"files": len(rows), "videoBytes": total,
                      "motion": motion, "imageMetrics": decoded}, indent=2))


if __name__ == "__main__":
    main()
