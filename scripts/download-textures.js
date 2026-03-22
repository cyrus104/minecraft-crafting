/**
 * Download Minecraft item and block textures from GitHub (minecraft-assets repo)
 *
 * For each item in items.json, tries to fetch the 16x16 PNG texture:
 *   1. Check direct name mapping (BEDROCK_NAME_MAP) first
 *   2. Try item texture (original name and variants)
 *   3. Try block texture (original name and variants)
 *   4. For 3D blocks, try face variants (_front, _side, _top)
 *   5. For spawn eggs, fall back to generic spawn_egg texture
 *   6. Try newer branch (1.21.6) as fallback for very new items
 *   7. If all fail, log as missing
 *
 * When a fallback name matches, the file is saved using the ORIGINAL item name
 * so that paths in items.json still work.
 *
 * Skips items that already have a valid downloaded PNG texture file.
 * Skips Education Edition elements and chemistry items (no textures exist).
 * Rate-limits: batches of 10 concurrent fetches, 200ms delay between batches.
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const ITEMS_JSON = path.join(ROOT, 'static', 'data', 'items.json');
const ITEM_TEX_DIR = path.join(ROOT, 'static', 'textures', 'item');
const BLOCK_TEX_DIR = path.join(ROOT, 'static', 'textures', 'block');

const BASE_URL =
  'https://raw.githubusercontent.com/InventivetalentDev/minecraft-assets/1.21.4/assets/minecraft/textures';
const BASE_URL_NEW =
  'https://raw.githubusercontent.com/InventivetalentDev/minecraft-assets/1.21.6/assets/minecraft/textures';
const BATCH_SIZE = 10;
const BATCH_DELAY_MS = 200;

// Ensure output directories exist
fs.mkdirSync(ITEM_TEX_DIR, { recursive: true });
fs.mkdirSync(BLOCK_TEX_DIR, { recursive: true });

// PNG magic bytes: 0x89 P N G
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47]);

/**
 * Check if a buffer starts with PNG magic bytes.
 */
function isPNG(buf) {
  return buf.length >= 4 && buf.subarray(0, 4).equals(PNG_MAGIC);
}

/**
 * Fetch a URL and return the response buffer, or null if 404/error/not PNG.
 */
async function fetchTexture(url) {
  try {
    const res = await fetch(url);
    if (!res.ok) {
      return null;
    }
    const arrayBuf = await res.arrayBuffer();
    const buf = Buffer.from(arrayBuf);
    // Validate that we got an actual PNG, not an HTML page
    if (!isPNG(buf)) {
      return null;
    }
    return buf;
  } catch (err) {
    return null;
  }
}

/**
 * Sleep for a given number of milliseconds.
 */
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Check if a valid PNG texture file already exists for the given item name.
 * Returns the path if found, or null if not (also returns null for non-PNG files).
 */
function existingTexturePath(name) {
  const itemPath = path.join(ITEM_TEX_DIR, `${name}.png`);
  if (fs.existsSync(itemPath)) {
    const header = Buffer.alloc(4);
    const fd = fs.openSync(itemPath, 'r');
    fs.readSync(fd, header, 0, 4, 0);
    fs.closeSync(fd);
    if (isPNG(header)) return itemPath;
    // Invalid file (e.g. HTML from previous bad download) -- remove it
    fs.unlinkSync(itemPath);
  }
  const blockPath = path.join(BLOCK_TEX_DIR, `${name}.png`);
  if (fs.existsSync(blockPath)) {
    const header = Buffer.alloc(4);
    const fd = fs.openSync(blockPath, 'r');
    fs.readSync(fd, header, 0, 4, 0);
    fs.closeSync(fd);
    if (isPNG(header)) return blockPath;
    // Invalid file -- remove it
    fs.unlinkSync(blockPath);
  }
  return null;
}

