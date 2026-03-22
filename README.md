# Minecraft Crafting Guide

An interactive web-based crafting reference for Minecraft. Browse, search, and explore crafting recipes for 1,982 items across Java and Bedrock editions.

## Features

- **Fuzzy search** — find items by name or category with real-time results
- **Edition filtering** — toggle between Java, Bedrock, or both
- **Category filtering** — building, tools, combat, armor, food, redstone, brewing, misc
- **Item details** — crafting grid, ingredients, stats (durability, damage, food points, etc.)
- **"Used In" recipes** — see every recipe an item is part of
- **Responsive layout** — adjustable display sizes (small/medium/large) with persistent preferences

## Tech Stack

- **SvelteKit** (Svelte 5) — frontend framework
- **Fuse.js** — client-side fuzzy search
- **minecraft-data** — item and recipe data source
- **Nginx** — production web server with SPA routing
- **Docker** — multi-stage build and deployment

## Quick Start

```bash
docker compose up --build -d
```

The app will be available at **http://localhost:8420**.

## Development

```bash
npm install
npm run dev          # Start dev server
npm run build        # Production build to build/
npm run preview      # Preview production build
```

### Data Pipeline

```bash
npm run build:data       # Extract items & recipes from minecraft-data
npm run download:wiki    # Download item textures from Minecraft Wiki
npm run build:sprites    # Pack textures into a sprite sheet
```

## Project Structure

```
├── Dockerfile            # Multi-stage: Node build → Nginx serve
├── docker-compose.yml    # Single service on port 8420
├── nginx.conf            # SPA routing, caching, gzip
├── scripts/              # Data pipeline scripts
│   ├── build-data.js         # Extract items/recipes from minecraft-data
│   ├── build-spritesheet.js  # Pack textures into sprite sheet
│   ├── download-wiki-textures.js  # Fetch textures from Minecraft Wiki
│   ├── download-textures.js  # Fetch textures from GitHub
│   └── analyze-missing.js    # Report missing textures
├── src/
│   ├── app.css               # Minecraft-themed global styles
│   ├── app.html              # HTML shell
│   ├── lib/
│   │   ├── types.ts          # Item, Recipe, GameData interfaces
│   │   ├── sprites.ts        # Sprite sheet CSS helper
│   │   ├── data/loader.ts    # Client-side data fetcher + caches
│   │   ├── stores/
│   │   │   ├── edition.svelte.ts  # Java/Bedrock/Both toggle
│   │   │   └── size.svelte.ts     # Display size preference
│   │   └── components/
│   │       ├── InventorySlot.svelte   # Minecraft inventory slot
│   │       ├── CraftingGrid.svelte    # 3x3 crafting grid
│   │       ├── McPanel.svelte         # Beveled panel wrapper
│   │       ├── SearchBar.svelte       # Debounced search input
│   │       ├── CategoryTabs.svelte    # Category filter buttons
│   │       ├── SizeControls.svelte    # S/M/L display controls
│   │       └── ItemGrid.svelte        # Infinite-scroll item grid
│   └── routes/
│       ├── +layout.svelte        # Header, edition toggle
│       ├── +layout.ts            # SSR/prerender config
│       ├── +page.svelte          # Home: search + browse
│       └── item/[id]/
│           ├── +page.ts          # Route param extraction
│           └── +page.svelte      # Item detail page
└── static/
    ├── data/                 # Generated JSON data
    │   ├── items.json            # 1,982 items
    │   ├── recipes.json          # 3,391 recipes
    │   └── sprite-map.json       # Sprite atlas coordinates
    └── textures/             # ~3,315 item/block textures
        ├── wiki/                 # Wiki inventory icons
        ├── block/                # Block textures
        └── item/                 # Item textures
```

## Routes

| Path | Description |
|------|-------------|
| `/` | Item browser with search, filters, and infinite scroll |
| `/item/[id]` | Item detail page with crafting recipes and stats |

## Caching Strategy

The Nginx config applies tiered caching:

- `/_app/immutable/` — 1 year (content-hashed, safe to cache forever)
- `/textures/` — 7 days
- `/data/` — 1 day
- Gzip enabled for JSON, JS, CSS, and SVG (min 256 bytes)

## License

Minecraft textures and game data are property of Mojang Studios / Microsoft.
