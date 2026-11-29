# VideoBot

A browser video editor for travel memories. Import photos and videos, create a chronological film with a fitting soundtrack, then refine it by hand or through editor chat.

**GitHub Pages:** https://ruurdkuiper.github.io/VideoBot/  
**Implementation plan and progress:** [PROJECT_PLAN.md](PROJECT_PLAN.md)

## Run locally

Use Node.js 24 and npm:

~~~sh
npm ci
npm run dev
~~~

Open the printed local address, normally http://127.0.0.1:5173/. The sample trip works without an API key. Choose **Quick local draft** for an automatic chronological edit without AI; connect your own OpenAI key for visual analysis, story planning, and chat.

The app has no server runtime. The local .env key is used only by optional developer tests; it is never automatically handed to browser visitors.

## Create a film

1. **Import:** select local files or a folder. Up to 500 items are supported. Edit the generic example brief (or write your own) in the compact row directly above the loaded media grid. An empty brief offers an editable-example button. Use the header to change target duration, resolution, and other project settings. Inspect a media card to correct uncertain capture dates, include/exclude it, or mark it as must-use. The top-right cross removes it from the project and removes its timeline uses; original files stay untouched. Undo restores the media and edit.
2. **Analysis:** free local checks estimate clarity, extreme exposure, usable ranges and image-motion stability from short adjacent-frame sequences. AI sees resized photos and selected video samples; longer clips can receive a closer pass. Inspect quality evidence, mark favorites must-use, or choose Include more to override screening. Routine Luna analysis disables reasoning and returns compact structured results to avoid spending its response allowance on hidden reasoning. Results are cached. Choose **Project settings → Analysis depth**: Thorough is the default; Quick samples fewer video sequences and sends at most three initial frames per video. Quick can miss brief shake or action. Thorough results can satisfy Quick requests; Quick results are upgraded when you choose Thorough.
3. **Story:** review a visual story and chronological chapters. The AI gets relevant editing rules: purposeful shots, cleaner equivalent takes, varied supported framing, readable actions and an honest opening/ending. Choose cinematic, energetic or reflective style in settings.
4. **Music:** VideoBot selects available music using the story mood and track metadata. Choose from 19 supplied tracks or your uploads; filter by genre, vibe and type, or search titles/artists/tags. Each track shows creator credits and classification details. Unknown vocals remain unconfirmed. These tags inform AI planning and local soundtrack recommendations; **Choose for me** offers a different ranked track on each click, working through the library before repeating, without AI. Manual choices are preserved. Beat estimates can be corrected using BPM and first-beat controls.
5. **Edit:** inspect target beats below the music waveform (the same estimated grid used for cut timing), preview the shared timeline, select shots, adjust trims/captions/framing/sound, or lock moments. Ask the editor for changes. Undo restores earlier editing decisions.
6. **Your film:** render and download an H.264/AAC MP4. Larger exports can write directly to a chosen file in supporting browsers.

**Create automatically** runs analysis, story planning, soundtrack selection, and timing, then opens the editable preview for review. Your explicit soundtrack choice and locked moments are respected. Choose **Finish film → Render my film** when you’re ready to create the downloadable MP4.

Local capture checks and AI requests overlap, with a small device-dependent decode/feature-worker pool. **AI models and cost estimates → Concurrent AI requests** defaults to Automatic (two or four); it reduces concurrency after rate limits. A manual limit of one to six is available. Completed results and cost accounting are retained on cancellation/failure. Fully cached rewrites reuse analysis without redundant per-item project updates. If an AI story references unavailable media, VideoBot skips those proposed shots and chapter references, keeps the usable storyboard, and reports what was skipped without another AI request. Review narrative text for references to skipped moments. If no usable shots remain, it keeps the previous edit. This also applies to chat story rewrites. Provider errors such as HTTP 400 identify the failed task, model, and request ID when exposed by the API; a provider policy rejection preserves the existing story.

Preview keeps the next shot ready, uses one film-level playback clock with rounding-safe cuts and pauses while a source buffers, and stops repainting an unchanged paused image. Bounded memory caches reuse decoded photos, analysis-sized photo images, sampled video frames and music. **No proxy videos are generated**; preview and export use originals. Clearing the local workspace also clears these transient caches.

Export uses an OffscreenCanvas worker when supported, with a main-thread fallback before rendering starts. Persistent source-audio readers and one-frame/one-audio-chunk lookahead reduce repeated setup and overlap work while respecting encoder backpressure. Worker rendering improves responsiveness; it is not a promise of faster encoding on every device. Original sound, trims, orientation, captions and direct-to-file export share the same engine.

**Refresh film** is available in the header:

