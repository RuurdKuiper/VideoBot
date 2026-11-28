import { chromium } from '@playwright/test';
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const key = process.env.OPENAI_API_KEY;
const automaticMusic = process.env.VIDEOBOT_AUTO_MUSIC === '1';
if (!key) throw new Error('OPENAI_API_KEY is missing.');
await fs.mkdir('artifacts', { recursive: true });
const ledgerFile = 'artifacts/api-test-usage.json';
let ledger = JSON.parse(await fs.readFile(ledgerFile, 'utf8').catch(() => '[]'));
const priorSpent = ledger.reduce((n, u) => n + u.cost, 0);
const allowance = Math.min(0.5, 3 - priorSpent);
if (allowance < 0.1) throw new Error('The cumulative live-test allowance is nearly exhausted.');
const names = await fs.readdir('namib');
const photos = names.filter(n => /\.jpe?g$/i.test(n)).sort();
const videoNames = names.filter(n => /\.(mov|mp4)$/i.test(n));
const videos = (await Promise.all(videoNames.map(async name => ({ name, size: (await fs.stat(path.join('namib', name))).size })))).sort((a, b) => a.size - b.size);
let photoFiles = [photos[Math.floor(photos.length / 5)], photos[Math.floor(photos.length / 2)], photos[Math.floor(photos.length * 4 / 5)]]
  .filter(Boolean).map(n => path.resolve('namib', n));
