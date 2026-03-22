#!/usr/bin/env node
/**
 * Download Minecraft inventory icons from the Minecraft Wiki.
 *
 * URL pattern: https://minecraft.wiki/images/Invicon_{DisplayName}.png
 * Falls back to .gif for animated textures (prismarine, magma, sea lantern, etc.)
 * Uses WIKI_NAME_MAP for items whose displayName doesn't match the wiki's Invicon name.
 *
 * Images are saved to static/textures/wiki/{item.name}.png (converted to PNG if GIF)
 *
 * Rate-limited: batches of 5 concurrent fetches, 500ms delay between batches.
 * Skips items that already have a valid downloaded image.
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const ITEMS_JSON = path.join(ROOT, 'static', 'data', 'items.json');
const WIKI_TEX_DIR = path.join(ROOT, 'static', 'textures', 'wiki');

const BATCH_SIZE = 5;
const BATCH_DELAY = 500;

// PNG and GIF magic bytes
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
const GIF_MAGIC = Buffer.from('GIF8');

// ---------------------------------------------------------------------------
// Wiki name overrides: displayName → wiki Invicon name (without "Invicon_" prefix)
// Used when the game's displayName doesn't match the wiki's image filename.
// ---------------------------------------------------------------------------
const WIKI_NAME_MAP = {
  // Redstone
  'Redstone Dust': 'Redstone',

  // Waxed copper — wiki doesn't have separate Invicon for waxed, use unwaxed
  'Waxed Block of Copper': 'Block_of_Copper',
  'Waxed Exposed Copper': 'Exposed_Copper',
  'Waxed Weathered Copper': 'Weathered_Copper',
  'Waxed Oxidized Copper': 'Oxidized_Copper',
  'Waxed Chiseled Copper': 'Chiseled_Copper',
  'Waxed Exposed Chiseled Copper': 'Exposed_Chiseled_Copper',
  'Waxed Weathered Chiseled Copper': 'Weathered_Chiseled_Copper',
  'Waxed Oxidized Chiseled Copper': 'Oxidized_Chiseled_Copper',
  'Waxed Cut Copper': 'Cut_Copper',
  'Waxed Exposed Cut Copper': 'Exposed_Cut_Copper',
  'Waxed Weathered Cut Copper': 'Weathered_Cut_Copper',
  'Waxed Oxidized Cut Copper': 'Oxidized_Cut_Copper',
  'Waxed Cut Copper Stairs': 'Cut_Copper_Stairs',
  'Waxed Exposed Cut Copper Stairs': 'Exposed_Cut_Copper_Stairs',
  'Waxed Weathered Cut Copper Stairs': 'Weathered_Cut_Copper_Stairs',
  'Waxed Oxidized Cut Copper Stairs': 'Oxidized_Cut_Copper_Stairs',
  'Waxed Cut Copper Slab': 'Cut_Copper_Slab',
  'Waxed Exposed Cut Copper Slab': 'Exposed_Cut_Copper_Slab',
  'Waxed Weathered Cut Copper Slab': 'Weathered_Cut_Copper_Slab',
  'Waxed Oxidized Cut Copper Slab': 'Oxidized_Cut_Copper_Slab',
  'Waxed Copper Bars': 'Copper_Bars',
  'Waxed Exposed Copper Bars': 'Exposed_Copper_Bars',
  'Waxed Weathered Copper Bars': 'Weathered_Copper_Bars',
  'Waxed Oxidized Copper Bars': 'Oxidized_Copper_Bars',
  'Waxed Copper Chain': 'Copper_Chain',
  'Waxed Exposed Copper Chain': 'Exposed_Copper_Chain',
  'Waxed Weathered Copper Chain': 'Weathered_Copper_Chain',
  'Waxed Oxidized Copper Chain': 'Oxidized_Copper_Chain',
  'Waxed Lightning Rod': 'Lightning_Rod',
  'Waxed Copper Grate': 'Copper_Grate',
  'Waxed Exposed Copper Grate': 'Exposed_Copper_Grate',
  'Waxed Weathered Copper Grate': 'Weathered_Copper_Grate',
  'Waxed Oxidized Copper Grate': 'Oxidized_Copper_Grate',
  'Waxed Copper Bulb': 'Copper_Bulb',
  'Waxed Exposed Copper Bulb': 'Exposed_Copper_Bulb',
  'Waxed Weathered Copper Bulb': 'Weathered_Copper_Bulb',
  'Waxed Oxidized Copper Bulb': 'Oxidized_Copper_Bulb',
  'Waxed Copper Door': 'Copper_Door',
  'Waxed Exposed Copper Door': 'Exposed_Copper_Door',
  'Waxed Weathered Copper Door': 'Weathered_Copper_Door',
  'Waxed Oxidized Copper Door': 'Oxidized_Copper_Door',
  'Waxed Copper Trapdoor': 'Copper_Trapdoor',
  'Waxed Exposed Copper Trapdoor': 'Exposed_Copper_Trapdoor',
  'Waxed Weathered Copper Trapdoor': 'Weathered_Copper_Trapdoor',
  'Waxed Oxidized Copper Trapdoor': 'Oxidized_Copper_Trapdoor',

  // Hyphae → wiki uses "Stripped" or base name
  'Crimson Hyphae': 'Crimson_Hyphae',
  'Warped Hyphae': 'Warped_Hyphae',

  // Infested blocks → wiki uses same name but some may 404, fall back to base block
  'Infested Stone': 'Stone',
  'Infested Cobblestone': 'Cobblestone',
  'Infested Stone Bricks': 'Stone_Bricks',
  'Infested Mossy Stone Bricks': 'Mossy_Stone_Bricks',
  'Infested Cracked Stone Bricks': 'Cracked_Stone_Bricks',
  'Infested Chiseled Stone Bricks': 'Chiseled_Stone_Bricks',
  'Infested Deepslate': 'Deepslate',

  // Smooth Quartz
  'Smooth Quartz Block': 'Smooth_Quartz',

  // Petrified Oak Slab → use Oak Slab image
  'Petrified Oak Slab': 'Oak_Slab',

  // Command blocks
  'Command Block': 'Command_Block',
  'Repeating Command Block': 'Repeating_Command_Block',
  'Chain Command Block': 'Chain_Command_Block',

  // Waxed lightning rods (additional variants)
  'Waxed Exposed Lightning Rod': 'Exposed_Lightning_Rod',
  'Waxed Weathered Lightning Rod': 'Weathered_Lightning_Rod',
  'Waxed Oxidized Lightning Rod': 'Oxidized_Lightning_Rod',

  // Light block
  'Light': 'Light_(Block)',

  // Food
  'Steak': 'Cooked_Beef',
};

// Items that genuinely don't exist on the wiki (internal blocks, education edition, etc.)
const SKIP_PATTERNS = [
  /^element_/, /^chemistry_/, /^colored_torch_/, /^hard_glass/,
  /^hard_stained/, /^compound$/, /^camera$/, /^info_update/,
  /^reserved/, /^glowingobsidian$/, /^netherreactor$/,
  /^unknown$/, /^client_request/, /^allow$/, /^deny$/, /^border_block$/,
  /double_slab/, /wall_sign$/, /standing_sign$/, /wall_fan$/,
  /candle_cake$/, /wall_banner$/, /coral_wall/,
  /_stem$/, /^flowing_/, /^lit_/, /^powered_/, /^unpowered_/, /^unlit_/,
  /^cave_vines/, /^bubble_column$/, /^lava$/, /^water$/,
  /^pumpkin_stem$/, /^melon_stem$/, /^bamboo_sapling$/,
  /^item\./, /^air$/,
];

function shouldSkip(name) {
  return SKIP_PATTERNS.some(p => p.test(name));
}

function isValidImage(filepath) {
  try {
    const fd = fs.openSync(filepath, 'r');
    const buf = Buffer.alloc(4);
    fs.readSync(fd, buf, 0, 4, 0);
    fs.closeSync(fd);
    return buf.equals(PNG_MAGIC) || buf.equals(GIF_MAGIC);
  } catch {
    return false;
  }
}

// Map internal names to wiki Invicon names for items whose displayName is
// shared across multiple items (music discs, potions, etc.)
const NAME_BASED_MAP = {
  'music_disc_13': 'Music_Disc_13',
  'music_disc_cat': 'Music_Disc_Cat',
  'music_disc_blocks': 'Music_Disc_Blocks',
  'music_disc_chirp': 'Music_Disc_Chirp',
  'music_disc_creator': 'Music_Disc_Creator',
  'music_disc_creator_music_box': 'Music_Disc_Creator_(Music_Box)',
  'music_disc_far': 'Music_Disc_Far',
  'music_disc_mall': 'Music_Disc_Mall',
  'music_disc_mellohi': 'Music_Disc_Mellohi',
  'music_disc_stal': 'Music_Disc_Stal',
  'music_disc_strad': 'Music_Disc_Strad',
  'music_disc_ward': 'Music_Disc_Ward',
  'music_disc_11': 'Music_Disc_11',
  'music_disc_wait': 'Music_Disc_Wait',
  'music_disc_otherside': 'Music_Disc_otherside',
  'music_disc_5': 'Music_Disc_5',
  'music_disc_pigstep': 'Music_Disc_Pigstep',
  'music_disc_relic': 'Music_Disc_Relic',
  'music_disc_precipice': 'Music_Disc_Precipice',
  'music_disc_lava_chicken': 'Music_Disc_Lava_Chicken',
  'music_disc_tears': 'Music_Disc_Tears',
  'potion': 'Potion',
  'splash_potion': 'Splash_Potion',
  'lingering_potion': 'Lingering_Potion',
  'tipped_arrow': 'Tipped_Arrow',
  'cooked_beef': 'Cooked_Beef',
  'zombie_horse_spawn_egg': 'Zombie_Horse_Spawn_Egg',
};

function wikiSlug(displayName, itemName) {
  // Check name-based overrides first (for items with shared displayNames)
  if (NAME_BASED_MAP[itemName]) {
    return NAME_BASED_MAP[itemName];
  }
  // Check display name overrides
  if (WIKI_NAME_MAP[displayName]) {
    return WIKI_NAME_MAP[displayName];
  }
  return displayName.replaceAll(' ', '_');
}

function encodeSlug(slug) {
  return encodeURIComponent(slug).replaceAll('%27', "'");
}

async function tryFetch(url) {
  const res = await fetch(url);
  if (!res.ok) return null;
  const buffer = Buffer.from(await res.arrayBuffer());
  if (buffer.length < 8) return null;
  // Verify it's an actual image (PNG or GIF), not an HTML error page
  const head = buffer.subarray(0, 4);
  if (!head.equals(PNG_MAGIC) && !head.equals(GIF_MAGIC)) return null;
  return buffer;
}

async function downloadOne(item) {
  const dest = path.join(WIKI_TEX_DIR, `${item.name}.png`);

  // Skip internal/education items
  if (shouldSkip(item.name)) {
    return { status: 'skipped-internal', name: item.name };
  }

  // Skip if already downloaded and valid
  if (isValidImage(dest)) {
    return { status: 'skipped', name: item.name };
  }

  const slug = wikiSlug(item.displayName, item.name);
  const encoded = encodeSlug(slug);

  try {
    // Try PNG first, then GIF
    let buffer = await tryFetch(`https://minecraft.wiki/images/Invicon_${encoded}.png`);
    if (!buffer) {
      buffer = await tryFetch(`https://minecraft.wiki/images/Invicon_${encoded}.gif`);
    }

    if (!buffer) {
      return { status: 'failed', name: item.name, displayName: item.displayName, code: 404 };
    }

    fs.writeFileSync(dest, buffer);
    return { status: 'downloaded', name: item.name };
  } catch (err) {
    return { status: 'failed', name: item.name, displayName: item.displayName, code: err.message };
  }
}

async function main() {
  fs.mkdirSync(WIKI_TEX_DIR, { recursive: true });

  const items = JSON.parse(fs.readFileSync(ITEMS_JSON, 'utf-8'));
  console.log(`Total items: ${items.length}`);

  let downloaded = 0;
  let skipped = 0;
  let skippedInternal = 0;
  let failed = 0;
  const failures = [];

  for (let i = 0; i < items.length; i += BATCH_SIZE) {
    const batch = items.slice(i, i + BATCH_SIZE);
    const results = await Promise.all(batch.map(downloadOne));

    for (const r of results) {
      if (r.status === 'downloaded') downloaded++;
      else if (r.status === 'skipped') skipped++;
      else if (r.status === 'skipped-internal') skippedInternal++;
      else {
        failed++;
        failures.push(r);
      }
    }

    const done = Math.min(i + BATCH_SIZE, items.length);
    const pct = ((done / items.length) * 100).toFixed(0);
    process.stdout.write(`\r  ${done}/${items.length} (${pct}%) — ${downloaded} new, ${skipped} cached, ${skippedInternal} internal, ${failed} failed`);

    if (i + BATCH_SIZE < items.length) {
      await new Promise((r) => setTimeout(r, BATCH_DELAY));
    }
  }

  console.log('\n');
  const total = downloaded + skipped;
  const realItems = items.length - skippedInternal;
  const coverage = ((total / realItems) * 100).toFixed(1);
  console.log(`✓ Downloaded:      ${downloaded} new images`);
  console.log(`✓ Cached:          ${skipped} already had valid images`);
  console.log(`⊘ Internal/skip:   ${skippedInternal} (no wiki page exists)`);
  console.log(`✗ Failed:          ${failed}`);
  console.log(`  Coverage:        ${total}/${realItems} real items (${coverage}%)`);

  if (failures.length > 0) {
    console.log(`\nFailed items (${failures.length}):`);
    for (const f of failures) {
      console.log(`  ${f.displayName} (${f.name}) — ${f.code}`);
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
