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

Nineteen owner-supplied tracks are the standard catalog (expanded from seven on 2026-11-29). Their copied bytes/checksums were verified; all have measured durations and real RMS waveforms. Beat/phase estimates have moderate heuristic confidence and are editable. Their permissions are recorded in public/music/LICENSE.md.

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

## Editorial quality, framing, music, and settings follow-up

Local verification on 2026-11-28:

- **51 unit tests passed.** Covers strict AI response contracts, measured/unknown quality states, cropped output enlargement, quality overrides, usable ranges, protected action endpoints, frame-rate/beat changes, repeated sources with locks, creative-order preservation, legacy projects, manual/chat trim rejection, soundtrack recommendations and manual-choice retention.
- **14 default Chrome browser tests passed.** Includes the existing media/persistence/codec/export flows plus settings refresh, free temporal checks, actual portrait-crop export, automatic/manual music, parallel analysis and cache reuse. The longer benchmark is skipped in the default run and passed separately.
- Type/build, whitespace checks and the distribution secret/private-file scan passed. Vite still reports the existing large media-engine/AAC bundle warning.
- The codec fixtures intentionally use Include more: their 320×180 landscape sources fall below Balanced quality at a 480p output. Their purpose is rotation/VFR/audio compatibility, separate from output-resolution screening.

### Quality and source constraints

Eight small original CC0 clips in tests/fixtures/quality/ cover stationary camera, constant pan, jerky translation, independent subject movement, blurred detail, weak exposure and a steady core inside shaky ends. The app's adjacent-frame estimator identifies the controlled jerky ranges, keeps pans/independent subject motion distinct, and finds the stationary [2,4] core. A flat field and isolated image return unknown stability; unknown focus/motion is not treated as measured poor quality.

The heuristics operate on sampled short sequences, up to eight per video, and are not qualified as a general handheld-camera diagnosis. Rotation/zoom/parallax, water, low texture, occlusion and scene changes can make registration unreliable; these observations remain unknown. Low-resolution edge detail is a relative clue, not a universal focus score. Long uninspected sections may contain missed highlights.

The timeline stays within stored usable intervals and contains any explicitly protected action. Music, frame-rate/settings changes, saved-project reopening, manual edits and chat all preserve these constraints. New automatic photo holds are bounded, with shorter-output notices when needed. Deliberately long manual holds remain possible. Tests verify constraints; a broader human preference comparison is still needed to establish general editorial improvement.

### Actual framing and export

A controlled localized-subject image and a wide landscape with colored edge landmarks exercise opposite-orientation delivery. The exported portrait MP4 keeps the localized red subject centered and both landscape edge landmarks visible. This checks rendered content rather than only proposed JSON. Preview and export use the same focal-coordinate placement. Missing/uncertain subject evidence falls back to the full composition; manual overrides survive output changes.

AI subject boxes cover the supplied samples. Crops are static, not tracked through every source frame, so unsampled subject movement remains a limit. Existing v3 analyses are reused without new charges and keep conservative framing until explicitly reanalyzed.

Rechecked source codec fixtures: H.264/AAC MP4, exact 12.000-second video track; rotation-aware reference RGB MAE approximately 3.1–7.94/255. Original-sound RMS is about 0.0375 on audio clips and zero on silent clips.

### Small real Namibia AI workflow

The current namib/ folder contains 55 MOVs and no original JPEGs. Used only the two smallest clips (about 7 MB/1.08 s and 11 MB/9.60 s) plus three 1280-pixel JPEG stills extracted from the latter. Derived stills stay in ignored artifacts/ and are recorded as file-date fallback, not original-photo EXIF capture evidence.

Analysis and the simple caption chat with gpt-6-luna, and story planning with gpt-6.2-sol, passed the new structured contracts. All five assets received framing assessments; local quality checks inspected 1/1/1/9/80 frames. The planner chose the available Acoustic track and explained its gentler opening/100 BPM fit. Cache reuse made no extra requests; chat changed the requested caption; the saved project omitted the testing key and reload cleared it. The rendered film contains a selected video moment and a still, without requiring all five imported items.

