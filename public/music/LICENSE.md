# VideoBot music provenance and permissions

## Standard library: owner-cleared supplied tracks

On **2026-11-28**, the project owner explicitly authorized use and distribution
of the seven MP3 files supplied in the project's `music/` directory as VideoBot's
standard selectable soundtrack collection:

- `travel-around.mp3` — Travel Around (default)
- `travel.mp3` — Travel
- `holiday.mp3` — Holiday
- `upbeat-funk.mp3` — Upbeat Funk
- `acoustic.mp3` — Acoustic
- `emotional.mp3` — Emotional
- `sunset.mp3` — Sunset

The files in `public/music/` are byte-for-byte copies of those supplied files.
The owner described them as non-proprietary and authorized their bundled use
and distribution within VideoBot. This document records that express project
permission. No specific Creative Commons, public-domain, or other third-party
license was supplied for these seven recordings; they are therefore labeled
**Owner-cleared**, rather than CC0.

Composer/performer identities were not supplied. "VideoBot travel collection"
is a collection label, not an artist/composer attribution. Original rights and
any applicable underlying terms remain with their respective holders. This
record does not grant a new general-purpose license to the seven supplied
recordings or independently verify their original licensing provenance.

The checked-in catalog retains SHA-256 checksums and measured file sizes for
provenance. Reproduce copying and local audio analysis with:

```sh
python3 scripts/prepare-music.py
```

## Optional original generated scores

The separate `golden-hour.mp3`, `postcards.mp3`, and `open-road.mp3` files were
originally synthesized specifically for VideoBot without external samples.
They remain available through `generated-catalog.json` and are covered by the
separate [CC0 dedication](GENERATED_LICENSE.md). They are not entries in the
standard `catalog.json`.

User-uploaded music and other dependencies have their own provenance/terms.
