import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const mcData = require('minecraft-data');

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const OUT_DIR = join(ROOT, 'static', 'data');

// ---------------------------------------------------------------------------
// Versions
// ---------------------------------------------------------------------------
const JAVA_VERSION = mcData.supportedVersions.pc.at(-1);
const BEDROCK_VERSION = 'bedrock_' + mcData.supportedVersions.bedrock.at(-1);

console.log(`Java version:    ${JAVA_VERSION}`);
console.log(`Bedrock version: ${BEDROCK_VERSION}`);

const java = mcData(JAVA_VERSION);
const bedrock = mcData(BEDROCK_VERSION);

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Categorise an item by its name and properties. */
function categorise(name, isBlock, isFoodItem) {
	// Combat
	if (/sword|bow|crossbow|trident|mace/i.test(name)) return 'combat';
	// Tools
	if (/pickaxe|axe|shovel|hoe|shears|fishing_rod|flint_and_steel/i.test(name)) return 'tools';
	// Armor
	if (/helmet|chestplate|leggings|boots|shield/i.test(name)) return 'armor';
	// Food
	if (isFoodItem) return 'food';
	// Redstone
	if (
		/redstone|piston|repeater|comparator|observer|hopper|dropper|dispenser|lever|button|lamp|tripwire|target|rail/i.test(
			name
		)
	)
		return 'redstone';
	// Brewing
	if (
		/potion|brewing|blaze|nether_wart|glass_bottle|cauldron|fermented|magma_cream|ghast_tear|spider_eye/i.test(
			name
		)
	)
		return 'brewing';
	// Building (anything that exists as a block)
	if (isBlock) return 'building';

	return 'misc';
}

/** Extract the tool type from a block's material string (e.g. "mineable/pickaxe" -> "pickaxe"). */
function extractTool(material) {
	if (!material || typeof material !== 'string') return undefined;
	const match = material.match(/mineable\/(\w+)/);
	return match ? match[1] : undefined;
}

// ---------------------------------------------------------------------------
// Step 1: Build a unified items map keyed by item name
// ---------------------------------------------------------------------------

// We use the Java edition as the primary source because it has richer data
// (enchantCategories, maxDurability, etc.), and merge bedrock on top to tag
// items that exist in both editions.

const javaFoodSet = new Set();
if (java.foodsArray) {
	for (const food of java.foodsArray) {
		javaFoodSet.add(food.name);
	}
}

/** @type {Map<string, object>} */
const itemMap = new Map();

// -- Java items --
for (const item of java.itemsArray) {
	const block = java.blocksByName[item.name];
	const food = java.foodsByName?.[item.name];
	const isBlock = !!block;
	const isFoodItem = !!food;

	const entry = {
		id: item.id,
		name: item.name,
		displayName: item.displayName,
		stackSize: item.stackSize,
		category: categorise(item.name, isBlock, isFoodItem),
		editions: ['java'],
		texturePath: `/textures/wiki/${item.name}.png`,
		isBlock
	};

	// Block-specific fields
	if (block) {
		if (block.hardness != null) entry.hardness = block.hardness;
		if (block.resistance != null) entry.resistance = block.resistance;
		if (block.diggable != null) entry.diggable = block.diggable;
		const tool = extractTool(block.material);
		if (tool) entry.tool = tool;
		if (block.drops && block.drops.length > 0) entry.drops = block.drops;
	}

	// Food-specific fields
	if (food) {
		entry.foodPoints = food.foodPoints;
		entry.saturation = food.saturation;
	}

	// Combat / tool fields
	if (item.maxDurability) entry.durability = item.maxDurability;
	if (item.enchantCategories && item.enchantCategories.length > 0) {
		entry.enchantCategories = item.enchantCategories;
	}

	itemMap.set(item.name, entry);
}