Output: 1920×1080 H.264/AAC, 12.000-second video track (12.030688-second container including AAC padding). Latest local film: artifacts/namibia-small-test.mp4. Seven paid requests cost approximately US$0.0171045 at configured rates; cumulative authorized testing is approximately US$0.0270537. An earlier queue-check attempt failed before network calls, cost US$0, was fixed, and now has a four-asset mocked browser regression test.

### Updated long encoding benchmark

Explicit manual holds of the three generated demo stills plus its four-second video keep this an encoding benchmark rather than a test of automatic editorial pacing. Rechecked 300.000 seconds at 1920×1080/30 fps: 38.233 seconds rendering, 23,900,400 bytes, H.264/AAC, no AI. This still does not establish performance for hundreds of long 4K sources.

Independent J/L audio, automatic color matching/stabilization and a separate assembled-film critique remain deferred. The story prompt includes an editorial self-check, without an extra review request.

### Hosted follow-up verification

Source commit 73049d6 passed GitHub Actions run 46153456049 (build and deploy), including all 51 unit tests on the hosted Linux runner. Chrome 158.0.8127.37 then exercised the published GitHub Pages build: mixed sample import and local quality worker, Apply updated settings to portrait/480p/captions, Choose for me, media removal/Undo, and a downloadable 20.000-second 480×854 H.264/AAC MP4. All seven standard tracks loaded, automatic/manual-choice state was correct, no AI requests or page errors occurred, and .env returned HTTP 404.

Evidence: ignored artifacts/editorial-deployment-verification.json, deployed-editorial.png and deployed-editorial.mp4. The hosted check uses only public generated demo media; private Namibia footage remains local.

## Compact Import brief placement

Moved the creative brief directly above the loaded media grid, below filters, with a 72-pixel desktop row. Checked Chrome at 1024×768, 1366×768 and 1512×768 from the top of the Import workspace: first media images end at approximately 693, 713 and 754 pixels respectively, within the viewport. The input preserves text across initial import and filter changes, renders once, and retains its original empty-project placement. Screenshots and measurements are in ignored artifacts/brief-above-media-*.png and brief-layout-report.json.

All 51 unit tests, the existing sample-trip import/edit/export/reopen browser check, build, whitespace and secret scans passed. No new tests or AI calls were added for this layout change. The existing automatic soundtrack selection path was checked in code and remains unchanged.

## Automatic preparation stops before encoding

Create automatically now opens the prepared Edit preview after analysis, story, automatic music choice and timing. Refresh uses Update story & preview and follows the same review-first path. Final rendering remains an explicit action; these changes supersede the automatic-render behavior in earlier test records.

A targeted Chrome regression uses three generated demo assets and mocked analysis/story responses. It verifies all assets are analyzed, a storyboard and three-shot timed timeline exist, Acoustic is selected automatically, and the Edit screen is ready. Instrumented VideoEncoder.encode calls remain at zero through initial creation, cached story refresh and opening Finish film. Clicking Render my film then encodes frames and produces the finished-video screen. Refresh reuses media analysis and requests only the new storyboard. No real API calls or credits were used.

All 51 unit tests, the new browser check, type/build and whitespace checks passed. The optional guarded real-media script now explicitly renders after checking the review screen; it was updated without repeating a paid test.

## Crop-first framing and automatic alternatives

The user's framing preference supersedes earlier conservative wide-scene/full-image behavior. Smart framing now uses an AI focal anchor for the main subject or an intentional detail, rather than preserving all background context. Full-image fitting requires an explicit essential-action/essential-subjects reason, adequate confidence, and a region that cannot fit. Localized subjects can receive up to 1.6× additional zoom, constrained by source pixel enlargement. Manual overrides and locks remain intact.

