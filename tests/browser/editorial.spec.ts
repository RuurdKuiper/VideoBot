import { test, expect, type Page } from '@playwright/test';
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

async function snapshot(page: Page, name: string) {
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download project', exact: true }).first().click();
  const file = path.resolve('artifacts/' + name + '.json'); await (await pending).saveAs(file);
  return JSON.parse(await fs.readFile(file, 'utf8'));
}
test('apply updated settings changes output and captions without AI or new shots', async ({ page }) => {
  let aiCalls = 0;
  await page.route('https://api.openai.com/**', async route => { aiCalls++; await route.abort(); });
  await page.goto('/'); await page.getByRole('button', { name: 'Try a sample trip' }).click();
  await page.getByRole('button', { name: 'Edit shot 1', exact: true }).click();
  await page.getByLabel('Caption', { exact: true }).fill('A moment to keep');
  await page.getByRole('button', { name: 'Apply shot changes' }).click();
  await page.getByRole('button', { name: 'Lock shot', exact: true }).click();
  const before = await snapshot(page, 'updated-settings-before');
  await page.getByRole('button', { name: 'Refresh film', exact: true }).click();
  await page.getByRole('button', { name: 'Apply updated settings', exact: true }).click();
  await page.getByLabel('Output shape', { exact: true }).selectOption('portrait');
  await page.getByLabel('Resolution', { exact: true }).selectOption('480');
  await page.getByLabel('Show captions', { exact: true }).check();
  await page.getByRole('button', { name: 'Apply settings', exact: true }).click();
  await expect(page.getByText(/Settings applied to the existing edit/)).toBeVisible();
  const after = await snapshot(page, 'updated-settings-after');
  expect(after.shots.map((s: any) => s.id)).toEqual(before.shots.map((s: any) => s.id));
  expect(after.shots[0]).toEqual(before.shots[0]);
  expect(after.story).toEqual(before.story); expect(after.musicChosenByUser).toBe(false);
  expect(after.settings).toMatchObject({ aspect: 'portrait', resolution: 480, captions: true });
  expect(after.usage).toHaveLength(0); expect(aiCalls).toBe(0);
  await expect(page.locator('canvas.preview-canvas')).toHaveAttribute('width', '480');
  await expect(page.locator('canvas.preview-canvas')).toHaveAttribute('height', '854');
  await page.screenshot({ path: 'artifacts/interface-updated-settings.png' });
  await page.getByRole('button', { name: 'Finish film' }).click();
  await page.getByRole('button', { name: 'Render my film' }).click();
  await expect(page.getByRole('heading', { name: 'Worth watching again.' })).toBeVisible({ timeout: 60000 });
});

test('local quality scan distinguishes controlled shake and moving subjects, without AI', async ({ page }) => {
  await page.route('https://api.openai.com/**', route => route.abort());
  await page.goto('/');
  await page.getByLabel('Import photos and videos').setInputFiles(['steady', 'smooth-pan', 'shaky', 'moving-subject', 'shaky-ends-steady-middle']
    .map(name => 'tests/fixtures/quality/' + name + '.mp4'));
  await expect(page.locator('.media-card')).toHaveCount(5);
  await page.getByRole('button', { name: 'Analysis Find the good moments' }).click();
  await page.getByRole('button', { name: 'Check quality without AI', exact: true }).click();
  await expect(page.locator('.job-banner')).toHaveCount(0, { timeout: 60000 });
  const p = await snapshot(page, 'quality-browser');
  const source = (name: string) => p.assets.find((a: any) => a.name === name + '.mp4');
  expect(source('steady').technical.windows.every((w: any) => w.motion === 'steady')).toBe(true);
  expect(source('smooth-pan').technical.windows.some((w: any) => w.motion === 'unstable')).toBe(false);
  expect(source('moving-subject').technical.windows.some((w: any) => w.motion === 'unstable')).toBe(false);
  expect(source('shaky').technical.windows.filter((w: any) => w.motion === 'unstable').length).toBeGreaterThanOrEqual(2);
  expect(source('shaky-ends-steady-middle').technical.windows[1]).toMatchObject({ start: 2, end: 4, motion: 'steady' });
  expect(p.usage).toHaveLength(0);
});

