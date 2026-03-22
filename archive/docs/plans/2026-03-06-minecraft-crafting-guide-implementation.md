# Minecraft Crafting Guide — Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Build a kid-friendly Minecraft crafting reference site with SvelteKit, covering both Java and Bedrock editions, themed like Minecraft's inventory UI.

**Architecture:** Static-first SvelteKit app. Build scripts pre-process PrismarineJS/minecraft-data into JSON and download textures from mcasset.cloud. Fuse.js powers client-side search. CSS Grid with IntersectionObserver handles the infinite-scroll item grid. Deployed to Cloudflare Pages.

**Tech Stack:** SvelteKit 2 (Svelte 5), @sveltejs/adapter-cloudflare, minecraft-data, Fuse.js, @south-paw/typeface-minecraft

---

## Task 1: Scaffold SvelteKit Project

**Files:**
- Create: `package.json`, `svelte.config.js`, `vite.config.ts`, `src/app.html`, `src/app.d.ts`, `tsconfig.json`
- Create: `src/routes/+layout.svelte`, `src/routes/+page.svelte`
- Create: `wrangler.jsonc`

**Step 1: Initialize SvelteKit project**

Run:
```bash
cd /Users/user/ai/minecraft-crafting
npx sv create . --template minimal --types ts
```

Select: Svelte 5, TypeScript, minimal template. If `sv create` fails on non-empty dir, use a temp dir and move files.

**Step 2: Install dependencies**

Run:
```bash
npm install
npm install -D @sveltejs/adapter-cloudflare
npm install minecraft-data fuse.js @south-paw/typeface-minecraft
```

**Step 3: Configure Cloudflare adapter**

Update `svelte.config.js`:
```js
import adapter from '@sveltejs/adapter-cloudflare';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

const config = {
  preprocess: vitePreprocess(),
  kit: {
    adapter: adapter({
      routes: {
        include: ['/*'],
        exclude: ['<all>']
      }
    })
  }
};

export default config;
```

**Step 4: Add wrangler config**

Create `wrangler.jsonc`:
```jsonc
{
  "name": "minecraft-crafting",
  "compatibility_flags": ["nodejs_als"],
  "compatibility_date": "2026-03-06"
}
```

**Step 5: Verify it runs**

Run: `npm run dev`
Expected: Dev server starts on localhost, shows default SvelteKit page.

**Step 6: Commit**

```bash
git add -A
git commit -m "feat: scaffold SvelteKit project with Cloudflare adapter"
```

---

## Task 2: Build Data Pipeline — Extract Items & Recipes

**Files:**
- Create: `scripts/build-data.js`
- Create: `src/lib/types.ts`
- Create: `static/data/` (directory)

**Step 1: Define TypeScript types**

Create `src/lib/types.ts`:
```ts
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
  // Combat
  attackDamage?: number;
  durability?: number;
  enchantCategories?: string[];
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
```

**Step 2: Write build-data script**

Create `scripts/build-data.js` — a Node.js script that:
1. Loads `minecraft-data` for latest Java version (e.g., '1.21.4') and latest Bedrock version
2. Merges items from both editions, tagging each with its edition(s)
3. Categorizes items (tools, weapons, armor, food, building, redstone, brewing, misc)
4. Extracts all crafting recipes, normalizing shaped/shapeless formats
5. Builds a `usedIn` reverse-index (for each item, what recipes use it as ingredient)
6. Writes `static/data/items.json` and `static/data/recipes.json`

