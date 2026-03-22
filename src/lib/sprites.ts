/**
 * Sprite sheet helper — maps texture paths to CSS background-position values.
 *
 * Instead of <img src="/textures/block/stone.png">, components use a single
 * spritesheet image with background-position to show each 16x16 texture.
 * This eliminates ~60 HTTP requests per scroll batch.
 */

type SpriteEntry = { x: number; y: number; i: number };
type SpriteMap = Record<string, SpriteEntry>;

let spriteMap: SpriteMap | null = null;
let loadPromise: Promise<SpriteMap> | null = null;

export async function loadSpriteMap(): Promise<SpriteMap> {
	if (spriteMap) return spriteMap;
	if (loadPromise) return loadPromise;
	loadPromise = fetch('/data/sprite-map.json')
		.then((res) => res.json())
		.then((data: SpriteMap) => {
			spriteMap = data;
			return data;
		});
	return loadPromise;
}

export function getSpriteMap(): SpriteMap | null {
	return spriteMap;
}

/**
 * Returns CSS style string for displaying a texture from the sprite sheet.
 * Returns null if the texture isn't in the sprite map.
 */
export function getSpriteStyle(texturePath: string, displaySize: number): string | null {
	if (!spriteMap) return null;
	const entry = spriteMap[texturePath];
	if (!entry) return null;

	// The sprite sheet has 32x32 tiles in a 48-column grid
	// We need to scale positions proportionally to the display size
	const SPRITE_SIZE = 32;
	const COLS = 48;
	const sheetRows = Math.ceil(Object.keys(spriteMap).length / COLS);
	const scale = displaySize / SPRITE_SIZE;
	const sheetWidth = COLS * SPRITE_SIZE * scale;
	const sheetHeight = sheetRows * SPRITE_SIZE * scale;

	const bgX = entry.x * scale;
	const bgY = entry.y * scale;

	return `background-image: url(/textures/spritesheet.png); background-position: -${bgX}px -${bgY}px; background-size: ${sheetWidth}px ${sheetHeight}px; width: ${displaySize}px; height: ${displaySize}px; image-rendering: pixelated;`;
}
