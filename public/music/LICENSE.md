# VideoBot music provenance and permissions

## Standard library: owner-cleared supplied tracks

The project owner explicitly authorized distribution of the original seven
supplied tracks on **2026-11-28**, and requested uploading the twelve additional
supplied tracks on **2026-11-29**. These 19 recordings form the selectable standard
library. The owner described the supplied music as non-proprietary.

Public files are byte-for-byte copies of the supplied MP3s, renamed for browsing.
Display titles are VideoBot aliases, not claims about original composition titles.
The [catalog](catalog.json) records original filenames, creator/source links where
known, metadata provenance, SHA-256 checksums and measured file sizes. The
maintained rename/tag list is `scripts/music-library.json` in the repository.

| Display title | Public file | Supplied creator / collection | Original filename |
| --- | --- | --- | --- |
| Travel Around | `travel-around.mp3` | VideoBot travel collection | `travel-around.mp3` |
| Travel | `travel.mp3` | VideoBot travel collection | `travel.mp3` |
| Holiday | `holiday.mp3` | VideoBot travel collection | `holiday.mp3` |
| Upbeat Funk | `upbeat-funk.mp3` | VideoBot travel collection | `upbeat-funk.mp3` |
| Acoustic | `acoustic.mp3` | VideoBot travel collection | `acoustic.mp3` |
| Emotional | `emotional.mp3` | VideoBot travel collection | `emotional.mp3` |
| Sunset | `sunset.mp3` | VideoBot travel collection | `sunset.mp3` |
| Cinematic Summit | `cinematic-summit.mp3` | APALONBeats | `apalonbeats-epic-epical-epic-cinematic-633810.mp3` |
| Coastal Motion | `coastal-motion.mp3` | AtlasAudio | `atlasaudio-travel-travel-music-576658.mp3` |
| Rise Above | `rise-above.mp3` | leberch | `leberch-epic-uplifting-509714.mp3` |
| Tropical Wanderlust | `tropical-wanderlust.mp3` | SigmaMusicArt | `sigmamusicart-travel-travel-music-619318.mp3` |
| Velvet Evening | `velvet-evening.mp3` | Sub_Clair | `sub_clair-chill-rampb-639134.mp3` |
| Summer Drift | `summer-drift.mp3` | Sub_Clair | `sub_clair-summer-614590.mp3` |
| Epic Expedition | `epic-expedition.mp3` | The_Mountain | `the_mountain-adventure-epic-637113.mp3` |
| Trailblazer | `trailblazer.mp3` | The_Mountain | `the_mountain-travel-adventure-635599.mp3` |
| Across the Horizon | `across-the-horizon.mp3` | The_Mountain | `the_mountain-travel-epic-184144.mp3` |
| Journey Begins | `journey-begins.mp3` | The_Mountain | `the_mountain-travel-promo-158075.mp3` |
| Christmas Sparkle | `christmas-sparkle.mp3` | Tunetank | `tunetank-christmas-347469.mp3` |
| Rock the Road | `rock-the-road.mp3` | ViacheslavStarostin | `viacheslavstarostin-rock-rock-music-642001.mp3` |

"VideoBot travel collection" labels the original seven recordings whose
composer/performer identities were not supplied. New creator credits and
classification details come from supplied filenames and linked publisher
listings. Genre/vibe descriptions are editorial discovery aids; vocal status
is left unknown when unsupported. Tags do not represent an AI listening result.

These files are labeled **Owner-cleared**, not CC0. This notice records the
owner's permission to bundle them in VideoBot; it does not independently verify
licensing provenance or replace underlying creator/platform terms. Original
rights remain with their holders. Refer to each track's linked source listing
for applicable information, including any Content ID registration.

Reproduce unchanged copying and local audio analysis after the setup in
[README.md](README.md):

```sh
.venv-music/bin/python scripts/prepare-music.py
```

## Optional original generated scores

The separate `golden-hour.mp3`, `postcards.mp3`, and `open-road.mp3` files were
synthesized specifically for VideoBot without external samples. They remain
available through `generated-catalog.json` under the separate
[CC0 dedication](GENERATED_LICENSE.md); they are not in the standard catalog.

User-uploaded music and other dependencies have their own provenance/terms.
