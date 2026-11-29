# VideoBot project plan

Created: 2026-11-28 (Europe/Amsterdam)  
Status: Initial M0–M7 release and media removal complete. Editorial quality, protected timing, smart framing, automatic music, and expanded settings refresh are published and verified locally and on GitHub Pages.
Source implementation: [video-bot-3000.ipynb](video-bot-3000.ipynb)

This is the persistent implementation plan for VideoBot, the browser successor to VideoBot3000. Read this file before starting or resuming implementation. Maintain the milestone checklist and implementation log as work progresses. Preserve the agreed product decisions unless the user changes them or implementation evidence requires revisiting a decision.

## 1. Product goal and agreed scope

Make a very easy video editor that automatically turns a trip's photos and videos into a coherent, chronological film set to music. Users can inspect the results and request changes through an integrated LLM chat window. All editing is non-destructive.

| Decision | Agreed requirement |
| --- | --- |
| Product name | VideoBot |
| Audience | Public web app; each visitor supplies their own OpenAI API key |
| Hosting | Static deployment on GitHub Pages |
| Runtime | Media preparation, editing, preview, and rendering in the browser; cloud AI through OpenAI |
| Initial browsers | Desktop Chrome and Edge; Safari and mobile support are later work |
| Media sources | Local photos/videos, folders where supported, and files selected/exported from Apple Photos |
| Apple album login | Deferred; local import is acceptable for the first version |
| Initial import limit | Up to 500 photos/videos per project; also assess source sizes, durations, and available resources |
| Finished video length | Start with a five-minute ceiling; make the duration setting and ceiling adjustable |
| Export resolution | Start with 1080p; make resolution configurable and capability checked |
| Default ordering | Chronological, based on capture metadata where available |
| Music | Seven supplied tracks approved by the owner for public bundling, plus user uploads |
| Script | Visual story, chapters, shot plan, and optional on-screen text; no spoken narration initially |
| AI provider | OpenAI; inexpensive models for repetitive analysis, stronger reasoning for story planning |
| Default AI budget | US$1 per project, adjustable by the user |
| Interaction | Automatic preparation through editable preview; explicit final rendering; sequential stages and persistent editor chat |
| Deliverables | Playable preview, downloadable final MP4, and a downloadable/reopenable project |

The adjustable length/resolution settings must not become permanently hard-coded five-minute/1080p restrictions. Higher settings remain subject to measured device and codec capabilities.

## 2. Architecture and boundaries

Use React, TypeScript, and Vite to produce a static HTML/CSS/JavaScript application. A build step is acceptable; a server runtime is not required for the initial app. Keep the original notebook as a reference rather than attempting to run Python in the browser.

```mermaid
flowchart LR
    Pages["GitHub Pages: app and bundled assets"] --> Editor["VideoBot in the browser"]
    Files["Local photos, videos and music"] --> Editor
    Editor -->|"Sampled images and text"| AI["OpenAI API"]
    AI -->|"Descriptions and editing decisions"| Editor
    Editor --> Output["Preview, MP4 and saved project"]
```

Original media and rendering stay on the device. Resized photo/video samples and necessary text are sent to OpenAI. This is a browser-based editor with cloud AI, rather than an offline AI application.

| Subsystem | Initial approach |
| --- | --- |
| Interface | React components for import, analysis, story, music, editing, export, and chat |
| Domain data | Versioned TypeScript models and runtime schema validation for assets, analyses, stories, timelines, and edit operations |
| Media engine | WebCodecs and Mediabunny for media reading, decoding, encoding, and container writing; Canvas/OffscreenCanvas for composition where supported |
| Audio | Local music decoding and analysis, waveform/beat features, audio mixing, fades, and level controls |
| Background work | Web Workers and bounded job queues for expensive operations; cancellation, progress, and checkpoints |
| Local persistence | IndexedDB for project/analysis data and thumbnails; OPFS or file handles where appropriate for media caches and large outputs |
| AI access | Replaceable OpenAI adapter, initially direct browser requests using the visitor's key |
| Deployment | Static Vite build and GitHub Pages workflow with repository-base-path support |

Use feature detection and actual codec configuration checks. A file container being supported does not mean the device can decode every codec it contains. Test the relevant browser/device combinations before promising a format.

Evaluate ffmpeg.wasm only as a limited fallback. Its documented speed and memory constraints make it unsuitable as the default engine for a large collection. The initial deployment must work without requiring threaded WebAssembly or custom cross-origin isolation headers.

### API keys and project privacy

- Keep the API key in tab memory. Do not put it in source, a deployed bundle, URLs, browser persistence, logs, or saved project files.
- Explain briefly that browser code can access a key used by the page. Memory-only storage reduces persistence; it does not provide backend-level secret protection.
- Keep the AI transport replaceable so an optional authenticated proxy can be added later without rewriting editing logic.
- Treat filenames, metadata, chat, and model output as data. Render them safely; never execute model-generated code.
- Send only the analysis material needed for the task. Avoid sending unnecessary personal metadata.
- Provide project deletion/cache clearing and make local storage use understandable.

### Apple Photos boundary

The initial research found no documented Apple browser API that grants a third-party site general access to a person's Photos albums. PhotoKit provides native library access; CloudKit JS exposes an application's own containers/databases. Therefore:

- Implement ordinary local file selection and Photos export/import first.
- Do not present a nonfunctional Apple login or imply that Sign in with Apple grants photo access.
- Keep direct album access as a separate future investigation, potentially involving a native PhotoKit helper.
- A backend alone does not establish an official Photos-library integration.

## 3. Existing notebook audit

All 38 notebook cells were reviewed, including prompts, frame extraction, metadata handling, feedback, beat adjustment, and rendering. The review was static; the Kaggle notebook was not executed end to end.