- **Update story & preview:** reuse cached analyses, analyze new/changed media, rewrite the story, and prepare the edit for review. Rendering is a separate action. An explicit checkbox allows paid reanalysis of existing media.
- **Apply updated settings:** update shape, resolution, caption visibility, smart framing, audio, duration and music timing on the existing shot selection. No AI requests. Preview, then render a new download. Story/quality preferences affect the next storyboard; they do not silently replace existing shots.

Selecting a different soundtrack already retimes the current edit without rewriting its story.

**Smart framing** keeps the full frame when source and output orientations match. For differing orientations, it chooses a deliberate crop around the main subject, including intermediate crops with a soft background or an intentional detail view when appropriate. A giraffe can fill a portrait crop while background animals and spare landscape fall outside it. When source and output orientations match, Smart framing keeps the full image, including when their aspect ratios differ. Subject crops and bounded extra enlargement apply only across different orientations. For differing orientations, full-image fitting is reserved for explicit essential action or interacting subjects that cannot fit a crop.

The shot inspector offers **Refine crop with AI**, plus manual fit, center and zoom controls. **Soft background → Crop amount** runs continuously from 0% (whole clip) to 100% (fully filled); Smart framing can choose intermediate values too. Existing cached choices remain reusable; refine a selected crop with AI for updated composition advice. Automatic creation reuses v3/v4 analyses and requests inexpensive crop evidence only for selected shots missing focal points; the project allowance still applies. Older blanket “preserve the context” advice no longer forces full-image fitting. Crops use static focus anchors rather than object tracking.

**Auto choose alternative**, beside **Remove shot**, replaces one moment while keeping its duration, the surrounding cuts, soundtrack and locks. It respects chronology, usable ranges, source reuse and must-use rules, and updates the storyboard references. It uses cached scene information with the inexpensive AI model when connected, or local quality/ranking without a key. Undo restores the previous shot. If no suitable alternative fits, the edit is kept.

Usable source bounds and protected action endpoints take priority over beat matching. If good material cannot fill the target, automatic output stays shorter instead of stretching into rejected footage or padding photos. Deliberate manual still holds remain available.

## Projects and privacy

- Original media, music processing, preview, and rendering stay on the device. AI sends selected image samples and text to OpenAI.
- API keys stay only in tab memory and are cleared on reload. They are excluded from saved projects, logs, and the build. Browser code can access a key used on that page; a shared secret would require a separate protected backend.
- The default project AI allowance is US$1, editable in settings. Requests reserve estimated cost before starting. Usage includes analysis, story planning, chat, and conservative accounting for uncertain network outcomes. This is a request allowance, not a provider invoice/account cap.
- The initial models are gpt-6-luna for analysis/simple changes and gpt-6.2-sol for planning. Model IDs and per-million-token rates are configurable.
- Projects autosave locally. **Download project** saves metadata, analyses, thumbnails, editing instructions, and history; it omits original files and detailed analysis sample images.
- Reopening a project requires relinking the original files. Media identity is based on a SHA-256 fingerprint of file size and sampled content, independent of filename, so renamed identical files can reconnect.
- Removal/import history is undoable and travels with the project file. Removing media used by the story clears that stale story; the remaining timeline stays editable/exportable and Refresh film can rebuild the story.
- Local browser storage can be cleared or evicted. Download a project backup for important work. **Project settings → Local workspace → Clear local workspace** removes local project/cache/uploaded-music data, disconnects the in-memory key, and leaves original files intact.
- Direct Apple album sign-in is deferred. Export/select files from Apple Photos instead.

## Format and performance notes

Initial target: desktop Chrome/Edge with WebCodecs, up to 500 imported assets, five-minute films, and 1080p. Length ceiling, resolution, frame rate, output shape, pacing, and audio levels are adjustable. Large settings remain dependent on device capabilities.

JPEG/PNG/WebP and decodable browser images are supported. SVGs use a safe image-decoding fallback for the bundled demo. HEIC/RAW files that the browser cannot decode are marked for conversion to JPEG/PNG.

MP4/MOV and other Mediabunny-readable video containers work when their codecs can be decoded by the browser. Actual iPhone HEVC MOVs, portrait rotation, capture metadata, and HDR detection were exercised locally. HDR sources are composited into SDR; check the preview's color appearance. This is not a calibrated HDR mastering workflow.

Source timestamps are presentation times rather than frame-index assumptions. Cuts use the final music clock; trim positions use a separate source clock. Export uses bounded decode/encode work and one-second audio mixing chunks. Final video frames target exact runtime; AAC/container duration may include a small encoder-padding tail.

Preview and export share composition instructions. Preview video seeking/playback remains approximate; export uses timestamped decoding.

