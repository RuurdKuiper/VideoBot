# Original capture-quality fixtures

Generated only from mathematical/seeded scene construction; no private media,
external samples, or APIs. Rebuild from the repository root:

~~~sh
python3 scripts/generate-quality-fixtures.py
~~~

Requires Python with NumPy, FFmpeg with libx264, and ffprobe.

All videos are silent H.264 MP4s, 320 × 180, 18 fps, **6.000 seconds / 108
frames**. The same original textured landscape/field-station scene is used
throughout. A small independently moving subject exists even in the steady
camera reference.

| File | Deliberate condition / ground truth |
| --- | --- |
| steady.mp4 | Stationary camera at crop origin x=96, y=54; small local subject movement. |
| smooth-pan.mp4 | Constant horizontal camera motion: x=81+5t, y=54. It travels 30 pixels over six seconds. Camera acceleration is zero. |
| shaky.mp4 | Camera offsets are seeded random values, interpolated every two frames, up to ±12 pixels on each axis. |
| blurred.mp4 | Same stationary reference scene and motion, Gaussian blur sigma=2.7 applied before encoding. |
| dark.mp4 | Same stationary reference; RGB exposure scaled to 17%. |
| overexposed.mp4 | Same stationary reference; RGB scaled by 2.5 and raised by 55/255, producing clipped highlights. |
| moving-subject.mp4 | Stationary camera with a larger moving orange subject; local motion should not by itself be interpreted as camera shake. |
| shaky-ends-steady-middle.mp4 | Jerky camera in [0,1.5) and [4.5,6); **stationary camera in [1.5,4.5)**. Suggested conservative usable core is [2,4]. |
| reference.jpg | Stationary first frame, native 320 × 180. |
| low-resolution.jpg | Same composition at native **80 × 45**, for output-aware scaling/crop checks. |

manifest.json includes measured codec/duration/dimensions, decoded-image
brightness and Laplacian variance, verification-only translation measurements,
and exact per-frame crop origins. The screen displacement of static scene
features has the opposite sign from the change in camera crop origin.

The generator asserts that the encoded blur has much lower Laplacian variance
than the reference, dark/overexposed frames have their intended brightness,
jerky motion differs from the constant pan, local subject motion does not
produce comparable global motion, and the middle core matches the steady
reference after encoding within a small RGB error.

## Interpretation limits

- These are controlled translation fixtures, not a general validation set for
  handheld-video quality. They do not cover camera rotation, zoom, rolling
  shutter, perspective changes, moving water, heat shimmer, strong parallax,
  exposure adaptation, or real motion blur.
- The verification translation estimator is deliberately simple, integer
  block matching. Its pixel shifts are quantized and are not the application
  algorithm or a promise of real-world optical-flow accuracy.
- A still frame cannot establish camera stability. Compare temporal samples
  and use the exact camera transforms/ranges as fixture ground truth.
- All clips are intentionally small. Their nominal 320 × 180 resolution is
  not a positive 1080p quality example. Evaluate temporal/focus tests separately
  from the application's output-resolution policy.
- Encoded bytes can vary across FFmpeg/x264 versions. Seeded source pixels,
  motion, exposure, nominal frame timing, and the asserted relationships are
  reproducible.

## License

These original synthetic fixtures and mathematical compositions are dedicated
to the public domain under
[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).
No supplied Namibia footage or owner-supplied music is included.