The v5 analysis response includes focusX/focusY and preserveReason. Existing v3/v4 summaries remain reusable. On automatic preparation, only selected shots missing focal evidence receive a small crop request; repeat refreshes reuse that evidence. Refine crop with AI targets a selected trim and stores per-shot evidence through format changes and saved-project reopening. Cached automatic framing is recomputed under the new policy on load/Undo/settings/retiming. Framing is static, not object tracking.

Auto choose alternative sits beside Remove shot. Browser checks exercise local and AI-assisted selection, crop refinement, unchanged neighboring shots/IDs/duration, new captions, Undo, and disabled locked-shot controls. Pure tests cover chronology, missing/unlinked/excluded/low-resolution sources, source reuse, non-overlapping alternate intervals, must-use constraints, stale choices and storyboard references. No feasible alternative leaves the edit intact. The AI uses up to 24 feasible candidate summaries; cropping a replacement can use a separate inexpensive frame request when needed.

Validation: all 63 unit tests and 17 default browser tests passed (one opt-in long benchmark skipped). The follow-up cache/refinement integration checks also passed after selective legacy-crop upgrades were added. They also cover retaining both AI usage entries when alternative selection is followed by crop refinement, avoiding immediate reuse of rejected moments, and discarding an old crop anchor when a rewrite selects a different source interval. Existing codec fixtures now explicitly use contain fitting so rotation/VFR/audio reference checks remain independent of the new crop preference: video is exactly 12.000 seconds, RGB MAE approximately 2.98–7.92/255, audio RMS about 0.0375 on source-audio shots and zero on silent shots.

### Real giraffe crop

Used only the supplied IMG_5750.MOV (3840×2160, about 7.08 seconds). A local five-second draft initially used a centered portrait crop that missed the giraffe. A single Luna refinement using three samples and a giraffe-focused brief chose focal X=0.36, mode=subject, preserveReason=none. The revised crop includes the giraffe while removing secondary animals and much of the surrounding scene. A separate explicit render produced a 5.000-second 720×1280 H.264 video.

The first request reached its 900-token response cap before returning usable data; the crop remained unchanged and the charge was recorded. Increasing the small-task cap to 2200 allowed completion. These two requests cost approximately US$0.0010652 total; cumulative authorized testing is approximately US$0.0281189. No full-trip reanalysis was run. The key was absent from the exported project.

Private local evidence: artifacts/giraffe-before-crop.png, giraffe-after-crop.png, giraffe-crop.mp4 and giraffe-crop-report.json. These files and all original trip media remain excluded from publication.

## Routine analysis reasoning and beat display

Routine GPT-6 Luna calls now send reasoning.effort=none, preventing the default medium reasoning effort from consuming a small JSON response allowance. Analysis inputs are compacted; returned summaries/tags/highlights are bounded, and the analysis output allowance/reservation is 3000 tokens. Planner requests remain separate. Unit coverage checks the outgoing reasoning option and continued usage accounting for incomplete responses.

The waveform's broad SVG sizing rule had stretched the note icon inside the label. Removed that icon, grouped title/BPM at the left, and added a dedicated, higher-contrast target-beat SVG below the waveform. A browser assertion verifies beat lines exist and the label has no SVG. Beat positions come from the timing solver's shared musicBeats function. No paid tests were needed for these changes.

## Orientation-gated Smart framing

Matching landscape/portrait/square orientations retain the full frame (contain, centered, zoom 1), including different aspect ratios. Regression coverage checks all three orientations, existing automatic framing refresh, manual/locked preservation, and skipped crop requests when rebuilding a legacy edit. The crop-refinement browser test checks that switching back to matching orientation restores the full frame and disables AI refinement, then restores cached focal evidence when switching to the opposite orientation. Mismatched ship/panorama export checks remain applicable. No paid AI tests are required.

Validation: 63 unit tests, four relevant Chrome workflows (settings, mismatched crop/export, automatic preparation, and crop refinement/format changes), production build and secret checks passed.

