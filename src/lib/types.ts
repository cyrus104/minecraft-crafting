export interface Item {
	id: number;
	name: string;
	displayName: string;
	stackSize: number;
	category: string;
	editions: ('java' | 'bedrock')[];
	texturePath: string;
	isBlock: boolean;
	// Block-specific
	hardness?: number;
	resistance?: number;
	diggable?: boolean;
	tool?: string;
	drops?: number[];
	// Food-specific
	foodPoints?: number;
	saturation?: number;
	// Combat / tools
	attackDamage?: number;
	durability?: number;
	enchantCategories?: string[];
	obtaining?: ObtainingMethod[];
}

export interface ObtainingMethod {
	method: string;
	source: string;
	notes?: string;
}

export interface Recipe {
	resultId: number;
	resultCount: number;
	type: 'shaped' | 'shapeless';
	grid?: (number | null)[][];
	ingredients?: number[];
	editions: ('java' | 'bedrock')[];
}

export interface GameData {
	items: Item[];
	recipes: Recipe[];
	itemsById: Record<number, Item>;
}