| Area | Existing implementation | Migration decision |
| --- | --- | --- |
| Import | Kaggle dataset paths or pyicloud album access with password/2FA; video extension filtering | Replace with local import adapters; add actual photo support |
| Sampling | Decord extraction at frame 0 and every five seconds; forced 512 x 512 resize | Use timestamped, aspect-preserving samples and adaptive refinement |
| Media selection | Default processing call limits the collection to 50 videos | New initial limit is 500 mixed assets with resource checks |
| Metadata | MoviePy/ffprobe duration, average FPS, rotation, optional creation time, generated MOVIE/CLIP aliases | Use stable IDs, presentation timestamps, retained capture metadata, display dimensions, and codec details |
| Very short clips | Videos shorter than two seconds are skipped | Make usefulness a selection decision; avoid silently discarding valid media |
| Script generation | Gemini 1.5 Pro receives frames and metadata together | Separate reusable media understanding from story planning and timing |
| Creative prompt | Clip count from target duration / average length; lengths at 0.5-1.5 times the average; at most three selections per source; varied content and a strong 7-10-second ending | Preserve as useful defaults/preferences, with deterministic validation and adjustable constraints |
| Chronology | Filename order by default; creation-date support exists but is disabled in settings | Capture-time chronology by default, consistently preserved across revisions |
| Context reuse | Gemini cache with one-hour TTL, configured only when max_videos > 100 | Persist analysis locally; provider prompt caching is an optional optimization |
| Feedback | Thumbnail grid, explanatory text, then a replacement JSON script | Keep visual review; add targeted edit operations, versioning, locks, and undo |
| Music | User chooses a sample MP3; librosa detects beats | Add automatic choice from the available catalog, plus local musical-feature analysis |
| Audio finishing | Loop/trim background music; source audio at 30%; three-second audio/video ending fades | Retain intent with configurable levels, selective ambient sound, and duration-aware fades |
| Orientation | Portrait/landscape/both input choice; rotation-based classification; mixed mode targets landscape | Separate input orientation from output aspect ratio and normalize transformations |
| Text | Optional bottom-centered descriptions using a Kaggle font path | Browser-rendered optional titles/captions with safe layout and bundled font licensing |
| Output | Half-resolution preview; final normally 1280 x 720 or 720 x 1280; H.264/AAC MP4 at 24 fps | Shared preview/export instructions and configurable quality, starting at 1080p |

### Issues the browser implementation must resolve

1. **Music and source clocks are mixed.** adjust_to_nearest_beat compares music beat positions with timestamps inside source files. Schedule cuts on the final music timeline, then choose source windows of the required duration independently.
2. **Orientation/resizing can distort media.** Rotation metadata alone does not establish displayed aspect ratio. Correct rotation/flips once, preserve proportions, and explicitly apply fit/crop/background rules.
3. **Runtime is approximate.** Clip count and prompt instructions do not enforce total duration; beat snapping can change it further. Validate the assembled timeline at output-frame precision.
4. **Feedback can break chronology.** The feedback function leaves its sorting step commented out. Chronology must be a project constraint rather than a one-time sorting pass.
5. **JSON parsing is fragile.** The notebook extracts JSON with a regular expression and performs limited validation. Use structured responses plus semantic checks against real project data.
6. **Clean-run errors exist.** The notebook contains `if model = None:` and the default max_videos path does not initialize model before use.
7. **File identity is fragile.** Source filenames and frame numbers are reconstructed by splitting strings. Use explicit IDs and references, including for duplicate filenames.
8. **Dates are lost from model-facing data.** Creation dates are used for optional sorting and then removed. Retain chronology information in the project and provide the necessary ordering context to planning.
9. **Color/audio edge cases need coverage.** Check Decord-to-OpenCV color handling when comparing reference behavior, silent sources, missing audio tracks, and phone HDR/color conversion.
10. **Photos and automatic music selection are additions.** Do not mistake notebook descriptions for implementations of these features.

## 4. User workflow

Provide six sequential stages. Users can inspect or revisit each stage, but the automatic path should not require manual approval at every tab. Keep editor chat available alongside the workflow.

| Stage | Interface and behavior |
| --- | --- |
| Import | Drag-and-drop/file selection; folders where supported; thumbnail grid; dates; format/resource checks; duration, aspect ratio, resolution, and budget settings |
| Analysis | Progress; discovered events and candidate highlights; similar media; inclusion/exclusion controls; analysis status and costs |
| Story | Creative brief; chronological chapters; proposed story arc, shots, and optional text |
| Music | Recommended available tracks; previews; mood/tempo information; upload/replace music |
| Edit | Playable preview; shot cards; timeline; waveform and beat markers; trims, crop/fit controls, captions, audio controls, and locks |
| Export | Quality settings; capability/resource feedback; render progress and cancellation; final playback; MP4 and project downloads |

The primary action is Create automatically. It prepares analysis, story, music and timing, then opens the editable preview. Final rendering starts only through Render my film. Initial preferences should have sensible defaults. The user can make manual changes or request revisions in chat before rendering.

Story planning establishes mood and narrative. Choose music before finalizing detailed shot durations so the edit follows both the story and the track.

## 5. Media and editing behavior

### Import, chronology, and analysis

- Support photos as timed shots and videos as selectable source intervals.
- Inspect capture dates, dimensions, rotation/flips, durations, audio availability, and codecs before analysis.
- Use capture metadata for chronology where possible; preserve uncertainty and provide date/time corrections rather than treating export/upload dates as reliable capture dates.
- Use real media timestamps, including for variable-frame-rate footage; do not derive all timing from frame index / average FPS.
- Keep duplicate detection, scene-change detection, and basic quality checks local where practical.
- Start with compact timestamped sequences per video; select sample density according to duration, scene changes, and the budget.
- Refine promising or ambiguous windows with denser samples before selecting final trims.
- Preserve image aspect ratio and use model-appropriate image sizing/detail rules.
- Sampling is approximate and can miss brief events. Let users mark must-use moments and request closer inspection.
- Cache analysis by media fingerprint and analysis configuration, including relevant model/prompt/schema versions. Reuse it across story and chat changes.
- Distinguish model inferences from actual capture metadata; avoid inventing factual dates, locations, or identities.

### Story and shot selection