// -- Bedrock items: tag existing entries or add bedrock-only items --
for (const item of bedrock.itemsArray) {
	if (itemMap.has(item.name)) {
		itemMap.get(item.name).editions.push('bedrock');
	} else {
		const block = bedrock.blocksByName[item.name];
		const isBlock = !!block;
		// Bedrock doesn't expose a foodsArray in minecraft-data, so we rely on
		// the java food set for categorisation (most food items share names).
		const isFoodItem = javaFoodSet.has(item.name);

		const entry = {
			id: item.id,
			name: item.name,
			displayName: item.displayName,
			stackSize: item.stackSize,
			category: categorise(item.name, isBlock, isFoodItem),
			editions: ['bedrock'],
			texturePath: `/textures/wiki/${item.name}.png`,
			isBlock
		};

		if (block) {
			if (block.hardness != null) entry.hardness = block.hardness;
			if (block.resistance != null) entry.resistance = block.resistance;
			if (block.diggable != null) entry.diggable = block.diggable;
			const tool = extractTool(block.material);
			if (tool) entry.tool = tool;
			if (block.drops && block.drops.length > 0) entry.drops = block.drops;
		}

		if (item.maxDurability) entry.durability = item.maxDurability;
		if (item.enchantCategories && item.enchantCategories.length > 0) {
			entry.enchantCategories = item.enchantCategories;
		}

		itemMap.set(item.name, entry);
	}
}

// Assign stable sequential IDs so all references use the same ID space.
// The original per-edition IDs differ between Java and Bedrock, so we create
// our own unified numbering.
const nameToId = new Map();
let nextId = 0;
for (const [name, entry] of itemMap) {
	nameToId.set(name, nextId);
	entry.id = nextId;
	nextId++;
}

const items = [...itemMap.values()];

console.log(`Total unified items: ${items.length}`);

// ---------------------------------------------------------------------------
// Step 2: Extract recipes
// ---------------------------------------------------------------------------

/** @type {Array<object>} */
const recipes = [];

// -- Java recipes --
// Java recipes: object keyed by result item ID (java edition IDs).
// Each value is an array of recipe variants.
// We need to map java item IDs back to item names so we can look up our
// unified IDs.
const javaIdToName = new Map();
for (const item of java.itemsArray) {
	javaIdToName.set(item.id, item.name);
}

for (const [resultIdStr, recipeList] of Object.entries(java.recipes)) {
	const javaResultId = Number(resultIdStr);
	const resultName = javaIdToName.get(javaResultId);
	if (!resultName || !nameToId.has(resultName)) continue;

	const unifiedResultId = nameToId.get(resultName);

	for (const recipe of recipeList) {
		const resultCount = recipe.result?.count || 1;
		// Skip nonsensical recipes (e.g. air with count 0)
		if (recipe.result?.count === 0) continue;

		if (recipe.inShape) {
			// Shaped recipe: convert the grid, mapping java item IDs to unified IDs
			const grid = recipe.inShape.map((row) =>
				row.map((cell) => {
					if (cell === null) return null;
					const cellName = javaIdToName.get(cell);
					return cellName && nameToId.has(cellName) ? nameToId.get(cellName) : null;
				})
			);

			recipes.push({
				resultId: unifiedResultId,
				resultCount,
				type: 'shaped',
				grid,
				editions: ['java']
			});
		} else if (recipe.ingredients) {
			// Shapeless recipe
			const ingredients = recipe.ingredients
				.map((id) => {
					const cellName = javaIdToName.get(id);
					return cellName && nameToId.has(cellName) ? nameToId.get(cellName) : null;
				})
				.filter((id) => id !== null);

			if (ingredients.length > 0) {
				recipes.push({
					resultId: unifiedResultId,
					resultCount,
					type: 'shapeless',
					ingredients,
					editions: ['java']
				});
			}
		}
	}
}

// -- Bedrock recipes (crafting table only) --
// Bedrock recipes are keyed by a sequential index. Each value is a single recipe object.
// We only include crafting_table and crafting_table_shapeless types.
for (const recipe of Object.values(bedrock.recipes)) {
	if (recipe.type !== 'crafting_table' && recipe.type !== 'crafting_table_shapeless') continue;
	if (!recipe.output || recipe.output.length === 0) continue;

	const outputName = recipe.output[0].name;
	if (!nameToId.has(outputName)) continue;

	const unifiedResultId = nameToId.get(outputName);
	const resultCount = recipe.output[0].count || 1;

	// Bedrock recipes reference ingredients by 1-based index into the ingredients array.
	// Build a map from that index to unified item ID.
	const ingredientIdMap = new Map();
	if (recipe.ingredients) {
		for (let i = 0; i < recipe.ingredients.length; i++) {
			const ingName = recipe.ingredients[i].name;
			const uid = nameToId.get(ingName);
			ingredientIdMap.set(i + 1, uid !== undefined ? uid : null); // 1-based in input grid
		}
	}

	if (recipe.type === 'crafting_table' && recipe.input) {
		// Shaped: input is a 2D grid of 1-based ingredient indices (0 = empty)
		const grid = recipe.input.map((row) =>
			row.map((cell) => {
				if (cell === 0) return null;
				return ingredientIdMap.get(cell) ?? null;
			})
		);

		recipes.push({
			resultId: unifiedResultId,
			resultCount,
			type: 'shaped',
			grid,
			editions: ['bedrock']
		});
	} else if (recipe.type === 'crafting_table_shapeless' && recipe.ingredients) {
		// Shapeless
		const ingredients = recipe.ingredients
			.map((ing) => nameToId.get(ing.name))
			.filter((id) => id !== undefined);

		if (ingredients.length > 0) {
			recipes.push({
				resultId: unifiedResultId,
				resultCount,
				type: 'shapeless',
				ingredients,
				editions: ['bedrock']
			});
		}
	}
}