## Performance without proxy clips

Implemented bounded decoded-photo and per-frame/sample caches, reusable analysis-sized photo images, decoded music/blob caches, one/two local decode slots and feature workers, and pipelined quality/AI stages. Automatic requests use two/four slots according to device capability and reduce concurrency on rate limits; users can set one to six. Quick uses up to three 1.5-second sequences at six samples/second (27 inspected video frames), versus Thorough's up to eight two-second sequences at eight samples/second (128). Quick initial AI sampling is at most three frames. Profiles use separate cache keys; Thorough/legacy results can satisfy Quick, never the reverse. Follow-up longer-video inspection prioritizes must-use/promising material in Thorough mode.

Preview keeps only current/next sources warm, stops unchanged paused drawing, uses a single film clock and limits soundtrack correction (corrected in the regression section below). Browser instrumentation confirms paused draw counts stop, playback advances on an actual video, and ordinary playback does not repeatedly assign currentTime.

Rendering uses an OffscreenCanvas worker with a main-thread fallback before writing starts. Export sends only selected assets/files and omits history, thumbnails and analysis from the worker payload. Decode/encode overlap has one-frame lookahead, audio preparation one chunk ahead. Source-audio iterators stay open across chunks and retain boundary samples. Main-thread photo decoding shares the bounded image cache and transfers only the current bitmap to the worker. This avoids proxy files and keeps original media for output.

Native OPFS file-handle exports pass in worker, main-thread fallback and forced worker AAC software-fallback modes. Source audio remains audible on both sides of a one-second chunk boundary. Cancellation during actual worker rendering restores pre-existing file bytes and releases the file for a new writer. The existing file-picker shim regression still exercises main-thread fallback when a handle cannot be cloned.

A developer hot reload interrupted one 500-item import during concurrent source editing; rerunning against unchanged source passed with 500 items, duplicate detection and no AI (17.2 seconds). No paid API calls were used. These are correctness checks; timings depend on source codec, device and browser. A worker can cost more startup time for a tiny render while keeping the interface responsive.

Detailed analysis sample images were only needed for the immediate AI request. They are now kept in bounded transient caches rather than attached to every project asset and serialized on autosave; legacy autosaves/project imports discard those unused detailed samples while preserving thumbnails and analysis results. A shot-inspector identity race surfaced while rapidly assigning benchmark holds; keyed shot inspectors now start with the correct selected shot state. The benchmark verifies all manual holds and its 300-second timeline before rendering.

Updated opt-in worker export check: 300.000 seconds at 1920×1080/30 fps, 30,244,252 bytes, H.264/AAC; 38.947 seconds from the render click through completion. This uses three deliberately held stills and one four-second demo video, so it does not establish a speedup for long 4K footage. Worker startup also adds overhead to tiny exports; its primary guaranteed architectural benefit is moving composition/encoding work off the UI thread when supported. The native source-audio tests use small clips and check sound before and after chunk boundaries rather than making throughput claims.

Final stable-source verification: 70 unit tests and all 24 default Chrome browser tests passed (57.6 seconds for the browser suite); the extended five-minute benchmark passed separately. Reference export remains 12.000 seconds, H.264/AAC; RGB mean absolute error 4.083–8.615/255, source-audio RMS approximately .0375 and silent shots zero. Production build, whitespace and secret checks passed. No additional OpenAI spending.

## Preview clock regression and historical comparison

Compared original Preview.tsx from 713c3f7 with the source-clock rewrite in 677f48b using the same actual H.264/VFR/silent clips and SVG photo, without AI or storyboard selection. The original implementation passed all three consecutive-playback cases. The source-clock rewrite failed the two targeted cases: at a fractional cut it painted shot-1, shot-2, shot-4, shot-3, shot-4; at a full-source ending it restarted the first source and never reached the film end. Historical components were tested from ignored artifacts with imports redirected to the current composition/media modules.

