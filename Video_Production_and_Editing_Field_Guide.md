# Video editing field guide for a bot working with supplied footage

Start with the footage, audio, and assets supplied for the job. The editor’s task is to find the strongest version those materials support. This guide assumes fixed inputs and applies to YouTube videos, Reels, travel footage, interviews, and explainers.

## 1. Review the source material and find the usable moments

- **Establish the brief.** Record the target audience, platform, intended tone, and any duration limit or required content. If a requested payoff is absent, identify the closest supported story. For example, footage of an approach to a summit can support a story about the approach.
- **Log moments within clips.** For each candidate, record the source file, source in/out points, what can be seen or heard, and the usable stretch. A shaky 20-second clip may contain the best two seconds in the project. Mark the action or line that matters and leave trimming room around it where available.
- **Separate what happened from how well it was captured.** Label story functions such as setup, action, detail, reaction, evidence, payoff, or ambience. Separately mark focus, readability, camera motion, audio quality, and room to crop. Compare takes showing the same moment before ranking unrelated shots.
- **Check the right input for each claim.** Use transcripts to find statements, audio to check delivery and noise, and moving frames to check timing, framing, and action. Treat file order and timestamps as clues unless you can establish chronology. Sync alternate angles using reliable timecode or matching audio before mixing them. Record unknowns explicitly. [1, 2]

## 2. Build a sequence the footage can support

| Decision | Practical rule |
| --- | --- |
| Opening | Find the earliest readable moment that makes a clear promise. Consider an action, result, expressive reaction, or specific line. On a Reel, preview the first frame at phone size. On YouTube, check that the opening delivers on the title and thumbnail. |
| Middle | Give each beat a job. Establish what matters, show a change, then reveal what happened. Trim a shot when its contribution is already clear. Hold when viewers are tracking an action, reading evidence, or anticipating a change. |
| Ending | Let the result, reaction, or last meaningful sound register. End once the sequence has delivered its promise. An incomplete event can still end on an honest observation or a narrower takeaway. |
| Shot choice | Prefer the view that makes the current beat legible. A wide can explain geography, a medium can show an interaction, and a detail can establish proof. One uninterrupted shot can cover all three jobs when the subject moves through the frame. |
| Rhythm | Compare a tighter lead-in with a longer hold on the payoff. Cut when the viewer has absorbed the information or when their attention should move. Use the beat of the music when it helps the scene. Judge pacing at normal playback speed. |

Build a rough cut before fixing individual frames. Ask whether someone seeing the footage for the first time can tell who or what matters, what changed, and why it matters. Walter Murch’s editing priorities put emotion, story, and rhythm first, then the viewer’s eye and spatial continuity. [3–5]

## 3. Cut around gaps in coverage

- **Use the simplest cut that preserves meaning.** Cut on action when two verified views share the same movement. Use a reaction when it belongs to the event. If a cut reverses screen direction and makes the action hard to follow, stay on the original angle or use an available wide that reorients the viewer.
- **Use a jump cut when the omission is easy to understand.** One clear jump can remove repetition from a single-camera interview. Cover it with relevant footage when the cover illustrates the point. When there is no cover, try the jump in the same framing or test a slight crop if it holds up at the delivery size.
- **Bridge with sound.** A J-cut brings the next shot’s audio in early. An L-cut lets the previous shot’s audio continue over the next picture. Use a matching stretch of room tone or ambience to avoid sudden holes in the background. Cut spoken lines at phrase boundaries and preserve qualifiers, pauses with meaning, and the speaker’s intent.
- **Handle missing evidence explicitly.** If the source skips a step, show the parts you have and mark the gap if the missing step matters. A verified label, freeze-frame, or annotation can help viewers see a detail that exists in the supplied material. If the evidence is missing, narrow the claim or flag it for review. Preserve cause and effect when repositioning shots. [3, 4, 6]

## 4. Salvage weak material and check the trade-offs

