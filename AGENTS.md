# Working on VideoBot

Read PROJECT_PLAN.md before implementing or resuming work. Keep its checklists,
implementation log, and measured limitations current. README.md describes the
actual user workflow.

- This is a static browser app hosted on GitHub Pages. Keep original media,
  editing, audio processing, and rendering local; OpenAI receives selected image
  samples and text.
- API keys are memory-only in the app. The local .env is for authorized developer
  tests; never expose it through Vite, logs, project files, Git, or dist.
- Current live-test authorization is approximately US$3 cumulative. Use the
  ignored artifacts/api-test-usage.json ledger and the existing guarded scripts.
  Test only a few real photos/videos; use synthetic assets for collection limits.
- namib/ contains private test footage. Root music/ is an ignored source folder.
  The owner expressly approved the 19 copied public/music/ tracks for
  distribution as the standard library; see its permission notice. Maintain
  scripts/music-library.json for names/tags/provenance; preserve existing IDs
  and audio bytes. Do not infer confirmed instrumental status from missing vocals metadata.
- Bundled rhythm is precomputed offline with scripts/prepare-music.py; preserve
  source hash/version coupling. Song selection only reads stored annotations.
  Keep tracked beats, onset-supported and interpolated subdivisions distinct;
  do not call onset accents downbeats. Manual BPM/phase grids override tracking.
- Story, manual edits, chat, preview, and export share the same timeline model.
  Preserve source bounds, chronology, shot locks, explicit music choices, and
  separation of source timestamps from final soundtrack timestamps.
- Refresh film distinguishes a cached story/pipeline refresh from Apply updated
  settings: shape, resolution, captions, framing, audio and timing on the existing
  selection without AI. Changing music must not trigger AI reanalysis. Preserve
  usable ranges, protected actions, manual crops and explicit music choices.
- Create automatically and Update story & preview stop at the editable preview.
  Start encoding only after the user explicitly chooses Render my film.
- Smart framing keeps the full frame when source/output orientations match; only
  consider primary-subject crops/details when orientations differ. Intermediate
  soft-background crops are valid; preserve cropFill, manual centers and locks
  across settings, music, saves, previews and exports. For that mismatch,
  preserve full-image fit only for explicit essential action/subjects, not generic context.
  Cache crop evidence per selected shot; keep manual framing and locks. A single
  alternative replacement keeps the slot's duration and neighboring shots intact.
- Performance: do not generate proxy clips. Keep transient photo/frame/music caches
  bounded and clear them with the workspace. A Quick analysis never satisfies a
  Thorough request; legacy results count as Thorough. Preserve budget reservations
  across concurrent requests and do not bill requests cancelled before transmission.
- AI stories/chat rewrites recover dangling media references via src/story.ts;
  keep valid shots and clean chapters, report skipped items without an AI retry.
  Reject all-unusable replacements atomically; do not relax bounds or locks.
- Cached analysis batches must skip same-object cache writes and coalesce progress
  on task boundaries; clear pending progress timers before a job finishes or fails.
  Large fully cached rewrites must remain covered to prevent React update-depth loops.
- Preview: the film clock owns timeline progress. Never assign it from native
  video.currentTime. Handle EOF before calling play(), use exact adjacent cut
  starts and rounding-safe shot lookup, and defer seeks until metadata is ready.
  Regressions must cover consecutive clips and mixed media, not only one clip.
- Export probes worker support before opening output. Never automatically repeat
  a failed render after writing starts; preserve native file transactions on cancel.
  Keep original source audio continuous across chunk boundaries.
- Keep duration/quality settings in the header. Do not restore the bottom
  action/settings strip or left-sidebar footer removed at the user's request.
  Workspace cleanup and storage information belong in the Project settings dialog.
- Run npm test, npm run build, and npm run check:secrets for source changes.
  Run relevant browser tests for media, timeline, persistence, and UI changes.
  Optional paid tests and encoding benchmarks are documented in README.md.
- Do not claim a browser/codec/performance result without measurement. Current
  limitations and evidence belong in TESTING.md.