Root causes: frame-quantized starts and float-summed ends can differ (0.6 + 0.7 < 1.3). Clamping the source-driven film time to that end, then doing an exact interval lookup, selected the fallback last shot. Also, play() ran before checking ended; it could restart the native video and reset the source-driven film time to the beginning.

Restored the original single film-level clock, with exact next-start boundaries and rounding-safe shot lookup. Native timestamps only serve source positioning and bounded drift correction. EOF is handled before play. The clock pauses while media is unready/seeking, pending seeks retain the latest target until metadata is available, inactive media callbacks/play promises cannot restart a discarded source, and pause immediately updates the displayed position. Bounded current/next preloading, photo caches and stopped paused redraws remain. Export, encoder workers and analysis code are unchanged.

The new tests inspect the actual caption/shot sequence while playing through several sources and check monotonic displayed time, native EOF, fractional boundaries, photo/video transitions, delayed readiness, seeking before readiness, pause/resume, cross-source seeks, explicit replay, mute and soundtrack offset. The single-clip performance check remains in place. These tests do not claim frame-exact live playback on every source codec; export continues to use explicit timestamps.

Final verification: 73 unit tests and all 29 default Chrome browser tests passed (one extended encoding benchmark skipped because the export engine is unchanged). Production build, secret/whitespace checks and the 12-second source-frame/audio export reference checks passed. The render worker has the same build hash as before this preview fix. No paid AI calls were used.

## Cached story rewrite: React #185 and API diagnostics

