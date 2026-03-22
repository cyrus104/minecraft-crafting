# Minecraft Crafting Guide — Design Document

**Date:** 2026-03-06
**Status:** Approved

## Overview

A kid-friendly (ages 6-10) Minecraft crafting reference site built with SvelteKit, themed to look like Minecraft's inventory UI. Covers both Java and Bedrock editions. Deployed to Cloudflare Pages.

## Goals

- Help young kids learn what items exist, how to craft them, and what they can make
- Visual-first: large icons, minimal text, intuitive click-through navigation
- Authentic Minecraft look and feel (inventory slots, pixel font, dirt background)
- Fast loading, works well on tablets and phones

## Tech Stack

| Layer | Choice | Rationale |
|-------|--------|-----------|
| Framework | SvelteKit (Svelte 5) | Fast, small bundles, great DX |
| Hosting | Cloudflare Pages | Free, fast CDN, user already has CF tools |
| Data | PrismarineJS/minecraft-data | Best structured source for items, blocks, recipes. Supports Java + Bedrock |
| Images | MC Assets (mcasset.cloud) | Actual 16x16 game textures from every MC version |
| Search | Fuse.js (~5kB) | Client-side fuzzy search, zero deps, instant results |
| Font | @south-paw/typeface-minecraft | MIT licensed, web-ready Minecraft pixel font |
| Adapter | @sveltejs/adapter-cloudflare | SvelteKit → Cloudflare Pages |

## Architecture

### Static-First

All game data is pre-processed at build time into static JSON files. No runtime API calls. Pages load instantly and work offline after first visit.

```
Build pipeline:
  minecraft-data (npm)  →  build script  →  /static/data/items.json
                                          →  /static/data/recipes.json
                                          →  /static/data/blocks.json
  mcasset.cloud         →  build script  →  /static/textures/item/*.png
                                          →  /static/textures/block/*.png
```

### Data Model

**Item:**
```ts
interface Item {
  id: number
  name: string           // "diamond_sword"
  displayName: string    // "Diamond Sword"
  stackSize: number
  category: string       // "combat", "tools", "building", "food", etc.
  editions: ("java" | "bedrock")[]
  texturePath: string    // "/textures/item/diamond_sword.png"
}
```

**Recipe:**
```ts
interface Recipe {
  resultId: number
  resultCount: number
  type: "shaped" | "shapeless"
  // For shaped: 3x3 grid (null = empty slot)
  grid?: (number | null)[][]
  // For shapeless: list of ingredient IDs
  ingredients?: number[]
  editions: ("java" | "bedrock")[]
}
```

**Block (extends Item with extra fields):**
```ts
interface Block extends Item {
  hardness: number
  resistance: number
  diggable: boolean
  tool: string           // "pickaxe", "axe", etc.
  drops: number[]        // item IDs dropped when broken
}
```

## Pages

### 1. Home — `/`

- **Header:** Site logo ("CraftGuide" in Minecraft font), edition toggle (Java/Bedrock)
- **Search bar:** Minecraft-styled input. Fuse.js fuzzy search, results update on every keystroke (debounced ~150ms). Minimum 2 characters.
- **Item grid:** CSS Grid with `auto-fill` + `minmax(64px, 1fr)`. Each cell is an inventory slot with the item's 16x16 texture scaled up (`image-rendering: pixelated`). Shows item name below icon.
- **Infinite scroll:** IntersectionObserver loads 50 items at a time. Simple sentinel div at bottom triggers next batch.
- **Category tabs** (optional): Filter by Tools, Weapons, Armor, Food, Building, Redstone, etc.

### 2. Item Detail — `/item/[id]`

Large panel styled as Minecraft inventory window:

- **Header section:** Large item icon (64x64 or 128x128), display name, edition badge
- **How to Craft** — Visual 3x3 crafting grid showing the recipe with actual item icons in each slot. Arrow pointing to result. If multiple recipes exist, show all. Each ingredient icon is clickable → navigates to that item.
- **Used In** — Grid of items this item is an ingredient for. Each shown as clickable inventory slot with icon + name.
- **How to Get** — Non-crafting sources: mining, mob drops, chest loot, trading, smelting, etc. (sourced from wiki data or block loot tables from minecraft-data)
- **Stats panel:** Stack size, durability, attack damage, food points, enchantability — whatever applies to this item type.
- **Edition info:** Shows which edition(s) have this item and any differences.

### 3. Navigation Pattern

Every item icon everywhere on the site is a clickable `<a>` tag linking to `/item/[id]`. This creates a natural browsing flow: kid clicks diamond sword → sees it needs diamonds + sticks → clicks diamond → sees it needs diamond ore → clicks diamond ore → sees where to find it.

## Visual Design

### Minecraft Inventory Theme

**Background:** Tiled dirt texture (16x16 `dirt.png` scaled 4x to 64x64, `image-rendering: pixelated`)

**Panels:**
```css
.mc-panel {
  background-color: #c6c6c6;
  border: 4px solid;
  border-color: #555 #fefefe #fefefe #555;
  outline: 2px solid #000;
  padding: 8px;
}
```

**Inventory slots:**
```css
.inventory-slot {
  width: 48px;
  height: 48px;
  background-color: #8b8b8b;
  border: 2px solid;
  border-color: #373737 #fff #fff #373737;
  image-rendering: pixelated;
}
```

**Tooltips:** Dark purple-bordered Minecraft tooltips on hover.

**Font:** `font-family: 'Minecraft', monospace` with `-webkit-font-smoothing: none` for crisp pixels.

**Colors:** Minecraft formatting color codes for rarity (gold for rare, aqua for enchanted, etc.)

### Responsive / Kid-Friendly

- Large touch targets (minimum 48x48px slots)
- Grid columns auto-adjust: ~9 columns on desktop, ~4-5 on tablet, ~3 on phone
- No small text — minimum 16px font size
- Simple navigation: back button, home button, breadcrumbs
- High contrast for readability

## Search

Fuse.js with these settings:
- **Keys:** `name` (weight 0.7), `category` (weight 0.2), `displayName` (weight 0.1)
- **Threshold:** 0.3 (forgiving enough for kid typos)
- **ignoreLocation:** true
- **minMatchCharLength:** 2

Fuse instance created once on page load, reused for all searches.

## Edition Toggle

Global state (Svelte context or store) tracks selected edition: "java" | "bedrock" | "both". Filters items and recipes accordingly. Persisted to localStorage.

## Image Strategy

1. At build time, download all item/block textures from mcasset.cloud for the latest MC version
2. Store as `/static/textures/item/{name}.png` and `/static/textures/block/{name}.png`
3. Serve directly from Cloudflare CDN — no external image requests at runtime
4. All images are 16x16 PNGs, rendered with `image-rendering: pixelated` for the pixel art look
5. Fallback: gray placeholder slot if texture missing

## Performance

- **Static JSON + static images** = no API latency
- **IntersectionObserver infinite scroll** = only render what's visible
- **Prerendered pages** where possible (item detail pages can be prerendered at build time)
- **Cloudflare CDN** = cached globally, fast everywhere
- **Small bundle:** Svelte 5 + Fuse.js ≈ minimal JS overhead

## Future Enhancements (Not in V1)

- Smelting/brewing/smithing recipes
- Mob/entity pages
- Enchantment guide
- "Craft path" calculator (given target item, show full tree of what you need)
- Favorites/bookmarks (localStorage)
- Read-aloud support for younger kids
