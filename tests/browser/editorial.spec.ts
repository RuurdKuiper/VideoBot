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
    highlights: [], framing: { mode: a.name === 'ship.svg' ? 'subject' : 'preserve', x: .68, y: .43, width: .12, height: .15,
      confidence: .95, consistency: 'consistent', reason: a.name === 'ship.svg' ? 'A small ship surrounded by open water.' : 'The complete landscape is the composition.' } }; });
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
      framing: { mode: 'preserve', x: 0, y: 0, width: 1, height: 1, confidence: .9, consistency: 'unknown', reason: 'The full scene matters.' } };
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