// ============================================================================
// BEDROCK-TO-JAVA NAME MAPPINGS
// Maps Bedrock internal names to their Java texture equivalents.
// ============================================================================
const BEDROCK_NAME_MAP = {
  // --- Generic Bedrock names (non-flattened) -> default Java variant ---
  'planks': 'oak_planks',
  'log': 'oak_log',
  'log2': 'acacia_log',
  'wood': 'oak_log',
  'leaves': 'oak_leaves',
  'leaves2': 'acacia_leaves',
  'wool': 'white_wool',
  'concrete': 'white_concrete',
  'concrete_powder': 'white_concrete_powder',
  'stained_glass': 'white_stained_glass',
  'stained_glass_pane': 'white_stained_glass',
  'stained_hardened_clay': 'white_terracotta',
  'carpet': 'white_wool',
  'dye': 'white_dye',
  'sapling': 'oak_sapling',
  'red_flower': 'poppy',
  'tallgrass': 'short_grass',
  'double_plant': 'sunflower_front',
  'stonebrick': 'stone_bricks',
  'fence': 'oak_planks',
  'wooden_button': 'oak_planks',
  'wooden_pressure_plate': 'oak_planks',
  'wooden_door': 'oak_door',
  'trapdoor': 'oak_trapdoor',
  'fence_gate': 'oak_planks',
  'wooden_slab': 'oak_planks',
  'boat': 'oak_boat',
  'chest_boat': 'oak_chest_boat',
  'bed': 'red_wool',
  'banner': 'white_wool',
  'coral': 'tube_coral',
  'coral_block': 'tube_coral_block',
  'coral_fan': 'tube_coral_fan',
  'coral_fan_dead': 'dead_tube_coral_fan',
  'monster_egg': 'stone',

  // --- Bedrock item.* prefix names ---
  'item.wooden_door': 'oak_door',
  'item.iron_door': 'iron_door',
  'item.spruce_door': 'spruce_door',
  'item.birch_door': 'birch_door',
  'item.jungle_door': 'jungle_door',
  'item.acacia_door': 'acacia_door',
  'item.dark_oak_door': 'dark_oak_door',
  'item.crimson_door': 'crimson_door',
  'item.warped_door': 'warped_door',
  'item.mangrove_door': 'mangrove_door',
  'item.flower_pot': 'flower_pot',
  'item.campfire': 'campfire',
  'item.soul_campfire': 'soul_campfire',
  'item.hopper': 'hopper',
  'item.brewing_stand': 'brewing_stand',
  'item.cauldron': 'cauldron',
  'item.bed': 'red_wool',
  'item.cake': 'cake',
  'item.kelp': 'dried_kelp',
  'item.wheat': 'wheat',
  'item.reeds': 'sugar_cane',
  'item.beetroot': 'beetroot',
  'item.nether_wart': 'nether_wart',
  'item.nether_sprouts': 'nether_sprouts',
  'item.camera': 'camera',
  'item.glow_frame': 'glow_item_frame',
  'item.frame': 'item_frame',

  // --- Bedrock block name differences ---
  'brick_block': 'bricks',
  'snow_layer': 'snow',
  'lit_pumpkin': 'jack_o_lantern',
  'melon_block': 'melon_side',
  'waterlily': 'lily_pad',
  'end_bricks': 'end_stone_bricks',
  'hardened_clay': 'terracotta',
  'red_nether_brick': 'red_nether_bricks',
  'undyed_shulker_box': 'shulker_box',
  'silver_glazed_terracotta': 'light_gray_glazed_terracotta',
  'slime': 'slime_block',
  'noteblock': 'note_block',
  'mob_spawner': 'spawner',
  'golden_rail': 'powered_rail',
  'grass_path': 'dirt_path_side',
  'end_brick_stairs': 'end_stone_bricks',
  'normal_stone_stairs': 'stone',
  'normal_stone_slab': 'stone',
  'normal_stone_double_slab': 'stone',
  'netherbrick': 'nether_bricks',
  'stonecutter_block': 'stonecutter',
  'frog_spawn': 'frogspawn',
  'empty_map': 'map',
  'frame': 'item_frame',
  'glow_frame': 'glow_item_frame',
  'skull': 'skeleton_skull',
  'web': 'cobweb',
  'deadbush': 'dead_bush',
  'dirt_with_roots': 'rooted_dirt',
  'quartz_ore': 'nether_quartz_ore',
  'azalea_leaves_flowered': 'flowering_azalea_leaves',
  'small_dripleaf_block': 'small_dripleaf_top',

  // --- Lit/powered/unpowered variants ---
  'lit_furnace': 'furnace_front',
  'lit_blast_furnace': 'blast_furnace_front',
  'lit_smoker': 'smoker_front',
  'lit_redstone_ore': 'redstone_ore',
  'lit_deepslate_redstone_ore': 'deepslate_redstone_ore',
  'lit_redstone_lamp': 'redstone_lamp',
  'unlit_redstone_torch': 'redstone_torch',
  'powered_repeater': 'repeater',
  'unpowered_repeater': 'repeater',
  'powered_comparator': 'comparator',
  'unpowered_comparator': 'comparator',
  'daylight_detector_inverted': 'daylight_detector_top',
  'redstone_wire': 'redstone',

  // --- Signs ---
  'standing_sign': 'oak_sign',
  'wall_sign': 'oak_sign',
  'spruce_standing_sign': 'spruce_sign',
  'birch_standing_sign': 'birch_sign',
  'jungle_standing_sign': 'jungle_sign',
  'acacia_standing_sign': 'acacia_sign',
  'darkoak_standing_sign': 'dark_oak_sign',
  'darkoak_wall_sign': 'dark_oak_sign',
  'crimson_standing_sign': 'crimson_sign',
  'warped_standing_sign': 'warped_sign',
  'mangrove_standing_sign': 'mangrove_sign',
  'cherry_standing_sign': 'cherry_sign',
  'bamboo_standing_sign': 'bamboo_sign',
  'pale_oak_standing_sign': 'pale_oak_sign',
  'standing_banner': 'white_wool',
  'wall_banner': 'white_wool',

  // --- Misc Bedrock ---
  'potatoes': 'potato',
  'carrots': 'carrot',
  'cocoa': 'cocoa_beans',
  'sweet_berry_bush': 'sweet_berries',
  'cave_vines_body_with_berries': 'glow_berries',
  'cave_vines_head_with_berries': 'glow_berries',
  'torchflower_crop': 'torchflower',
  'pitcher_crop': 'pitcher_plant',
  'bamboo_sapling': 'bamboo',
  'frosted_ice': 'ice',
  'trip_wire': 'string',
  'portal': 'obsidian',
  'end_portal': 'obsidian',
  'end_gateway': 'obsidian',
  'fire': 'flint_and_steel',
  'soul_fire': 'soul_torch',
  'lava': 'lava_bucket',
  'water': 'water_bucket',
  'flowing_water': 'water_bucket',
  'flowing_lava': 'lava_bucket',
  'bubble_column': 'water_bucket',
  'piston_arm_collision': 'piston_top',
  'sticky_piston_arm_collision': 'piston_top_sticky',
  'moving_block': 'stone',
  'invisible_bedrock': 'bedrock',
  'glowingobsidian': 'glowing_obsidian',
  'info_update': 'oak_planks',
  'info_update2': 'oak_planks',
  'reserved6': 'fire_coral_block',
  'unknown': 'barrier',
  'allow': 'smooth_stone',
  'deny': 'smooth_stone',
  'border_block': 'barrier',
  'client_request_placeholder_block': 'barrier',
  'netherreactor': 'nether_bricks',
  'underwater_torch': 'torch',
  'chemical_heat': 'campfire',
  'deprecated_purpur_block_1': 'purpur_block',
  'deprecated_purpur_block_2': 'purpur_block',
  'deprecated_anvil': 'anvil',
  'zombie_pigman_spawn_egg': 'zombified_piglin_spawn_egg',

  // --- banner_pattern has an item texture ---
  'banner_pattern': 'flower_banner_pattern',

  // --- lodestone_compass -> recovery_compass or compass ---
  'lodestone_compass': 'compass_16',

  // --- Items that are 3D entity models / have no flat texture ---
  'chest': 'oak_planks',  // entity model, no flat texture available
  'trapped_chest': 'oak_planks',  // entity model
  'ender_chest': 'ender_eye',  // entity model, use related item
  'skeleton_skull': 'bone',
  'wither_skeleton_skull': 'bone',
  'zombie_head': 'rotten_flesh',
  'creeper_head': 'gunpowder',
  'dragon_head': 'dragon_breath',
  'piglin_head': 'gold_ingot',
  'player_head': 'leather_helmet',
  'skull': 'bone',  // Bedrock name for skeleton_skull
  'shield': 'iron_ingot',  // entity model, no flat texture

  // --- waxed_copper -> copper_block ---
  'waxed_copper': 'copper_block',

  // --- candle_cake -> cake (item) ---
  'candle_cake': 'cake',

  // --- stonecutter has face variants ---
  'stonecutter': 'stonecutter_saw',
  'stonecutter_block': 'stonecutter_saw',

  // --- copper_chest and variants -> copper_block ---
  'copper_chest': 'copper_block',
  'exposed_copper_chest': 'exposed_copper',
  'weathered_copper_chest': 'weathered_copper',
  'oxidized_copper_chest': 'oxidized_copper',
  'waxed_copper_chest': 'copper_block',
  'waxed_exposed_copper_chest': 'exposed_copper',
  'waxed_weathered_copper_chest': 'weathered_copper',
  'waxed_oxidized_copper_chest': 'oxidized_copper',

  // --- copper_nautilus_armor -> nautilus_shell ---
  'copper_nautilus_armor': 'nautilus_shell',

  // --- item.camera -> Education Edition, skip ---
  'item.camera': 'camera',
};

