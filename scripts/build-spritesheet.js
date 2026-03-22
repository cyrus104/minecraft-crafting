#!/usr/bin/env node
/**
 * Builds a single sprite sheet from Minecraft wiki textures.
 *
 * Handles:
 *   - Mixed sizes (16x16 and 32x32) — all normalized to 32x32
 *   - GIF files saved as .png (animated textures) — extracts first frame
 *
 * Outputs:
 *   static/textures/spritesheet.png   – the packed image
 *   static/data/sprite-map.json       – maps texture paths to grid positions
 *
 * Usage:  node scripts/build-spritesheet.js
 */

import sharp from 'sharp';
import { readdir, readFile, writeFile, mkdir } from 'fs/promises';
import { join, relative } from 'path';

const TEXTURE_DIR = 'static/textures/wiki';
const SPRITE_SIZE = 32; // normalize all textures to 32x32
const COLS = 48;

async function collectFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  let files = [];
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      files = files.concat(await collectFiles(full));
    } else if (entry.name.endsWith('.png') && !entry.name.startsWith('spritesheet')) {
      files.push(full);
    }
  }
  return files.sort();
}

/**
 * Convert any image file to a 32x32 PNG buffer.
 * Handles: PNG (16x16 or 32x32), GIF (animated — takes first frame).
 */
async function normalizeToTile(filepath) {
  const raw = await readFile(filepath);

  // Check if it's a GIF (some wiki images saved as .png are actually GIF)
  const isGif = raw[0] === 0x47 && raw[1] === 0x49 && raw[2] === 0x46; // "GIF"

  let img;
  if (isGif) {
    // Extract first frame from GIF, convert to PNG
    img = sharp(raw, { animated: false, pages: 1 });
  } else {
    img = sharp(raw);
  }

  // Resize to 32x32 using nearest-neighbor (preserves pixel art)
  return img
    .resize(SPRITE_SIZE, SPRITE_SIZE, { kernel: 'nearest' })
    .png()
    .toBuffer();
}

async function main() {
  console.log('Collecting textures...');
  const files = await collectFiles(TEXTURE_DIR);
  console.log(`Found ${files.length} textures`);

  const rows = Math.ceil(files.length / COLS);
  const width = COLS * SPRITE_SIZE;
  const height = rows * SPRITE_SIZE;
  console.log(`Sprite sheet: ${width}x${height} (${COLS} cols × ${rows} rows)`);

  // Normalize all images to 32x32 PNG buffers
  console.log('Normalizing textures to 32x32...');
  const spriteMap = {};
  const composites = [];
  let errors = 0;

  for (let i = 0; i < files.length; i++) {
    const col = i % COLS;
    const row = Math.floor(i / COLS);
    const x = col * SPRITE_SIZE;
    const y = row * SPRITE_SIZE;

    const relPath = '/' + relative('static', files[i]);

    try {
      const buf = await normalizeToTile(files[i]);
      spriteMap[relPath] = { x, y, i };
      composites.push({ input: buf, left: x, top: y });
    } catch (err) {
      errors++;
      // Skip files that can't be processed
    }
  }

  if (errors > 0) {
    console.log(`  ⚠ ${errors} files could not be processed`);
  }

  console.log('Compositing sprite sheet...');
  const pngBuffer = await sharp({
    create: {
      width,
      height,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  }).composite(composites).png().toBuffer();

  // Write outputs to the textures root (not inside wiki/)
  await writeFile('static/textures/spritesheet.png', pngBuffer);
  await mkdir('static/data', { recursive: true });
  await writeFile('static/data/sprite-map.json', JSON.stringify(spriteMap));

  const pngKB = (pngBuffer.length / 1024).toFixed(1);
  console.log(`✓ spritesheet.png:  ${pngKB} KB`);
  console.log(`✓ sprite-map.json:  ${Object.keys(spriteMap).length} entries`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