- Build a coherent trip story: opening, development, highlights, and deliberate closing.
- Respect chronological order by default, including the order of multiple selected moments within a source video.
- Favor variety and useful coverage of the trip; avoid repetitive or overlapping selections unless requested.
- Retain the notebook's variable shot lengths, reuse limits, and longer ending as creative defaults rather than brittle assumptions.
- Use only existing asset IDs and validated source windows.
- Treat user-included/excluded assets, locked shots, and manual edits as explicit planning constraints.
- Optional on-screen descriptions should support the film; descriptions are not mandatory subtitles.

### Music and timing

- Bundle a small curated library with documented rights for distribution and use in the resulting videos. Retain license/credit information; do not assume the notebook's Kaggle music can be redistributed.
- Let users upload and select their own tracks.
- Rank available tracks by mood, energy, tempo, duration, and musical structure. Recommendations must refer to tracks the app can actually use.
- Analyze waveforms, beat/onset positions, and useful musical sections locally. Prefer precomputed annotations for bundled tracks where helpful.
- Account for beat-detection uncertainty and allow correction/override.
- Place cuts against the soundtrack's final timeline, including any chosen music offset or loop arrangement.
- Prefer suitable beats/bars/phrase boundaries while preserving important action, valid source bounds, chronology, and target duration.
- Separate source-in/source-out timestamps from timeline-start/timeline-end timestamps in the data model.
- Avoid mechanically cutting on every beat; vary pace with musical energy and the desired style.
- Handle shorter music through intentional trimming/looping and fades, including correct timing after loops.
- Support source-audio balance, selected ambient moments, music ducking where useful, and safe mixing without clipping.

### Preview, rendering, and persistence

- Store non-destructive edit instructions as the source of truth for preview and export.
- Normalize rotation and displayed proportions; support explicit fit, crop, and background treatment for mixed orientations.
- Provide landscape and portrait output choices, with subtle optional motion for still photos.
- Use bounded decode/render queues and release frame/audio resources promptly.
- Read source data incrementally and stream/cache output where supported; avoid copying the whole collection into memory.
- Handle HEVC, HEIC, HDR, and other compatibility cases explicitly after testing. Show actionable unsupported-format information rather than silently skipping assets.
- Export a playable MP4 using an available validated H.264/AAC path; evaluate codec fallbacks based on measured support.
- Keep output frame rate configurable; establish an initial default through the rendering prototype rather than inheriting 24 fps without review.
- Persist analyses, editing instructions, thumbnails, and versions locally. Handle storage quotas and missing/revoked file access.
- A saved project must identify its source media and allow relinking; do not imply that downloading project metadata also packages all original files.
- Support progress, cancellation, and recovery/checkpoints where feasible. Clearly distinguish resumable analysis from any export operation that must restart.

## 6. AI strategy and budget

The model names and prices below are a research snapshot from 2026-11-28. Recheck availability, capabilities, and rates before implementation/live use; keep model IDs and pricing configurable.

| Task | Initial model | Approach |
| --- | --- | --- |
| Photo descriptions, sampled-video understanding, simple revisions | gpt-6-luna | Compact inputs and bounded outputs; use only the reasoning effort the task needs |
| Story, chapter structure, shot selection, complex revisions | gpt-6.2-sol | Stronger reasoning over summaries, constraints, and selected visual evidence |

The public catalog reviewed lists gpt-6-luna rather than gpt-6.1-luna. It accepts image input but does not accept video files directly. The first version therefore uses timestamped image sequences; do not promise native full-video understanding. Keep the analysis adapter extensible for future model capabilities.

At the research date, standard short-context prices per million input/output tokens were:

- gpt-6-luna: US$0.10 input / US$0.50 output.
- gpt-6.2-sol: US$2 input / US$10 output.

These are not per-image or per-trip quotations. Image tokenization, reasoning, request context, processing tier, and retries affect cost.

### Cost controls

- Default to US$1 per project, configurable before or during work.
- Show an estimate before analysis and actual cumulative usage throughout the project, including chat revisions.
- Base estimates on the selected samples and applicable model rules, rather than asset count alone.
- Cache structured media understanding locally; do not resend the entire visual collection for each revision.
- Use bounded batches/concurrency, bounded output/reasoning, and limited rate-limit/error retries.
- Reserve budget for in-flight requests and estimated maximum request cost before scheduling further calls.
- Stop scheduling calls when the remaining allowance is insufficient. Offer reduced sampling or a user-adjusted allowance.
- Account for retry charges and retain successful results so interruption does not trigger a complete rerun.
- Treat provider prompt caching as an optimization rather than the only way to keep editing affordable.
- Clearly distinguish VideoBot's request allowance from an account-wide billing limit; do not promise an exact invoice cap from an estimate.
- Establish representative per-project estimates through measured usage once real media samples are available.

## 7. Project model and editor chat

Keep these concepts separate, with stable IDs and schema versions:

| Entity | Essential information |
| --- | --- |
| Project | Settings, budget/usage, schema version, current revision, media references, and history |
| Asset | Fingerprint/ID, type, source reference, metadata, chronology confidence/corrections, and compatibility status |
| Analysis | Sample timestamps, summaries, candidate highlights, confidence, and analysis configuration |
| Story | Creative brief, chronological chapters, proposed coverage, and optional text |
| Music | Track ID/source, duration, license/credits when bundled, waveform/features, beat grid, and selected arrangement |
| Timeline | Shots, source ranges, final positions, transforms, captions, transitions, and audio decisions |
| Edit operation | Typed change against an expected project revision, with validated references and an undoable result |

Use structured model responses and runtime validation. Schema-valid JSON still needs semantic checks: existing IDs, legal ranges, duration, chronological constraints, and locks.

Example chat requests:

- More wildlife and fewer hotel shots.
- Shorten the opening and keep the mountain sequence longer.
- Keep this entire clip and its ambient sound.
- Make the second half calmer.
- Replace the music, keep the story, and retime the cuts.
- Remove the captions or change this title.

Implement typed operations such as replace shot, adjust trim, change caption, include/exclude asset, lock shot, change pacing/duration, and replace music. Apply them to the current revision, update preview/storyboard, and retain undo history. Handle stale revisions without overwriting newer manual edits.