console.log(`Total recipes (before dedup): ${recipes.length}`);

// ---------------------------------------------------------------------------
// Step 2b: Deduplicate recipes
// ---------------------------------------------------------------------------
// Recipes that are identical across editions get merged into a single entry
// with combined editions.  Two recipes match when they produce the same item
// in the same quantity from the same sorted set of ingredients — regardless of
// whether one edition calls it "shaped" and the other "shapeless".

/** Extract a flat, sorted list of ingredient IDs from any recipe. */
function extractIngredients(r) {
	if (r.type === 'shapeless' && r.ingredients) {
		return [...r.ingredients].sort((a, b) => a - b);
	}
	if (r.type === 'shaped' && r.grid) {
		return r.grid
			.flat()
			.filter((cell) => cell != null)
			.sort((a, b) => a - b);
	}
	return [];
}

function recipeSignature(r) {
	const ingredients = extractIngredients(r);
	return `${r.resultId}|${r.resultCount}|${JSON.stringify(ingredients)}`;
}

const recipesBySig = new Map();
for (const recipe of recipes) {
	const sig = recipeSignature(recipe);
	if (recipesBySig.has(sig)) {
		const existing = recipesBySig.get(sig);
		// Merge editions
		for (const ed of recipe.editions) {
			if (!existing.editions.includes(ed)) {
				existing.editions.push(ed);
			}
		}
		// Prefer shaped over shapeless so the crafting grid renders with layout
		if (existing.type === 'shapeless' && recipe.type === 'shaped') {
			existing.type = recipe.type;
			existing.grid = recipe.grid;
			delete existing.ingredients;
		}
	} else {
		recipesBySig.set(sig, { ...recipe });
	}
}

const dedupedRecipes = [...recipesBySig.values()];
console.log(`Total recipes (after dedup):  ${dedupedRecipes.length} (removed ${recipes.length - dedupedRecipes.length} duplicates)`);

// ---------------------------------------------------------------------------
// Step 2c: Generate obtaining data
// ---------------------------------------------------------------------------
// For each item, determine how it can be obtained beyond crafting.
// Sources: block mining, mob drops, fishing, trading, smelting, farming, etc.

/** Build a reverse index: item name → list of obtaining methods */
const obtainingByName = new Map();

function addObtaining(itemName, method, source, notes) {
	if (!obtainingByName.has(itemName)) obtainingByName.set(itemName, []);
	obtainingByName.get(itemName).push({ method, source, ...(notes ? { notes } : {}) });
}

// -- Block loot: mining --
if (java.blockLoot) {
	for (const [blockName, loot] of Object.entries(java.blockLoot)) {
		if (!loot.drops) continue;
		const block = java.blocksByName[blockName];
		const blockDisplay = block?.displayName || blockName.replace(/_/g, ' ');
		for (const drop of loot.drops) {
			if (!drop.item) continue;
			const notes = [];
			if (drop.silkTouch) notes.push('Silk Touch');
			if (drop.noSilkTouch) notes.push('without Silk Touch');
			const range = drop.stackSizeRange;
			if (range && (range[0] !== 1 || range[1] !== 1)) {
				notes.push(`${range[0]}-${range[1]}`);
			}
			addObtaining(drop.item, 'Mining', blockDisplay, notes.length > 0 ? notes.join(', ') : undefined);
		}
	}
}

