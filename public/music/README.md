# Bundled music

The default `catalog.json` contains only the seven owner-supplied MP3s copied
from `music/`: Travel Around (default), Travel, Holiday, Upbeat Funk, Acoustic,
Emotional, and Sunset. See [LICENSE.md](LICENSE.md) for the explicit owner
permission and the distinction between Owner-cleared and a published license.
"VideoBot travel collection" identifies the collection, not a known composer.

Reproduce the unchanged copies and local analysis with:

```sh
python3 scripts/prepare-music.py
```

The script requires numpy and local ffmpeg/ffprobe. It does not read `.env`,
download material, or call an API. SHA-256 values verify unchanged source copies.
`file` is relative to this directory.

Every catalog entry contains a real 240-bin normalized RMS waveform, decoded
duration, local spectral-onset tempo/phase estimates, an evenly spaced beat
grid, and energy measurements. Tempo can have half/double-time ambiguity and
does not establish true downbeats. The first beat and four equal-duration
sections are heuristics, not authored musical markers. Their confidence values
are bounded heuristic scores, not calibrated probabilities. Users should be
able to edit BPM and beat offset, particularly on sparse or changing-tempo music.
Mood tags are editorial hints based on the supplied track names. Rankings also
use measured energy and estimated tempo.

The three optional original synthesized scores remain on disk but are not in
the standard catalog. Their metadata is in `generated-catalog.json`; their
separate CC0 dedication is [GENERATED_LICENSE.md](GENERATED_LICENSE.md). Rebuild
only that optional collection with:

```sh
python3 scripts/generate-music.py
```

That generator writes `generated-catalog.json`, preserving the owner-supplied
standard catalog. Its mathematical instruments and fixed random seeds make the
composition reproducible, while MP3 bytes may vary with encoder versions.