const photosWereDerivedFromVideo = photoFiles.length === 0 && videos.length > 0;
if (photosWereDerivedFromVideo) {
  const source = path.resolve('namib', videos[Math.min(1, videos.length - 1)].name);
  const info = JSON.parse(execFileSync('ffprobe', ['-v', 'quiet', '-show_format', '-of', 'json', source], { encoding: 'utf8' }));
  for (let i = 0; i < 3; i++) {
    const file = path.resolve('artifacts/namibia-derived-still-' + i + '.jpg');
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', String(Number(info.format.duration) * (.15 + i * .3)), '-i', source,
      '-frames:v', '1', '-vf', 'scale=1280:-2', '-q:v', '3', file]);
    photoFiles.push(file);
  }
}
const files = [...photoFiles, ...videos.slice(0, 2).map(v => path.resolve('namib', v.name))];
const musicNames = (await fs.readdir('music')).filter(n => /\.mp3$/i.test(n));
const musicFile = musicNames.includes('travel-around.mp3') ? 'travel-around.mp3' : musicNames[0];
const browser = await chromium.launch({ executablePath: process.env.BROWSER_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
const page = await browser.newPage({ viewport: { width: 1512, height: 982 } });
let requests = 0, reserved = 0, actual = 0, guarded = 0;
const reservations = new Map(), accounting = [];
const rates = model => model.includes('luna') ? [0.1, 0.5] : model.includes('sol') ? [2, 10] : null;
await page.route('https://api.openai.com/v1/responses', async route => {
  const body = route.request().postDataJSON(), price = rates(body.model);
  const text = JSON.stringify(body.input), images = (text.match(/input_image/g) || []).length;
  const estimate = price ? ((text.length / 2 + images * 8192) * price[0] + body.max_output_tokens * price[1]) / 1e6 * 1.5 : Infinity;
  if (actual + reserved + estimate > allowance) { guarded++; await route.abort('blockedbyclient'); return; }
  requests++; reserved += estimate; reservations.set(route.request(), estimate); await route.continue();
});
page.on('response', response => {
  if (!response.url().endsWith('/v1/responses')) return;
  const work = (async () => {
    const reserve = reservations.get(response.request()) || 0;
    try {
      const data = await response.json(), price = rates(data.model || '');
      if (price && data.usage) {
        const input = data.usage.input_tokens || 0, output = data.usage.output_tokens || 0;
        const cost = (input * price[0] + output * price[1]) / 1e6; actual += cost;
        ledger.push({ at: new Date().toISOString(), model: data.model, input, output, cost,
          purpose: 'Small real Namibia browser workflow' });
        await fs.writeFile(ledgerFile, JSON.stringify(ledger, null, 2));
      }
    } finally { reserved = Math.max(0, reserved - reserve); reservations.delete(response.request()); }
  })(); accounting.push(work);
});
const fail = message => { throw new Error(message); };
try {
  await page.goto('http://127.0.0.1:5173');
  await page.getByLabel('Import photos and videos').setInputFiles(files);
  await page.waitForFunction(n => document.querySelectorAll('.media-card').length === n && !document.querySelector('.job-banner'), files.length, { timeout: 90000 });
  const unsupported = await page.locator('.media-card.excluded').count();
  if (unsupported) fail('A real Namibia source was unsupported; inspect the import view.');
  await page.getByRole('button', { name: 'Project settings', exact: true }).click();
  await page.getByLabel('Target duration (seconds)', { exact: true }).fill('12');
  await page.getByLabel('AI allowance (US$)', { exact: true }).fill(String(allowance));
  await page.getByRole('button', { name: 'Apply settings' }).click();
  if (!automaticMusic) {
    await page.getByRole('button', { name: 'Music Find your rhythm' }).click();
    await page.getByLabel('Upload music file').setInputFiles(path.resolve('music', musicFile));
    await page.waitForFunction(() => !document.querySelector('.job-banner'), undefined, { timeout: 60000 });
  }
  await page.getByRole('button', { name: 'Connect AI', exact: true }).click();
  // Never print the key or enable traces; sanitize all failure output below as well.
  await page.getByLabel('OpenAI API key', { exact: true }).fill(key).catch(() => fail('Could not enter the testing key.'));
  await page.getByRole('button', { name: 'Use this key', exact: true }).click();
  await page.getByRole('button', { name: 'Import Gather your memories' }).click();
  await page.getByLabel('Project name').fill('Namibia · test film');
  await page.getByLabel('Creative brief').fill('A warm, chronological Namibia trip film. Use the actual available material and avoid invented facts.');
  await page.getByRole('button', { name: 'Create automatically', exact: true }).click();
  await page.waitForFunction(() => !document.querySelector('.job-banner'), undefined, { timeout: 180000 });
  if (!await page.getByRole('heading', { name: 'A film that feels like you.' }).isVisible())
    fail('Automatic planning did not open the edit for review: ' + await page.locator('main').innerText());
  await page.getByRole('button', { name: 'Finish film', exact: true }).click();
  await page.getByRole('button', { name: 'Render my film', exact: true }).click();
  await page.waitForFunction(() => !document.querySelector('.job-banner'), undefined, { timeout: 180000 });
  if (!await page.getByRole('heading', { name: 'Worth watching again.' }).isVisible())
    fail('Explicit render did not finish: ' + await page.locator('main').innerText());
  const movieDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download your film', exact: true }).click();
  await (await movieDownload).saveAs(path.resolve('artifacts/namibia-small-test.mp4'));
  await page.screenshot({ path: 'artifacts/namibia-final.png' });
  const beforeCached = requests;
  await page.getByRole('button', { name: 'Analysis Find the good moments' }).click();
  await page.getByRole('button', { name: 'Continue analysis', exact: true }).click();
  await page.waitForFunction(() => !document.querySelector('.job-banner'));
  if (requests !== beforeCached) fail('Cached analysis unexpectedly made a paid request.');
  await page.getByLabel('Message to VideoBot').fill('Change the first shot caption to Namibia, remembered. Keep all other shots and source trims unchanged.');
  await page.getByRole('button', { name: 'Send message', exact: true }).click();
  await page.waitForFunction(() => !document.querySelector('.job-banner'), undefined, { timeout: 90000 });
  const projectDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download project', exact: true }).first().click();
  const savedPath = path.resolve('artifacts/namibia-small-test.videobot.json');
  await (await projectDownload).saveAs(savedPath);
  const projectText = await fs.readFile(savedPath, 'utf8'), project = JSON.parse(projectText);
  if (projectText.includes(key)) fail('The project file contained the testing secret.');
  if (!project.shots[0]?.caption.toLowerCase().includes('namibia')) fail('Chat did not update the first caption.');
  if (automaticMusic && (project.musicChosenByUser || !project.musicId || !project.musicReason)) fail('Automatic music selection did not produce an available choice and reason.');
  await page.screenshot({ path: 'artifacts/namibia-chat.png' });
  const movieInfo = JSON.parse(execFileSync('ffprobe', ['-v', 'quiet', '-show_streams', '-show_format', '-of', 'json', 'artifacts/namibia-small-test.mp4'], { encoding: 'utf8' }));
  await page.reload();
  await page.getByRole('button', { name: 'Connect AI', exact: true }).waitFor();
  await Promise.allSettled(accounting);
  const report = { importedPhotos: files.filter(n => /jpe?g$/i.test(n)).length,
    importedVideos: files.filter(n => /mov|mp4$/i.test(n)).length, models: [...new Set(project.usage.map(u => u.model))],
    requests, automaticOpenedReview: true, explicitlyRendered: true, cacheReuseMadeNoRequests: true, chatUpdatedCaption: true, keyAbsentFromProject: true,
    keyClearedOnReload: true, duration: movieInfo.format.duration,
    streams: movieInfo.streams.map(s => ({ type: s.codec_type, codec: s.codec_name, width: s.width, height: s.height })),
    actualTestUSD: actual, cumulativeTestUSD: priorSpent + actual, guardedRequests: guarded,
    photosWereDerivedFromVideo, automaticMusic, musicId: project.musicId, musicReason: project.musicReason,
    technicalFrames: project.assets.map(a => a.technical?.inspectedFrames || 0),
    framingAssessments: project.assets.filter(a => a.analysis?.framing).length,
    roles: project.shots.map(s => s.role),
    assetMetadata: project.assets.map(a => ({ kind: a.kind, duration: a.duration, width: a.width, height: a.height,
      dateSource: a.dateSource, rotation: a.rotation, hdr: a.hdr })) };
  await fs.writeFile('artifacts/real-media-report.json', JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
} catch (error) {
  await Promise.allSettled(accounting);
  await page.screenshot({ path: 'artifacts/real-test-failure.png' }).catch(() => {});
  console.error(String(error.message || error).replaceAll(key, '[redacted]'));
  console.error('Paid test requests:', requests, 'cost USD:', actual, 'cumulative USD:', priorSpent + actual);
  process.exitCode = 1;
} finally { await browser.close(); }