// -- Entity loot: mob drops --
if (java.entityLoot) {
	for (const [entityName, loot] of Object.entries(java.entityLoot)) {
		if (!loot.drops) continue;
		const entity = java.entitiesByName?.[entityName];
		const entityDisplay = entity?.displayName || entityName.replace(/_/g, ' ');
		for (const drop of loot.drops) {
			if (!drop.item) continue;
			const notes = [];
			if (drop.playerKill) notes.push('player kill only');
			const range = drop.stackSizeRange;
			if (range && (range[0] !== 1 || range[1] !== 1)) {
				notes.push(`${range[0]}-${range[1]}`);
			}
			addObtaining(drop.item, 'Mob Drop', entityDisplay, notes.length > 0 ? notes.join(', ') : undefined);
		}
	}
}

// -- Fishing loot (known items) --
const fishingLoot = [
	{ item: 'cod', notes: '60% catch rate' },
	{ item: 'salmon', notes: '25% catch rate' },
	{ item: 'tropical_fish', notes: '2% catch rate' },
	{ item: 'pufferfish', notes: '13% catch rate' },
	{ item: 'bow', notes: 'treasure, 0.8% base chance' },
	{ item: 'enchanted_book', notes: 'treasure, 0.8% base chance' },
	{ item: 'fishing_rod', notes: 'treasure, 0.8% base chance' },
	{ item: 'name_tag', notes: 'treasure, 0.8% base chance' },
	{ item: 'nautilus_shell', notes: 'treasure, 0.8% base chance' },
	{ item: 'saddle', notes: 'treasure, 0.8% base chance' },
	{ item: 'lily_pad', notes: 'junk, 17% base chance' },
	{ item: 'bowl', notes: 'junk' },
	{ item: 'leather', notes: 'junk' },
	{ item: 'leather_boots', notes: 'junk' },
	{ item: 'rotten_flesh', notes: 'junk' },
	{ item: 'stick', notes: 'junk' },
	{ item: 'string', notes: 'junk, 0.6% base chance' },
	{ item: 'ink_sac', notes: 'junk' },
	{ item: 'tripwire_hook', notes: 'junk' },
	{ item: 'bamboo', notes: 'junk, jungle biomes' },
	{ item: 'cocoa_beans', notes: 'junk, jungle biomes' },
];
for (const { item, notes } of fishingLoot) {
	addObtaining(item, 'Fishing', 'Fishing Rod', notes);
}