// ============================================================================
// FACE VARIANTS for 3D blocks
// Maps block name to an array of face-specific texture names to try (in order).
// The first successful match is used.
// ============================================================================
const FACE_VARIANTS = {
  // chest, trapped_chest, ender_chest handled in BEDROCK_NAME_MAP
  'crafting_table': ['crafting_table_front', 'crafting_table_top', 'crafting_table_side'],
  'furnace': ['furnace_front', 'furnace_side', 'furnace_top'],
  'blast_furnace': ['blast_furnace_front', 'blast_furnace_side', 'blast_furnace_top'],
  'smoker': ['smoker_front', 'smoker_side', 'smoker_top'],
  'enchanting_table': ['enchanting_table_top', 'enchanting_table_side', 'enchanting_table_bottom'],
  'piston': ['piston_side', 'piston_top', 'piston_bottom'],
  'sticky_piston': ['piston_top_sticky', 'piston_side'],
  'observer': ['observer_front', 'observer_side', 'observer_back'],
  'dispenser': ['dispenser_front', 'dispenser_front_vertical'],
  'dropper': ['dropper_front', 'dropper_front_vertical'],
  'barrel': ['barrel_top', 'barrel_side', 'barrel_bottom'],
  'composter': ['composter_side', 'composter_top', 'composter_bottom'],
  'lectern': ['lectern_front', 'lectern_sides', 'lectern_top', 'lectern_base'],
  'loom': ['loom_front', 'loom_side', 'loom_top', 'loom_bottom'],
  'cartography_table': ['cartography_table_top', 'cartography_table_side1', 'cartography_table_side2', 'cartography_table_side3'],
  'fletching_table': ['fletching_table_front', 'fletching_table_top', 'fletching_table_side'],
  'smithing_table': ['smithing_table_front', 'smithing_table_top', 'smithing_table_side', 'smithing_table_bottom'],
  'grindstone': ['grindstone_side', 'grindstone_pivot', 'grindstone_round'],
  'jukebox': ['jukebox_top', 'jukebox_side'],
  'beehive': ['beehive_front', 'beehive_side', 'beehive_end'],
  'bee_nest': ['bee_nest_front', 'bee_nest_side', 'bee_nest_bottom', 'bee_nest_top'],
  'lodestone': ['lodestone_top', 'lodestone_side'],
  'respawn_anchor': ['respawn_anchor_top', 'respawn_anchor_side0'],
  'tnt': ['tnt_side', 'tnt_top', 'tnt_bottom'],
  'target': ['target_top', 'target_side'],
  'hay_block': ['hay_block_top', 'hay_block_side'],
  'bone_block': ['bone_block_top', 'bone_block_side'],
  'magma_block': ['magma'],
  'melon': ['melon_side', 'melon_top'],
  'pumpkin': ['pumpkin_side', 'pumpkin_top'],
  'cactus': ['cactus_side', 'cactus_top', 'cactus_bottom'],
  'basalt': ['basalt_side', 'basalt_top'],
  'polished_basalt': ['polished_basalt_side', 'polished_basalt_top'],
  'quartz_block': ['quartz_block_side', 'quartz_block_top', 'quartz_block_bottom'],
  'snow_block': ['snow'],
  'dried_kelp_block': ['dried_kelp_side', 'dried_kelp_top'],
  'mycelium': ['mycelium_side', 'mycelium_top'],
  'podzol': ['podzol_side', 'podzol_top'],
  'ancient_debris': ['ancient_debris_side', 'ancient_debris_top'],
  'dirt_path': ['dirt_path_side', 'dirt_path_top'],
  'command_block': ['command_block_front', 'command_block_side', 'command_block_back'],
  'repeating_command_block': ['repeating_command_block_front', 'repeating_command_block_side', 'repeating_command_block_back'],
  'chain_command_block': ['chain_command_block_front', 'chain_command_block_side', 'chain_command_block_back'],
  'scaffolding': ['scaffolding_top', 'scaffolding_side', 'scaffolding_bottom'],
  'honey_block': ['honey_block_top', 'honey_block_side', 'honey_block_bottom'],
  'end_portal_frame': ['end_portal_frame_side', 'end_portal_frame_top'],
  'daylight_detector': ['daylight_detector_top', 'daylight_detector_side'],
  'sculk_sensor': ['sculk_sensor_top', 'sculk_sensor_side'],
  'calibrated_sculk_sensor': ['calibrated_sculk_sensor_top', 'sculk_sensor_side'],
  'sculk_catalyst': ['sculk_catalyst_top', 'sculk_catalyst_side'],
  'sculk_shrieker': ['sculk_shrieker_side', 'sculk_shrieker_top'],
  'crafter': ['crafter_top', 'crafter_north', 'crafter_east', 'crafter_bottom'],
  'trial_spawner': ['trial_spawner_side_inactive', 'trial_spawner_side_active', 'trial_spawner_bottom'],
  'vault': ['vault_front_off', 'vault_front_on', 'vault_top', 'vault_bottom'],
  'reinforced_deepslate': ['reinforced_deepslate_side', 'reinforced_deepslate_top'],
  'mangrove_roots': ['mangrove_roots_side', 'mangrove_roots_top'],
  'muddy_mangrove_roots': ['muddy_mangrove_roots_side', 'muddy_mangrove_roots_top'],
  'suspicious_sand': ['suspicious_sand_0'],
  'suspicious_gravel': ['suspicious_gravel_0'],
  'azalea': ['azalea_top', 'azalea_side'],
  'flowering_azalea': ['flowering_azalea_top', 'flowering_azalea_side'],
  'glass_pane': ['glass_pane_top', 'glass'],

  // Double-tall plants: use their top part as representative texture
  'sunflower': ['sunflower_front', 'sunflower_top'],
  'lilac': ['lilac_top', 'lilac_bottom'],
  'rose_bush': ['rose_bush_top', 'rose_bush_bottom'],
  'peony': ['peony_top', 'peony_bottom'],
  'tall_grass': ['tall_grass_top', 'tall_grass_bottom'],
  'large_fern': ['large_fern_top', 'large_fern_bottom'],
  'big_dripleaf': ['big_dripleaf_top'],
  'small_dripleaf': ['small_dripleaf_top', 'small_dripleaf_side'],

  // Froglights
  'ochre_froglight': ['ochre_froglight_top', 'ochre_froglight_side'],
  'verdant_froglight': ['verdant_froglight_top', 'verdant_froglight_side'],
  'pearlescent_froglight': ['pearlescent_froglight_top', 'pearlescent_froglight_side'],

  // Moss carpet uses moss_block texture
  'moss_carpet': ['moss_block'],
};

