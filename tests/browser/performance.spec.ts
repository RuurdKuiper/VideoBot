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
test('quick and thorough analyses overlap local work, obey request limits and keep separate caches', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'hardwareConcurrency', { value: 2 });
    const post = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function(message: any, ...args: any[]) {
      if (message?.type === 'quality') setTimeout(() => (post as any).call(this, message, ...args), 120);
      else (post as any).call(this, message, ...args);
    };
  });
  let calls = 0, active = 0, peak = 0, qualityCountAtFirstRequest = 0;
  await page.route('https://api.openai.com/v1/responses', async route => {
    calls++; peak = Math.max(peak, ++active);
    if (calls === 1) qualityCountAtFirstRequest = await page.locator('.analysis-card small.quality-label').count();
    const context = JSON.parse(route.request().postDataJSON().input[0].content[0].text), w = context.candidates[0];
    const result = { summary: 'A controlled scene', tags: [], mood: 'calm', quality: .8,
      highlights: [{ start: w.start, end: w.end, score: .9, description: 'A clear moment' }],
      framing: { mode: 'subject', x: .2, y: .2, width: .4, height: .4, focusX: .4, focusY: .4, cropFill: 1, preserveReason: 'none',
        confidence: .8, consistency: 'unknown', reason: 'The main subject' } };
    await new Promise(r => setTimeout(r, 800)); active--;
    await route.fulfill({ json: { status: 'completed', usage: { input_tokens: 10, output_tokens: 10 },
      output: [{ content: [{ type: 'output_text', text: JSON.stringify(result) }] }] } });
  });
  await page.goto('/');
  await page.getByLabel('Import photos and videos').setInputFiles(['tests/fixtures/quality/reference.jpg', 'tests/fixtures/quality/low-resolution.jpg',
    'tests/fixtures/quality/steady.mp4', 'tests/fixtures/quality/smooth-pan.mp4']);
  await expect(page.locator('.media-card')).toHaveCount(4);
  await page.getByRole('button', { name: 'Project settings', exact: true }).click();
  await page.getByLabel('Analysis depth', { exact: true }).selectOption('quick');
  await page.getByLabel('Capture quality', { exact: true }).selectOption('inclusive');
  await page.locator('details.advanced').filter({ hasText: 'AI models and cost estimates' }).locator('summary').click();
  await page.getByLabel('Concurrent AI requests', { exact: true }).selectOption('3');
  await page.getByRole('button', { name: 'Apply settings', exact: true }).click();
  await page.getByRole('button', { name: 'Connect AI', exact: true }).click();
  await page.getByLabel('OpenAI API key', { exact: true }).fill('controlled-test-key');
  await page.getByRole('button', { name: 'Use this key', exact: true }).click();
  await page.getByRole('button', { name: 'Analysis Find the good moments' }).click();
  await page.getByRole('button', { name: 'Analyze media', exact: true }).click();
  await expect(page.locator('.job-banner')).toHaveCount(0);
  const quick = await snapshot(page, 'performance-quick');
  expect(calls).toBe(4); expect(peak).toBeGreaterThan(1); expect(peak).toBeLessThanOrEqual(3);
  expect(qualityCountAtFirstRequest).toBeLessThan(4);
  expect(quick.assets.every((a: any) => a.technical.profile === 'quick')).toBe(true);
  expect(quick.assets.filter((a: any) => a.kind === 'video').every((a: any) => a.technical.inspectedFrames <= 27)).toBe(true);
  await page.getByRole('button', { name: 'Continue analysis', exact: true }).click();
  await expect(page.locator('.job-banner')).toHaveCount(0); expect(calls).toBe(4);
  await page.getByRole('button', { name: 'Project settings', exact: true }).click();
  await page.getByLabel('Analysis depth', { exact: true }).selectOption('thorough');
  await page.getByRole('button', { name: 'Apply settings', exact: true }).click();
  await page.getByRole('button', { name: 'Continue analysis', exact: true }).click();
  await expect(page.locator('.job-banner')).toHaveCount(0);
  const thorough = await snapshot(page, 'performance-thorough'); expect(calls).toBe(8);
  expect(thorough.assets.every((a: any) => a.technical.profile === 'thorough')).toBe(true);
  for (const a of thorough.assets.filter((a: any) => a.kind === 'video'))
    expect(a.technical.inspectedFrames).toBeGreaterThan(quick.assets.find((b: any) => b.id === a.id).technical.inspectedFrames);
});