// -- Trading (known villager trades) --
const tradingItems = [
	{ item: 'emerald', source: 'Various Villagers' },
	{ item: 'diamond', source: 'Armorer, Toolsmith, Weaponsmith' },
	{ item: 'lapis_lazuli', source: 'Cleric' },
	{ item: 'redstone', source: 'Cleric' },
	{ item: 'glowstone', source: 'Cleric' },
	{ item: 'ender_pearl', source: 'Cleric' },
	{ item: 'experience_bottle', source: 'Cleric' },
	{ item: 'glass', source: 'Librarian' },
	{ item: 'bookshelf', source: 'Librarian' },
	{ item: 'lantern', source: 'Librarian' },
	{ item: 'name_tag', source: 'Librarian' },
	{ item: 'bell', source: 'Armorer, Toolsmith, Weaponsmith' },
	{ item: 'saddle', source: 'Leatherworker' },
	{ item: 'iron_ingot', source: 'Armorer, Toolsmith, Weaponsmith' },
	{ item: 'enchanted_book', source: 'Librarian' },
	{ item: 'compass', source: 'Librarian, Cartographer' },
	{ item: 'clock', source: 'Librarian' },
	{ item: 'golden_carrot', source: 'Farmer' },
	{ item: 'glistering_melon_slice', source: 'Farmer' },
	{ item: 'apple', source: 'Farmer' },
	{ item: 'cookie', source: 'Farmer' },
	{ item: 'cake', source: 'Farmer' },
	{ item: 'suspicious_stew', source: 'Farmer' },
	{ item: 'cooked_porkchop', source: 'Butcher' },
	{ item: 'cooked_chicken', source: 'Butcher' },
	{ item: 'rabbit_stew', source: 'Butcher' },
	{ item: 'leather_helmet', source: 'Leatherworker' },
	{ item: 'leather_chestplate', source: 'Leatherworker' },
	{ item: 'leather_leggings', source: 'Leatherworker' },
	{ item: 'leather_boots', source: 'Leatherworker' },
	{ item: 'leather_horse_armor', source: 'Leatherworker' },
	{ item: 'iron_helmet', source: 'Armorer' },
	{ item: 'iron_chestplate', source: 'Armorer' },
	{ item: 'iron_leggings', source: 'Armorer' },
	{ item: 'iron_boots', source: 'Armorer' },
	{ item: 'diamond_helmet', source: 'Armorer' },
	{ item: 'diamond_chestplate', source: 'Armorer' },
	{ item: 'diamond_leggings', source: 'Armorer' },
	{ item: 'diamond_boots', source: 'Armorer' },
	{ item: 'chainmail_helmet', source: 'Armorer' },
	{ item: 'chainmail_chestplate', source: 'Armorer' },
	{ item: 'chainmail_leggings', source: 'Armorer' },
	{ item: 'chainmail_boots', source: 'Armorer' },
	{ item: 'shield', source: 'Armorer' },
	{ item: 'iron_sword', source: 'Weaponsmith' },
	{ item: 'diamond_sword', source: 'Weaponsmith' },
	{ item: 'iron_axe', source: 'Weaponsmith, Toolsmith' },
	{ item: 'diamond_axe', source: 'Weaponsmith, Toolsmith' },
	{ item: 'iron_pickaxe', source: 'Toolsmith' },
	{ item: 'diamond_pickaxe', source: 'Toolsmith' },
	{ item: 'iron_shovel', source: 'Toolsmith' },
	{ item: 'diamond_shovel', source: 'Toolsmith' },
	{ item: 'diamond_hoe', source: 'Toolsmith' },
	{ item: 'iron_hoe', source: 'Toolsmith' },
	{ item: 'arrow', source: 'Fletcher' },
	{ item: 'bow', source: 'Fletcher' },
	{ item: 'crossbow', source: 'Fletcher' },
	{ item: 'explorer_map', source: 'Cartographer' },
	{ item: 'map', source: 'Cartographer' },
	{ item: 'quartz_block', source: 'Mason' },
	{ item: 'quartz_pillar', source: 'Mason' },
	{ item: 'bread', source: 'Farmer' },
	{ item: 'pumpkin_pie', source: 'Farmer' },
	{ item: 'melon_slice', source: 'Farmer' },
];
for (const { item, source } of tradingItems) {
	addObtaining(item, 'Trading', source);
}

// -- Piglins bartering --
const piglinBarter = [
	'ender_pearl', 'string', 'quartz', 'obsidian', 'crying_obsidian',
	'fire_charge', 'leather', 'soul_sand', 'nether_brick',
	'spectral_arrow', 'gravel', 'blackstone', 'iron_nugget',
	'splash_potion', 'potion', 'iron_boots',
];
for (const item of piglinBarter) {
	addObtaining(item, 'Bartering', 'Piglins', 'trade Gold Ingots');
}

// -- Smelting/cooking (known conversions) --
const smeltingRecipes = [
	{ item: 'iron_ingot', source: 'Iron Ore, Raw Iron' },
	{ item: 'gold_ingot', source: 'Gold Ore, Raw Gold, Nether Gold Ore' },
	{ item: 'copper_ingot', source: 'Copper Ore, Raw Copper' },
	{ item: 'netherite_scrap', source: 'Ancient Debris' },
	{ item: 'diamond', source: 'Diamond Ore' },
	{ item: 'emerald', source: 'Emerald Ore' },
	{ item: 'lapis_lazuli', source: 'Lapis Lazuli Ore' },
	{ item: 'redstone', source: 'Redstone Ore' },
	{ item: 'quartz', source: 'Nether Quartz Ore' },
	{ item: 'coal', source: 'Coal Ore' },
	{ item: 'glass', source: 'Sand' },
	{ item: 'stone', source: 'Cobblestone' },
	{ item: 'smooth_stone', source: 'Stone' },
	{ item: 'brick', source: 'Clay Ball' },
	{ item: 'nether_brick', source: 'Netherrack' },
	{ item: 'terracotta', source: 'Clay' },
	{ item: 'charcoal', source: 'any Log' },
	{ item: 'green_dye', source: 'Cactus' },
	{ item: 'lime_dye', source: 'Sea Pickle' },
	{ item: 'dried_kelp', source: 'Kelp' },
	{ item: 'sponge', source: 'Wet Sponge' },
	{ item: 'cooked_beef', source: 'Raw Beef' },
	{ item: 'cooked_porkchop', source: 'Raw Porkchop' },
	{ item: 'cooked_chicken', source: 'Raw Chicken' },
	{ item: 'cooked_mutton', source: 'Raw Mutton' },
	{ item: 'cooked_rabbit', source: 'Raw Rabbit' },
	{ item: 'cooked_cod', source: 'Raw Cod' },
	{ item: 'cooked_salmon', source: 'Raw Salmon' },
	{ item: 'baked_potato', source: 'Potato' },
	{ item: 'popped_chorus_fruit', source: 'Chorus Fruit' },
];
for (const { item, source } of smeltingRecipes) {
	addObtaining(item, 'Smelting', source);
}

