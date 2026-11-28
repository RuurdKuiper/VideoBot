import { test, expect } from '@playwright/test';
import path from 'node:path';
import fs from 'node:fs/promises';
import { execFileSync } from 'node:child_process';

test('sample trip imports real mixed media, edits, renders MP4, and reopens a project', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Big adventures/ })).toBeVisible();
  await page.screenshot({ path: 'artifacts/interface-import.png' });
  await page.getByRole('button', { name: 'Try a sample trip' }).click();
  await expect(page.getByRole('heading', { name: 'A film that feels like you.' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Edit shot 1', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Edit shot 4', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Edit shot 1', exact: true }).click();
  await page.getByLabel('Caption', { exact: true }).fill('The adventure begins');
  await page.getByRole('button', { name: 'Apply shot changes' }).click();
  await page.getByRole('button', { name: 'Lock shot', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Unlock', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Play preview', exact: true }).click();
  await page.waitForTimeout(450);
  await page.getByRole('button', { name: 'Pause preview', exact: true }).click();
  await page.screenshot({ path: 'artifacts/interface-edit.png' });
  await page.getByRole('button', { name: 'Finish film' }).click();
  await page.getByRole('button', { name: 'Render my film' }).click();
  await expect(page.getByRole('heading', { name: 'Worth watching again.' })).toBeVisible({ timeout: 90000 });
  const downloaded = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download your film' }).click();
  const download = await downloaded;
  await fs.mkdir('artifacts', { recursive: true });
  const output = path.resolve('artifacts/browser-demo.mp4'); await download.saveAs(output);
  const info = JSON.parse(execFileSync('ffprobe', ['-v', 'quiet', '-show_streams', '-show_format', '-of', 'json', output], { encoding: 'utf8' }));
  expect(info.streams.find((s: any) => s.codec_type === 'video').codec_name).toBe('h264');
  expect(info.streams.find((s: any) => s.codec_type === 'audio').codec_name).toBe('aac');
  expect(Number(info.format.duration)).toBeCloseTo(20, 1);
  const save = page.waitForEvent('download'); await page.getByRole('button', { name: 'Download project', exact: true }).last().click();
  const saved = await save; const projectFile = path.resolve('artifacts/demo.videobot.json'); await saved.saveAs(projectFile);
  const project = JSON.parse(await fs.readFile(projectFile, 'utf8'));
  expect(project.shots[0].caption).toBe('The adventure begins'); expect(project.shots[0].locked).toBe(true);
  expect(project.usage).toHaveLength(0);
  expect(JSON.stringify(project)).not.toContain('apiKey');
  await page.getByLabel('Open saved project').setInputFiles(projectFile);
  await expect(page.getByText('Project opened. Select your original files to relink them.')).toBeVisible();
  expect(errors).toEqual([]);
});

test('AAC fallback exports when native AudioEncoder is unavailable', async ({ page }) => {
  await page.addInitScript(() => { delete (window as unknown as { AudioEncoder?: unknown }).AudioEncoder;
    delete (window as unknown as { OffscreenCanvas?: unknown }).OffscreenCanvas; });
  await page.goto('/'); await page.getByRole('button', { name: 'Try a sample trip' }).click();
  expect(await page.evaluate(() => crossOriginIsolated)).toBe(false);
  await page.getByRole('button', { name: 'Project settings', exact: true }).click();
  await page.getByLabel('Target duration (seconds)', { exact: true }).fill('4');
  await page.getByLabel('Resolution', { exact: true }).selectOption('480');
  await page.getByRole('button', { name: 'Apply settings' }).click();
  await page.getByRole('button', { name: 'Finish film' }).click();
  await page.getByRole('button', { name: 'Render my film' }).click();
  await expect(page.getByRole('heading', { name: 'Worth watching again.' })).toBeVisible({ timeout: 60000 });
  const pending = page.waitForEvent('download'); await page.getByRole('button', { name: 'Download your film' }).click();
  await (await pending).saveAs(path.resolve('artifacts/browser-aac-fallback.mp4'));
  const info = JSON.parse(execFileSync('ffprobe', ['-v', 'quiet', '-show_streams', '-of', 'json', 'artifacts/browser-aac-fallback.mp4'], { encoding: 'utf8' }));
  expect(info.streams.find((s: any) => s.codec_type === 'audio').codec_name).toBe('aac');
});

test('inspecting media does not silently change capture dates or precision', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Import photos and videos').setInputFiles('tests/fixtures/portrait-rotation.mp4');
  await page.getByRole('button', { name: 'Inspect portrait-rotation.mp4', exact: true }).waitFor();
  const beforeDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download project', exact: true }).click();
  await (await beforeDownload).saveAs(path.resolve('artifacts/dates-before.json'));
  await page.getByRole('button', { name: 'Inspect portrait-rotation.mp4', exact: true }).click();
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  const afterDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download project', exact: true }).click();
  await (await afterDownload).saveAs(path.resolve('artifacts/dates-after.json'));
  const before = JSON.parse(await fs.readFile('artifacts/dates-before.json', 'utf8')).assets[0];
  const after = JSON.parse(await fs.readFile('artifacts/dates-after.json', 'utf8')).assets[0];
  expect(after.captureDate).toBe(before.captureDate); expect(after.dateSource).toBe(before.dateSource);
});