Key logic for categorization:
```js
function categorize(item, mcData) {
  const name = item.name;
  if (name.includes('sword') || name.includes('bow') || name.includes('crossbow') || name.includes('trident') || name.includes('mace')) return 'combat';
  if (name.includes('pickaxe') || name.includes('axe') || name.includes('shovel') || name.includes('hoe') || name.includes('shears') || name.includes('flint_and_steel') || name.includes('fishing_rod')) return 'tools';
  if (name.includes('helmet') || name.includes('chestplate') || name.includes('leggings') || name.includes('boots') || name.includes('shield')) return 'armor';
  if (mcData.foodsByName[name]) return 'food';
  if (name.includes('redstone') || name.includes('piston') || name.includes('repeater') || name.includes('comparator') || name.includes('observer') || name.includes('hopper') || name.includes('dropper') || name.includes('dispenser') || name.includes('lever') || name.includes('button') || name.includes('lamp') || name.includes('daylight') || name.includes('tripwire') || name.includes('target') || name.includes('rail')) return 'redstone';
  if (name.includes('potion') || name.includes('brewing') || name.includes('blaze') || name.includes('nether_wart') || name.includes('glass_bottle') || name.includes('cauldron') || name.includes('fermented') || name.includes('magma_cream') || name.includes('ghast_tear') || name.includes('spider_eye')) return 'brewing';
  const block = mcData.blocksByName[name];
  if (block) return 'building';
  return 'misc';
}
```

Key logic for recipe normalization:
```js
function normalizeRecipes(mcData, edition) {
  const recipes = [];
  for (const [resultId, recipeList] of Object.entries(mcData.recipes)) {
    for (const recipe of recipeList) {
      if (recipe.inShape) {
        // Shaped recipe — normalize to 3x3 grid
        const grid = [
          [null, null, null],
          [null, null, null],
          [null, null, null]
        ];
        recipe.inShape.forEach((row, r) => {
          row.forEach((cell, c) => {
            grid[r][c] = typeof cell === 'object' ? cell.id : cell;
          });
        });
        recipes.push({
          resultId: Number(resultId),
          resultCount: recipe.result?.count || 1,
          type: 'shaped',
          grid,
          editions: [edition]
        });
      } else if (recipe.ingredients) {
        // Shapeless recipe
        recipes.push({
          resultId: Number(resultId),
          resultCount: recipe.result?.count || 1,
          type: 'shapeless',
          ingredients: recipe.ingredients.map(i => typeof i === 'object' ? i.id : i),
          editions: [edition]
        });
      }
    }
  }
  return recipes;
}
```

**Step 3: Run the build script**

Run:
```bash
node scripts/build-data.js
```

Expected: Creates `static/data/items.json` (~200KB) and `static/data/recipes.json` (~100KB). Log output showing item and recipe counts.

**Step 4: Verify data integrity**

Run:
```bash
node -e "const items = require('./static/data/items.json'); console.log('Items:', items.length); const recipes = require('./static/data/recipes.json'); console.log('Recipes:', recipes.length);"
```

Expected: Items ~800-1300, Recipes ~400-700.

**Step 5: Commit**

```bash
git add scripts/build-data.js src/lib/types.ts static/data/
git commit -m "feat: build data pipeline for items and recipes from minecraft-data"
```

---

## Task 3: Download Minecraft Textures

**Files:**
- Create: `scripts/download-textures.js`
- Create: `static/textures/item/` and `static/textures/block/` (directories)

**Step 1: Write texture download script**

Create `scripts/download-textures.js` — a Node.js script that:
1. Reads `static/data/items.json` to get all item names
2. For each item, fetches the 16x16 PNG from mcasset.cloud:
   - Items: `https://mcasset.cloud/1.21.4/assets/minecraft/textures/item/{name}.png`
   - Blocks: `https://mcasset.cloud/1.21.4/assets/minecraft/textures/block/{name}.png`