The 19 bundled tracks have precomputed individual beat timestamps, local tempo, onset strengths and half-beat subdivisions. Offline preparation uses librosa dynamic-programming tracking with local tempo estimates; see [music preparation](public/music/README.md). Song changes reuse these annotations without analysing the audio again. Cuts prefer nearby beats/accents and can use subdivisions. Stronger onsets are accents, not verified downbeats; interpolated half-beats are dotted. BPM/first-beat edits switch to a manual grid; **Restore analysed beats** returns to stored annotations. Uploaded music retains a local once-on-import tempo/phase estimate, labelled as estimated. Beat tracking is heuristic, particularly for sparse, syncopated or changing-tempo music; manual correction remains available.

## Checks

~~~sh
npm test
npm run build
npm run check:secrets
npm run test:e2e
~~~

Browser tests use an installed Chrome on macOS, or set BROWSER_PATH to your Chrome executable. They also require ffmpeg/ffprobe on PATH. If using Playwright's bundled Chromium elsewhere, install it with npx playwright install chromium.

The extended encoding benchmark uses only generated demo media and no API calls:

~~~sh
VIDEOBOT_EXTENDED_TESTS=1 npm run test:e2e -- --grep production-size
~~~

Optional paid tests use OPENAI_API_KEY from a local .env:

~~~sh
npm run test:live
npm run test:real
~~~

The real-media developer test expects the locally provided namib/ and music/ folders; they are ignored by Git. It uses a few photos/MOVs and one song, not the full trip. Live tests maintain an ignored usage ledger and limit each run to at most US$0.50, with a cumulative US$3 test guard. Never enable browser traces containing real keys.

Set VIDEOBOT_AUTO_MUSIC=1 for the real-media test to exercise automatic selection from the bundled library. If namib/ contains only videos, it derives three small test JPEGs from one of the same two selected clips, writes them under ignored artifacts/, and reports their provenance.

artifacts/ and test-results/ contain local reports, screenshots, and exported test films and are excluded from publication.

## Deployment

The included GitHub Actions workflow checks types/build/tests, scans the distribution, and deploys only dist/ to Pages on main. Set the repository's Pages source to **GitHub Actions**. No OpenAI key or other secret is needed in GitHub Actions.

The workflow sets VIDEOBOT_BASE_PATH from the repository name. For other static hosting, npm run build defaults to relative asset paths. For a manual Pages build:

~~~sh
VIDEOBOT_BASE_PATH=/VideoBot/ npm run build
~~~

## Source map

| Module | Responsibility |
| --- | --- |
| src/domain.ts | Schemas, settings, project revisions, and undo |
| src/project.ts | Media removal, local settings updates and existing-edit retiming |
| src/media.ts | Metadata, fingerprints, image decoding, adaptive video samples |
| src/features.ts / features.worker.ts | Background image, temporal-quality and audio features |
| src/quality.ts | Confidence-aware quality estimates, output-aware screening and usable ranges |
| src/framing.ts | Primary-subject crops/zoom, essential-content exceptions and shared placement |
| src/alternatives.ts | Feasible single-shot replacements, source/chronology constraints and storyboard updates |
| src/editorial.ts | Compact task-specific editing guidance supplied to AI |
| src/openai.ts | Structured AI calls, usage reservations, story/chat validation |
| src/timeline.ts | Chronological selection, source bounds, musical timing |
| src/audio.ts | Uploaded music inspection and chunked source/music mixing |
| src/composition.ts / Preview.tsx | Shared frame composition and preloaded preview transport |
| src/render.ts / render-engine.ts / render.worker.ts | Worker/fallback orchestration and bounded MP4 rendering |
| src/performance.ts | Memory bounds, device limits, cancellation and concurrency queues |
| src/storage.ts | Local persistence, project files, and downloads |
| src/App.tsx / Controls.tsx | Six-stage workflow and editor controls |

## Music and dependencies

The 19 standard tracks in public/music/ are byte-for-byte copies supplied and explicitly cleared by the project owner for VideoBot. See [music permissions](public/music/LICENSE.md). The optional original synthesized tracks and demo artwork have their own CC0 notices.

The app uses React, Mediabunny, its AAC extension, exifr, idb, Zod, and Lucide. See [third-party notices](public/THIRD_PARTY_NOTICES.txt). The AAC extension is a browser fallback when native AAC encoding is unavailable.

The original [notebook](video-bot-3000.ipynb) is retained as historical reference.

Editorial priorities are documented in the [field guide](Video_Production_and_Editing_Field_Guide.md) and project plan. Quality measurements are conservative heuristics on sampled windows, not full-video or professional quality assessment. Sparse samples can miss subject movement; inspect crops in the preview. Color matching, stabilization, independent audio bridges and a separate assembled-film review remain future work.