Small changes should reuse existing analysis. Replacing music should invalidate beat-dependent timing; changing a caption should not trigger media reanalysis. Chat explanations should identify what changed in plain language.

## 8. Implementation milestones

Complete the browser media/export foundation before investing in the complete AI interface. Keep the following boxes accurate; a mock screen or placeholder response does not complete a functional milestone.

### M0 — Persistent plan

- [x] Review all notebook cells and record behavior/issues.
- [x] Resolve initial product questions with the user.
- [x] Save this implementation plan.

### M1 — Browser media and export proof

- [x] Scaffold the static TypeScript application and establish the media-engine boundary.
- [x] Import a small mixed set of photos and videos and inspect metadata.
- [x] Trim and combine footage/photos, normalize orientation, and mix uploaded music.
- [x] Produce an actual playable/downloadable MP4 entirely in the browser.
- [x] Test phone portrait/landscape footage, rotation, variable frame rates, silent clips, and mixed audio/video sources.
- [x] Investigate HEVC/HEIC/HDR and record the supported matrix/fallbacks.
- [x] Measure resource use and export performance at representative settings, including a five-minute/1080p case where feasible.

Exit criterion: a functioning local import-to-MP4 pipeline, with measured limitations and an explicit initial support matrix.

### M2 — Project foundation and workflow

- [x] Implement validated domain models, project settings, and a shared timeline representation.
- [x] Build the six-stage interface, persistent chat area, and automatic-creation entry point.
- [x] Implement stable asset identity, chronology/date correction, inclusion/exclusion, and file/resource feedback.
- [x] Add worker queues, progress, cancellation, and appropriate persistence/checkpoints.
- [x] Save/reopen projects, relink source media, and handle storage/file-access failures.

Exit criterion: projects survive reopening and manual editing can drive the same preview/export pipeline.

### M3 — Economical analysis

- [x] Add the memory-only API-key flow and replaceable OpenAI adapter.
- [x] Implement local preprocessing and aspect-preserving timestamped sampling.
- [x] Implement Luna analysis, highlight candidates, structured validation, and selective refinement.
- [x] Cache analysis with configuration-aware invalidation.
- [x] Implement usage estimates, actual metering, request reservations, the default budget, and bounded retries.

Exit criterion: analysis is inspectable, reusable, resumable where appropriate, and controlled by the project's allowance.

### M4 — Story and music

- [x] Generate grounded chapter/shot proposals through the stronger planning model.
- [x] Enforce chronology, media references, source bounds, coverage, and user constraints.
- [x] Prepare the licensed bundled music catalog with credits and useful annotations.
- [x] Support uploaded tracks, recommendations, preview, and replacement.
- [x] Implement local waveform/beat/section features and correction controls.

Exit criterion: the app produces a coherent chronological story and chooses usable music from the available library.

### M5 — Automatic edit and preview

- [x] Implement final-timeline beat/phrase scheduling independent of source timestamps.
- [x] Fit source windows to durations while preserving highlights and chronology.
- [x] Add still-photo motion, mixed-orientation treatment, optional titles, audio balance, and fades.
- [x] Provide shot cards, timeline/waveform/beat visualization, manual trims, and locks.
- [x] Verify preview/export agreement and requested runtime at output-frame precision.

Exit criterion: Create automatically yields a playable, musically timed draft for review; a separate explicit rendering action produces the final export.

### M6 — Conversational revisions

- [x] Define and validate typed edit operations against project revisions.
- [x] Connect chat to storyboard, timeline, and preview updates.
- [x] Respect locks, inclusion/exclusion, chronology, and newer manual changes.
- [x] Add undo/version history and readable change explanations.
- [x] Invalidate and recompute only the affected analysis/planning/timing work.

Exit criterion: representative natural-language requests change the real edit and remain undoable without unnecessary reanalysis.

### M7 — Verification and GitHub Pages delivery

- [x] Run appropriate automated checks and browser workflow tests.
- [x] Exercise representative collections approaching 500 assets; record total bytes/duration as well as item count.
- [x] Validate the automatic flow, chat revisions, reopening/relinking, budget exhaustion, cancellation, and failures.
- [x] Verify downloaded MP4 playback, orientation, audio sync, and final duration.
- [x] Configure a reproducible static build and GitHub Pages deployment with correct asset paths.
- [x] Write setup/usage documentation, supported-format guidance, and music/dependency credits.
- [x] Record the actual deployed URL and verification outcome when deployment is performed.

Exit criterion: the deployed browser app can complete the full workflow using a visitor's media and key, with its supported limits documented.

## 9. Verification priorities

Use small deterministic fixtures for timing and project logic, and real browser fixtures for decoding/rendering. Avoid tests that merely mirror implementation details.

- **Media:** mixed photos/videos; duplicate filenames; missing dates; timezone/camera corrections; portrait/landscape and rotation/flips; very short and variable-frame-rate clips; absent audio; relevant phone codecs/color formats.
- **Timing:** soundtrack beat offsets; source and timeline clocks differing; source-bound enforcement; musical loops; transition overlap; final fades; target runtime within one output frame where feasible; no cumulative audio/video drift.
- **AI/data:** malformed or refused responses; unknown IDs; impossible trims; stale project revisions; chronology and locked-shot preservation; selective cache invalidation.
- **Budget/recovery:** concurrent request reservations, retries, exhausted allowance, cancellation, interrupted analysis, cached reopening, quota errors, and missing source files.
- **Experience:** one-action automatic creation; navigable stages; chat changes visible in preview/export; accessible controls; readable progress/errors; valid downloads.
- **Deployment:** GitHub Pages repository paths, static worker/media assets, no required server runtime/custom headers, and no committed or persisted API keys.

Live API and large-library performance checks should be recorded as measured or unverified, with sample characteristics and actual token/cost data. Do not claim support or performance based only on library documentation.

## 10. Deferred work and open implementation questions

These are implementation investigations, not reasons to reopen the settled product scope before starting M1:

- Exact supported HEVC/HEIC/HDR paths and any local conversion fallback.
- Best default frame rate/bitrate, feasible higher export settings, and resource thresholds based on M1 measurements.
- Final beat/section detection implementation and confidence/correction behavior.
- Specific bundled tracks and verified redistribution/video-use permissions.
- Appropriate local storage/cache policy for large collections and project reopening.