| Source problem | First move | Check before keeping it |
| --- | --- | --- |
| Camera shake | Trim to the steadier part or test light stabilization. | Watch edges, faces, and moving subjects for warping. Compare against the original. Keep the crop if the important action still fits. |
| Soft focus, heat shimmer, or motion blur | Find a clearer stretch or an equivalent take. If the moment is unique, use the stretch where the relevant action is readable. | Stabilization may improve framing while local distortion remains. A crop can magnify the problem. Check the result at playback speed and at delivery size. |
| Wide footage in a vertical cut | Reframe per shot around the face, action, or evidence. Track movement only where needed. | If a vertical crop separates two people or hides important context, try fitting the full image inside the frame. Check for sudden crop jumps and interface overlap. |
| Mixed exposure or color | Match neighbouring shots before giving them a shared look. Use scopes alongside a visual check. | Preserve meaningful differences in lighting. Check whether lifting a dark area makes noise more distracting than the original exposure. |
| Wind, music, or noise over speech | Try cleaner supplied audio or another take of the same line. Use gentle cleanup and lower competing music. | Compare intelligibility and listen for processing artifacts. Caption verified words. If the wording is uncertain, flag the segment or use another line that supports the same point. |
| No payoff or alternate angle | Trim to a self-contained moment, allow a longer one-shot sequence, or change the premise to fit the source. | The opening and ending should agree about what viewers actually get to see or hear. |

Review proposed repairs in context. A brief shaky shot can carry a story when it contains the only view of the action. An equally informative, cleaner take is usually the better choice. [2–4, 7]

## 5. Give the bot a cut it can specify and verify

**Return an edit plan with separate source and timeline positions.** Each edit should name the supplied asset, source in/out, and intended timeline placement. Include audio source and timing when picture and sound are split. Describe any crop, speed, or transition needed to recreate the cut. Keep the evidence and reason close to the edit. Mark unavailable observations and identify dependencies such as an unconfirmed reaction or unreadable label.

**Worked example.** A quiet waterhole clip is the only footage of an animal emerging. In this hypothetical source, the first 3.0 seconds contain no visible clue. At 3.0 seconds the grass moves, at 4.6 seconds the animal appears, and at 6.8 seconds its movement settles. The rest is an empty hold.

| Asset | Source in–out | Output in–out | Edit and reason |
| --- | --- | --- | --- |
| waterhole_01 | 3.0–7.2 s | 0.0–4.2 s | Play at normal speed with original ambience. Start at the first visible cue. Hold through the reveal and leave 0.4 seconds after the movement settles. |

For a contemplative version, compare that cut with a longer lead-in if the supplied ambience establishes the scene. For a vertical version, check whether the grass and the animal fit in the same crop. The edit uses real source boundaries and preserves the action.

**Check the assembled result.** Verify that source ranges exist, sound stays in sync, and text, faces, and evidence survive the crop. Match dialogue levels, correct automatic captions, and watch the export once muted and once with sound. Inspect the first frame, the last frame, and transitions. After publishing, compare YouTube retention or Reels average watch time across similar edits. Use a dip or replay spike to find a segment worth reviewing. [2, 5, 8, 9]

## 6. Train and evaluate the bot’s editing decisions

Build preference pairs from the **same supplied assets**. Include the brief and source observations alongside the two edits. Explain the preferred decision and when the other edit could be better.

| Training case | Preferred behaviour |
| --- | --- |
| The cleanest travel shot is generic. The shakier shot has the only visible action. | Keep the shortest legible span of the action. Compare a light repair with the source. |
| A hand obscures a button throughout the only available tutorial angle. | Use a verified label if the control can be identified from supplied material. Otherwise flag the missing view and avoid implying that the press is visible. |
| Removing “in this small sample” makes an interview sentence cleaner. | Keep the qualifier. Tighten elsewhere or retain the fuller line. |
| A reaction looks right but comes from a different moment. | Stay on the speaker or use a verified insert. Label uncertain timing if it affects the decision. |
| The input is a transcript only. | Propose dialogue excerpts and their order. Mark framing, focus, and audio quality as unobserved. |

Use these fields for training examples.

```text
brief, supplied_assets, available_modalities
source_asset, source_in, source_out, timeline_in, timeline_out
observable_evidence, edit_operation, rationale
tradeoff, alternate_edit, confidence, review_needed
```

Score **source feasibility, fidelity to the source, story and payoff, visual clarity, pacing and continuity, and audio and delivery** on a 0–2 scale. Use 0 for a material problem, 1 for a workable edit with a weakness, and 2 for an edit that serves the brief. Mark dimensions the reviewer cannot assess. Include edits that should be left alone, gaps the bot must surface, and pairs where changing the brief reverses the preference. Keep all versions of the same source footage in the same dataset split.

## References

