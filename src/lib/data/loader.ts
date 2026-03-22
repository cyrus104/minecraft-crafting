import type { Item, Recipe } from '$lib/types';
import { loadSpriteMap } from '$lib/sprites';

let itemsCache: Item[] | null = null;
let recipesCache: Recipe[] | null = null;
let itemsByIdCache: Record<number, Item> = {};
let recipesByResultCache: Record<number, Recipe[]> = {};
let usedInCache: Record<number, Recipe[]> = {};

export async function loadItems(): Promise<Item[]> {
	if (itemsCache) return itemsCache;
	const res = await fetch('/data/items.json');
	itemsCache = await res.json();
	itemsByIdCache = {};
	for (const item of itemsCache!) {
		itemsByIdCache[item.id] = item;
	}
	return itemsCache!;
}

export async function loadRecipes(): Promise<Recipe[]> {
	if (recipesCache) return recipesCache;
	const res = await fetch('/data/recipes.json');
	recipesCache = await res.json();

	// Build recipesByResult index
	recipesByResultCache = {};
	for (const recipe of recipesCache!) {
		if (!recipesByResultCache[recipe.resultId]) {
			recipesByResultCache[recipe.resultId] = [];
		}
		recipesByResultCache[recipe.resultId].push(recipe);
	}

	// Build usedIn reverse index
	usedInCache = {};
	for (const recipe of recipesCache!) {
		const ingredientIds = new Set<number>();
		if (recipe.grid) {
			for (const row of recipe.grid) {
				for (const cell of row) {
					if (cell != null) ingredientIds.add(cell);
				}
			}
		}
		if (recipe.ingredients) {
			for (const id of recipe.ingredients) {
				ingredientIds.add(id);
			}
		}
		for (const id of ingredientIds) {
			if (!usedInCache[id]) usedInCache[id] = [];
			usedInCache[id].push(recipe);
		}
	}
	return recipesCache!;
}

export async function loadAll(): Promise<{ items: Item[]; recipes: Recipe[] }> {
	const [items, recipes] = await Promise.all([loadItems(), loadRecipes(), loadSpriteMap()]);
	return { items, recipes };
}

export function getItemById(id: number): Item | undefined {
	return itemsByIdCache[id];
}

export function getRecipesFor(itemId: number): Recipe[] {
	return recipesByResultCache[itemId] || [];
}

export function getUsedIn(itemId: number): Recipe[] {
	return usedInCache[itemId] || [];
}

export function getItemByName(name: string): Item | undefined {
	return itemsCache?.find((i) => i.name === name);
}

export function getAllItems(): Item[] {
	return itemsCache || [];
}

export function getAllRecipes(): Recipe[] {
	return recipesCache || [];
}
