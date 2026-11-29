# Bundled music

The default `catalog.json` contains 19 owner-supplied recordings. Twelve additions
have distinct browsing names, with the original seven IDs/files retained for
saved-project compatibility. See [LICENSE.md](LICENSE.md) for permission and
credits. `scripts/music-library.json` is the maintained source of names, original
filenames, creator/source links, multi-value genres, moods/vibes, types, vocal
status, short descriptions and metadata provenance.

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
Genre/vibe/type tags are editorial hints based on supplied names and linked
publisher listings, with their basis recorded per track. Unconfirmed vocals
remain unknown. These tags are shown and filterable in Music, sent to AI story
and chat planning, and used with measured energy/tempo by local recommendations.
Christmas music is downranked for generic vacations unless the brief requests it.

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