test('preview stops paused repaints, preloads one source and plays video without repeated seeks', async ({ page }) => {
  await page.addInitScript(() => {
    (window as any).__previewDraws = 0; (window as any).__videoSeeks = 0;
    (window as any).__previewVideos = [];
    const create = Document.prototype.createElement;
    Document.prototype.createElement = function(tag: string, ...args: any[]) {
      const element = (create as any).call(this, tag, ...args);
      if (tag.toLowerCase() === 'video') (window as any).__previewVideos.push(element);
      return element;
    };
    const draw = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage = function(...args: any[]) {
      if (this.canvas.classList.contains('preview-canvas')) (window as any).__previewDraws++;
      return (draw as any).apply(this, args);
    };
    const descriptor = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'currentTime')!;
    Object.defineProperty(HTMLMediaElement.prototype, 'currentTime', { ...descriptor, set(value) {
      if (this.tagName === 'VIDEO') (window as any).__videoSeeks++;
      descriptor.set!.call(this, value);
    } });
  });
  await page.goto('/'); await page.getByRole('button', { name: 'Try a sample trip' }).click();
  await page.getByRole('button', { name: 'Edit shot 1', exact: true }).waitFor();
  await page.waitForTimeout(500);
  const draws = await page.evaluate(() => (window as any).__previewDraws);
  await page.waitForTimeout(350);
  expect(await page.evaluate(() => (window as any).__previewDraws)).toBe(draws);
  await page.getByRole('button', { name: 'Edit shot 3', exact: true }).click();
  await page.waitForTimeout(350);
  expect(await page.evaluate(() => (window as any).__previewVideos.filter((video: HTMLVideoElement) => video.hasAttribute('src')).length)).toBeLessThanOrEqual(2);
  await page.getByRole('button', { name: 'Edit shot 1', exact: true }).click();
  await page.waitForTimeout(350);
  expect(await page.evaluate(() => (window as any).__previewVideos.some((video: HTMLVideoElement) => video.hasAttribute('src') && video.readyState >= 2))).toBe(true);
  const start = Number(await page.getByLabel('Preview position').inputValue());
  const seeks = await page.evaluate(() => (window as any).__videoSeeks);
  await page.getByRole('button', { name: 'Play preview', exact: true }).click();
  await page.waitForTimeout(850);
  await page.getByRole('button', { name: 'Pause preview', exact: true }).click();
  expect(Number(await page.getByLabel('Preview position').inputValue())).toBeGreaterThan(start + .2);
  expect(await page.evaluate(() => (window as any).__videoSeeks) - seeks).toBeLessThanOrEqual(1);
  await page.getByLabel('Preview position').fill('1');
  expect(Number(await page.getByLabel('Preview position').inputValue())).toBeCloseTo(1, 1);
});

for (const mode of ['worker', 'fallback', 'worker-aac-fallback']) test(`${mode} export streams to a native file handle with source audio`, async ({ page }) => {
  const background = mode !== 'fallback';
  if (mode === 'worker-aac-fallback') await page.route('**/src/render.worker.ts*', async route => {
    const response = await route.fetch();
    await route.fulfill({ response, body: 'delete globalThis.AudioEncoder;\n' + await response.text() });
  });
  await page.addInitScript(({ background }) => {
    (window as any).__backgroundRender = false;
    if (!background) delete (window as any).OffscreenCanvas;
    const post = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function(message: any, ...args: any[]) {
      if (message?.type === 'render') (window as any).__backgroundRender = true;
      return (post as any).call(this, message, ...args);
    };
  }, { background });
  await page.goto('/');
  const pending = page.waitForEvent('download');
  const report = await page.evaluate(async () => {
    const root = '/src/';
    const { newProject } = await import(/* @vite-ignore */ root + 'domain.ts');
    const { inspectFile } = await import(/* @vite-ignore */ root + 'media.ts');
    const { makeTimeline } = await import(/* @vite-ignore */ root + 'timeline.ts');
    const { exportVideo } = await import(/* @vite-ignore */ root + 'render.ts');
    const file = new File([await (await fetch('/tests/fixtures/landscape-audio.mp4')).blob()], 'audio.mp4');
    const asset = await inspectFile(file), p = newProject(); p.assets = [asset];
    p.settings = { ...p.settings, duration: 3, resolution: 480, fps: 24, fade: 0, fit: 'contain', qualityPreference: 'inclusive' };
    p.shots = makeTimeline(p, [{ assetId: asset.id, start: .5, end: 2.5, duration: 2, caption: '', reason: 'Source audio test' }]).shots;
    const dir = await navigator.storage.getDirectory();
    const handle = await dir.getFileHandle('performance-test.mp4', { create: true });
    const started = performance.now();
    const blob = await exportVideo(p, new Map([[asset.id, file]]), undefined, () => {}, new AbortController().signal, handle);
    const a = document.createElement('a'); a.download = 'performance.mp4'; a.href = URL.createObjectURL(blob); a.click();
    return { elapsedMs: performance.now() - started, bytes: blob.size, background: (window as any).__backgroundRender, duration: p.shots[0].duration };
  });
  const output = path.resolve('artifacts/performance-' + mode + '.mp4');
  await (await pending).saveAs(output); expect(report.bytes).toBeGreaterThan(10000); expect(report.background).toBe(background);
  const info = JSON.parse(execFileSync('ffprobe', ['-v', 'quiet', '-show_streams', '-show_format', '-of', 'json', output], { encoding: 'utf8' }));
  expect(Number(info.format.duration)).toBeCloseTo(report.duration, 1);
  expect(info.streams.some((s: any) => s.codec_name === 'aac')).toBe(true);
  const bytes = execFileSync('ffmpeg', ['-v', 'error', '-i', output, '-f', 'f32le', '-ac', '1', '-ar', '8000', 'pipe:1']);
  const samples = new Float32Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 4);
  for (const start of [.1, 1.1]) {
    const chunk = samples.slice(Math.round(start * 8000), Math.round((start + .6) * 8000));
    expect(Math.sqrt(chunk.reduce((sum, v) => sum + v * v, 0) / chunk.length)).toBeGreaterThan(.005);
  }
  await fs.writeFile('artifacts/performance-' + mode + '.json', JSON.stringify(report));
});