// -- Name-based heuristics for common patterns --
for (const [name] of itemMap) {
	if (name.endsWith('_spawn_egg')) {
		addObtaining(name, 'Creative Only', 'Creative Mode inventory');
	}
	if (name.startsWith('music_disc_')) {
		addObtaining(name, 'Mob Drop', 'Creeper killed by Skeleton');
		addObtaining(name, 'Chest Loot', 'Dungeons, Ancient Cities');
	}
	if (name.endsWith('_pottery_sherd') || name.endsWith('_sherd')) {
		addObtaining(name, 'Archaeology', 'Suspicious Sand/Gravel');
	}
	if (name.endsWith('_smithing_template') || name.endsWith('_armor_trim_smithing_template')) {
		addObtaining(name, 'Chest Loot', 'various structures');
	}
	if (name.endsWith('_banner_pattern')) {
		addObtaining(name, 'Chest Loot', 'various structures');
	}
}

// -- Chest loot for notable items --
const chestLootItems = [
	{ item: 'golden_apple', source: 'Dungeons, Mineshafts, Strongholds, Woodland Mansions' },
	{ item: 'enchanted_golden_apple', source: 'Dungeons, Desert Temples, Ruined Portals, Ancient Cities' },
	{ item: 'name_tag', source: 'Dungeons, Mineshafts, Woodland Mansions' },
	{ item: 'saddle', source: 'Dungeons, Nether Fortress, End Cities' },
	{ item: 'diamond', source: 'Mineshafts, Strongholds, End Cities, Buried Treasure' },
	{ item: 'iron_ingot', source: 'Dungeons, Mineshafts, Strongholds, Villages' },
	{ item: 'gold_ingot', source: 'Dungeons, Nether Fortress, Bastions' },
	{ item: 'emerald', source: 'Jungle Temples, Shipwrecks, Buried Treasure, End Cities' },
	{ item: 'diamond_horse_armor', source: 'Dungeons, Nether Fortress, End Cities' },
	{ item: 'golden_horse_armor', source: 'Dungeons, Nether Fortress' },
	{ item: 'iron_horse_armor', source: 'Dungeons, Nether Fortress, Strongholds' },
	{ item: 'ender_pearl', source: 'Strongholds, End Cities' },
	{ item: 'blaze_rod', source: 'Nether Fortress (Blaze mob)' },
	{ item: 'ghast_tear', source: 'Ghast mob' },
	{ item: 'phantom_membrane', source: 'Phantom mob' },
	{ item: 'shulker_shell', source: 'End Cities (Shulker mob)' },
	{ item: 'elytra', source: 'End Ships' },
	{ item: 'dragon_egg', source: 'The End, after defeating the Ender Dragon' },
	{ item: 'dragon_breath', source: 'Collecting Ender Dragon breath with Glass Bottle' },
	{ item: 'nether_star', source: 'Wither boss drop' },
	{ item: 'heart_of_the_sea', source: 'Buried Treasure chests' },
	{ item: 'totem_of_undying', source: 'Evoker mob (Woodland Mansions, Raids)' },
	{ item: 'trident', source: 'Drowned mob (6.25% drop chance)' },
	{ item: 'wither_skeleton_skull', source: 'Wither Skeleton (2.5% drop chance)' },
	{ item: 'skeleton_skull', source: 'Charged Creeper explosion near Skeleton' },
	{ item: 'zombie_head', source: 'Charged Creeper explosion near Zombie' },
	{ item: 'creeper_head', source: 'Charged Creeper explosion near Creeper' },
	{ item: 'piglin_head', source: 'Charged Creeper explosion near Piglin' },
	{ item: 'trial_key', source: 'Trial Chambers' },
	{ item: 'ominous_trial_key', source: 'Ominous Trial Chambers' },
	{ item: 'heavy_core', source: 'Ominous Vaults in Trial Chambers' },
	{ item: 'wind_charge', source: 'Breeze mob (Trial Chambers)' },
	{ item: 'breeze_rod', source: 'Breeze mob (Trial Chambers)' },
];
for (const { item, source } of chestLootItems) {
	addObtaining(item, 'Chest Loot', source);
}