3. Saves to `static/textures/item/{name}.png` or `static/textures/block/{name}.png`
4. Handles 404s gracefully (some items don't have textures, log them)
5. Rate-limits to avoid hammering the server (batch of 10 concurrent, 100ms delay between batches)
6. Also downloads `dirt.png` for the background texture

**Step 2: Run the download script**

Run:
```bash
node scripts/download-textures.js
```

Expected: Downloads ~800+ PNG files. Logs missing textures. Takes 1-3 minutes.

**Step 3: Verify textures exist**

Run:
```bash
ls static/textures/item/ | wc -l
ls static/textures/block/ | wc -l
```

Expected: Several hundred files in each directory.

**Step 4: Commit**

```bash
git add scripts/download-textures.js static/textures/
git commit -m "feat: download Minecraft item and block textures from mcasset.cloud"
```

---

## Task 4: Global Styles & Minecraft Theme

**Files:**
- Create: `src/app.css`
- Create: `src/routes/+layout.svelte`
- Create: `src/lib/components/McPanel.svelte`

**Step 1: Create global Minecraft CSS**

Create `src/app.css` with:
- Import `@south-paw/typeface-minecraft`
- CSS custom properties for all Minecraft colors
- `.mc-background` with tiled dirt texture
- `.mc-panel` with beveled stone border
- `.inventory-slot` with sunken border style
- `.mc-tooltip` with purple border
- `.mc-font` with pixel rendering disabled
- Responsive base styles (minimum 16px font, box-sizing)
- Pixelated image rendering globally

Key CSS variables:
```css
:root {
  --mc-panel-bg: #c6c6c6;
  --mc-slot-bg: #8b8b8b;
  --mc-border-dark: #373737;
  --mc-border-light: #fff;
  --mc-outline: #000;
  --mc-text: #404040;
  --mc-tooltip-bg: rgba(16, 0, 16, 0.94);
  --mc-tooltip-border: #5000aa;
  --mc-gold: #ffaa00;
  --mc-aqua: #55ffff;
  --mc-green: #55ff55;
  --mc-red: #ff5555;
}
```

**Step 2: Create layout**

Create `src/routes/+layout.svelte`:
- Import `app.css`
- Apply `.mc-background` to body wrapper
- Include header with site title "CraftGuide" in Minecraft font
- Include home link / back navigation
- Slot for page content

**Step 3: Create McPanel component**

Create `src/lib/components/McPanel.svelte`:
- Reusable Minecraft-styled panel container
- Props: `title` (optional header text)
- Renders beveled stone panel with optional title bar

**Step 4: Verify visually**

Run: `npm run dev`
Expected: Page shows dirt texture background with Minecraft-styled panel. Font is pixel-y.

**Step 5: Commit**

```bash
git add src/app.css src/routes/+layout.svelte src/lib/components/McPanel.svelte
git commit -m "feat: add Minecraft inventory theme with global styles and layout"
```

---

## Task 5: Edition Toggle Store

**Files:**
- Create: `src/lib/stores/edition.svelte.ts`

**Step 1: Create edition store**

Create `src/lib/stores/edition.svelte.ts`:
- Svelte 5 rune-based store using `$state`
- Tracks current edition: `'java' | 'bedrock' | 'both'`
- Persists to `localStorage` on change
- Reads from `localStorage` on init (with `'both'` as default)
- Export functions: `getEdition()`, `setEdition()`, `filterByEdition(items)`

```ts
import { browser } from '$app/environment';

let edition = $state<'java' | 'bedrock' | 'both'>(
  browser ? (localStorage.getItem('mc-edition') as any) || 'both' : 'both'
);

export function getEdition() { return edition; }

export function setEdition(e: 'java' | 'bedrock' | 'both') {
  edition = e;
  if (browser) localStorage.setItem('mc-edition', e);
}

export function filterByEdition<T extends { editions: string[] }>(items: T[]): T[] {
  if (edition === 'both') return items;
  return items.filter(item => item.editions.includes(edition));
}
```

**Step 2: Add edition toggle to layout**

Update `src/routes/+layout.svelte`:
- Add three toggle buttons (Java / Bedrock / Both) in the header
- Style as Minecraft-themed buttons (beveled, pixel font)
- Active button gets highlighted state

**Step 3: Verify**

Run: `npm run dev`
Expected: Toggle buttons appear in header. Clicking persists to localStorage. Page reload preserves selection.

**Step 4: Commit**

```bash
git add src/lib/stores/edition.svelte.ts src/routes/+layout.svelte
git commit -m "feat: add edition toggle (Java/Bedrock/Both) with localStorage persistence"
```

---

## Task 6: Data Loading & Item Store

**Files:**
- Create: `src/lib/data/loader.ts`
- Modify: `src/routes/+layout.ts` or `src/routes/+layout.svelte`

**Step 1: Create data loader**

Create `src/lib/data/loader.ts`:
- Async functions to fetch `/data/items.json` and `/data/recipes.json`
- Parse and return typed data
- Build lookup maps: `itemsById`, `recipesByResultId`, `usedInByItemId` (reverse index: for each item ID, which recipes use it as ingredient)
- Cache after first load

```ts
import type { Item, Recipe } from '$lib/types';

let itemsCache: Item[] | null = null;
let recipesCache: Recipe[] | null = null;
let itemsByIdCache: Record<number, Item> = {};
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

export function getItemById(id: number): Item | undefined {
  return itemsByIdCache[id];
}

export function getRecipesFor(itemId: number): Recipe[] {
  if (!recipesCache) return [];
  return recipesCache.filter(r => r.resultId === itemId);
}

export function getUsedIn(itemId: number): Recipe[] {
  return usedInCache[itemId] || [];
}
```

**Step 2: Load data in layout**

Update `src/routes/+layout.ts` (or use `+layout.svelte` with `onMount`):
- Load both items and recipes on app startup
- Make data available to all child routes

**Step 3: Verify**

Run: `npm run dev`, open browser console
Expected: Data loads without errors. Items array has hundreds of entries.

**Step 4: Commit**

```bash
git add src/lib/data/loader.ts src/routes/+layout.ts
git commit -m "feat: add data loader with items, recipes, and reverse-index lookups"
```

---

## Task 7: InventorySlot Component

**Files:**
- Create: `src/lib/components/InventorySlot.svelte`

**Step 1: Create the component**

Create `src/lib/components/InventorySlot.svelte`:
- Props: `item: Item | null`, `size: number` (default 48), `showName: boolean` (default false), `count: number` (optional, for recipe result counts)
- Renders a Minecraft inventory slot with beveled borders
- Shows item texture inside, scaled with `image-rendering: pixelated`
- If `showName`, shows displayName below the slot
- If `count > 1`, shows count in bottom-right corner (Minecraft style)
- Wrapped in `<a href="/item/{item.id}">` for navigation
- Shows Minecraft tooltip on hover with item displayName
- If item is null, renders empty gray slot
- Fallback: if image fails to load, show slot with "?" text

**Step 2: Verify with a test page**

Temporarily render a few InventorySlot components on the home page with hardcoded items.

Run: `npm run dev`
Expected: Slots render with correct Minecraft styling, images show, hover tooltip works, clicking navigates.

**Step 3: Commit**

```bash
git add src/lib/components/InventorySlot.svelte
git commit -m "feat: add InventorySlot component with Minecraft-styled slot, tooltip, and navigation"
```

---

## Task 8: Home Page — Search + Infinite Scroll Grid

**Files:**
- Create: `src/routes/+page.svelte`
- Create: `src/lib/components/SearchBar.svelte`
- Create: `src/lib/components/ItemGrid.svelte`

**Step 1: Create SearchBar component**

Create `src/lib/components/SearchBar.svelte`:
- Minecraft-styled text input (beveled inset border, pixel font)
- Binds to search query string
- Dispatches/exposes the query value to parent
- Large, centered, with magnifying glass icon or "Search items..." placeholder
- Auto-focuses on page load (desktop only)
- Debounced input (~150ms) using `$effect` with timeout

**Step 2: Create ItemGrid component**

Create `src/lib/components/ItemGrid.svelte`:
- Props: `items: Item[]`
- CSS Grid: `grid-template-columns: repeat(auto-fill, minmax(64px, 1fr))`
- Renders InventorySlot for each item with `showName={true}`
- Infinite scroll via IntersectionObserver:
  - Start with 50 items visible
  - Sentinel `<div>` at bottom
  - When sentinel enters viewport, add 50 more
  - Reset visible count when items array changes (new search)

```svelte
<script lang="ts">
  import type { Item } from '$lib/types';
  import InventorySlot from './InventorySlot.svelte';

  let { items }: { items: Item[] } = $props();

  let visibleCount = $state(50);
  let sentinel: HTMLDivElement;

  // Reset when items change
  $effect(() => {
    items; // track dependency
    visibleCount = 50;
  });

  $effect(() => {
    if (!sentinel) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting) {
        visibleCount = Math.min(visibleCount + 50, items.length);
      }
    }, { rootMargin: '200px' });
    observer.observe(sentinel);
    return () => observer.disconnect();
  });

  let visibleItems = $derived(items.slice(0, visibleCount));
</script>

<div class="item-grid">
  {#each visibleItems as item (item.id)}
    <InventorySlot {item} showName={true} />
  {/each}
</div>
{#if visibleCount < items.length}
  <div bind:this={sentinel} class="sentinel"></div>
{/if}
```

**Step 3: Wire up home page**

Create `src/routes/+page.svelte`:
- Load items and recipes (from loader)
- Initialize Fuse.js with items array
- SearchBar at top
- ItemGrid below, filtered by search query and edition
- Category filter tabs (optional, nice-to-have): row of buttons for each category
- Show item count: "Showing X of Y items"

```svelte
<script lang="ts">
  import Fuse from 'fuse.js';
  import SearchBar from '$lib/components/SearchBar.svelte';
  import ItemGrid from '$lib/components/ItemGrid.svelte';
  import { loadItems, loadRecipes } from '$lib/data/loader';
  import { filterByEdition } from '$lib/stores/edition.svelte';
  import type { Item } from '$lib/types';

  let allItems: Item[] = $state([]);
  let query = $state('');
  let fuse: Fuse<Item> | null = null;

  $effect(() => {
    Promise.all([loadItems(), loadRecipes()]).then(([items]) => {
      allItems = items;
      fuse = new Fuse(items, {
        keys: [
          { name: 'displayName', weight: 0.7 },
          { name: 'category', weight: 0.2 },
          { name: 'name', weight: 0.1 }
        ],
        threshold: 0.3,
        ignoreLocation: true,
        minMatchCharLength: 2
      });
    });
  });

  let filteredItems = $derived.by(() => {
    let items = filterByEdition(allItems);
    if (query.length >= 2 && fuse) {
      items = fuse.search(query).map(r => r.item);
      items = filterByEdition(items);
    }
    return items;
  });
</script>

<SearchBar bind:query />
<p class="item-count">{filteredItems.length} items</p>
<ItemGrid items={filteredItems} />
```

**Step 4: Verify**

Run: `npm run dev`
Expected: Home page shows grid of Minecraft items with textures. Search filters in real-time. Infinite scroll loads more items. Edition toggle filters items.

**Step 5: Commit**

```bash
git add src/routes/+page.svelte src/lib/components/SearchBar.svelte src/lib/components/ItemGrid.svelte
git commit -m "feat: add home page with search bar, fuzzy search, and infinite scroll item grid"
```

---

## Task 9: Crafting Grid Component

**Files:**
- Create: `src/lib/components/CraftingGrid.svelte`

**Step 1: Create the component**

Create `src/lib/components/CraftingGrid.svelte`:
- Props: `recipe: Recipe`
- For shaped recipes: renders a 3x3 grid of InventorySlot components based on `recipe.grid`
- For shapeless recipes: renders ingredients in a row/wrap layout
- Arrow (`→` or arrow image) pointing to result slot
- Result slot shows the crafted item with count badge
- Each ingredient slot is a clickable InventorySlot (navigates to that item)
- Styled to look like Minecraft's crafting table UI

Layout:
```
[slot][slot][slot]
[slot][slot][slot]  →  [result]
[slot][slot][slot]
```

**Step 2: Verify**

Temporarily render a CraftingGrid on a test page with a known recipe (e.g., diamond pickaxe).

Run: `npm run dev`
Expected: 3x3 grid renders with correct items in correct positions. Arrow and result show correctly.

**Step 3: Commit**

```bash
git add src/lib/components/CraftingGrid.svelte
git commit -m "feat: add CraftingGrid component for visualizing crafting recipes"
```

---

## Task 10: Item Detail Page

**Files:**
- Create: `src/routes/item/[id]/+page.svelte`
- Create: `src/routes/item/[id]/+page.ts`

**Step 1: Create page load function**

Create `src/routes/item/[id]/+page.ts`:
- Extract `id` from params
- Return it as page data (actual data loading happens client-side from cached store)

**Step 2: Create item detail page**

Create `src/routes/item/[id]/+page.svelte`:

Sections (each in a McPanel):

1. **Header:** Large item icon (128x128), displayName, edition badges, category tag
2. **How to Craft:** List of CraftingGrid components for each recipe that produces this item. If no recipes, show "Found in the world" or "Cannot be crafted"
3. **Used In:** Grid of InventorySlot components for each unique item that uses this item as an ingredient (derived from `getUsedIn()`). Clickable slots.
4. **Stats:** Key-value pairs in a Minecraft-styled table:
   - Stack Size
   - Durability (if applicable)
   - Attack Damage (if applicable)
   - Food Points / Saturation (if food)
   - Tool type (if block — what tool mines it)
   - Hardness / Blast Resistance (if block)
5. **Back to Home** button

```svelte
<script lang="ts">
  import { page } from '$app/stores';
  import { getItemById, getRecipesFor, getUsedIn, loadItems, loadRecipes } from '$lib/data/loader';
  import CraftingGrid from '$lib/components/CraftingGrid.svelte';
  import InventorySlot from '$lib/components/InventorySlot.svelte';
  import McPanel from '$lib/components/McPanel.svelte';
  import { filterByEdition } from '$lib/stores/edition.svelte';
  import type { Item, Recipe } from '$lib/types';

  let { data } = $props();

  let item: Item | undefined = $state();
  let recipes: Recipe[] = $state([]);
  let usedIn: Recipe[] = $state([]);
  let usedInItems: Item[] = $state([]);

  $effect(() => {
    Promise.all([loadItems(), loadRecipes()]).then(() => {
      const id = Number(data.id);
      item = getItemById(id);
      recipes = filterByEdition(getRecipesFor(id));
      usedIn = filterByEdition(getUsedIn(id));
      // Get unique items that this item crafts into
      const seen = new Set<number>();
      usedInItems = [];
      for (const r of usedIn) {
        if (!seen.has(r.resultId)) {
          seen.add(r.resultId);
          const resultItem = getItemById(r.resultId);
          if (resultItem) usedInItems.push(resultItem);
        }
      }
    });
  });
</script>
```

**Step 3: Verify**

Run: `npm run dev`, navigate to `/item/1` (or any known item ID)
Expected: Item detail page renders with icon, recipes, used-in grid, and stats. Clicking ingredient icons navigates to those items.

**Step 4: Commit**

```bash
git add src/routes/item/
git commit -m "feat: add item detail page with crafting recipes, used-in grid, and stats"
```

---

## Task 11: Navigation Polish & Kid-Friendly UX

**Files:**
- Modify: `src/routes/+layout.svelte`
- Create: `src/lib/components/BackButton.svelte`
- Modify: `src/routes/item/[id]/+page.svelte`

**Step 1: Create BackButton component**

Create `src/lib/components/BackButton.svelte`:
- Large Minecraft-styled button with "← Back" text
- Uses `history.back()` or links to home
- Big enough for small fingers (min 48px height)

**Step 2: Add breadcrumb-style navigation**

Update layout to show: `Home > [Item Name]` on detail pages.

**Step 3: Add home button to header**

Update layout header: clicking "CraftGuide" logo always goes home.

**Step 4: Polish touch targets**

- Ensure all clickable elements are at least 48x48px
- Add hover states with Minecraft highlight (white semi-transparent overlay)
- Add active/pressed state (slightly darker)

**Step 5: Verify on mobile viewport**

Run: `npm run dev`, use browser dev tools to simulate tablet/phone
Expected: Grid adapts to fewer columns. Touch targets are large. Navigation is intuitive.

**Step 6: Commit**

```bash
git add src/lib/components/BackButton.svelte src/routes/+layout.svelte src/routes/item/
git commit -m "feat: add kid-friendly navigation with back button, breadcrumbs, and large touch targets"
```

---

## Task 12: Category Filter Tabs

**Files:**
- Create: `src/lib/components/CategoryTabs.svelte`
- Modify: `src/routes/+page.svelte`

**Step 1: Create CategoryTabs component**

Create `src/lib/components/CategoryTabs.svelte`:
- Props: `categories: string[]`, `selected: string` (bindable)
- Row of Minecraft-styled tab buttons: "All", "Tools", "Combat", "Armor", "Food", "Building", "Redstone", "Brewing", "Misc"
- Horizontal scrollable on mobile (overflow-x: auto)
- Each tab shows an icon representative of the category (e.g., pickaxe for tools, sword for combat)
- Active tab has highlighted/depressed style

**Step 2: Wire into home page**

Update `src/routes/+page.svelte`:
- Add `selectedCategory` state
- Filter items by category before search
- Reset visible count when category changes

**Step 3: Verify**

Run: `npm run dev`
Expected: Category tabs filter the grid. Combining with search works. Edition toggle still works.

**Step 4: Commit**

```bash
git add src/lib/components/CategoryTabs.svelte src/routes/+page.svelte
git commit -m "feat: add category filter tabs to home page"
```

---

## Task 13: Responsive Polish & Final Styling

**Files:**
- Modify: `src/app.css`
- Modify: various components

**Step 1: Responsive breakpoints**

Add to `src/app.css`:
- Desktop (>1024px): 9+ column grid, larger slots
- Tablet (600-1024px): 5-6 column grid
- Phone (<600px): 3 column grid, full-width panels
- Search bar full-width on mobile

**Step 2: Loading state**

Add a Minecraft-themed loading indicator (animated pickaxe or "Loading..." in pixel font) while data loads.

**Step 3: Empty states**

- No search results: "No items found! Try a different search."
- No recipes: "This item cannot be crafted."
- No used-in: "This item isn't used in any recipes."

**Step 4: Error handling**

- Failed image loads: show placeholder
- Missing data: graceful fallbacks

**Step 5: Verify across viewports**

Run: `npm run dev`
Test at 375px (phone), 768px (tablet), 1440px (desktop).

**Step 6: Commit**

```bash
git add -A
git commit -m "feat: add responsive design, loading states, and error handling"
```

---

## Task 14: Build & Deploy to Cloudflare Pages

**Step 1: Test production build**

Run:
```bash
npm run build
```

Expected: Build succeeds. Output in `.svelte-kit/cloudflare/`.

**Step 2: Preview locally**

Run:
```bash
npx wrangler pages dev .svelte-kit/cloudflare
```

Expected: Site loads at localhost, all features work.

**Step 3: Deploy**

Run:
```bash
npx wrangler pages deploy .svelte-kit/cloudflare --project-name minecraft-crafting
```

Expected: Deploys to `minecraft-crafting.pages.dev`. All pages load, images render, search works.

**Step 4: Commit any build fixes**

```bash
git add -A
git commit -m "fix: resolve any build/deploy issues"
```

---

## Summary

| Task | What | Key Files |
|------|------|-----------|
| 1 | Scaffold SvelteKit | `svelte.config.js`, `package.json` |
| 2 | Data pipeline (items + recipes) | `scripts/build-data.js`, `src/lib/types.ts` |
| 3 | Download textures | `scripts/download-textures.js`, `static/textures/` |
| 4 | Global Minecraft theme | `src/app.css`, `+layout.svelte`, `McPanel.svelte` |
| 5 | Edition toggle store | `src/lib/stores/edition.svelte.ts` |
| 6 | Data loader | `src/lib/data/loader.ts` |
| 7 | InventorySlot component | `src/lib/components/InventorySlot.svelte` |
| 8 | Home page (search + grid) | `+page.svelte`, `SearchBar`, `ItemGrid` |
| 9 | CraftingGrid component | `src/lib/components/CraftingGrid.svelte` |
| 10 | Item detail page | `src/routes/item/[id]/` |
| 11 | Navigation polish | `BackButton`, breadcrumbs |
| 12 | Category tabs | `CategoryTabs.svelte` |
| 13 | Responsive & polish | CSS, loading states, error handling |
| 14 | Build & deploy | Cloudflare Pages |
