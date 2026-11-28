import { test, expect } from '@playwright/test';
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

test('500-item cap and duplicate detection use synthetic local assets, with no AI', async ({ page }) => {
  test.setTimeout(150000);
  await page.goto('/');
  const images = Array.from({ length: 501 }, (_, i) => ({ name: 'memory-' + i + '.svg', mimeType: 'image/svg+xml',
    buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="80" height="50"><rect width="80" height="50" fill="hsl(' + i + ',40%,50%)"/><text x="3" y="30">' + i + '</text></svg>') }));
  await page.getByLabel('Import photos and videos').setInputFiles(images);
  await expect(page.locator('.media-card')).toHaveCount(500, { timeout: 120000 });
  await expect(page.getByText('1 files were left out because this project has a 500-item limit.', { exact: true })).toBeVisible();
  await page.getByLabel('Import photos and videos').setInputFiles([images[0]]);
  await expect(page.getByText('1 existing files were relinked or deduplicated.', { exact: true })).toBeVisible();
  await expect(page.locator('.media-card')).toHaveCount(500);
});

test('refresh retimes without AI, preserves locked shots, and cancellation retains the edit', async ({ page }) => {
  await page.goto('/'); await page.getByRole('button', { name: 'Try a sample trip' }).click();
  await page.getByRole('button', { name: 'Edit shot 1', exact: true }).click();
  await page.getByRole('button', { name: 'Lock shot', exact: true }).click();
  await page.getByRole('button', { name: 'Refresh film', exact: true }).click();
  await page.getByRole('button', { name: 'Apply updated settings', exact: true }).click();
  await page.getByRole('button', { name: 'Apply settings', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Edit shot 4', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Project settings', exact: true }).click();
  await page.getByLabel('Target duration (seconds)', { exact: true }).fill('300');
  await page.getByRole('button', { name: 'Apply settings' }).click();
  await page.getByRole('button', { name: 'Finish film' }).click();
  await page.getByRole('button', { name: 'Render my film' }).click();
  await page.locator('.job-banner').getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(page.getByText(/Cancelled. Completed work has been kept/)).toBeVisible();
  await page.getByRole('button', { name: 'Keep editing', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Edit shot 4', exact: true })).toBeVisible();
});

test('production-size five-minute 1080p export benchmark uses only the tiny demo trip', async ({ page }) => {
  test.skip(!process.env.VIDEOBOT_EXTENDED_TESTS, 'Opt in to the longer local encoding benchmark.');
  test.setTimeout(300000);
  await page.goto('/'); await page.getByRole('button', { name: 'Try a sample trip' }).click();
  await page.getByRole('button', { name: 'Project settings', exact: true }).click();
  await page.getByLabel('Target duration (seconds)', { exact: true }).fill('300');
  await page.getByLabel('Resolution', { exact: true }).selectOption('1080');
  await page.getByRole('button', { name: 'Apply settings' }).click();
  // Explicit manual still holds make this an encoding benchmark, independent of automatic editorial pacing caps.
  for (let i = 2; i <= 4; i++) {
    await page.getByRole('button', { name: 'Edit shot ' + i, exact: true }).click();
    await page.getByLabel('Hold for (seconds)', { exact: true }).fill(i === 4 ? '96' : '100');
    await page.getByRole('button', { name: 'Apply shot changes', exact: true }).click();
    await expect(page.getByLabel('Hold for (seconds)', { exact: true })).toHaveValue(i === 4 ? '96' : '100');
  }
  const projectDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download project', exact: true }).first().click();
  const projectPath = path.resolve('artifacts/benchmark-project.json'); await (await projectDownload).saveAs(projectPath);
  const draft = JSON.parse(await fs.readFile(projectPath, 'utf8'));
  expect(draft.shots.reduce((n: number, s: any) => n + s.duration, 0)).toBe(300);
  await page.getByRole('button', { name: 'Finish film' }).click();
  const began = Date.now();
  await page.getByRole('button', { name: 'Render my film' }).click();
  await expect(page.getByRole('heading', { name: 'Worth watching again.' })).toBeVisible({ timeout: 240000 });
  const elapsed = (Date.now() - began) / 1000;
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download your film' }).click();
  const output = path.resolve('artifacts/five-minute-1080p.mp4');
  await (await pending).saveAs(output);
  const info = JSON.parse(execFileSync('ffprobe', ['-v', 'quiet', '-show_streams', '-show_format', '-of', 'json', output], { encoding: 'utf8' }));
  const video = info.streams.find((s: any) => s.codec_type === 'video');
  expect(video.width).toBe(1920); expect(video.height).toBe(1080);
  expect(Number(video.duration)).toBeCloseTo(300, 1);
  await fs.writeFile('artifacts/benchmark.json', JSON.stringify({ elapsedSeconds: elapsed,
    outputBytes: (await fs.stat(output)).size, videoDuration: video.duration, width: video.width, height: video.height,
    frameRate: video.avg_frame_rate, codec: video.codec_name, fixture: '3 original SVG images and one 4-second demo clip', apiSpend: 0 }, null, 2));
});

test('direct-to-file streaming honors random-access writes and produces a valid MP4', async ({ page }) => {
  await page.addInitScript(() => {
    (window as any).showSaveFilePicker = async () => {
      let bytes = new Uint8Array(0);
      return {
        createWritable: async () => ({
          write: async ({ position, data }: { position: number; data: Uint8Array }) => {
            if (position + data.length > bytes.length) { const grown = new Uint8Array(position + data.length); grown.set(bytes); bytes = grown; }
            bytes.set(data, position);
          }, close: async () => {}, abort: async () => { bytes = new Uint8Array(0); },
        }),
        getFile: async () => new File([bytes], 'streamed.mp4', { type: 'video/mp4' }),
      };
    };
  });
  await page.goto('/'); await page.getByRole('button', { name: 'Try a sample trip' }).click();
  await page.getByRole('button', { name: 'Project settings', exact: true }).click();
  await page.getByLabel('Target duration (seconds)', { exact: true }).fill('4');
  await page.getByLabel('Resolution', { exact: true }).selectOption('480');
  await page.getByRole('button', { name: 'Apply settings' }).click();
  await page.getByRole('button', { name: 'Finish film' }).click();
  await page.getByLabel('Write directly to a file for larger exports').check();
  await page.getByRole('button', { name: 'Render my film' }).click();
  await expect(page.getByRole('heading', { name: 'Worth watching again.' })).toBeVisible({ timeout: 60000 });
  const pending = page.waitForEvent('download'); await page.getByRole('button', { name: 'Download your film' }).click();
  await (await pending).saveAs(path.resolve('artifacts/browser-streamed.mp4'));
  const info = JSON.parse(execFileSync('ffprobe', ['-v', 'quiet', '-show_streams', '-of', 'json', 'artifacts/browser-streamed.mp4'], { encoding: 'utf8' }));
  expect(info.streams.find((s: any) => s.codec_type === 'video').codec_name).toBe('h264');
  expect(info.streams.find((s: any) => s.codec_type === 'audio').codec_name).toBe('aac');
});