// -- Farming --
const farmingItems = [
	{ item: 'wheat', source: 'Wheat Seeds on Farmland' },
	{ item: 'wheat_seeds', source: 'Breaking Grass' },
	{ item: 'carrot', source: 'Carrots on Farmland' },
	{ item: 'potato', source: 'Potatoes on Farmland' },
	{ item: 'beetroot', source: 'Beetroot Seeds on Farmland' },
	{ item: 'beetroot_seeds', source: 'Breaking Beetroot crop' },
	{ item: 'melon_slice', source: 'Melon blocks from Melon Seeds' },
	{ item: 'pumpkin', source: 'Pumpkin Seeds on Farmland' },
	{ item: 'sugar_cane', source: 'Grows near water on sand/dirt' },
	{ item: 'cactus', source: 'Grows on sand in desert biomes' },
	{ item: 'bamboo', source: 'Grows in jungle biomes' },
	{ item: 'cocoa_beans', source: 'Cocoa Pods on Jungle Logs' },
	{ item: 'nether_wart', source: 'Grows on Soul Sand' },
	{ item: 'chorus_fruit', source: 'Chorus Plants in the End' },
	{ item: 'sweet_berries', source: 'Sweet Berry Bush in Taiga' },
	{ item: 'glow_berries', source: 'Cave Vines in Lush Caves' },
	{ item: 'kelp', source: 'Underwater, ocean biomes' },
	{ item: 'egg', source: 'Chickens lay every 5-10 minutes' },
	{ item: 'milk_bucket', source: 'Right-click Cow/Goat with Bucket' },
	{ item: 'honeycomb', source: 'Shears on Bee Nest/Hive' },
	{ item: 'honey_bottle', source: 'Glass Bottle on Bee Nest/Hive' },
];
for (const { item, source } of farmingItems) {
	addObtaining(item, 'Farming', source);
}

// -- Natural generation (common overworld/nether/end blocks) --
const naturalBlocks = [
	{ item: 'dirt', source: 'Found everywhere underground and on surface' },
	{ item: 'grass_block', source: 'Surface block in most overworld biomes' },
	{ item: 'sand', source: 'Beaches, deserts, rivers' },
	{ item: 'gravel', source: 'Underground, underwater, Nether' },
	{ item: 'clay', source: 'Underwater, rivers, lush caves' },
	{ item: 'clay_ball', source: 'Breaking Clay blocks' },
	{ item: 'obsidian', source: 'Water flowing onto lava source' },
	{ item: 'netherrack', source: 'The Nether' },
	{ item: 'soul_sand', source: 'The Nether, Soul Sand Valley' },
	{ item: 'soul_soil', source: 'The Nether, Soul Sand Valley' },
	{ item: 'basalt', source: 'The Nether, Basalt Deltas' },
	{ item: 'end_stone', source: 'The End' },
	{ item: 'ice', source: 'Frozen biomes' },
	{ item: 'packed_ice', source: 'Ice Spikes biome, Icebergs' },
	{ item: 'blue_ice', source: 'Icebergs' },
	{ item: 'snow_block', source: 'Snowy biomes' },
	{ item: 'mycelium', source: 'Mushroom Island biome' },
	{ item: 'podzol', source: 'Old Growth Taiga biome' },
	{ item: 'deepslate', source: 'Below Y=0' },
	{ item: 'cobbled_deepslate', source: 'Mining Deepslate without Silk Touch' },
	{ item: 'tuff', source: 'Underground, below Y=0' },
	{ item: 'calcite', source: 'Amethyst Geodes' },
	{ item: 'amethyst_shard', source: 'Breaking Amethyst Clusters' },
	{ item: 'amethyst_block', source: 'Amethyst Geodes' },
	{ item: 'budding_amethyst', source: 'Amethyst Geodes (cannot be moved)' },
	{ item: 'pointed_dripstone', source: 'Dripstone Caves' },
	{ item: 'dripstone_block', source: 'Dripstone Caves' },
	{ item: 'moss_block', source: 'Lush Caves' },
	{ item: 'mud', source: 'Mangrove Swamp' },
	{ item: 'sculk', source: 'Deep Dark biome' },
	{ item: 'sculk_catalyst', source: 'Deep Dark biome' },
	{ item: 'sculk_shrieker', source: 'Deep Dark biome' },
	{ item: 'sculk_sensor', source: 'Deep Dark biome' },
	{ item: 'sponge', source: 'Ocean Monument (Elder Guardian rooms)' },
	{ item: 'prismarine_shard', source: 'Guardians, Elder Guardians' },
	{ item: 'prismarine_crystals', source: 'Guardians, Sea Lanterns' },
	{ item: 'cobblestone', source: 'Mining Stone' },
	{ item: 'flint', source: 'Breaking Gravel (10% chance)' },
	{ item: 'apple', source: 'Breaking Oak/Dark Oak Leaves (0.5% chance)' },
	{ item: 'stick', source: 'Breaking Leaves, Dead Bushes' },
	{ item: 'feather', source: 'Chickens, Parrots' },
	{ item: 'gunpowder', source: 'Creepers, Ghasts, Witches' },
	{ item: 'bone', source: 'Skeletons, Wither Skeletons' },
	{ item: 'slime_ball', source: 'Slimes (Swamp biomes, Slime chunks)' },
	{ item: 'ender_pearl', source: 'Endermen' },
	{ item: 'blaze_rod', source: 'Blazes (Nether Fortress)' },
	{ item: 'magma_cream', source: 'Magma Cubes (Nether)' },
	{ item: 'ghast_tear', source: 'Ghasts (Nether)' },
	{ item: 'spider_eye', source: 'Spiders, Witches' },
	{ item: 'rotten_flesh', source: 'Zombies, Zombie Villagers, Drowned, Husks' },
];
for (const { item, source } of naturalBlocks) {
	addObtaining(item, 'Natural', source);
}