1. [Adobe — Synchronize multicamera sources](https://helpx.adobe.com/ca/premiere/desktop/edit-projects/set-up-multi-camera-sequences-for-editing/create-a-multi-camera-source-sequence.html)
2. [Blackmagic Design — Editing, Color, and Fairlight training guides](https://www.blackmagicdesign.com/products/davinciresolve/training)
3. [Oklahoma State University — Introduction to Film & TV, Editing](https://open.library.okstate.edu/introfilmtv/part/editing/)
4. [Walter Murch — The Rule of Six, excerpt hosted by UC Berkeley](https://blogs.ischool.berkeley.edu/i290-viznarr-s12/the-rule-of-six-walter-murch/)
5. [YouTube — Key moments for audience retention](https://support.google.com/youtube/answer/9314415?hl=en-GB)
6. [EditMentor — Split edits, J-cuts and L-cuts](https://help.editmentor.com/en/articles/4753447-split-edits-j-cuts-vs-l-cuts)
7. [Adobe — Stabilization settings and the crop trade-off](https://helpx.adobe.com/uk/premiere/desktop/add-video-effects/commonly-used-effects/warp-stabilizer-settings.html)
8. [W3C — Captions for prerecorded media](https://www.w3.org/WAI/WCAG22/Understanding/captions-prerecorded)
9. [Meta — Reels watch-time insights](https://about.fb.com/news/2023/04/instagram-reels-trending-audio-and-gifts-updates/)

---

## VideoBot implementation priorities

Implementation review: 2026-11-28. The handbook above describes the desired editing decisions. This appendix records the initial gaps and implementation principles. See the implementation update below and PROJECT_PLAN.md for current status; remaining proposals are not claims of existing functionality.

### Gaps found at the start of this review

1. The media analysis has one coarse visual-quality score based on sampled images. Before this review, the story planner was not receiving that score or the original dimensions. Those fields are now supplied, alongside the output shape/size and an explicit statement that camera stability is unassessed.
2. Local sharpness/brightness and visual-change heuristics help choose sample images. They are not a reliable evaluation of the quality of every moment in a video, and sparse stills do not establish shake, sustained focus, or complete action timing.
3. Proposed source start/end times currently establish a center for a shot. The timing allocator can expand around that center to fill the target runtime. It therefore cannot guarantee staying inside an assessed, steady stretch, even when the initial highlight suggestion was good.
4. Story generation has general instructions about variety, an opening, and an ending. It has no explicit representation of setup, action, detail, reaction, payoff, shot scale, or an event that must remain intact.
5. Musical energy and beat positions influence timing, but the solver mainly distributes a requested runtime. It does not yet protect an action or reveal before moving a cut.

### Recommended order of implementation

| Priority | Guide principle | Concrete VideoBot behavior |
| --- | --- | --- |
| 1 | Separate significance from capture quality | Store story value separately from focus/readability, effective resolution, exposure, and motion stability. Prefer a cleaner equivalent take. Keep a unique weaker moment only when its contribution is clear, briefly, with an explicit reason or user override. Missing measurements remain unknown. |
| 1 | Find the usable stretch | Generate timestamped candidate windows inside each clip. Scan short moving-frame bursts locally for motion evidence, then use denser AI samples only where needed. A 20-second shaky recording may yield a two-second usable shot. |
| 1 | Preserve the usable stretch | Give each candidate a usable source range, protected event/reveal range, and available trimming handles. Enforce these during retiming and export. Beat matching and a target runtime must not expand a clip into rejected footage or cut away its payoff. Offer a shorter film when insufficient material supports the requested duration. |
| 2 | Make each beat contribute | Assign each chosen moment a role: establish, action, detail, reaction, payoff, or ambience. Plan short supported sequences, vary shot scale, and avoid repeated views that add no information. A continuous shot can perform several roles. |
| 2 | Create an honest opening and ending | Use the earliest strong readable moment compatible with chronological mode. Make the opening's promise agree with the actual payoff. An optional explicitly requested teaser may jump forward; chronological mode must not silently rearrange events or use an unrelated reaction. |
| 2 | Pace the information and emotion | Set duration preferences by role and chosen style. Trim dead lead-ins, preserve action, let reveals and scenery register, and create changes in intensity. Use musical beats/phrases when they fit those constraints. Avoid a uniform cadence and arbitrary padding. |
| 3 | Use sound as part of the story | Preserve selected real ambience and important sounds. Later, represent audio independently of picture so verified J/L-cuts and appropriate ambience bridges are possible. Do not imply that a sound/reaction belongs to an event without evidence. |
| 3 | Reframe and match with care | Actively compose around the main subject or a useful detail; keep enough cropped pixels. Background context alone does not require full-image fitting. Reserve it for essential action or interacting subjects that cannot fit the crop. Match adjacent exposure/color before adding an overall look. Stabilization is an optional repair with crop/warping checks, not a substitute for selecting a readable moment. |
| 3 | Review the assembled film | Validate source ranges, protected events, chronology, crop safety, and sound timing. Add a compact editorial review for repetition, weak openings, missing payoff, and pacing. An AI reviewer must mark dimensions it cannot observe as unknown. |

### Suggested candidate representation

Keep evidence close to the decision, rather than compressing everything into a single attractiveness score:

~~~text
asset_id, candidate_id
usable_source_in, usable_source_out
protected_event_in, protected_event_out
available_handles_before, available_handles_after
story_role, story_value, shot_scale, visible_subject_or_event
focus_readability, camera_stability, exposure, effective_output_resolution
quality_confidence, observed_evidence, unassessed_dimensions
preferred_duration, rationale, review_needed
~~~

These are proposed fields. They require schema/cache migration and a revised timing solver. Do not infer exact protected-event boundaries from widely spaced stills without further inspection.

### Practical quality checks and cost

- Measure available resolution in relation to the actual output fit/crop and motion, not just the file's nominal width. Portrait footage fitted into a landscape frame has different scaling requirements from a vertical crop taken out of a landscape source.
- Use temporal observations for stability. Smooth pans, intentional movement, moving subjects, and uneven handheld shake need different treatment. Low-confidence measurements should trigger inspection, not automatic rejection.
- Compare focus/exposure and take quality among similar subjects/views. A low-texture sky should not be rejected simply because an edge-based sharpness metric is small.
- Keep metadata checks, local temporal scans, and duplicate/take comparisons on the device where practical. Send only informative frames or uncertain candidate windows to the inexpensive vision model. Reuse those analyses for planning and chat.
- Keep the stronger model focused on story choices and trade-offs. An optional editorial review must fit the same project allowance.
- Prefer solving selection and safe trimming before adding elaborate transitions, blanket stabilization, automatic upscaling, full transcription, or model fine-tuning.

### How to establish that the edits improve

Compare old and revised edits made from the same small supplied collection, brief, output shape, runtime target, and music. Include a clean generic take versus a weaker unique action; a steady interval inside a shaky clip; a crop that hides the action; repeated scenery; and a beat near an important reveal.

Measure source feasibility, source fidelity, story/payoff, visual clarity, pacing/continuity, and audio/delivery separately. Record a reason for each preference, and mark unobserved dimensions. First verify that the source windows and events are preserved; then watch at normal speed, muted and with sound. A clean validator pass does not by itself prove an engaging film.

### Implementation update

The browser app now has local sampled capture-quality windows with explicit unknown/confidence states; output-aware resolution checks; quality preferences and must-use overrides; persistent usable/protected source constraints; and role/style-based pacing with limits on automatic photo padding. Beat snapping, chat/manual edits, settings refresh and export share the same constraints.

Relevant rules from this guide are compact stage-specific instructions in src/editorial.ts, accompanied by actual candidate evidence. Analysis separates subject significance from visible capture quality; the storyboard assigns purpose and varies supported coverage while preserving chronology and observed action. Missing evidence does not license invented camera-motion assessments, reactions, or action endpoints. The stronger planner also selects available music using story mood and catalog metadata; a local Choose for me path avoids extra AI calls.

Smart framing now follows the user's crop-first preference: identify the main subject and a normalized focal anchor, then compose a filling crop or intentional detail. A giraffe at a waterhole does not require keeping every secondary animal, the water and the entire landscape. Modest subject-based zoom also helps when source/output shapes match, while source pixel limits constrain extra enlargement. Only explicit essential action or interacting subjects that cannot fit justify full-image fitting. Old generic preserve advice does not force letterboxing. Preview/export share static crop centers and zoom; selected-shot AI refinement and manual overrides remain available. This is sampled evidence and static reframing, not object tracking or a guarantee that unobserved motion stays within the crop.

Controlled fixtures verify steady/panning/jerky motion, independent subject movement, weak exposure/detail, safe source windows and rendered crop content. These tests establish specific constraints, not professional editing quality across arbitrary trips. A broader human comparison, independent sound bridges, color matching, stabilization and separate assembled-film critique remain future work.