test('smart portrait framing crops a localized ship and preserves wide scenery in the actual export', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  const svg = (name: string, body: string) => ({ name, mimeType: 'image/svg+xml',
    buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="3840" height="2160">' + body + '</svg>') });
  const sources = [svg('ship.svg', '<rect width="3840" height="2160" fill="#267fb5"/><rect x="2611" y="929" width="461" height="324" fill="#ef3020"/>'),
    svg('panorama.svg', '<rect width="3840" height="2160" fill="#ebc074"/><rect width="400" height="2160" fill="#1abe58"/><rect x="3440" width="400" height="2160" fill="#265ddd"/>')];
  await page.goto('/'); await page.getByLabel('Import photos and videos').setInputFiles(sources);
  await expect(page.locator('.media-card')).toHaveCount(2);
  const p = await snapshot(page, 'framing-import');
  p.settings = { ...p.settings, duration: 8, resolution: 480, aspect: 'portrait', motion: false, captions: false, fade: 0 };
  p.assets.forEach((a: any) => { a.analysis = { key: 'fixture', model: 'controlled-fixture', summary: a.name, tags: [], mood: 'calm', quality: .95,
    highlights: [], framing: { mode: a.name === 'ship.svg' ? 'subject' : 'preserve', x: a.name === 'ship.svg' ? .68 : 0,
      y: a.name === 'ship.svg' ? .43 : 0, width: a.name === 'ship.svg' ? .12 : 1, height: a.name === 'ship.svg' ? .15 : 1,
      focusX: a.name === 'ship.svg' ? .74 : .5, focusY: .5, cropFill: 1, preserveReason: a.name === 'ship.svg' ? 'none' : 'essential_subjects',
      confidence: .95, consistency: 'consistent', reason: a.name === 'ship.svg' ? 'A small ship surrounded by open water.' : 'Both edge landmarks are indispensable to the comparison.' } }; });
  await page.getByLabel('Open saved project').setInputFiles({ name: 'framing.videobot.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(p)) });
  await expect(page.getByText('Project opened. Select your original files to relink them.')).toBeVisible();
  await page.getByLabel('Import photos and videos').setInputFiles(sources);
  await page.getByRole('button', { name: 'Quick local draft', exact: true }).click();
  await page.getByRole('button', { name: 'Edit shot 2', exact: true }).waitFor();
  const draft = await snapshot(page, 'framing-draft');
  const ship = draft.shots.find((s: any) => draft.assets.find((a: any) => a.id === s.assetId).name === 'ship.svg');
  const wide = draft.shots.find((s: any) => s.id !== ship.id);
  expect(ship).toMatchObject({ fit: 'cover', framingMode: 'auto', focalX: .74 });
  expect(wide).toMatchObject({ fit: 'blur', framingMode: 'auto' });
  await page.getByRole('button', { name: 'Edit shot 1', exact: true }).click();
  await page.screenshot({ path: 'artifacts/interface-smart-framing.png' });
  await page.getByRole('button', { name: 'Finish film' }).click();
  await page.getByRole('button', { name: 'Render my film' }).click();
  await expect(page.getByRole('heading', { name: 'Worth watching again.' })).toBeVisible({ timeout: 60000 });
  const pending = page.waitForEvent('download'); await page.getByRole('button', { name: 'Download your film' }).click();
  const movie = path.resolve('artifacts/smart-framing.mp4'); await (await pending).saveAs(movie);
  const pixel = (shot: any, x: number) => [...execFileSync('ffmpeg', ['-v', 'error', '-ss', String(shot.timelineStart + shot.duration / 2), '-i', movie,
    '-vf', 'crop=2:2:' + x + ':426,scale=1:1', '-frames:v', '1', '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-'])];
  const center = pixel(ship, 240), left = pixel(wide, 10), right = pixel(wide, 468);
  expect(center[0]).toBeGreaterThan(center[2] * 2); // Ship stays centered in the cropped film.
  expect(left[1]).toBeGreaterThan(left[0] * 2); // Both edge landmarks survive the wide shot.
  expect(right[2]).toBeGreaterThan(right[1] * 2);
  expect(errors).toEqual([]);
});

test('choose for me selects available music locally, and a later manual choice is preserved', async ({ page }) => {
  let calls = 0; await page.route('https://api.openai.com/**', async route => { calls++; await route.abort(); });
  await page.goto('/'); await page.getByRole('button', { name: 'Try a sample trip' }).click();
  await page.getByRole('button', { name: 'Finish film', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Music Find your rhythm' }).click();
  await page.getByRole('button', { name: 'Choose for me', exact: true }).click();
  const automatic = await snapshot(page, 'automatic-music');
  expect(automatic.musicChosenByUser).toBe(false); expect(automatic.musicReason).toContain('fits');
  await page.getByRole('button', { name: 'Use this track', exact: true }).last().click();
  const manual = await snapshot(page, 'manual-music'); expect(manual.musicChosenByUser).toBe(true);
  await page.getByRole('button', { name: 'Import Gather your memories' }).click();
  await page.getByRole('button', { name: 'Quick local draft', exact: true }).click();
  await page.getByRole('button', { name: 'Finish film', exact: true }).waitFor();
  const revised = await snapshot(page, 'manual-music-preserved');
  expect(revised.musicId).toBe(manual.musicId); expect(revised.musicChosenByUser).toBe(true); expect(calls).toBe(0);
});

test('parallel media analysis handles every asset and a repeat uses the cache', async ({ page }) => {
  let calls = 0;
  await page.route('https://api.openai.com/v1/responses', async route => {
    calls++;
    const body = route.request().postDataJSON(), context = JSON.parse(body.input[0].content[0].text);
    const w = context.candidates[0];
    const result = { summary: 'A controlled travel test scene', tags: ['landscape'], mood: 'calm', quality: .8,
      highlights: [{ start: context.type === 'photo' ? 0 : w.start, end: context.type === 'photo' ? 0 : w.end, description: 'A readable moment', score: .8 }],
      framing: { mode: 'subject', x: 0, y: 0, width: 1, height: 1, focusX: .5, focusY: .5, cropFill: 1, preserveReason: 'none', confidence: .9, consistency: 'unknown', reason: 'Center the main landscape feature.' } };
    await route.fulfill({ json: { status: 'completed', usage: { input_tokens: 100, output_tokens: 100 },
      output: [{ content: [{ type: 'output_text', text: JSON.stringify(result) }] }] } });
  });
  await page.goto('/');
  await page.getByLabel('Import photos and videos').setInputFiles(['tests/fixtures/quality/reference.jpg', 'tests/fixtures/quality/low-resolution.jpg',
    'tests/fixtures/quality/steady.mp4', 'tests/fixtures/quality/smooth-pan.mp4']);
  await expect(page.locator('.media-card')).toHaveCount(4);
  await page.getByRole('button', { name: 'Project settings', exact: true }).click();
  await page.getByLabel('Capture quality', { exact: true }).selectOption('inclusive');
  await page.getByRole('button', { name: 'Apply settings', exact: true }).click();
  await page.getByRole('button', { name: 'Connect AI', exact: true }).click();
  await page.getByLabel('OpenAI API key', { exact: true }).fill('controlled-test-key');
  await page.getByRole('button', { name: 'Use this key', exact: true }).click();
  await page.getByRole('button', { name: 'Analysis Find the good moments' }).click();
  await page.getByRole('button', { name: 'Analyze media', exact: true }).click();
  await expect(page.locator('.analysis-card .pill', { hasText: 'Analyzed' })).toHaveCount(4);
  expect(calls).toBe(4);
  await page.getByRole('button', { name: 'Continue analysis', exact: true }).click();
  await expect(page.locator('.job-banner')).toHaveCount(0);
  expect(calls).toBe(4);
});

test('automatic creation and story refresh prepare a complete edit without encoding until explicitly rendered', async ({ page }) => {
  await page.addInitScript(() => {
    (window as any).__encodedFrames = 0; (window as any).__renderStarts = 0;
    const post = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function(message: any, ...args: any[]) {
      if (message?.type === 'render') (window as any).__renderStarts++;
      return (post as any).call(this, message, ...args);
    };
    const encode = VideoEncoder.prototype.encode;
    VideoEncoder.prototype.encode = function(...args: Parameters<typeof encode>) {
      (window as any).__encodedFrames++; return encode.apply(this, args);
    };
  });
  let calls = 0;
  await page.route('https://api.openai.com/v1/responses', async route => {
    calls++;
    const context = JSON.parse(route.request().postDataJSON().input[0].content[0].text);
    const w = context.candidates?.[0];
    const result = !context.media && !context.candidates ? {
      mode: 'subject', x: .3, y: .2, width: .3, height: .4, focusX: .45, focusY: .4,
      cropFill: 1, preserveReason: 'none', confidence: .9, consistency: 'unknown', reason: 'Frame the main subject instead of the whole background.',
    } : context.media ? {
      title: 'A trip ready for review', summary: 'A chronological edit with a calm soundtrack.', mood: 'calm',
      chapters: [{ title: 'The journey', summary: 'A few memorable scenes.', assetIds: context.media.map((a: any) => a.id) }],
      shots: context.media.map((a: any, i: number) => ({ assetId: a.id, start: a.type === 'photo' ? 0 : a.candidates[0].start,
        end: a.type === 'photo' ? 0 : a.candidates[0].end, duration: 1.3, caption: 'Memory ' + (i + 1), reason: 'A readable scene.',
        role: i === 0 ? 'establish' : i === context.media.length - 1 ? 'payoff' : 'detail', scale: 'unknown',
        usableIn: a.type === 'photo' ? null : a.candidates[0].start, usableOut: a.type === 'photo' ? null : a.candidates[0].end,
        eventIn: null, eventOut: null, candidateId: a.candidates[0].id })),
      soundtrack: { trackId: 'acoustic', reason: 'A calm acoustic track for the quiet landscape scenes.' },
    } : { summary: 'A travel scene', tags: ['landscape'], mood: 'calm', quality: .9,
      highlights: [{ start: context.type === 'photo' ? 0 : w.start, end: context.type === 'photo' ? 0 : w.end, description: 'A readable scene.', score: .9 }],
      framing: { mode: 'subject', x: 0, y: 0, width: 1, height: 1, focusX: .5, focusY: .5, cropFill: 1, preserveReason: 'none', confidence: .9, consistency: 'unknown', reason: 'Center the main landscape feature.' } };
    await route.fulfill({ json: { status: 'completed', usage: { input_tokens: 100, output_tokens: 100 },
      output: [{ content: [{ type: 'output_text', text: JSON.stringify(result) }] }] } });
  });
  await page.goto('/');
  await page.getByLabel('Import photos and videos').setInputFiles(['public/demo/desert.svg', 'public/demo/mountains.svg', 'public/demo/coast.mp4']);
  await expect(page.locator('.media-card')).toHaveCount(3);
  await page.getByRole('button', { name: 'Project settings', exact: true }).click();
  await page.getByLabel('Target duration (seconds)', { exact: true }).fill('4');
  await page.getByLabel('Resolution', { exact: true }).selectOption('480');
  await page.getByRole('button', { name: 'Apply settings', exact: true }).click();
  await page.getByRole('button', { name: 'Connect AI', exact: true }).click();
  await page.getByLabel('OpenAI API key', { exact: true }).fill('controlled-test-key');
  await page.getByRole('button', { name: 'Use this key', exact: true }).click();
  await page.getByRole('button', { name: 'Create automatically', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'A film that feels like you.' })).toBeVisible();
  await expect(page.locator('.job-banner')).toHaveCount(0);
  expect(calls).toBe(4);
  const draft = await snapshot(page, 'automatic-review');
  expect(draft.assets.every((a: any) => a.analysis && a.technical)).toBe(true);
  expect(draft.story.title).toBe('A trip ready for review'); expect(draft.shots).toHaveLength(3);
  await expect(page.getByRole('img', { name: 'Target beats used to time cuts', exact: true })).toBeVisible();
  expect(await page.locator('.beat-grid line').count()).toBeGreaterThan(0);
  await expect(page.locator('.wave-label svg')).toHaveCount(0);
  const titleBox = await page.locator('.wave-label > span').boundingBox();
  const bpmBox = await page.locator('.wave-label > small').boundingBox();
  expect(bpmBox!.x - titleBox!.x - titleBox!.width).toBeLessThan(20);
  await page.locator('.waveform').screenshot({ path: 'artifacts/interface-target-beats.png' });
  expect(draft.musicId).toBe('acoustic'); expect(draft.musicChosenByUser).toBe(false);
  expect(draft.shots.at(-1).timelineStart + draft.shots.at(-1).duration).toBe(4);
  expect(await page.evaluate(() => (window as any).__encodedFrames + (window as any).__renderStarts)).toBe(0);
  // Reopen compatible v4 analyses which had only blanket preserve advice. Only selected crops need new AI evidence.
  const legacy = structuredClone(draft);
  for (const a of legacy.assets) {
    a.analysis.key = ['analysis-v4-editorial', a.id, legacy.settings.visionModel, legacy.settings.samples, '768-low'].join(':');
    a.analysis.framing = { mode: 'preserve', x: 0, y: 0, width: 1, height: 1, confidence: .9, consistency: 'unknown', reason: 'Preserve the entire scene and its context.' };
  }
  for (const s of legacy.shots) { delete s.framing; s.fit = 'blur'; s.framingMode = 'auto'; }
  await page.getByLabel('Open saved project').setInputFiles({ name: 'legacy.videobot.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(legacy)) });
  await expect(page.getByText('Project opened. Select your original files to relink them.')).toBeVisible();
  await page.getByLabel('Import photos and videos').setInputFiles(['public/demo/desert.svg', 'public/demo/mountains.svg', 'public/demo/coast.mp4']);
  await expect(page.locator('.job-banner')).toHaveCount(0);
  await page.getByRole('button', { name: 'Import Gather your memories' }).click();
  await page.getByRole('button', { name: 'Create automatically', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'A film that feels like you.' })).toBeVisible();
  await expect(page.locator('.job-banner')).toHaveCount(0);
  expect(calls).toBe(5); // Only the story: matching orientations need no paid crop refinement.
  expect((await snapshot(page, 'automatic-legacy-crops')).shots.every((s: any) => s.fit === 'contain' && s.cropZoom === 1)).toBe(true);
  expect(await page.evaluate(() => (window as any).__encodedFrames + (window as any).__renderStarts)).toBe(0);
  await page.getByRole('button', { name: 'Refresh film', exact: true }).click();
  await page.getByRole('button', { name: 'Update story & preview', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'A film that feels like you.' })).toBeVisible();
  await expect(page.locator('.job-banner')).toHaveCount(0);
  expect(calls).toBe(6); // Cached media; only the storyboard was requested again.
  expect(await page.evaluate(() => (window as any).__encodedFrames + (window as any).__renderStarts)).toBe(0);
  await page.getByRole('button', { name: 'Finish film', exact: true }).click();
  expect(await page.evaluate(() => (window as any).__encodedFrames + (window as any).__renderStarts)).toBe(0);
  await page.getByRole('button', { name: 'Render my film', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Worth watching again.' })).toBeVisible({ timeout: 60000 });
  expect(await page.evaluate(() => (window as any).__encodedFrames + (window as any).__renderStarts)).toBeGreaterThan(0);
});

test('auto choose alternative replaces one shot, supports AI or local selection, Undo and locks', async ({ page }) => {
  let calls = 0;
  await page.route('https://api.openai.com/v1/responses', async route => {
    calls++; const context = JSON.parse(route.request().postDataJSON().input[0].content[0].text);
    await route.fulfill({ json: { status: 'completed', usage: { input_tokens: 100, output_tokens: 100 }, output: [{ content: [{ type: 'output_text',
      text: JSON.stringify(context.candidates ? { candidateId: context.candidates[0].id, reason: 'An alternative view with the same story purpose.', caption: 'Another memory' }
        : { mode: 'subject', x: .3, y: .2, width: .4, height: .4, focusX: .5, focusY: .4, cropFill: 1, preserveReason: 'none',
          confidence: .9, consistency: 'unknown', reason: 'Compose around the main subject.' }) }] }] } });
  });
  await page.goto('/'); await page.getByRole('button', { name: 'Try a sample trip' }).click();
  await page.getByRole('button', { name: 'Finish film', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Project settings', exact: true }).click();
  await page.getByLabel('Keep chronological order', { exact: true }).uncheck();
  await page.getByRole('button', { name: 'Apply settings', exact: true }).click();
  await page.getByLabel('Import photos and videos').setInputFiles({ name: 'alternative.svg', mimeType: 'image/svg+xml',
    buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080"><rect width="1920" height="1080" fill="#4c917b"/></svg>') });
  await expect(page.locator('.job-banner')).toHaveCount(0);
  await page.getByRole('button', { name: 'Edit shot 2', exact: true }).click();
  const before = await snapshot(page, 'alternative-before'), target = before.shots[1];
  const alternative = page.getByRole('button', { name: 'Auto choose alternative', exact: true });
  const remove = await page.getByRole('button', { name: 'Remove shot', exact: true }).boundingBox(), choose = await alternative.boundingBox();
  expect(choose!.x).toBeGreaterThan(remove!.x); expect(Math.abs(choose!.y - remove!.y)).toBeLessThan(2);
  await alternative.click(); await expect(page.locator('.job-banner')).toHaveCount(0);
  const after = await snapshot(page, 'alternative-after');
  expect(after.shots[1].id).toBe(target.id); expect(after.shots[1].duration).toBe(target.duration);
  expect(after.assets.find((a: any) => a.id === after.shots[1].assetId).name).toBe('alternative.svg');
  expect(after.shots.filter((s: any) => s.id !== target.id)).toEqual(before.shots.filter((s: any) => s.id !== target.id));
  expect(calls).toBe(0);
  await page.getByRole('button', { name: 'Undo edit', exact: true }).click();
  expect((await snapshot(page, 'alternative-undo')).shots).toEqual(before.shots);
  await page.getByRole('button', { name: 'Connect AI', exact: true }).click();
  await page.getByLabel('OpenAI API key', { exact: true }).fill('controlled-test-key');
  await page.getByRole('button', { name: 'Use this key', exact: true }).click();
  await alternative.click(); await expect(page.locator('.job-banner')).toHaveCount(0);
  expect(calls).toBe(1); await expect(page.getByLabel('Caption', { exact: true })).toHaveValue('Another memory');
  expect((await snapshot(page, 'alternative-ai-usage')).usage).toHaveLength(1);
  await page.getByRole('button', { name: 'Lock shot', exact: true }).click();
  await expect(alternative).toBeDisabled();
});

test('AI crop refinement anchors a subject detail and persists through format changes and reopening', async ({ page }) => {
  let calls = 0;
  await page.route('https://api.openai.com/v1/responses', async route => {
    calls++;
    await route.fulfill({ json: { status: 'completed', usage: { input_tokens: 100, output_tokens: 100 }, output: [{ content: [{ type: 'output_text',
      text: JSON.stringify({ mode: 'subject', x: .4, y: .06, width: .3, height: .85, focusX: .55, focusY: .2, cropFill: 1, preserveReason: 'none',
        confidence: .95, consistency: 'unknown', reason: 'An intentional head-and-neck detail; the background context is secondary.' }) }] }] } });
  });
  await page.goto('/');
  await page.getByLabel('Import photos and videos').setInputFiles({ name: 'portrait-subject.svg', mimeType: 'image/svg+xml',
    buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920"><rect width="1080" height="1920" fill="#82acb0"/><rect x="500" y="200" width="200" height="400" fill="#de7740"/></svg>') });
  await expect(page.locator('.media-card')).toHaveCount(1);
  await page.getByRole('button', { name: 'Quick local draft', exact: true }).click();
  await page.getByRole('button', { name: 'Edit shot 1', exact: true }).click();
  await page.getByRole('button', { name: 'Connect AI', exact: true }).click();
  await page.getByLabel('OpenAI API key', { exact: true }).fill('controlled-test-key');
  await page.getByRole('button', { name: 'Use this key', exact: true }).click();
  await page.getByRole('button', { name: 'Refine crop with AI', exact: true }).click();
  await expect(page.locator('.job-banner')).toHaveCount(0);
  const refined = await snapshot(page, 'crop-refined');
  expect(refined.shots[0]).toMatchObject({ fit: 'cover', focalY: .2, framing: { focusY: .2, preserveReason: 'none' } });
  for (const aspect of ['portrait', 'landscape']) {
    await page.getByRole('button', { name: 'Project settings', exact: true }).click();
    await page.getByLabel('Output shape', { exact: true }).selectOption(aspect);
    await page.getByRole('button', { name: 'Apply settings', exact: true }).click();
    if (aspect === 'portrait') {
      expect((await snapshot(page, 'crop-matching-orientation')).shots[0]).toMatchObject({ fit: 'contain', cropZoom: 1, focalX: .5, focalY: .5 });
      await expect(page.getByRole('button', { name: 'Refine crop with AI', exact: true })).toBeDisabled();
    }
  }
  const saved = await snapshot(page, 'crop-refined-saved');
  expect(saved.shots[0].focalY).toBe(.2);
  await page.getByLabel('Open saved project').setInputFiles({ name: 'crop.videobot.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(saved)) });
  await expect(page.getByText('Project opened. Select your original files to relink them.')).toBeVisible();
  expect((await snapshot(page, 'crop-refined-reopened')).shots[0].focalY).toBe(.2);
  expect(calls).toBe(1);
});

test('Smart framing exports whole, intermediate and filled compositions, with editable soft crops', async ({ page }) => {
  test.setTimeout(45000);
  const sources = [0, .5, 1].map((fill, i) => ({ name: 'crop-' + i + '.svg', mimeType: 'image/svg+xml',
    buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080"><!--' + fill + '--><rect width="1920" height="1080" fill="#dc2814"/></svg>') }));
  await page.goto('/'); await page.getByLabel('Import photos and videos').setInputFiles(sources);
  await expect(page.locator('.media-card')).toHaveCount(3);
  const project = await snapshot(page, 'partial-import');
  project.settings = { ...project.settings, duration: 6, averageShot: 2, resolution: 480, aspect: 'portrait', motion: false, captions: false, fade: 0, qualityPreference: 'inclusive' };
  project.musicId = null; project.musicChosenByUser = true;
  project.assets.forEach((a: any, i: number) => { a.captureDate = new Date(Date.UTC(2026, 0, i + 1)).toISOString(); a.dateSource = 'capture'; a.analysis = { key: 'fixture', model: 'fixture', summary: a.name, tags: [], mood: 'calm', quality: .95, highlights: [],
    framing: { mode: 'subject', x: .3, y: .3, width: .4, height: .4, focusX: .5, focusY: .5, cropFill: i / 2, preserveReason: 'none', confidence: .95, consistency: 'consistent', reason: 'Controlled crop amount.' } }; });
  await page.getByLabel('Open saved project').setInputFiles({ name: 'partial.videobot.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(project)) });
  await expect(page.getByText('Project opened. Select your original files to relink them.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add media', exact: true })).toBeEnabled();
  await page.getByLabel('Import photos and videos').setInputFiles(sources);
  await expect(page.locator('.relink-banner')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Quick local draft', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: 'Quick local draft', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'A film that feels like you.' })).toBeVisible({ timeout: 10000 });
  await expect(page.getByRole('button', { name: 'Edit shot 3', exact: true })).toBeVisible();
  const draft = await snapshot(page, 'partial-draft');
  expect(draft.shots.map((s: any) => s.cropFill)).toEqual([0, .5, 1]);
  await page.getByRole('button', { name: 'Edit shot 2', exact: true }).click();
  await expect(page.getByLabel('Image fit', { exact: true })).toHaveValue('auto');
  const slider = page.getByLabel('Crop amount', { exact: true });
  await expect(slider).toHaveValue('0.5');
  await slider.press('End'); await expect(slider).toHaveValue('1');
  await slider.press('Home'); await expect(slider).toHaveValue('0');
  for (let i = 0; i < 50; i++) await slider.press('ArrowRight');
  await expect(slider).toHaveValue('0.5');
  await page.getByRole('button', { name: 'Apply shot changes' }).click();
  await page.screenshot({ path: 'artifacts/interface-partial-crop.png' });
  await page.getByRole('button', { name: 'Finish film' }).click(); await page.getByRole('button', { name: 'Render my film' }).click();
  await expect(page.getByRole('heading', { name: 'Worth watching again.' })).toBeVisible({ timeout: 60000 });
  const pending = page.waitForEvent('download'); await page.getByRole('button', { name: 'Download your film' }).click();
  const movie = path.resolve('artifacts/partial-framing.mp4'); await (await pending).saveAs(movie);
  const pixel = (shot: any, y: number) => [...execFileSync('ffmpeg', ['-v', 'error', '-ss', String(shot.timelineStart + shot.duration / 2), '-i', movie,
    '-vf', 'crop=2:2:240:' + y + ',scale=1:1', '-frames:v', '1', '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-'])][0];
  expect(pixel(draft.shots[0], 220)).toBeLessThan(170);
  expect(pixel(draft.shots[1], 220)).toBeGreaterThan(200);
  expect(pixel(draft.shots[1], 60)).toBeLessThan(170);
  expect(pixel(draft.shots[2], 60)).toBeGreaterThan(200);
});
