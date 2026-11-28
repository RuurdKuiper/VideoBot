# VideoBot implementation evidence

Recorded on 2026-11-28. These are measured results from the available macOS computer, not guarantees for every device.

## Application checks

- TypeScript compilation and static Vite production build passed.
- 22 unit tests cover source/timeline clocks, capture chronology, footage capacity, overlapping windows, required media, locked shots, source bounds, revision conflicts, caption changes, style preservation, local beat detection, budget reservations, incomplete/unreadable API responses, and secret-free structured requests.
- Chrome browser tests passed for mixed sample import, manual captions, locks, playback controls, H.264/AAC export, project download/reopen, capture-date preservation, video rotation, variable frame rates, silent sources, original audio, a synthetic 500-item cap, deduplication, refresh/retiming, and cancellation.
- The main mixed sample workflow also passed in installed Microsoft Edge.
- The AAC WebAssembly fallback exported successfully with native AudioEncoder removed and crossOriginIsolated=false.
- The direct-to-file code path produced a valid H.264/AAC MP4 using a test file-handle implementation that honors random-access writes. Native file-picker interaction remains user-driven.

## Actual source and output verification

A small Namibia sample, rather than the full trip, was imported through the browser:

- Three JPEGs and two actual iPhone HEVC MOVs, including portrait rotation and HDR metadata.
- Photo capture dates and video container dates were recognized.
- One supplied MP3 was uploaded and analyzed locally.
- Luna analyzed the images/video samples; Sol generated a story.
- The full automatic pipeline produced a 1920 x 1080 H.264/AAC MP4.
- A live chat request changed the first caption.
- Re-running cached analysis made no new API requests.
- The downloaded project contained no API key; reloading cleared the in-memory key.

The resulting test film is stored locally at artifacts/namibia-small-test.mp4. It has 12.000 seconds of video; the container includes about 0.031 seconds of AAC encoder padding. Screenshots and the saved project are in the ignored artifacts/ folder. Personal footage, screenshots, and test exports are not published.

Live test spending recorded so far:

| Test | Requests | Estimated actual token cost |
| --- | --- | --- |
| Initial single-photo structured vision smoke test | 1 | US$0.0000457 |
| Small real Namibia browser workflow, including chat | 7 | US$0.0099035 |
| Total | 8 | US$0.0099492 |

The local guarded test ledger is artifacts/api-test-usage.json. Costs use the configured standard token rates; account billing may differ.

The generated video fixtures cover an H.264/AAC landscape clip, a rotation-metadata portrait clip, a silent clip, and a genuine variable-frame-rate clip. Browser-exported frames were compared with FFmpeg's correctly oriented reference frames. Mean absolute RGB error ranged from about 4.1 to 8.7 / 255 after encoding/resizing. Audio RMS was approximately 0.0375 for source-audio segments and zero for silent segments in an original-sound-only export. The output video duration was exactly 12 seconds. Reproduce with python3 scripts/verify-exports.py after the fixture browser test.

## Five-minute 1080p benchmark

Used only the tiny generated demo trip: three original SVG images and one four-second video. No AI calls or full personal collection processing.

| Measurement | Result |
| --- | --- |
| Output | H.264 video and AAC audio in MP4 |
| Video duration | 300.000 seconds |
| Dimensions | 1920 x 1080 |
| Frame rate | 30 fps |
| Render time | 38.2 seconds |
| File size | 20,693,536 bytes |
| API spend | US$0 |

This primarily measures composition and encoding of a small set of images/short footage. It does not establish performance for five minutes assembled from hundreds of long 4K clips.

## Bundled music

Seven owner-supplied tracks are the standard catalog. Their copied bytes/checksums were verified; all have measured durations and real RMS waveforms. Beat/phase estimates have moderate heuristic confidence and are editable. Their permissions are recorded in public/music/LICENSE.md.

## Known boundaries

- Initial browser target is desktop Chrome/Edge. Safari/mobile have not been qualified.
- HEVC and other codecs depend on browser and hardware decoding support.
- HEIC/RAW inputs are not given a universal decoder; unsupported images are marked for conversion.
- HDR input is composited to SDR. Color appearance has not been professionally calibrated or validated for HDR delivery.
- Sampling can miss brief events. Dense inspection and must-use controls help, but this is not native full-video understanding.
- Musical downbeats/sections and uploaded-track tempo are estimates; changing-tempo and syncopated music can need manual correction.
- Preview playback/seek is approximate; export uses explicit timestamps.
- Local project storage can be evicted; downloaded projects require original-file relinking.
- Large exports can need direct-to-file output. 4K/60fps and hour-long films are configurable but are not performance-qualified.
- Direct Apple album access and Safari/mobile work remain deferred as agreed.

## Deployment

### Media-removal and quality-context follow-up

Implemented an always-visible top-right remove cross for included, excluded, and unsupported media. Removal clears dependent timeline uses and stale story/output state while keeping original files. Undo restores media, shots, locks, and story; import history prevents undoing a removal past the 500-item limit after later imports. Removed-media history survives project serialization; detailed analysis sample images are omitted from exported removal snapshots too.

The planner now receives existing sparse-image quality scores plus source/output dimensions. It is instructed to prefer clearer equivalent takes, explain weaker unique-moment trade-offs, and treat camera stability as unassessed. This is a context/prompt improvement, not a measured temporal-quality detector or a claim that automatic quality filtering is complete.

Follow-up validation: 30 unit tests passed, including removal/Undo, story invalidation, legacy project compatibility, reopened history, usage preservation, the import limit, and quality evidence. Targeted Chrome tests cover photo/video removal, Undo followed by actual export, unsupported-media removal, and undoing a later import. No paid AI calls were made for this update.

Repository created: https://github.com/RuurdKuiper/VideoBot

Published site: https://ruurdkuiper.github.io/VideoBot/

GitHub Actions run 46147507843 passed build, 22 unit tests, the distribution secret/private-file scan, and Pages deployment. The initial deployment reached Pages before the new site's configuration was enabled; rerunning the deployment after enablement succeeded.

Hosted smoke test in Chrome 158.0.8127.37:

- HTTP 200 and a functioning interface.
- Standard catalog contains Travel Around, Travel, Holiday, Upbeat Funk, Acoustic, Emotional, and Sunset.
- No left-sidebar footer; settings/cleanup remain in the header dialog.
- Mixed demo import and a real 20.000-second H.264/AAC MP4 export passed on the hosted production build.
- No browser page errors.
- The .env path returned HTTP 404.
- No API calls or credits were used for deployment verification.

Detailed local evidence is in artifacts/deployment-verification.json and artifacts/deployed-demo.mp4 (ignored by Git).