// ============================================================================
// ITEMS TO SKIP (no textures exist for these)
// ============================================================================
const SKIP_PATTERNS = [
  /^element_\d+$/,        // Education Edition elements (element_0 through element_118)
  /^hard_.*stained_glass/, // Education Edition hardened glass
  /^colored_torch_/,       // Education Edition colored torches
  /^light_block/,          // Light blocks (invisible in-game)
  /^air$/,                 // Air (invisible)
];

const SKIP_NAMES = new Set([
  'air',
  'chemistry_table', 'compound_creator', 'element_constructor', 'lab_table', 'material_reducer',
  'bleach', 'compound', 'ice_bomb', 'medicine', 'glow_stick', 'rapid_fertilizer', 'sparkler',
  'underwater_tnt', 'balloon', 'camera', 'chalkboard', 'board',
  'npc_spawn_egg', 'agent_spawn_egg', 'item.camera',
  'hard_glass', 'hard_glass_pane', 'hard_stained_glass', 'hard_stained_glass_pane',
  'piston_arm_collision', 'sticky_piston_arm_collision', 'moving_block',
  'invisible_bedrock', 'glowingobsidian', 'netherreactor',
  'info_update', 'info_update2', 'reserved6', 'client_request_placeholder_block',
  'allow', 'deny', 'border_block',
  'chemical_heat',
  'test_block', 'test_instance_block', 'jigsaw',
]);

function shouldSkip(name) {
  if (SKIP_NAMES.has(name)) return true;
  for (const pattern of SKIP_PATTERNS) {
    if (pattern.test(name)) return true;
  }
  return false;
}

// Suffixes that indicate a variant block which reuses the base block texture
const VARIANT_SUFFIXES = [
  '_slab',
  '_stairs',
  '_wall',
  '_fence_gate',
  '_fence',
  '_hanging_sign',
  '_sign',
  '_pressure_plate',
  '_trapdoor',
  '_button',
  '_door',
];

// Colors used in Minecraft for wool, beds, banners, carpets, concrete, etc.
const MC_COLORS = [
  'white', 'orange', 'magenta', 'light_blue', 'yellow', 'lime',
  'pink', 'gray', 'light_gray', 'cyan', 'purple', 'blue',
  'brown', 'green', 'red', 'black',
];

// Wood types
const WOOD_TYPES = [
  'oak', 'spruce', 'birch', 'jungle', 'acacia', 'dark_oak',
  'mangrove', 'cherry', 'bamboo', 'crimson', 'warped', 'pale_oak',
];

/**
 * Generate an array of texture name variants to try for a given item name.
 * The original name is always first. Fallback names are appended in priority order.
 * Returns an array of unique strings.
 */
