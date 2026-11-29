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
