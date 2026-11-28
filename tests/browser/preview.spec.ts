import { test, expect, type Page } from '@playwright/test';

async function observePreview(page: Page, mode: string, withMusic = false) {
  await page.addInitScript(() => {
    (window as any).__previewFrames = [];
    const text = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function(value, ...args: any[]) {
      if (this.canvas.classList.contains('preview-canvas') && value.startsWith('shot-')) {
        const frames = (window as any).__previewFrames;
        frames.push({ shot: value, time: performance.now(), filmTime: Number((document.querySelector('[aria-label="Preview position"]') as HTMLInputElement)?.value ?? 0) });
      }
      return (text as any).call(this, value, ...args);
    };
  });
  await page.goto('/');
  const plan = await page.evaluate(async ({ mode, componentPath, withMusic }) => {
    const path = '/tests/browser/preview-fixture.ts';
    return (await import(/* @vite-ignore */ path)).mountPreview(mode, componentPath, withMusic);
  }, { mode, componentPath: process.env.VIDEOBOT_PREVIEW_BASELINE, withMusic });
  await expect(page.locator('canvas.preview-canvas')).toBeVisible();
  return plan;
}
for (const mode of ['fractional', 'source-end', 'mixed']) test(`preview plays ${mode} boundaries in order and stops without rewinding`, async ({ page }) => {
  test.setTimeout(20000);
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  const plan = await observePreview(page, mode);
  await page.getByRole('button', { name: 'Play preview', exact: true }).click();
  await expect.poll(async () => Number(await page.getByLabel('Preview position').inputValue()), { timeout: (plan.duration + 4) * 1000 }).toBeGreaterThan(plan.duration - .06);
  await expect(page.getByRole('button', { name: 'Play preview', exact: true })).toBeVisible();
  const observed = await page.evaluate(() => {
    const frames = (window as any).__previewFrames as { shot: string; time: number }[];
    return frames.filter((f, i) => !i || f.shot !== frames[i - 1].shot).map(f => f.shot);
  });
  expect(observed).toEqual(plan.shots.map((s: any) => s.id));
  const positions = await page.evaluate(() => (window as any).__previewFrames.map((f: any) => f.filmTime) as number[]);
  expect(positions.every((t, i) => !i || t >= positions[i - 1])).toBe(true);
  expect(errors).toEqual([]);
});


test('preview buffers delayed media without skipping a shot or losing the film position', async ({ page }) => {
  await page.addInitScript(() => {
    const urls = new Map<string, string>(), readyAfter = new WeakMap<HTMLMediaElement, number>();
    const create = URL.createObjectURL;
    URL.createObjectURL = blob => { const url = create(blob); if (blob instanceof File) urls.set(url, blob.name); return url; };
    const ready = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'readyState')!;
    Object.defineProperty(HTMLMediaElement.prototype, 'readyState', { ...ready, get() {
      if (urls.get(this.src) === 'variable-frame-rate.mp4') {
        (window as any).__delayedVideo = this;
        if (!readyAfter.has(this)) readyAfter.set(this, performance.now() + 1800);
        if (performance.now() < readyAfter.get(this)!) return 0;
      }
      return ready.get!.call(this);
    } });
  });
  const plan = await observePreview(page, 'mixed');
  await page.getByRole('button', { name: 'Play preview', exact: true }).click();
  await expect.poll(async () => Number(await page.getByLabel('Preview position').inputValue())).toBeGreaterThan(1.45);
  const pausedForBuffer = Number(await page.getByLabel('Preview position').inputValue());
  await page.waitForTimeout(300);
  expect(Number(await page.getByLabel('Preview position').inputValue())).toBeCloseTo(pausedForBuffer, 2);
  // A seek while metadata/readiness is pending must supersede the preload position.
  await page.getByLabel('Preview position').fill('1.98');
  await expect.poll(() => page.evaluate(() => (window as any).__previewFrames.at(-1)?.shot)).toBe('shot-3');
  expect(await page.evaluate(() => (window as any).__delayedVideo.currentTime)).toBeGreaterThan(1.6);
  await expect(page.getByRole('button', { name: 'Play preview', exact: true })).toBeVisible({ timeout: 8000 });
  const observed = await page.evaluate(() => {
    const frames = (window as any).__previewFrames;
    return frames.filter((f: any, i: number) => !i || f.shot !== frames[i - 1].shot).map((f: any) => f.shot);
  });
  expect(observed).toEqual(plan.shots.map((s: any) => s.id));
});

test('preview pauses, seeks across sources, resumes and replays with soundtrack alignment', async ({ page }) => {
  await page.addInitScript(() => {
    const NativeAudio = window.Audio;
    (window as any).Audio = class extends NativeAudio {
      constructor(...args: any[]) { super(...args); (window as any).__previewMusic = this; }
    };
  });
  const plan = await observePreview(page, 'mixed', true);
  await page.getByRole('button', { name: 'Play preview', exact: true }).click();
  await page.waitForTimeout(400);
  await page.getByRole('button', { name: 'Pause preview', exact: true }).click();
  const paused = Number(await page.getByLabel('Preview position').inputValue());
  await page.waitForTimeout(200);
  expect(Number(await page.getByLabel('Preview position').inputValue())).toBe(paused);
  expect(await page.evaluate(() => (window as any).__previewMusic.paused)).toBe(true);
  await page.getByLabel('Preview position').fill('1.98');
  await expect.poll(() => page.evaluate(() => (window as any).__previewFrames.at(-1)?.shot)).toBe('shot-3');
  await expect.poll(() => page.evaluate(() => (window as any).__previewMusic.currentTime)).toBeCloseTo(1.98 + plan.musicOffset, 1);
  await page.getByRole('button', { name: 'Play preview', exact: true }).click();
  await page.getByRole('button', { name: 'Mute preview', exact: true }).click();
  await expect.poll(() => page.evaluate(() => (window as any).__previewMusic.volume)).toBe(0);
  await expect(page.getByRole('button', { name: 'Play preview', exact: true })).toBeVisible({ timeout: 6000 });
  // Replay is the only automatic transition back to the first shot, and requires a click.
  await page.getByRole('button', { name: 'Play preview', exact: true }).click();
  await expect.poll(() => page.evaluate(() => (window as any).__previewFrames.at(-1)?.shot)).toBe('shot-1');
  expect(Number(await page.getByLabel('Preview position').inputValue())).toBeLessThan(.5);
  await page.getByLabel('Preview position').fill('2.805');
  await expect.poll(() => page.evaluate(() => (window as any).__previewFrames.at(-1)?.shot)).toBe('shot-4');
  await page.getByRole('button', { name: 'Pause preview', exact: true }).click();
  expect(Number(await page.getByLabel('Preview position').inputValue())).toBeGreaterThan(2.7);
});
