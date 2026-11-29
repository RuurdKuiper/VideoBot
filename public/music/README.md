# Bundled music

The default `catalog.json` contains 19 owner-supplied recordings. Twelve additions
have distinct browsing names, with the original seven IDs/files retained for
saved-project compatibility. See [LICENSE.md](LICENSE.md) for permission and
credits. `scripts/music-library.json` is the maintained source of names, original
filenames, creator/source links, multi-value genres, moods/vibes, types, vocal
status, short descriptions and metadata provenance.

Reproduce byte-for-byte copies and offline annotations from the supplied `music/`
sources (FFmpeg/ffprobe must be installed):

```sh
python3 -m venv .venv-music
.venv-music/bin/pip install -r scripts/requirements-music.txt
.venv-music/bin/python scripts/prepare-music.py
.venv-music/bin/python scripts/test-beat-tracking.py
```

This developer tooling does not read `.env`, upload audio, download models or
call an API. The browser requires none of these Python dependencies. `file` is
relative to this directory. A matching source SHA-256 and rhythm version reuse
the saved annotations; changing the tracker requires a version bump.

Each standard track contains a real 240-bin RMS waveform, decoded duration,
energy, individual beat timestamps and a `rhythm` annotation object:

- `version`, `method`, `sourceHash`, `mode` and heuristic `confidence` identify
  the analysis and unchanged recording.
- `beatStrengths` corresponds one-to-one with `beats`; tall accents are stronger
  spectral onsets, **not identified downbeats or time signatures**.
- `tempo` records local tempo estimates every two seconds. The displayed BPM is
  typical (median beat interval); beat intervals can vary within a song.
- `subdivisions` contains half-beat positions. `evidence=onset` means a nearby
  spectral peak supports that timing; `interpolated` means a derived midpoint.

Preparation uses [librosa's dynamic-programming beat tracker](https://librosa.org/doc/0.11.0/generated/librosa.beat.beat_track.html)
with a [time-varying tempo estimate](https://librosa.org/doc/0.11.0/auto_examples/plot_dynamic_beat.html)
and spectral onsets. Individual positions follow the audio instead of extending
one regular grid across the whole recording. Rhythm confidence is an uncalibrated
signal heuristic. Sparse, syncopated, rubato or vocal-heavy music can still yield
wrong pulse levels or beat positions; half/double-time ambiguity remains.
The four equal-duration section labels are still heuristics, not detected phrases.

Choosing a song only reads stored data and retimes the edit. Cuts prefer nearby
beats/accents but can use half-beats, with bounds, locks and actions taking
priority. Preview and timing share the same offset/loop-adjusted markers. Dotted
markers are interpolated half-beats. BPM/first-beat edits intentionally switch to
a manual grid; Restore analysed beats restores the standard track annotations.
Uploads retain their separate, once-on-import browser tempo/phase estimate and
are labelled estimated rather than tracked. Older projects remain supported.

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