// Attach obtaining data to items
let obtainingCount = 0;
for (const item of items) {
	const methods = obtainingByName.get(item.name);
	if (methods && methods.length > 0) {
		// Deduplicate by method+source
		const seen = new Set();
		item.obtaining = [];
		for (const m of methods) {
			const key = `${m.method}|${m.source}`;
			if (!seen.has(key)) {
				seen.add(key);
				item.obtaining.push(m);
			}
		}
		obtainingCount++;
	}
}

console.log(`Items with obtaining data: ${obtainingCount}`);

// ---------------------------------------------------------------------------
// Step 3: Write output
// ---------------------------------------------------------------------------
mkdirSync(OUT_DIR, { recursive: true });

writeFileSync(join(OUT_DIR, 'items.json'), JSON.stringify(items, null, 2));
writeFileSync(join(OUT_DIR, 'recipes.json'), JSON.stringify(dedupedRecipes, null, 2));

console.log(`Wrote items.json  (${items.length} items)`);
console.log(`Wrote recipes.json (${dedupedRecipes.length} recipes)`);

// Print category breakdown
const categoryCounts = {};
for (const item of items) {
	categoryCounts[item.category] = (categoryCounts[item.category] || 0) + 1;
}
console.log('\nCategory breakdown:');
for (const [cat, count] of Object.entries(categoryCounts).sort((a, b) => b[1] - a[1])) {
	console.log(`  ${cat}: ${count}`);
}

// Print edition breakdown
const editionCounts = { java_only: 0, bedrock_only: 0, both: 0 };
for (const item of items) {
	if (item.editions.length === 2) editionCounts.both++;
	else if (item.editions[0] === 'java') editionCounts.java_only++;
	else editionCounts.bedrock_only++;
}
console.log('\nEdition breakdown:');
console.log(`  Java only:    ${editionCounts.java_only}`);
console.log(`  Bedrock only: ${editionCounts.bedrock_only}`);
console.log(`  Both:         ${editionCounts.both}`);

// Print recipe type breakdown
const recipeTypeCounts = { shaped: 0, shapeless: 0 };
for (const r of dedupedRecipes) {
	recipeTypeCounts[r.type]++;
}
console.log('\nRecipe type breakdown:');
console.log(`  Shaped:    ${recipeTypeCounts.shaped}`);
console.log(`  Shapeless: ${recipeTypeCounts.shapeless}`);
