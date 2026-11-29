import { test, expect } from '@playwright/test';
import { newProject } from '../../src/domain';
import { analysisKey } from '../../src/openai';

test('rewriting a fully cached 500-item project survives an API rejection and retry', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  let calls = 0;
  await page.route('https://api.openai.com/v1/responses', async route => {
    calls++;
    if (calls === 1) return route.fulfill({ status: 400, headers: { 'x-request-id': 'req_cached_story', 'access-control-expose-headers': 'x-request-id' }, json: { error: { code: 'invalid_prompt', message: 'Invalid prompt: your prompt was flagged as potentially violating our usage policy.' } } });
    const context = JSON.parse(route.request().postDataJSON().input[0].content[0].text), asset = context.media[0];
    const result = { title: 'Rewritten cached trip', summary: 'A new story from existing analysis.', mood: 'calm',
      chapters: [{ title: 'One memory', summary: 'A clear scene.', assetIds: [asset.id] }],
      shots: [{ assetId: asset.id, start: 0, end: 0, duration: 3, caption: 'A memory', reason: 'A clear moment', role: 'payoff', scale: 'unknown',
        usableIn: null, usableOut: null, eventIn: null, eventOut: null, candidateId: null }],
      soundtrack: { trackId: null, reason: 'Keep original sound.' } };
    await route.fulfill({ json: { status: 'completed', usage: { input_tokens: 100, output_tokens: 100 }, output: [{ content: [{ type: 'output_text', text: JSON.stringify(result) }] }] } });
  });
  await page.goto('/');
  const project = (() => {
    const p = newProject(); p.settings.budget = 100;
    const thumbnail = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="80" height="50"><rect width="80" height="50" fill="#64877d"/></svg>');
    p.assets = Array.from({ length: 500 }, (_, i) => {
      const a: any = { id: 'cached-' + i, name: 'memory-' + i + '.jpg', kind: 'photo', width: 3840, height: 2160,
        size: 100, lastModified: i, captureDate: null, dateSource: 'file', duration: 0, firstTimestamp: 0,
        hasAudio: false, included: true, mustUse: false, status: 'ready', thumbnail,
        technical: { version: 1, profile: 'thorough', inspectedFrames: 1, windows: [{ id: 'w0', start: 0, end: 0,
          clarity: .9, exposure: .9, stability: null, confidence: 0, motion: 'unknown', score: .9, reasons: [], validPairs: 0, totalPairs: 0 }] } };
      a.analysis = { key: analysisKey(a, p.settings), model: p.settings.visionModel, summary: 'A quiet landscape.', tags: [], mood: 'calm', quality: .9, highlights: [] };
      return a;
    });
    p.story = { title: 'Previous cached trip', summary: 'Keep this story on failure.', mood: 'calm', chapters: [], shots: [] };
    return p;
  })();
  await page.getByLabel('Open saved project').setInputFiles({ name: 'cached.videobot.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(project)) });
  await expect(page.getByText('Project opened. Select your original files to relink them.')).toBeVisible();
  await page.getByRole('button', { name: 'Connect AI', exact: true }).click();
  await page.getByLabel('OpenAI API key', { exact: true }).fill('controlled-test-key');
  await page.getByRole('button', { name: 'Use this key', exact: true }).click();
  await page.getByRole('button', { name: 'Story Give it a little meaning' }).click();
  await page.getByRole('button', { name: 'Rewrite story', exact: true }).click();
  await expect(page.locator('.job-banner')).toHaveCount(0);
  await expect(page.getByText(/OpenAI 400 during Plan story/)).toBeVisible();
  await expect(page.getByText(/Request ID: req_cached_story/)).toBeVisible();
  // A trailing progress timer must not bring a failed/finished job banner back.
  await page.waitForTimeout(160); await expect(page.locator('.job-banner')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Previous cached trip' })).toBeVisible();
  expect(calls).toBe(1);
  await page.getByRole('button', { name: 'Rewrite story', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Rewritten cached trip' })).toBeVisible();
  await expect(page.locator('.job-banner')).toHaveCount(0);
  await page.waitForTimeout(160); await expect(page.locator('.job-banner')).toHaveCount(0);
  expect(calls).toBe(2);
  expect(errors.filter(e => /update depth|#185|react error/i.test(e))).toEqual([]);
});

test('a missing story item is skipped in planning and chat, while an all-missing rewrite preserves the edit', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  let calls = 0;
  await page.route('https://api.openai.com/v1/responses', async route => {
    calls++;
    const input = JSON.parse(route.request().postDataJSON().input[0].content[0].text);
    const media = input.media ?? input.context.media;
    const proposal = (assetId: string) => ({ assetId, start: 0, end: 0, duration: 3, caption: 'A memory', reason: 'A clear moment', role: 'payoff', scale: 'unknown',
      usableIn: null, usableOut: null, eventIn: null, eventOut: null, candidateId: null });
    const story = { title: calls === 2 ? 'Recovered chat story' : 'Recovered trip', summary: 'A usable story.', mood: 'calm',
      chapters: [{ title: 'Keep', summary: 'Good memories', assetIds: [media[0].id, 'missing-file'] }, { title: 'Gone', summary: '', assetIds: ['missing-file'] }],
      shots: calls === 3 ? [proposal('missing-file')] : [proposal(media[0].id), proposal('missing-file'), proposal(media[1].id)],
      soundtrack: { trackId: null, reason: 'Original sound.' } };
    const result = calls === 2 ? { message: 'A calmer story.', operations: [], story } : story;
    await route.fulfill({ json: { status: 'completed', usage: { input_tokens: 100, output_tokens: 100 }, output: [{ content: [{ type: 'output_text', text: JSON.stringify(result) }] }] } });
  });
  const p = newProject(); p.settings.duration = 6;
  const thumbnail = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="80" height="50"><rect width="80" height="50" fill="#64877d"/></svg>');
  p.assets = [0, 1].map(i => {
    const a: any = { id: 'ready-' + i, name: 'memory-' + i + '.jpg', kind: 'photo', width: 3840, height: 2160,
      size: 100, lastModified: i, captureDate: null, dateSource: 'file', duration: 0, firstTimestamp: 0,
      hasAudio: false, included: true, mustUse: false, status: 'ready', thumbnail,
      technical: { version: 1, profile: 'thorough', inspectedFrames: 1, windows: [{ id: 'w0', start: 0, end: 0,
        clarity: .9, exposure: .9, stability: null, confidence: 0, motion: 'unknown', score: .9, reasons: [], validPairs: 0, totalPairs: 0 }] } };
    a.analysis = { key: analysisKey(a, p.settings), model: p.settings.visionModel, summary: 'A landscape.', tags: [], mood: 'calm', quality: .9, highlights: [] }; return a;
  });
  await page.goto(process.env.VIDEOBOT_TEST_URL || '/');
  await page.getByLabel('Open saved project').setInputFiles({ name: 'ready.videobot.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(p)) });
  await expect(page.getByText('Project opened. Select your original files to relink them.')).toBeVisible();
  await page.getByRole('button', { name: 'Connect AI', exact: true }).click();
  await page.getByLabel('OpenAI API key', { exact: true }).fill('controlled-test-key');
  await page.getByRole('button', { name: 'Use this key', exact: true }).click();
  await page.getByRole('button', { name: 'Story Give it a little meaning' }).click();
  await page.getByRole('button', { name: 'Write my story', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Recovered trip', exact: true })).toBeVisible();
  await expect(page.locator('.notice')).toContainText('Skipped 1 unavailable media item and 1 proposed shot');
  await expect(page.locator('.chapter')).toHaveCount(1); expect(calls).toBe(1);
  await page.getByLabel('Message to VideoBot', { exact: true }).fill('Rewrite this as a calmer story');
  await page.getByRole('button', { name: 'Send message', exact: true }).click();
  await expect(page.locator('.chat-message.assistant')).toContainText('Kept the rest of the storyboard');
  await expect(page.getByRole('button', { name: 'Edit shot 2', exact: true })).toBeVisible(); expect(calls).toBe(2);
  await page.getByRole('button', { name: 'Story Give it a little meaning' }).click();
  await expect(page.getByRole('heading', { name: 'Recovered chat story', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Rewrite story', exact: true }).click();
  await expect(page.locator('.notice')).toContainText('no usable shots');
  await expect(page.getByRole('heading', { name: 'Recovered chat story', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Edit Make it feel like you' }).click();
  await expect(page.getByRole('button', { name: 'Edit shot 2', exact: true })).toBeVisible();
  expect(calls).toBe(3); expect(errors).toEqual([]);
});