A synthetic project with 500 already-analysed photos reproduced Maximum update depth exceeded (the development equivalent of production React #185) while rewriting, before the story request. The cached path repeatedly copied unchanged analysis into project state and published inspection/completion progress in a rapid microtask burst. Removed redundant same-object cache writes and coalesced progress on 80 ms task boundaries, with cancellation/failure cleanup and one final flush.

The regression now passes in development and the minified production build: first story request gets a mocked HTTP 400 invalid_prompt, the old story remains, a user-triggered retry succeeds, exactly two story requests are made with no repeated frame analysis, and a delayed progress callback cannot resurrect the finished job. Provider errors now include task/model and x-request-id when available and exposed through CORS; the mocked response explicitly exposes this header. Unit coverage checks key redaction, no automatic retry of rejected prompts, and no billing entry for a rejected request. No prompts or keys are logged.

Verification: 74 unit tests passed; 29 existing browser checks passed in the full run, and the corrected new cached rewrite check passed separately in development and production (30 browser checks total). The opt-in encoding benchmark was skipped because encoding is unchanged. Production build, whitespace and secret checks passed. No paid AI calls were made. This fixes the React failure; it does not change OpenAI's policy classification.

## Expanded music library — 2026-11-29

Added 12 owner-supplied recordings, giving 19 standard tracks. Friendly aliases,
original filenames, creator/source links and metadata basis are maintained in
scripts/music-library.json. Multi-value genres, moods/vibes and types plus vocal
status/descriptions are retained by project schemas and supplied to AI planning.
Labels come from publisher listings or supplied-name curation, not AI listening;
unsupported vocal status remains unknown. Local recommendations recognize genre
requests, instrumental preferences and seasonal context, while explicit choices
remain authoritative.

- **79 unit tests pass**, including unique files/checksums, legacy timing overrides,
  tag intersections, planning metadata, vocal uncertainty, seasonal ranking and
  manual music choices.
- **31 Chrome checks pass across the full suite and corrected music-test rerun**:
  the 30 existing editor/export/preview/cache checks and one new music workflow.
  The music test initially raced asynchronous sample import; waiting for the
  editable draft fixes the test. The opt-in five-minute benchmark stays skipped.
- All 19 MP3s load browser metadata with duration differences below 0.2 seconds.
  Every public copy matches its local source bytes; all checksums are distinct.
  Existing seven IDs, filenames, audio bytes, beats, waveforms, tempo, offset,
  duration and energy remain unchanged. Added recordings were decoded locally
  with FFmpeg for RMS/tempo/beat estimates; estimates remain editable heuristics.
- Music browsing exercises genre/type intersections, empty results, clearing
  filters, track details and manual selection. Screenshot:
  artifacts/interface-music-library.png. Audio previews retain preload=none.
- npm run build and npm run check:secrets pass. No paid AI requests were made.

Hosted verification: source commit ddb11e2 passed GitHub Actions run 46260520071
(build/deploy). Chrome verified all 19 public audio URLs and exact file lengths,
filtered house/singing tracks, selected and played Velvet Evening (164.88 s),
and exported a 4.030688-second H.264/AAC MP4 from the sample trip at 480p.
No page errors or AI requests occurred. Artifacts: hosted-music-library.png and
hosted-music.mp4 in the ignored artifacts/ directory.

## Editable brief, continuous framing and music alternatives — 2026-11-29

New projects contain an editable generic example brief; empty fields offer a
button to insert it. No destination-specific placeholder remains. Music cards
omit permission badges while retaining source/permission links. Choose for me
excludes the current track and works through ranked untried suggestions within
the tab session before cycling. Automatic soundtrack selection is still local;
manual selections retain their existing authority.

Soft-background foreground placement interpolates between contain and cover
using cropFill (0–1). The shot inspector exposes crop amount and focus controls;
manual edits, locks, project parsing and music/settings retiming retain it.
Smart framing accepts intermediate AI crop amounts and fits essential subject
boxes as tightly as possible. Matching orientations continue to keep the full
source. AI structured output requires cropFill; cropAspect is stamped locally,
preventing an amount chosen for one output shape from being blindly reused for
another. Existing cached analyses stay valid; Refine crop with AI requests the
updated advice. Preview and both rendering paths share placement/painting code.

82 unit tests pass; build and distribution/secret checks pass. The 33 default
Chrome checks pass across the full run and targeted reruns after correcting
new test fixtures (three-shot pacing, explicit capture dates and portable
keyboard assertions); the long benchmark stays skipped. Added coverage verifies
editable example retention/reset, four distinct successive song suggestions,
removed badges, manual crop controls, project/music preservation and actual
H.264/AAC export pixels at 0%, 50% and 100% crop. Artifacts:
interface-partial-crop.png and partial-framing.mp4. No paid AI calls were made.

Beat behavior was inspected, not changed: bundled tracks use precomputed
spectral-onset tempo/phase estimates; uploads use local RMS-onset autocorrelation
and phase search. Both generate a regular beat grid, not individual variable-tempo
beat/downbeat tracking. Cuts snap to nearby grid points when source bounds,
protected events and neighboring locks permit. Song selection immediately
retimes the current selection; Apply updated settings retimes it again, whereas
Update story & preview can rewrite footage choices. Existing downloads need an
explicit new render to reflect changes.

Published source fe8dbfc passed Pages workflow 46266223865. Hosted Chrome verified
editable generic text, four distinct successive soundtrack choices, absent
permission badges, and a manual 50% crop surviving those music changes. The live
build exported a 4.030688-second 480×854 H.264/AAC portrait MP4 with no page errors
or AI calls (artifacts/hosted-partial-crop.mp4 and hosted-partial-project.json).

## Precomputed individual beats and subdivisions — 2026-11-29

The standard catalog now uses offline librosa 0.11 dynamic-programming tracking
with spectral onsets and a time-varying tempo prior (`librosa-dynamic-v2`). All
19 original audio hashes are unchanged. Catalog annotations contain 4,979
individual beat times, corresponding onset strengths, a local tempo profile,
and 4,960 half-beat positions. Of these subdivisions, 2,839 have a nearby onset;
the remainder are explicitly interpolated. Source hash plus tracker version
control reuse; a repeated v2 preparation produces identical catalog bytes.
The developer environment is isolated in ignored .venv-music/; dependencies are
not part of the browser bundle. Reproduction is documented in public/music/README.md.

- **88 unit tests pass**: nonuniform timestamps, offset/loop mapping, preference
  for beats/accents, feasible half-beats, source/action/lock constraints, manual
  grids, old projects, saved metadata, full-catalog annotation/hash integrity and
  unmetered silence behavior.
- **Five offline controlled-audio tests pass**: steady clicks, accelerating
  tempo, swung offbeats, quiet introduction and silence. Within a 70 ms matching
  tolerance, steady/swing/accelerating cases achieve 100% precision/recall;
  median error is 18 ms for steady/swing and 14.4 ms for acceleration. These are
  synthetic checks of the timing pipeline, not measured accuracy on real songs.
- **34 Chrome checks pass**, with the opt-in long benchmark skipped. Includes
  actual MP4 exports, source audio/reference checks, consecutive-clip preview,
  persistence, manual BPM switching/restoration, and tracked/subdivision marker
  display. Merely focusing/leaving the BPM field retains tracked data. Build
  and distribution/secret checks pass. No paid AI calls.

The initial tracker trimmed Journey Begins' quieter introduction through 23.55s,
leaving a short preview without markers. Version 2 disables that global weak-beat
trim and removes only unsupported end positions; the first tracked beat is now
1.302s. The quiet-intro regression protects this case. An actually untracked
segment shows an explicit message instead of fabricated markers.

Tall markers represent stronger onsets (accents), not detected bar starts,
downbeats, or meter. Dotted half-beats are interpolated. Pulse ambiguity,
half/double tempo, rubato, sparse textures and vocal/percussion confusion remain
possible; confidence is heuristic. Four section labels remain equal-duration
hints, not detected musical phrases. Uploaded audio still uses its once-on-import
browser RMS tempo/phase estimate and is labelled estimated. Manual corrections
replace tracking with a regular grid; Restore analysed beats returns standard
tracks to their stored annotations. Existing projects retain their selected
cuts until a song change or settings/story refresh retimes them.

Artifacts: beat-tracking-report.json, interface-rhythm-tracking.png and rhythm-*
project snapshots in the ignored artifacts/ folder.

Hosted verification: source fc2c015 passed Pages workflow 46267741811. The live
catalog's 19 v2 annotations match local beat arrays and source hashes. Chrome
showed 32 tracked beat markers plus 31 subdivisions in the 20-second sample,
and exported a 4.030688-second H.264/AAC MP4 at 480p. No page errors or API calls
occurred. Artifacts: hosted-rhythm.png and hosted-rhythm.mp4.

## Recover unavailable story references — 2026-11-29

AI story planning and chat rewrites now use a shared reference cleaner. It
removes proposed shots referencing unknown, excluded or unsupported assets,
cleans chapter references, drops empty affected chapters and builds a chapter
from surviving shots if needed. Distinct unavailable IDs are counted once even
when repeated in both shot/chapter lists. Imported files/assets stay intact.
The user sees a skipped-item/shot count and a reminder to review narrative text
for skipped moments; recovery does not request another model response. Chat
also retains the notice in its assistant message.

No surviving shots means the replacement is rejected while the previous story
and timeline remain intact. Existing stale-revision, lock, source-bound and
protected-action validation still applies; warnings are published only for
successful repairs. Existing metadata for a source needing relinking remains
valid: a missing browser file handle is not treated as a hallucinated asset ID.

95 unit tests and all 35 default Chrome checks pass, including the cached
500-item rewrite regression and the new planning/chat/all-unavailable scenario.
The optional long benchmark is skipped. The new scenario uses exactly three
mocked model responses for three user requests, with no reanalysis/automatic
retry. Build and distribution/secret checks pass. No paid AI requests were made.

Published source b28f78b passed Pages workflow 46269218844. The new recovery
regression passes against the live minified GitHub Pages app too, with controlled
API responses: successful partial planning/chat repair and all-unavailable
replacement preservation. Three user requests use three mocked responses;
no automatic retry or paid AI request is needed.