function getNameVariants(name, depth = 0) {
  const variants = [name];
  // Prevent infinite recursion
  if (depth > 3) return variants;

  // --- Check BEDROCK_NAME_MAP first ---
  if (BEDROCK_NAME_MAP[name]) {
    variants.push(BEDROCK_NAME_MAP[name]);
  }

  // --- Check FACE_VARIANTS ---
  if (FACE_VARIANTS[name]) {
    variants.push(...FACE_VARIANTS[name]);
  }

  // --- Special-case mappings ---

  // *_wood -> use *_log texture (oak_wood -> oak_log)
  if (name.endsWith('_wood')) {
    const woodBase = name.replace(/_wood$/, '');
    variants.push(`${woodBase}_log`);
    if (woodBase === 'crimson' || woodBase === 'warped') {
      variants.push(`${woodBase}_stem`);
    }
  }

  // *_hyphae -> use *_stem texture (crimson_hyphae -> crimson_stem)
  if (name.endsWith('_hyphae')) {
    const base = name.replace(/_hyphae$/, '');
    variants.push(`${base}_stem`);
    // stripped_crimson_hyphae -> stripped_crimson_stem
    if (name.startsWith('stripped_')) {
      const unstripped = name.replace(/^stripped_/, '');
      variants.push(`stripped_${unstripped.replace(/_hyphae$/, '')}_stem`);
    }
  }

  // stripped_*_hyphae -> stripped_*_stem
  if (name.startsWith('stripped_') && name.endsWith('_hyphae')) {
    const stemName = name.replace(/_hyphae$/, '_stem');
    variants.push(stemName);
  }

  // grass_block -> try grass_block_side, grass_block_top
  if (name === 'grass_block') {
    variants.push('grass_block_side', 'grass_block_top');
  }

  // potted_* -> strip potted_ prefix (potted_oak_sapling -> oak_sapling)
  if (name.startsWith('potted_')) {
    variants.push(name.replace(/^potted_/, ''));
  }

  // *_bed -> try matching color wool (red_bed -> red_wool)
  if (name.endsWith('_bed')) {
    const color = name.replace(/_bed$/, '');
    if (MC_COLORS.includes(color)) {
      variants.push(`${color}_wool`);
    }
  }

  // *_banner -> try matching color wool
  if (name.endsWith('_banner')) {
    const color = name.replace(/_banner$/, '');
    if (MC_COLORS.includes(color)) {
      variants.push(`${color}_wool`);
    }
  }

  // *_carpet -> try matching wool
  if (name.endsWith('_carpet')) {
    const color = name.replace(/_carpet$/, '');
    if (MC_COLORS.includes(color)) {
      variants.push(`${color}_wool`);
    }
  }

  // *_concrete_powder -> keep as is (separate texture), but also try *_concrete
  if (name.endsWith('_concrete_powder')) {
    // Already have original, also try without _powder
    variants.push(name.replace(/_powder$/, ''));
  }

  // stripped_*_log -> try *_log, and the base wood name
  if (name.startsWith('stripped_') && name.endsWith('_log')) {
    const base = name.replace(/^stripped_/, '');
    variants.push(base); // e.g. oak_log
    variants.push(base.replace(/_log$/, '_planks')); // oak_planks as last resort
  }

  // stripped_*_wood -> try *_wood, then *_log
  if (name.startsWith('stripped_') && name.endsWith('_wood')) {
    const base = name.replace(/^stripped_/, '');
    variants.push(base); // e.g. oak_wood
    variants.push(base.replace(/_wood$/, '_log')); // oak_log
    // Also try stripped_*_log
    variants.push(name.replace(/_wood$/, '_log'));
  }

  // smooth_* -> try without smooth_ (smooth_stone -> stone, smooth_sandstone -> sandstone)
  if (name.startsWith('smooth_')) {
    variants.push(name.replace(/^smooth_/, ''));
  }

  // waxed_ prefix (waxed copper blocks) -> try without waxed_
  if (name.startsWith('waxed_')) {
    const unwaxed = name.replace(/^waxed_/, '');
    variants.push(unwaxed);
    // Also recurse: waxed_cut_copper_slab -> cut_copper_slab -> cut_copper
    const subVariants = getNameVariants(unwaxed, depth + 1);
    for (const sv of subVariants) {
      if (!variants.includes(sv)) variants.push(sv);
    }
  }

  // infested_* (infested_stone, infested_cobblestone, etc.) -> try without infested_
  if (name.startsWith('infested_')) {
    variants.push(name.replace(/^infested_/, ''));
  }

  // chiseled_* -> try without chiseled_
  if (name.startsWith('chiseled_')) {
    variants.push(name.replace(/^chiseled_/, ''));
  }

  // cracked_* -> try without cracked_
  if (name.startsWith('cracked_')) {
    variants.push(name.replace(/^cracked_/, ''));
  }

  // mossy_* -> try without mossy_
  if (name.startsWith('mossy_')) {
    variants.push(name.replace(/^mossy_/, ''));
  }

  // cut_* (cut_copper, cut_sandstone, etc.) -> try without cut_
  if (name.startsWith('cut_')) {
    variants.push(name.replace(/^cut_/, ''));
  }

  // polished_* -> try without polished_
  if (name.startsWith('polished_')) {
    variants.push(name.replace(/^polished_/, ''));
  }

  // exposed_* -> try without exposed_ (exposed_copper -> copper_block)
  if (name.startsWith('exposed_')) {
    variants.push(name.replace(/^exposed_/, ''));
    variants.push(name.replace(/^exposed_/, '') + '_block');
  }

  // weathered_* -> try without weathered_
  if (name.startsWith('weathered_')) {
    variants.push(name.replace(/^weathered_/, ''));
    variants.push(name.replace(/^weathered_/, '') + '_block');
  }

  // oxidized_* -> try without oxidized_
  if (name.startsWith('oxidized_')) {
    variants.push(name.replace(/^oxidized_/, ''));
    variants.push(name.replace(/^oxidized_/, '') + '_block');
  }

  // --- Suffix stripping (slabs, stairs, walls, etc.) ---
  for (const suffix of VARIANT_SUFFIXES) {
    if (name.endsWith(suffix)) {
      const base = name.slice(0, -suffix.length);
      if (base.length > 0) {
        variants.push(base);

        // Also try base + _planks for wood variants (oak_slab -> oak_planks)
        if (WOOD_TYPES.includes(base)) {
          variants.push(`${base}_planks`);
        }

        // For stone brick variants: stone_brick_slab -> stone_bricks
        if (base.endsWith('_brick')) {
          variants.push(`${base}s`);
        }

        // For tile variants: deepslate_tile_slab -> deepslate_tiles
        if (base.endsWith('_tile')) {
          variants.push(`${base}s`);
        }

        // mud_brick_* -> try mud_bricks
        if (base === 'mud_brick') {
          variants.push('mud_bricks');
        }

        // nether_brick_* -> try nether_bricks
        if (base === 'nether_brick') {
          variants.push('nether_bricks');
        }

        // red_nether_brick_* -> try red_nether_bricks
        if (base === 'red_nether_brick') {
          variants.push('red_nether_bricks');
        }

        // Try the base with common suffixes for texture file naming
        variants.push(`${base}_top`);
        variants.push(`${base}_side`);

        // Recursively get variants of the base (e.g. waxed_cut_copper_slab -> waxed_cut_copper -> cut_copper -> copper)
        const baseVariants = getNameVariants(base, depth + 1);
        for (const bv of baseVariants) {
          if (!variants.includes(bv)) variants.push(bv);
        }
      }
      break; // Only strip the first matching suffix
    }
  }

  // *_stained_glass / *_stained_glass_pane -> try the stained glass texture
  if (name.endsWith('_stained_glass_pane')) {
    const color = name.replace(/_stained_glass_pane$/, '');
    variants.push(`${color}_stained_glass`);
  }

  // *_shulker_box -> try matching color
  if (name.endsWith('_shulker_box')) {
    const color = name.replace(/_shulker_box$/, '');
    if (MC_COLORS.includes(color)) {
      variants.push('shulker_box');
    }
  }

  // *_candle -> try candle
  if (name.endsWith('_candle') && name !== 'candle') {
    variants.push('candle');
  }

  // *_candle_cake -> try cake
  if (name.endsWith('_candle_cake')) {
    variants.push('candle_cake');
    variants.push('cake');
  }

  // *_terracotta (plain, not glazed) -> try terracotta
  if (name.endsWith('_terracotta') && !name.includes('glazed')) {
    variants.push('terracotta');
  }

  // --- Double slab handling ---
  const isDoubleSlab = name.endsWith('_double_slab') || name.includes('double_stone_block_slab') || name.includes('double_cut_copper_slab');
  if (isDoubleSlab) {
    // Strip "double_" and try the regular slab, then the base block
    let base = name.replace(/_double_slab$/, '').replace(/^double_/, '');
    // Handle double_cut_copper_slab variants: "waxed_weathered_double_cut_copper_slab" -> "waxed_weathered_cut_copper"
    if (name.includes('double_cut_copper_slab')) {
      base = name.replace('double_cut_copper_slab', 'cut_copper');
    }
    variants.push(base);
    variants.push(`${base}_slab`);
    // Generic: if base ends in _brick, try _bricks (plural)
    if (base.endsWith('_brick')) {
      variants.push(`${base}s`);
    }
    // Generic: if base ends in _tile, try _tiles (plural)
    if (base.endsWith('_tile')) {
      variants.push(`${base}s`);
    }
    // Also try some known mappings
    if (base === 'stone_block') variants.push('stone');
    if (base === 'brick') variants.push('bricks');
    if (base === 'cobblestone') variants.push('cobblestone');
    if (base === 'quartz') variants.push('quartz_block_side');
    if (base === 'sandstone') variants.push('sandstone');
    if (base === 'red_sandstone') variants.push('red_sandstone');
    if (base === 'purpur') variants.push('purpur_block');
    if (base === 'prismarine') variants.push('prismarine');
    if (base === 'dark_prismarine') variants.push('dark_prismarine');
    if (base === 'smooth_sandstone') variants.push('sandstone_top');
    if (base === 'smooth_red_sandstone') variants.push('red_sandstone_top');
    if (base === 'smooth_quartz') variants.push('quartz_block_bottom');
    if (base === 'smooth_stone') variants.push('smooth_stone');
    if (base === 'cut_sandstone') variants.push('cut_sandstone');
    if (base === 'cut_red_sandstone') variants.push('cut_red_sandstone');
    if (base === 'cut_copper') variants.push('cut_copper');
    if (base === 'petrified_oak') variants.push('oak_planks');
    if (base === 'bamboo_mosaic') variants.push('bamboo_mosaic');
    if (base === 'polished_tuff') variants.push('polished_tuff');

    // Try wood types
    for (const wood of WOOD_TYPES) {
      if (base === wood) {
        variants.push(`${wood}_planks`);
        break;
      }
    }

    // Generic: try the base block directly
    const baseVariants = getNameVariants(base, depth + 1);
    for (const bv of baseVariants) {
      if (!variants.includes(bv)) variants.push(bv);
    }
  }

  // --- double_stone_block_slab, double_stone_block_slab2, etc ---
  if (name.startsWith('double_stone_block_slab') || name.startsWith('stone_block_slab')) {
    variants.push('stone');
    variants.push('sandstone');
    variants.push('cobblestone');
  }

  // --- Wall fan handling ---
  if (name.endsWith('_wall_fan')) {
    // dead_tube_coral_wall_fan -> dead_tube_coral_fan
    // brain_coral_wall_fan -> brain_coral_fan
    const fanBase = name.replace(/_wall_fan$/, '_fan');
    variants.push(fanBase);
    // Also try without _fan
    variants.push(name.replace(/_wall_fan$/, ''));
  }

  // Skull/head variants
  if (name === 'skeleton_skull') variants.push('skeleton_skull');
  if (name === 'wither_skeleton_skull') variants.push('wither_skeleton_skull');
  if (name === 'zombie_head') variants.push('zombie_head');
  if (name === 'creeper_head') variants.push('creeper_head');
  if (name === 'dragon_head') variants.push('dragon_head');
  if (name === 'piglin_head') variants.push('piglin_head');
  if (name === 'player_head') variants.push('player_head');

  // Chipped/damaged anvil -> anvil
  if (name === 'chipped_anvil' || name === 'damaged_anvil') {
    variants.push('anvil');
  }

  // Light/heavy weighted pressure plates -> gold_block / iron_block
  if (name === 'light_weighted_pressure_plate') {
    variants.push('gold_block');
  }
  if (name === 'heavy_weighted_pressure_plate') {
    variants.push('iron_block');
  }

  // Compass and clock have animated textures
  if (name === 'compass') variants.push('compass_16', 'compass_00');
  if (name === 'recovery_compass') variants.push('recovery_compass_16', 'recovery_compass_00');
  if (name === 'clock') variants.push('clock_00', 'clock_32');

  // Crossbow -> crossbow_standby
  if (name === 'crossbow') variants.push('crossbow_standby');

  // Tipped arrow -> use arrow texture
  if (name === 'tipped_arrow') variants.push('tipped_arrow_head', 'arrow');

  // Shield has no flat texture - try item frame or similar
  if (name === 'shield') variants.push('shield_base_nopattern', 'shield_base');

  // Enchanted golden apple -> golden_apple
  if (name === 'enchanted_golden_apple') variants.push('golden_apple');

  // Purpur slab/stairs -> purpur_block
  if (name === 'purpur_slab' || name === 'purpur_stairs') {
    variants.push('purpur_block');
  }

  // Petrified oak slab -> oak_planks
  if (name === 'petrified_oak_slab') {
    variants.push('oak_planks');
  }

  // Decorated pot has no flat texture
  if (name === 'decorated_pot') variants.push('decorated_pot_base', 'flower_pot');

  // Copper items that don't have textures yet -> try similar items
  if (name === 'copper_sword') variants.push('iron_sword');
  if (name === 'copper_shovel') variants.push('iron_shovel');
  if (name === 'copper_pickaxe') variants.push('iron_pickaxe');
  if (name === 'copper_axe') variants.push('iron_axe');
  if (name === 'copper_hoe') variants.push('iron_hoe');
  if (name === 'copper_helmet') variants.push('iron_helmet');
  if (name === 'copper_chestplate') variants.push('iron_chestplate');
  if (name === 'copper_leggings') variants.push('iron_leggings');
  if (name === 'copper_boots') variants.push('iron_boots');
  if (name === 'copper_horse_armor') variants.push('iron_horse_armor');
  if (name === 'netherite_horse_armor') variants.push('diamond_horse_armor');

  // Spears -> trident as fallback
  if (name.endsWith('_spear')) {
    variants.push('trident');
  }

  // Harnesses -> leather horse armor or saddle
  if (name.endsWith('_harness')) {
    const color = name.replace(/_harness$/, '');
    if (MC_COLORS.includes(color)) {
      variants.push('saddle');
    }
  }

  // Shelves -> use planks
  if (name.endsWith('_shelf')) {
    const wood = name.replace(/_shelf$/, '');
    if (WOOD_TYPES.includes(wood)) {
      variants.push(`${wood}_planks`);
    }
  }

  // Copper variants that might not have own textures
  if (name === 'copper_torch') variants.push('torch');
  if (name === 'copper_bars') variants.push('iron_bars');
  if (name.includes('copper_bars') && name !== 'copper_bars') variants.push('iron_bars');
  if (name === 'iron_chain') variants.push('chain');
  if (name.includes('copper_chain')) variants.push('chain');
  if (name.includes('copper_lantern')) variants.push('lantern');
  if (name.includes('copper_chest')) variants.push('chest_front');
  if (name.includes('copper_golem_statue')) variants.push('copper_block');
  if (name === 'copper_nugget') variants.push('iron_nugget');

  // Exposed/weathered/oxidized lightning rod -> lightning_rod
  if (name.includes('lightning_rod')) variants.push('lightning_rod');

  // Music discs that don't exist yet
  if (name === 'music_disc_lava_chicken') variants.push('music_disc_cat');
  if (name === 'music_disc_tears') variants.push('music_disc_cat');

  // Nautilus armor -> use corresponding armor
  if (name.endsWith('_nautilus_armor')) {
    const material = name.replace(/_nautilus_armor$/, '');
    variants.push(`${material}_chestplate`);
  }

  // Blue/brown egg
  if (name === 'blue_egg' || name === 'brown_egg') variants.push('egg');

  // Debug stick -> stick
  if (name === 'debug_stick') variants.push('stick');

  // Dried ghast -> ghast_tear or use a block
  if (name === 'dried_ghast') variants.push('ghast_tear');

  // Cactus flower -> not available, try cactus_top
  if (name === 'cactus_flower') variants.push('cactus_top', 'cactus_side');

  // Bush -> oak_leaves
  if (name === 'bush') variants.push('oak_leaves');

  // Firefly bush -> try item texture in 1.21.6 first (handled by NEW_BRANCH_ITEMS)

  // Short/tall dry grass -> dead_bush
  if (name === 'short_dry_grass' || name === 'tall_dry_grass') variants.push('dead_bush');

  // Copper golem spawn egg -> use generic spawn egg
  if (name === 'copper_golem_spawn_egg') variants.push('spawn_egg');

  // Deduplicate while preserving order
  return [...new Set(variants)];
}

