"""Verify actual browser-exported frames and audio against generated fixture sources."""
import array
import json
import math
import subprocess
from pathlib import Path


def ffprobe(file):
    return json.loads(subprocess.check_output(
        ['ffprobe', '-v', 'quiet', '-show_streams', '-show_format', '-of', 'json', str(file)]))


def rgb_frame(file, time, filters):
    return subprocess.check_output(['ffmpeg', '-v', 'error', '-ss', str(time), '-i', str(file),
                                   '-vf', filters, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1'])


project = json.loads(Path('artifacts/fixtures.videobot.json').read_text())
movie = Path('artifacts/browser-fixtures.mp4')
info = ffprobe(movie)
video = next(s for s in info['streams'] if s['codec_type'] == 'video')
width, height = video['width'], video['height']
audio = array.array('f')
audio.frombytes(subprocess.check_output(['ffmpeg', '-v', 'error', '-i', str(movie),
                                        '-f', 'f32le', '-ac', '1', '-ar', '8000', 'pipe:1']))
rows = []
for shot in project['shots']:
    asset = next(a for a in project['assets'] if a['id'] == shot['assetId'])
    start, duration = shot['timelineStart'], shot['duration']
    chunk = audio[round((start + .2) * 8000):round((start + min(duration - .2, 1)) * 8000)]
    rms = math.sqrt(sum(v * v for v in chunk) / max(1, len(chunk)))
    assert rms > .005 if asset['hasAudio'] else rms < .001, (asset['name'], rms)
    scale = min(width / asset['width'], height / asset['height'])
    w, h = round(asset['width'] * scale), round(asset['height'] * scale)
    x, y = round((width - w) / 2), round((height - h) / 2)
    # Inset a few pixels to avoid interpolation at the contain/background boundary.
    margin = 4
    exported = rgb_frame(movie, start + duration / 2,
                         f'crop={w-2*margin}:{h-2*margin}:{x+margin}:{y+margin},scale=64:64')
    expected = rgb_frame(Path('tests/fixtures') / asset['name'], shot['sourceIn'] + duration / 2,
                        f'scale={w}:{h},crop={w-2*margin}:{h-2*margin}:{margin}:{margin},scale=64:64')
    assert len(exported) == len(expected) == 64 * 64 * 3
    mae = sum(abs(a - b) for a, b in zip(exported, expected)) / len(expected)
    assert mae < 12, (asset['name'], 'Orientation/composition mismatch', mae)
    rows.append({'fixture': asset['name'], 'audioRMS': round(rms, 6),
                 'frameMeanAbsoluteError': round(mae, 3), 'rotation': asset.get('rotation')})
report = {'videoDuration': video['duration'], 'videoCodec': video['codec_name'],
          'audioCodec': next(s['codec_name'] for s in info['streams'] if s['codec_type'] == 'audio'),
          'fixtures': rows}
Path('artifacts/export-verification.json').write_text(json.dumps(report, indent=2))
print(json.dumps(report, indent=2))
