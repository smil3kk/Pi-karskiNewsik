import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import {
  OG_CACHE_CONTROL_HEADER,
  generateNewsPosterPng,
  getOgDimensions,
  loadOgFonts,
} from './og-generator';
import { createServerApp } from '../server/index';

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function readPngDimensions(buf: Buffer): { width: number; height: number } {
  assert.ok(buf.length >= 24, 'Buffer too short to be a valid PNG');
  assert.deepEqual(buf.subarray(0, 8), PNG_MAGIC, 'Invalid PNG signature');
  assert.equal(buf.subarray(12, 16).toString('ascii'), 'IHDR', 'Missing IHDR chunk');
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
  };
}

test('self-hosted fonts exist in /public/fonts and load cleanly', () => {
  const barlowPath = path.resolve(process.cwd(), 'public/fonts/BarlowCondensed-ExtraBold.ttf');
  const interPath = path.resolve(process.cwd(), 'public/fonts/Inter-SemiBold.ttf');
  assert.equal(fs.existsSync(barlowPath), true);
  assert.equal(fs.existsSync(interPath), true);

  const loaded = loadOgFonts();
  assert.ok(loaded.barlowExtraBold.byteLength > 50_000);
  assert.ok(loaded.interSemiBold.byteLength > 50_000);
});

test('getOgDimensions enforces 1080x1350 for IG and 1080x1920 with 15% top / 22% bottom safe margins for TikTok', () => {
  const ig = getOgDimensions('ig');
  assert.equal(ig.width, 1080);
  assert.equal(ig.height, 1350);

  const tt = getOgDimensions('tiktok');
  assert.equal(tt.width, 1080);
  assert.equal(tt.height, 1920);
  assert.ok(tt.padTop >= Math.round(1920 * 0.15)); // >= 288px
  assert.ok(tt.padBottom >= Math.round(1920 * 0.22)); // >= 422px
});

test('generateNewsPosterPng gracefully falls back to geometric stadium SVG when external photo fails', async () => {
  const failingFetch: typeof fetch = async () => {
    throw new Error('Network unreachable');
  };

  const png = await generateNewsPosterPng(
    {
      id: 'fallback-test',
      leagueLabel: 'Liga Mistrzów',
      clubLabel: 'FC Barcelona',
      headline: 'WIELKI POWRÓT BARCELONY NA CAMP NOU!',
      highlightWord: 'POWRÓT',
      teaser: 'Katalończycy dominują w posiadaniu piłki i notują najwyższe xG w sezonie.',
      sourceName: 'PitchPulse Desk',
      publishedAgo: '5 min temu',
      imageUrl: 'https://broken.invalid/photo.jpg',
    },
    { format: 'ig', lang: 'pl', fetchImpl: failingFetch }
  );

  const dims = readPngDimensions(png);
  assert.equal(dims.width, 1080);
  assert.equal(dims.height, 1350);
  assert.ok(png.byteLength > 15_000);
});

test('Express OG endpoints render valid PNGs with exact dimensions and Cache-Control headers', async () => {
  const { app } = createServerApp({ seedIfEmpty: true });
  const server = app.listen(0);
  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 1. News poster — IG 4:5 (PL, photo-backed)
    const newsIg = await fetch(`${baseUrl}/api/og/news/ucl-anfield-comeback?format=ig&lang=pl`);
    assert.equal(newsIg.status, 200);
    assert.equal(newsIg.headers.get('content-type'), 'image/png');
    assert.equal(newsIg.headers.get('cache-control'), OG_CACHE_CONTROL_HEADER);
    const newsIgDims = readPngDimensions(Buffer.from(await newsIg.arrayBuffer()));
    assert.deepEqual(newsIgDims, { width: 1080, height: 1350 });

    // 2. News poster — TikTok 9:16 (EN, SVG stadium-grid fallback)
    const newsTt = await fetch(
      `${baseUrl}/api/og/news/ligue1-psg-tactical-lab?format=tiktok&lang=en`
    );
    assert.equal(newsTt.status, 200);
    assert.equal(newsTt.headers.get('cache-control'), OG_CACHE_CONTROL_HEADER);
    const newsTtDims = readPngDimensions(Buffer.from(await newsTt.arrayBuffer()));
    assert.deepEqual(newsTtDims, { width: 1080, height: 1920 });

    // 3. Transfer poster — Confirmed (HERE WE GO) IG 4:5 PL & Rumor TikTok 9:16 EN
    const transferConfirmed = await fetch(
      `${baseUrl}/api/og/transfer/tr-wirtz-real?format=ig&lang=pl`
    );
    assert.equal(transferConfirmed.status, 200);
    assert.equal(transferConfirmed.headers.get('content-type'), 'image/png');
    assert.equal(transferConfirmed.headers.get('cache-control'), OG_CACHE_CONTROL_HEADER);
    assert.deepEqual(
      readPngDimensions(Buffer.from(await transferConfirmed.arrayBuffer())),
      { width: 1080, height: 1350 }
    );

    const transferRumor = await fetch(
      `${baseUrl}/api/og/transfer/tr-leao-barcelona?format=tiktok&lang=en`
    );
    assert.equal(transferRumor.status, 200);
    assert.deepEqual(
      readPngDimensions(Buffer.from(await transferRumor.arrayBuffer())),
      { width: 1080, height: 1920 }
    );

    // 4. AI Match Pick poster — IG 4:5 PL & TikTok 9:16 EN
    const pickIg = await fetch(
      `${baseUrl}/api/og/pick/pick-arsenal-city?format=ig&lang=pl`
    );
    assert.equal(pickIg.status, 200);
    assert.equal(pickIg.headers.get('content-type'), 'image/png');
    assert.equal(pickIg.headers.get('cache-control'), OG_CACHE_CONTROL_HEADER);
    assert.deepEqual(
      readPngDimensions(Buffer.from(await pickIg.arrayBuffer())),
      { width: 1080, height: 1350 }
    );

    const pickTt = await fetch(
      `${baseUrl}/api/og/pick/pick-barca-atletico?format=tiktok&lang=en`
    );
    assert.equal(pickTt.status, 200);
    assert.deepEqual(
      readPngDimensions(Buffer.from(await pickTt.arrayBuffer())),
      { width: 1080, height: 1920 }
    );

    // 5. Missing IDs return clean 404 JSON
    const missing = await fetch(`${baseUrl}/api/og/news/does-not-exist`);
    assert.equal(missing.status, 404);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