test('cancelling a worker export aborts its native file transaction and releases resources', async ({ page }) => {
  await page.goto('/');
  const report = await page.evaluate(async () => {
    const root = '/src/';
    const { newProject } = await import(/* @vite-ignore */ root + 'domain.ts');
    const { inspectFile } = await import(/* @vite-ignore */ root + 'media.ts');
    const { makeTimeline } = await import(/* @vite-ignore */ root + 'timeline.ts');
    const { exportVideo } = await import(/* @vite-ignore */ root + 'render.ts');
    const file = new File([await (await fetch('/tests/fixtures/quality/reference.jpg')).blob()], 'photo.jpg');
    const asset = await inspectFile(file), p = newProject(); p.assets = [asset];
    p.settings = { ...p.settings, resolution: 480, duration: 120, qualityPreference: 'inclusive' };
    p.shots = makeTimeline(p, [{ assetId: asset.id, start: 0, end: 0, duration: 5, caption: '', reason: 'A manual hold' }]).shots;
    p.shots[0].duration = 120;
    const dir = await navigator.storage.getDirectory(), handle = await dir.getFileHandle('cancel-test.mp4', { create: true });
    const before = await handle.createWritable(); await before.write(new Uint8Array([1, 2, 3])); await before.close();
    const controller = new AbortController(); let name = '', rendered = false;
    try { await exportVideo(p, new Map([[asset.id, file]]), undefined, (fraction: number) => {
      if (fraction > 0 && fraction < .98) { rendered = true; controller.abort(); }
    }, controller.signal, handle); } catch (error) { name = (error as Error).name; }
    const result = [...new Uint8Array(await (await handle.getFile()).arrayBuffer())];
    const next = await handle.createWritable(); await next.abort();
    return { name, result, rendered };
  });
  expect(report).toEqual({ name: 'AbortError', result: [1, 2, 3], rendered: true });
});


test('overlapping sample requests reuse decoded frames and workspace cleanup releases the cache', async ({ page }) => {
  await page.goto('/');
  const report = await page.evaluate(async () => {
    const root = '/src/';
    const { inspectFile, sampleAsset, clearMediaCaches } = await import(/* @vite-ignore */ root + 'media.ts');
    const file = new File([await (await fetch('/tests/fixtures/quality/steady.mp4')).blob()], 'steady.mp4');
    const asset = await inspectFile(file); let decodes = 0;
    const decode = VideoDecoder.prototype.decode;
    VideoDecoder.prototype.decode = function(chunk) { decodes++; return decode.call(this, chunk); };
    const first = await sampleAsset(asset, file, 2, undefined, [.25, .75]);
    const before = decodes;
    const subset = await sampleAsset(asset, file, 1, undefined, [.25]);
    const reused = decodes === before && JSON.stringify(first[0]) === JSON.stringify(subset[0]);
    clearMediaCaches(); await sampleAsset(asset, file, 1, undefined, [.25]);
    return { reused, before, after: decodes };
  });
  expect(report.reused).toBe(true); expect(report.before).toBeGreaterThan(0); expect(report.after).toBeGreaterThan(report.before);
});