Later extensions: native Apple Photos helper/direct album workflow, Safari/mobile optimization, optional authenticated AI proxy, native video-input models if suitable, and narration/subtitles if requested. Keep extension boundaries practical without implementing these features in the first version.

## 11. Research references

Consulted during the initial planning pass on 2026-11-28. Model names, prices, browser support, and library APIs can change; verify the relevant details when implementing.

- [GitHub Pages overview](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages)
- [OpenAI model catalog](https://developers.openai.com/api/docs/models)
- [GPT-6 Luna capabilities](https://developers.openai.com/api/docs/models/gpt-6-luna)
- [OpenAI pricing](https://developers.openai.com/api/docs/pricing)
- [OpenAI image-input guidance](https://developers.openai.com/api/docs/guides/images-vision)
- [OpenAI API-key safety](https://help.openai.com/en/articles/5112595-best-practices-for-api-key-safety)
- [Apple PhotoKit](https://developer.apple.com/documentation/photokit)
- [Apple CloudKit JS](https://developer.apple.com/documentation/cloudkitjs)
- [Mediabunny formats and codec availability](https://mediabunny.dev/guide/supported-formats-and-codecs)
- [WebCodecs API](https://developer.mozilla.org/en-US/docs/Web/API/WebCodecs_API)
- [ffmpeg.wasm FAQ](https://github.com/ffmpegwasm/ffmpeg.wasm/blob/main/apps/website/docs/faq.md)
- [ffmpeg.wasm usage and threaded-build requirements](https://github.com/ffmpegwasm/ffmpeg.wasm/blob/main/apps/website/docs/getting-started/usage.md)
- [Browser storage quotas and eviction](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria)

## 12. Implementation log and next action

| Date | Progress / decision | Evidence / remaining work |
| --- | --- | --- |
| 2026-11-28 | Notebook reviewed; scope clarified; persistent plan created | Initial architecture and approved requirements |
| 2026-11-28 | M1–M6 implementation and browser verification | Working app; real Namibia sample, music, chat, MP4, caching, and privacy checks |
| 2026-11-28 | M7 published and verified | https://github.com/RuurdKuiper/VideoBot; https://ruurdkuiper.github.io/VideoBot/; hosted sample import/export and seven-track catalog verified |

Current implementation: React/TypeScript/Vite app with real browser MP4 export, adaptive sampled analysis, chronological story/timeline, 19 supplied tracks, user music uploads, local persistence, editor chat, locks, undo, and a complete six-stage interface.

Latest steering implemented:

- A header Refresh film control distinguishes cached story/pipeline regeneration from local-only soundtrack retiming. Explicit music choices and locked moments are retained.
- Duration/quality controls moved into the project header. The bottom settings/actions strip and decorative footer were removed; AI allowance moved above chat history.
- The user clarified that the left-sidebar footer was the obstructing bar. It has also been removed; workspace cleanup and storage information now live inside the header's Project settings dialog.
- Public standard music is the 19 owner-supplied tracks, rather than the initially synthesized scores.
- The new public RuurdKuiper/VideoBot repository is published at https://ruurdkuiper.github.io/VideoBot/.

Evidence so far: 22 unit tests; Chrome end-to-end workflow, synthetic 500-item cap/deduplication, cancellation/refresh, AAC fallback without cross-origin isolation, direct-to-file writer; Edge sample workflow; small real Namibia test (three photos/two HEVC MOVs, uploaded music, AI story, chat revision, 1080p MP4). Actual API testing totals approximately US$0.01. A five-minute 1080p/30fps film from tiny generated demo assets exported in 38.2 seconds, about 20.7 MB. See TESTING.md and ignored artifacts/ for detailed evidence.

Release complete: https://ruurdkuiper.github.io/VideoBot/. GitHub Actions passed build, unit tests, distribution checks, and Pages deployment. The hosted Chrome smoke test imported the mixed sample trip and exported a 20-second H.264/AAC MP4, loaded all seven standard tracks, confirmed the sidebar footer is absent, and verified that .env returns 404. No API calls were needed for deployment verification.

Next work: incorporate user testing feedback and select future enhancements from the deferred list. This does not reopen the completed initial implementation scope.

## 13. User feedback: removal and editorial quality

Reviewed on 2026-11-28 using [Video_Production_and_Editing_Field_Guide.md](Video_Production_and_Editing_Field_Guide.md).

### Implemented follow-up

- [x] Add an accessible top-right remove cross on every photo/video card, including excluded and unsupported media.
- [x] Remove the asset from the current project and remove all dependent shots, including explicitly deleted locked shots; reflow the remaining timeline.
- [x] Invalidate a story that depends on removed media and invalidate the rendered output. Preserve original files and provide Undo.
- [x] Persist removal history so reopening a project retains Undo. Record import checkpoints so remove/re-import/Undo sequences respect the 500-item cap.
- [x] Pass cached visual quality, source dimensions, output dimensions/fit, and observation limits to the story planner. Prefer clearer equivalent takes while preserving explicit must-use/locked choices.
- [x] Keep sparse visual quality distinct from unmeasured temporal stability. Do not claim this patch implements a full technical-quality filter.

### Editorial follow-up — requirements and delivery checklist

| Phase | Required change | Completion evidence |
| --- | --- | --- |
| E1: quality and usable moments | Separate story value from capture quality; evaluate focus/readability, exposure, effective output resolution, and temporal stability per candidate window. Prefer cleaner comparable takes; preserve unknowns and user overrides. | Clean equivalent takes are favored; unique weaker events can survive with a stated trade-off; motion claims have temporal evidence. |
| E2: protected source windows | Store usable ranges, protected actions/reveals, and available handles. Enforce them in the timing solver; stop filling runtime with unassessed or rejected source sections. | Beat snapping and retiming cannot leave a usable window or split a protected event; insufficient usable footage yields an honest shorter output/notice. |
| E3: deliberate visual storytelling | Add story roles, shot-scale/subject variety, supported opening/payoff sequences, and pacing preferences by role/style. Keep chronology and verified reactions. | Same-assets comparison shows less repetition, readable actions, a supported opening/ending, and useful pacing variation. |
| E4: sound, framing, and editorial review | Select ambient moments; eventually support independent audio segments/J/L-cuts, safe reframing, adjacent-shot matching, and a bounded review pass. | Validated crops/sync and observed improvement in muted/with-sound review, with unassessed dimensions stated explicitly. |

E1 and E2 are implemented together so quality screening survives timing. Current delivery checklist:

- [x] Cached local quality scans: up to eight two-second sequences per video at about eight frames/second; relative clarity, extreme exposure and estimated image motion with confidence. Low-texture/unreliable observations remain unknown.
- [x] Output-aware enlargement including crop; Balanced/Strict/Include more preferences and must-use overrides. Quality-ranked chronological local selection; remove the novelty reward that could favor shake.
- [x] Persist usable ranges, candidate IDs, roles/scales and optional protected action endpoints. Enforce in planning, music/settings/chat retiming, manual edits, project files and export. Keep locked trims exact across frame-rate changes and retain other uses of that video.
- [x] Limit automatic photo holds; return a shorter purposeful film rather than padding or expanding into rejected footage. Explicit manual holds remain available.
- [x] Compact editing rules from this guide go to analysis, story and chat. Story roles, observed framing variety, honest chronological opening/closing, action readability, and cinematic/energetic/reflective style.
- [x] Story AI selects a track and rationale from the actual available catalog. Local fallback and Choose for me use mood, style, energy, tempo and duration; manual/original-sound choices persist.
- [x] Smart framing: prefer a main-subject crop or detail, including modest subject-based zoom when aspect ratios match. Only explicit essential action/subjects that cannot fit justify full-image fitting. Static focal centers and manual overrides persist; preview/export use shared coordinates.
- [x] Replace Just retime with Apply updated settings: open settings for format, resolution, captions, framing, audio, duration and music timing on the existing selection without AI. Preview, then render a new download.
- [x] Complete browser/live small-media checks and document measurements: 51 unit tests, 14 default browser tests, the separate five-minute encoding benchmark, actual rendered crop/codec/audio checks, and a guarded small Namibia AI workflow. Total API testing approximately US$0.0271.
- [x] Publish the follow-up and verify the hosted settings, quality-worker, framing, music, removal and export flow. Source commit 73049d6; Actions run 46153456049 passed build/deploy. Hosted Chrome exported a 20-second 480×854 portrait H.264/AAC MP4, loaded all seven tracks, applied settings, chose music, and removed/restored media without AI requests or page errors. The .env URL returns 404.
- [ ] Human same-assets editorial preference comparison; passing constraint tests alone does not prove consistently more engaging films.
- [ ] E4 remaining: independent audio/J/L-cuts, color matching, optional stabilization and a separate bounded assembled-film review. Story generation includes a compact self-check, not a separate video-review call.

Existing v3/v4 AI analyses remain reusable to avoid whole-collection paid reanalysis. Automatic creation obtains focal evidence for selected shots when missing; individual crop refinement is also available. New paid analyses use the v5 crop schema, with optional legacy-compatible focal-point and essential-preservation fields. Local technical caches remain independent of AI calls.

Cost approach: free/local metadata and temporal scans, inexpensive AI on informative candidate windows, reusable cached analyses, stronger-model story planning, and optional review within the existing allowance. Use a few test images/clips and same-input preference comparisons; no full-trip paid reanalysis.

The field guide's implementation appendix contains detailed candidate fields, trade-offs, and evaluation cases. Stabilization, color grading, speech cleanup, and model training are later refinements rather than prerequisites for the next quality improvements.

## 14. Import brief placement

- [x] Move “The feel of your film / What should we remember?” and its input directly above the loaded media grid, below the photo/video filters.
- [x] Use a compact 72-pixel desktop row with the heading beside a two-line input, stacking on narrow screens. Preserve the empty import screen and the existing project brief value.
- [x] Verify at 1024, 1366 and 1512 pixels wide with a 768-pixel viewport height: the first media images remain visible in full; filters preserve the brief and only one input is rendered. Existing sample-trip browser check, 51 unit tests, build and secret checks passed without AI calls.
- [x] Confirm Create automatically already selects an available soundtrack from story mood/style before timing and rendering. Explicit manual selections remain respected; Choose for me restores automatic selection. This confirmation requires no pipeline behavior change.

## 15. Review before rendering

- [x] Create automatically completes analysis, story, soundtrack selection, framing and timing, then opens Edit for review. It does not encode a video.
- [x] Rename the full Refresh film option to Update story & preview and stop at the same editable preview. Cached analysis, explicit music choices and locked shots retain their existing behavior.
- [x] Start final encoding only through the explicit Render my film action. Finish film opens the export screen without starting a render.
- [x] Update the optional real-media test to review the prepared edit and render explicitly, and update the workflow documentation. This supersedes earlier automatic-render descriptions.
- [x] Verify with 51 unit tests, a targeted browser regression with mocked AI responses and instrumented VideoEncoder calls, build and secret checks. Creation and refresh encode zero frames; explicit rendering still creates a video. No paid API calls are needed for this change.

## 16. Crop-first smart framing

- [x] Replace the conservative full-composition bias with active primary-subject framing. Background water, scenery and secondary animals are not automatically essential; intentional head/neck/detail views are valid.
- [x] Add normalized focal anchors and explicit exceptional-preservation reasons to AI framing data. Retain full-image fitting only for high-confidence essential action/subjects that cannot fit the crop. Missing or legacy blanket preserve advice uses a crop, not automatic letterboxing.
- [x] Add modest subject-based zoom, including matching aspect ratios, capped at 1.6× and constrained by available source pixels. Preview/export share crop center and zoom. Manual center/zoom/fit controls remain available.
- [x] Recompute unlocked automatic framing on project load, Undo, settings changes and retiming; keep manual overrides and locks. Reuse v3/v4 summaries and refine only selected missing crop evidence during automatic preparation, within the allowance.
- [x] Add Refine crop with AI for a selected source interval, using a few samples and the creative brief. Persist its per-shot framing through format changes and project reopening.
- [x] Verify controlled crop geometry/content, cache compatibility, strict output contracts and a real supplied giraffe/waterhole clip. The real crop uses focal X=0.36 and produces a five-second 720×1280 H.264 video. Crops remain static; unseen subject movement is not tracked.

## 17. Automatic alternative shots

- [x] Add Auto choose alternative immediately beside Remove shot, disabled for locked shots and active jobs.
- [x] Build candidates from included, linked, usable footage; preserve the selected slot's duration and all neighboring shots. Enforce chronology, non-overlap, source reuse and must-use rules; select a distinct photo or a different video interval.
- [x] Use cached scene summaries and an inexpensive AI choice when connected, with a local quality/ranking path without a key. Optional crop refinement targets only the selected replacement when focal evidence is missing.
- [x] Update the chosen shot's grounded caption/reason, clear obsolete action constraints from the replaced moment, update storyboard/chapter references, invalidate old output, and provide Undo. Keep soundtrack choices and overall timing.
- [x] If no alternative fits or the AI finds no suitable scene, keep the existing edit and explain the constraint.
- [x] Verify replacement/Undo, unchanged neighbors/music/duration, source windows, chronology, must-use, disabled locks, cache-aware crop refinement and manual rendering. Avoid immediately recycling recently rejected alternatives. Local evidence: 63 unit tests and the 17-test default browser suite; the opt-in encoding benchmark remains separate.

## 18. Analysis allowance, beat visibility and Apple Photos

- Routine GPT-6 Luna requests explicitly disable reasoning; stronger story requests keep their existing reasoning behavior. Compact analysis inputs retain only useful candidate IDs, times and motion confidence. Responses are bounded to a short summary, eight tags and three highlights, with a 3000-token output allowance and corresponding cost reservations.
- Edit shows an explicit target-beat lane below the waveform, using the same offset/loop-adjusted musicBeats values as the timing solver. Track title/BPM sit together on the left; the stretched musical-note SVG is removed.
- Rechecked Apple documentation: CloudKit JS provides app-container databases, while PhotoKit provides native Photos/iCloud access. The Python pyicloud route requires a separate runtime and account/session handling; do not add a misleading browser-only login. A native/local companion or Python service is an optional architecture extension, not part of the static Pages app.

## 19. Orientation-gated Smart framing (supersedes matching-shape zoom in section 16)

- [x] Keep the full source frame for matching landscape, portrait or square orientations, including 4:3 into 16:9. Do not zoom to emphasize a localized subject.
- [x] Consider subject-centered crops only for differing orientations; retain essential-action/subjects safeguards and manual/locked overrides.
- [x] Skip paid crop refinement for matching orientations, including automatic preparation and replacement shots; align AI instructions and the refinement control with this policy.
- [x] Recompute existing unlocked automatic framing through the shared refresh path.

## 20. Performance without proxy media

User approved all proposed optimizations except generating proxy video files. Originals remain the editing/export source.

- [x] Bound and reuse decoded photo/sample caches; share small frames between passes and cap local worker/decode concurrency.
- [x] Pipeline local quality and AI analysis with adaptive/manual request concurrency; retain cancellation, cache checkpoints, and the project allowance.
- [x] Add Quick/Thorough analysis, profile-aware caches, and selective deeper inspection of promising longer videos.
- [x] Preload the next preview source, avoid repeated drift seeks, and stop unchanged paused redraws.
- [x] Retain source-audio readers across export chunks; overlap bounded video/audio preparation and respect encoder backpressure.
- [x] Render in an OffscreenCanvas worker when supported, with safe main-thread fallback and direct-to-file/cancellation support.
- [x] Verify semantic/export correctness, bounded resource lifecycle, playback/seeking, cancellation and old projects; document measured limits. Publish through the normal Pages workflow after checks.

Implementation details: transient decoded-photo cache 96 MiB/six entries; analysis photo blobs 24 MiB/250 entries; sample batches 24 MiB/120 entries and individual video frames 24 MiB/500 entries; music buffers 128 MiB/two entries and blobs 96 MiB/three entries. Oversized cache entries are not retained. Preview retains at most current/next sources; export prepares one video frame and one audio chunk ahead. Detailed sample images are no longer retained in project metadata/autosaves. Browser feature probes and native file transactions remain part of export correctness.

Validation: 70 unit tests and all 24 default Chrome browser tests passed (one extended benchmark skipped there and passed separately). Five-minute 1080p output is exactly 300.000 seconds; fixture frame/audio reference checks pass. No paid API calls or proxy media were used. Publication is recorded by the commit and Pages workflow.

## 21. Preview transport regression after performance update

- [x] Compare original preview (713c3f7) and source-clock rewrite (677f48b) with actual-media transition tests.
- [x] Restore one film-level clock, handle native EOF before play, and use exact adjacent cut starts with rounding-safe shot lookup.
- [x] Keep bounded preloading/caches and paused redraw savings, defer seeks until metadata is ready, and limit drift correction. Preserve worker export and analysis improvements.
- [x] Verify multiple consecutive clips, full-source endings, mixed photos/videos, seeks, pause/resume/replay, soundtrack sync and media startup delays. Publish via Pages after checks.

Evidence: original 713c3f7 passes three transport cases; 677f48b reproduces both reported regression classes. Fixed implementation passes 73 unit tests and all 29 default Chrome browser tests, including five multi-source transport scenarios; the unchanged export engine passes its reference pixel/audio checks. No paid API calls.

## 22. Cached rewrite React update-depth failure and API diagnostics

- [x] Reproduce React #185/Maximum update depth exceeded on a fully cached 500-photo project before its story API request.
- [x] Avoid rewriting already-present cached analysis into project state; coalesce analysis/inspection progress on 80 ms task boundaries and cancel/flush timers on completion or failure.
- [x] Show the failed API task, selected model and provider request ID when available, while redacting the key. Keep policy rejections separate; do not retry rejected prompts automatically.
- [x] Verify the same 500-item cached rewrite retains its previous story after a mocked 400, succeeds on a user-triggered retry without reanalysis, and leaves no stale job updates. Complete required checks and publish via Pages.

Validation: 74 unit tests and 30 browser checks pass (29 existing checks plus the new cached rewrite regression). The new regression also passes against the minified production build. No paid API requests were made; the OpenAI policy rejection itself is not bypassed or changed.

## 23. Expanded supplied music library

- [x] Add the 12 newly supplied tracks with distinct public names; retain the seven existing IDs/files and creator/source provenance. Preserve audio bytes and record the rename map.
- [x] Extend the catalog with multi-value genres, existing moods/vibes, types, descriptions and vocal status. Distinguish source-verified details from title-based curation and unknown vocals.
- [x] Show and filter the richer details in Music, send them to story/chat planning, and use relevant brief metadata for local recommendations while preserving manual choices.
- [x] Rebuild measured beat/waveform metadata locally, verify all files/identities/decoding, run checks and publish. No paid AI/audio analysis is needed.

Validation (2026-11-29): 79 unit tests; 30 existing Chrome checks plus the new music-library check pass (the optional five-minute benchmark remains skipped). The new check initially raced sample import; it now waits for the editable draft before browsing. All 19 files load browser audio metadata; filters, source/vocal details and explicit selection pass. SHA-256 comparisons verify all public copies against local sources, unique recordings, and unchanged timing/waveform data for the existing seven. Build and secret/distribution checks pass. No paid AI requests.

Published source ddb11e2 via successful Pages run 46260520071. Hosted Chrome verified all 19 public files, filters, playback of a new soundtrack and a four-second H.264/AAC sample export with no page errors or AI calls. See TESTING.md.

## 24. Brief, continuous framing and soundtrack alternatives

- [x] Replace the destination-specific placeholder with a generic editable example and retain empty-field support.
- [x] Add continuous soft-background crop amount with shared preview/export geometry, subject anchors, persistence/retiming and locks. Let AI return intermediate Smart crops; matching orientations still retain full frame.
- [x] Remove music permission badges from cards while retaining credits/permission details. Repeated Choose for me clicks offer different ranked tracks before cycling.
- [x] Verify UI, AI structured-output schema, rendered intermediate/full crop geometry and music retiming; document actual audio-derived grid and refresh behavior; publish.

Validation: 82 unit tests, build and distribution/secret checks pass. All 33 default Chrome checks are covered by the full run plus corrected targeted reruns (five-minute benchmark skipped). The new fixture uses explicit capture dates and three-shot pacing; browser keyboard editing checks do not assume platform-specific End-key behavior. Real MP4 pixel checks distinguish 0%, 50% and 100% foreground crops; manual crop amount survives retiming/project parsing. AI response schemas require cropFill and store the requested output orientation locally so its amount is not reused for a different shape. Legacy framing remains readable. No paid API calls. Cached old crop advice can be refreshed through Refine crop with AI.

Published fe8dbfc through successful Pages run 46266223865. Hosted Chrome confirmed the brief, distinct music suggestions, retained 50% crop and a four-second portrait MP4 export without errors or AI requests.

## 25. Precomputed beat tracking and subdivision-aware editing

- [x] Track individual beat times and local tempo from actual bundled audio offline; store strengths, supported rhythmic onsets, derived subdivisions, method/version/confidence and file hash. Keep music bytes/IDs unchanged and reuse matching analysis versions.
- [x] Consume stored markers with offset/loop support, prefer stronger beats while allowing subdivisions, and preserve source bounds, locks and protected actions. Keep older projects and manual BPM/phase corrections compatible.
- [x] Show tracked beats, accents and derived subdivisions honestly; do not label heuristic accents as detected downbeats. Verify temporal accuracy on controlled changing-tempo audio and inspect all 19 supplied tracks.
- [x] Run unit/browser/build/distribution checks, document reproducible offline preparation and measured limitations, and publish. No paid AI analysis is needed.

Validation before publication: 88 unit tests, five controlled-audio tests, and all 34 default Chrome checks pass (the opt-in five-minute benchmark is skipped). Build and distribution/secret checks pass. The 19 unchanged audio files now carry 4,979 individual beat times and 4,960 half-beat positions (2,839 supported by nearby onsets). Source SHA-256/version coupling and identical-byte cache reuse are verified. Known click tracks achieve 100% precision/recall within 70 ms, with median errors of 14.4 ms for an accelerating pulse and 18 ms for steady/swing examples; these figures are not accuracy claims for the supplied songs. A quiet-intro regression guards against overly aggressive weak-beat trimming. No paid API calls; uploads retain their existing once-on-import browser estimate.

Published source fc2c015 via successful Pages workflow 46267741811. Hosted Chrome verified all 19 v2 annotations against local timestamps/hashes, showed 32 tracked beats and 31 half-beats in the sample's 20-second view, and exported a 4.030688-second H.264/AAC MP4 without page errors or AI requests.

## 26. Recover stories with unavailable media references

- [x] Remove unknown/excluded/unsupported media references and their proposed shots from AI stories and chat rewrites, without another AI call or removing original media.
- [x] Clean chapter references, drop empty affected chapters and retain a usable chapter when all chapter references were bad. Notify the user to review narrative text for skipped moments.
- [x] Preserve the previous edit if no valid shots remain; retain stale-revision, source-range, locked-shot and protected-action validation. Verify recovery and publication.

Validation before publication: 95 unit tests, all 35 default Chrome checks, build and distribution/secret checks pass (the optional long benchmark is skipped). The new browser regression accepts a partly invalid model story with one request, repairs a subsequent chat rewrite with one request, and retains that story/timeline when a third response contains only unavailable shots. Unit cases also cover chapter-only errors, excluded/unsupported assets, fallback chapters, locked shots, invalid protected ranges, stale revisions and atomic failure. No paid API requests.

Published b28f78b via successful Pages workflow 46269218844. The new regression also passes against the live minified GitHub Pages app with controlled API responses: partial story and chat recovery each need one response; an all-unavailable rewrite keeps the prior story/timeline. No paid AI calls.