// Items that should be tried on the newer (1.21.6) branch
const NEW_BRANCH_ITEMS = new Set([
  'blue_egg', 'brown_egg', 'music_disc_tears', 'bush', 'firefly_bush',
  'cactus_flower', 'leaf_litter', 'wildflowers', 'short_dry_grass', 'tall_dry_grass',
]);

/**
 * Download texture for a single item.
 * Tries the original name, then fallback variants.
 * Returns { name, status, fallbackName? }
 */
async function downloadOne(name) {
  // Skip if already downloaded
  if (existingTexturePath(name)) {
    return { name, status: 'skipped' };
  }

  // Skip Education Edition and other untexturable items
  if (shouldSkip(name)) {
    return { name, status: 'skipped_edu' };
  }

  const variants = getNameVariants(name);
  const isSpawnEgg = name.endsWith('_spawn_egg');

  // Try all variants against main branch
  for (let i = 0; i < variants.length; i++) {
    const variantName = variants[i];
    const isOriginal = (i === 0);

    // Try item/ path
    const itemUrl = `${BASE_URL}/item/${variantName}.png`;
    const itemBuf = await fetchTexture(itemUrl);
    if (itemBuf) {
      // Always save with ORIGINAL name
      fs.writeFileSync(path.join(ITEM_TEX_DIR, `${name}.png`), itemBuf);
      return {
        name,
        status: isOriginal ? 'item' : 'fallback_item',
        fallbackName: isOriginal ? undefined : variantName,
      };
    }

    // Try block/ path
    const blockUrl = `${BASE_URL}/block/${variantName}.png`;
    const blockBuf = await fetchTexture(blockUrl);
    if (blockBuf) {
      // Always save with ORIGINAL name
      fs.writeFileSync(path.join(BLOCK_TEX_DIR, `${name}.png`), blockBuf);
      return {
        name,
        status: isOriginal ? 'block' : 'fallback_block',
        fallbackName: isOriginal ? undefined : variantName,
      };
    }
  }

  // Try newer branch for certain items
  if (NEW_BRANCH_ITEMS.has(name)) {
    for (const variantName of [name]) {
      // Try item/ path on new branch
      const itemUrl = `${BASE_URL_NEW}/item/${variantName}.png`;
      const itemBuf = await fetchTexture(itemUrl);
      if (itemBuf) {
        fs.writeFileSync(path.join(ITEM_TEX_DIR, `${name}.png`), itemBuf);
        return { name, status: 'fallback_item', fallbackName: `${variantName}@1.21.6` };
      }

      // Try block/ path on new branch
      const blockUrl = `${BASE_URL_NEW}/block/${variantName}.png`;
      const blockBuf = await fetchTexture(blockUrl);
      if (blockBuf) {
        fs.writeFileSync(path.join(BLOCK_TEX_DIR, `${name}.png`), blockBuf);
        return { name, status: 'fallback_block', fallbackName: `${variantName}@1.21.6` };
      }
    }
  }

  // Spawn egg fallback: use generic spawn_egg.png
  if (isSpawnEgg) {
    // Check if we already have the generic spawn_egg texture locally
    const genericPath = path.join(ITEM_TEX_DIR, 'spawn_egg.png');
    if (fs.existsSync(genericPath)) {
      const header = Buffer.alloc(4);
      const fd = fs.openSync(genericPath, 'r');
      fs.readSync(fd, header, 0, 4, 0);
      fs.closeSync(fd);
      if (isPNG(header)) {
        // Copy generic texture with the spawn egg's name
        const buf = fs.readFileSync(genericPath);
        fs.writeFileSync(path.join(ITEM_TEX_DIR, `${name}.png`), buf);
        return { name, status: 'fallback_item', fallbackName: 'spawn_egg (generic)' };
      }
    }

    // Try downloading from the repo
    const spawnEggUrl = `${BASE_URL}/item/spawn_egg.png`;
    const spawnEggBuf = await fetchTexture(spawnEggUrl);
    if (spawnEggBuf) {
      fs.writeFileSync(path.join(ITEM_TEX_DIR, `${name}.png`), spawnEggBuf);
      return { name, status: 'fallback_item', fallbackName: 'spawn_egg (generic)' };
    }
  }

  return { name, status: 'missing' };
}

