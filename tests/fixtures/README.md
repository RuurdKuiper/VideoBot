# Original generated test media

Rebuild with `python3 scripts/generate-fixtures.py` (numpy, ffmpeg, ffprobe).
These small fixtures contain only generated geometry, color patterns, and sine
waves. They contain no personal media or third-party samples.

- `landscape-audio.mp4`: 320 x 180, four seconds, H.264/AAC, a 440 Hz tone.
  Corner markers in encoded orientation: red top-left, blue top-right,
  green bottom-left, yellow bottom-right, with a white center cross.
- `portrait-rotation.mp4`: the same coded 320 x 180 content, copied without
  re-encoding and carrying a +90 degree display rotation. Presentation is
  portrait (180 x 320). It intentionally tests metadata-dependent orientation.
- `silent.mp4`: color markers, 320 x 180, four seconds, H.264, no audio track.
- `variable-frame-rate.mp4`: 320 x 180, four seconds, H.264. The first two seconds
  sample at 10 fps and the last two at 30 fps. Test actual timestamps rather than
  reconstructing source positions from average FPS.
- `coast.mp4`: an original moving illustrated coast, 640 x 360, four seconds,
  H.264/AAC with 440 Hz source audio. A copy is used as public demo media.

`manifest.json` records ffprobe measurements including rotation and observed
presentation-timestamp intervals. Encoding bytes may differ by ffmpeg version.

The generated test clips and original SVG demo illustrations are dedicated to
the public domain under CC0 1.0 Universal, to the extent possible under law:
https://creativecommons.org/publicdomain/zero/1.0/