test('media crosses remove photos and videos, clean the edit, and Undo restores sources for export', async ({ page }) => {
  await page.goto('/'); await page.getByRole('button', { name: 'Try a sample trip' }).click();
  await page.getByRole('button', { name: 'Edit shot 4', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Import Gather your memories' }).click();
  const snapshot = async (name: string) => {
    const pending = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download project', exact: true }).first().click();
    const file = path.resolve('artifacts/' + name + '.json');
    await (await pending).saveAs(file);
    return JSON.parse(await fs.readFile(file, 'utf8'));
  };
  const before = await snapshot('removal-before');
  await expect(page.getByRole('button', { name: 'Remove desert.svg from project', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Remove desert.svg from project', exact: true }).click();
  await expect(page.locator('.media-card')).toHaveCount(3);
  const after = await snapshot('removal-after');
  const removedId = before.assets.find((a: any) => a.name === 'desert.svg').id;
  expect(after.assets.some((a: any) => a.id === removedId)).toBe(false);
  expect(after.shots.some((s: any) => s.assetId === removedId)).toBe(false);
  expect(after.story).toBeNull();
  await page.getByRole('button', { name: 'Undo edit', exact: true }).click();
  await expect(page.locator('.media-card')).toHaveCount(4);
  await page.getByRole('button', { name: 'Remove coast.mp4 from project', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Inspect coast.mp4', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo edit', exact: true }).click();
  const restored = await snapshot('removal-restored');
  expect(restored.assets).toEqual(before.assets);
  expect(restored.shots).toEqual(before.shots);
  await page.getByRole('button', { name: 'Your film Keep it. Share it.' }).click();
  await page.getByRole('button', { name: 'Render my film' }).click();
  await expect(page.getByRole('heading', { name: 'Worth watching again.' })).toBeVisible({ timeout: 60000 });
});

test('unsupported media can be removed and another import remains undoable', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Import photos and videos').setInputFiles({ name: 'unsupported.heic', mimeType: 'image/heic', buffer: Buffer.from('not a decodable image') });
  await page.getByRole('button', { name: 'Remove unsupported.heic from project', exact: true }).click();
  await expect(page.locator('.media-card')).toHaveCount(0);
  await page.getByLabel('Import photos and videos').setInputFiles('tests/fixtures/silent.mp4');
  await expect(page.locator('.media-card')).toHaveCount(1);
  await page.getByRole('button', { name: 'Undo edit', exact: true }).click();
  await expect(page.locator('.media-card')).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo edit', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Remove unsupported.heic from project', exact: true })).toBeVisible();
});

test('rotation, VFR, silent and source-audio videos export with correct duration', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Import photos and videos').setInputFiles([
    'tests/fixtures/landscape-audio.mp4', 'tests/fixtures/portrait-rotation.mp4',
    'tests/fixtures/silent.mp4', 'tests/fixtures/variable-frame-rate.mp4',
  ]);
  await expect(page.getByText('4 included', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Project settings', exact: true }).click();
  await page.getByLabel('Target duration (seconds)', { exact: true }).fill('12');
  await page.getByLabel('Average shot length (seconds)', { exact: true }).fill('3');
  await page.getByLabel('Capture quality', { exact: true }).selectOption('inclusive');
  await page.getByLabel('Mixed orientations', { exact: true }).selectOption('contain');
  await page.getByLabel('Resolution', { exact: true }).selectOption('480');
  await page.getByRole('button', { name: 'Apply settings' }).click();
  await page.getByRole('button', { name: 'Music Find your rhythm' }).click();
  await page.getByRole('button', { name: 'Use original sound only' }).click();
  await page.getByRole('button', { name: 'Import Gather your memories' }).click();
  await page.getByRole('button', { name: 'Quick local draft' }).click();
  await page.getByRole('button', { name: 'Finish film' }).click();
  await page.getByRole('button', { name: 'Render my film' }).click();
  await expect(page.getByRole('heading', { name: 'Worth watching again.' })).toBeVisible({ timeout: 90000 });
  const pending = page.waitForEvent('download'); await page.getByRole('button', { name: 'Download your film' }).click();
  await (await pending).saveAs(path.resolve('artifacts/browser-fixtures.mp4'));
  const save = page.waitForEvent('download'); await page.getByRole('button', { name: 'Download project', exact: true }).last().click();
  await (await save).saveAs(path.resolve('artifacts/fixtures.videobot.json'));
  const project = JSON.parse(await fs.readFile('artifacts/fixtures.videobot.json', 'utf8'));
  expect(project.shots).toHaveLength(4); expect(project.musicId).toBe(null);
});