async function main() {
  // Read items
  const items = JSON.parse(fs.readFileSync(ITEMS_JSON, 'utf-8'));
  const names = items.map((item) => item.name);
  console.log(`Found ${names.length} items in items.json`);

  const stats = {
    skipped: 0, skipped_edu: 0, item: 0, block: 0,
    fallback_item: 0, fallback_block: 0, missing: 0,
  };
  const missingNames = [];
  const fallbackHits = []; // track which items used a fallback
  let processed = 0;

  // Process in batches
  for (let i = 0; i < names.length; i += BATCH_SIZE) {
    const batch = names.slice(i, i + BATCH_SIZE);
    const results = await Promise.all(batch.map((name) => downloadOne(name)));

    for (const result of results) {
      stats[result.status]++;
      if (result.status === 'missing') {
        missingNames.push(result.name);
      }
      if (result.fallbackName) {
        fallbackHits.push({ name: result.name, fallback: result.fallbackName });
      }
    }

    processed += batch.length;

    // Log progress every 100 items
    if (processed % 100 < BATCH_SIZE) {
      const found = stats.item + stats.block + stats.fallback_item + stats.fallback_block + stats.skipped;
      console.log(
        `Progress: ${processed}/${names.length} -- ` +
          `${found} found (${stats.skipped} cached, ${stats.item + stats.block} direct, ` +
          `${stats.fallback_item + stats.fallback_block} fallback), ` +
          `${stats.skipped_edu} edu-skipped, ${stats.missing} missing`
      );
    }

    // Rate-limit between batches
    if (i + BATCH_SIZE < names.length) {
      await sleep(BATCH_DELAY_MS);
    }
  }

  // Summary
  const totalDirect = stats.item + stats.block;
  const totalFallback = stats.fallback_item + stats.fallback_block;
  const totalFound = totalDirect + totalFallback + stats.skipped;

  console.log('\n--- Download Complete ---');
  console.log(`Total items:         ${names.length}`);
  console.log(`Skipped (exist):     ${stats.skipped}`);
  console.log(`Skipped (edu/skip):  ${stats.skipped_edu}`);
  console.log(`Direct item match:   ${stats.item}`);
  console.log(`Direct block match:  ${stats.block}`);
  console.log(`Fallback item match: ${stats.fallback_item}`);
  console.log(`Fallback block match:${stats.fallback_block}`);
  console.log(`Total with texture:  ${totalFound}`);
  console.log(`Missing:             ${stats.missing}`);
  console.log(`Coverage:            ${((totalFound / names.length) * 100).toFixed(1)}%`);

  if (fallbackHits.length > 0) {
    console.log(`\nFallback matches (${fallbackHits.length}):`);
    for (const { name, fallback } of fallbackHits) {
      console.log(`  ${name} -> ${fallback}`);
    }
  }

  if (missingNames.length > 0) {
    console.log(`\nMissing textures (${missingNames.length}):`);
    for (const name of missingNames) {
      console.log(`  - ${name}`);
    }
  }
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
