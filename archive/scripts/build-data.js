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

console.log(`Total recipes: ${recipes.length}`);

// ---------------------------------------------------------------------------
// Step 3: Write output
// ---------------------------------------------------------------------------
mkdirSync(OUT_DIR, { recursive: true });

writeFileSync(join(OUT_DIR, 'items.json'), JSON.stringify(items, null, 2));
writeFileSync(join(OUT_DIR, 'recipes.json'), JSON.stringify(recipes, null, 2));

console.log(`Wrote items.json  (${items.length} items)`);
console.log(`Wrote recipes.json (${recipes.length} recipes)`);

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
for (const r of recipes) {
	recipeTypeCounts[r.type]++;
}
console.log('\nRecipe type breakdown:');
console.log(`  Shaped:    ${recipeTypeCounts.shaped}`);
console.log(`  Shapeless: ${recipeTypeCounts.shapeless}`);
