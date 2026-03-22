<script lang="ts">
	import { loadAll, getItemById, getRecipesFor, getUsedIn } from '$lib/data/loader';
	import { filterByEdition } from '$lib/stores/edition.svelte';
	import CraftingGrid from '$lib/components/CraftingGrid.svelte';
	import InventorySlot from '$lib/components/InventorySlot.svelte';
	import McPanel from '$lib/components/McPanel.svelte';
	import type { Item, Recipe } from '$lib/types';

	let { data } = $props();

	let item: Item | undefined = $state();
	let recipes: Recipe[] = $state([]);
	let usedInItems: Item[] = $state([]);
	let loaded = $state(false);

	$effect(() => {
		// Read data.id synchronously so Svelte 5 tracks it as a dependency.
		// Without this, navigating between items (e.g. clicking a crafting ingredient)
		// updates the URL but the effect never re-runs.
		const id = Number(data.id);

		loaded = false;
		window.scrollTo(0, 0);

		loadAll().then(() => {
			item = getItemById(id);
			if (item) {
				recipes = filterByEdition(getRecipesFor(id));
				const usedInRecipes = filterByEdition(getUsedIn(id));
				const seen = new Set<number>();
				usedInItems = [];
				for (const r of usedInRecipes) {
					if (!seen.has(r.resultId)) {
						seen.add(r.resultId);
						const resultItem = getItemById(r.resultId);
						if (resultItem) usedInItems.push(resultItem);
					}
				}
			}
			loaded = true;
		});
	});

	const wikiUrl = $derived(
		item ? `https://minecraft.wiki/w/${item.displayName.replaceAll(' ', '_')}` : ''
	);

	function editionLabel(editions: ('java' | 'bedrock')[]): string {
		if (editions.includes('java') && editions.includes('bedrock')) return 'Both';
		if (editions.includes('java')) return 'Java';
		return 'Bedrock';
	}
</script>

<svelte:head>
	{#if item}
		<title>{item.displayName} - CraftGuide</title>
	{/if}
</svelte:head>

{#if !loaded}
	<div class="loading">
		<span class="loading-pickaxe">&#x26CF;</span>
		<p>Loading...</p>
	</div>
{:else if !item}
	<div class="not-found">
		<McPanel title="Not Found">
			<p class="empty-message">This item does not exist.</p>
		</McPanel>
		<a href="/" class="back-link mc-button">&larr; Back to Items</a>
	</div>
{:else}
	<nav class="breadcrumbs" aria-label="Breadcrumb">
		<a href="/" class="breadcrumb-link">Home</a>
		<span class="breadcrumb-separator">&rsaquo;</span>
		<span class="breadcrumb-current">{item.displayName}</span>
	</nav>
	<div class="item-detail">
		<!-- 1. Header -->
		<section class="item-header">
			<div class="header-icon">
				<InventorySlot item={item} size={128} linkable={false} />
			</div>
			<div class="header-info">
				<h1 class="item-name">{item.displayName}</h1>
				<div class="item-badges">
					<span class="edition-badge edition-{editionLabel(item.editions).toLowerCase()}">
						{editionLabel(item.editions)} Edition
					</span>
					<span class="category-badge">{item.category}</span>
				</div>
				<a href={wikiUrl} target="_blank" rel="noopener noreferrer" class="wiki-link">
					&#x1F4D6; View on Minecraft Wiki &rarr;
				</a>
			</div>
		</section>

		<!-- 2. How to Craft -->
		<section class="detail-section">
			<McPanel title="How to Craft">
				{#if recipes.length > 0}
					<div class="recipes-list">
						{#each recipes as recipe, i (i)}
							<div class="recipe-entry">
								<CraftingGrid {recipe} getItem={getItemById} />
							</div>
						{/each}
					</div>
				{:else}
					<p class="empty-message">This item cannot be crafted.</p>
				{/if}
			</McPanel>
		</section>

		<!-- 3. How to Obtain -->
		{#if item.obtaining && item.obtaining.length > 0}
			<section class="detail-section">
				<McPanel title="How to Obtain">
					<div class="obtaining-list">
						{#each item.obtaining as entry}
							<div class="obtaining-row">
								<span class="obtaining-method">{entry.method}</span>
								<span class="obtaining-source">{entry.source}</span>
								{#if entry.notes}
									<span class="obtaining-notes">{entry.notes}</span>
								{/if}
							</div>
						{/each}
					</div>
				</McPanel>
			</section>
		{/if}

		<!-- 4. Used In -->
		<section class="detail-section">
			<McPanel title="Used In">
				{#if usedInItems.length > 0}
					<div class="used-in-grid">
						{#each usedInItems as usedItem (usedItem.id)}
							<InventorySlot item={usedItem} showName={true} linkable={true} />
						{/each}
					</div>
				{:else}
					<p class="empty-message">This item isn't used in any recipes.</p>
				{/if}
			</McPanel>
		</section>

		<!-- 5. Stats -->
		<section class="detail-section">
			<McPanel title="Stats">
				<dl class="stats-list">
					<div class="stat-row">
						<dt>Stack Size</dt>
						<dd>{item.stackSize}</dd>
					</div>

					{#if item.durability != null}
						<div class="stat-row">
							<dt>Durability</dt>
							<dd>{item.durability}</dd>
						</div>
					{/if}

					{#if item.attackDamage != null}
						<div class="stat-row">
							<dt>Attack Damage</dt>
							<dd>{item.attackDamage}</dd>
						</div>
					{/if}

					{#if item.foodPoints != null}
						<div class="stat-row">
							<dt>Food Points</dt>
							<dd>{item.foodPoints}</dd>
						</div>
					{/if}

					{#if item.saturation != null}
						<div class="stat-row">
							<dt>Saturation</dt>
							<dd>{item.saturation}</dd>
						</div>
					{/if}

					{#if item.isBlock && item.tool}
						<div class="stat-row">
							<dt>Tool</dt>
							<dd>{item.tool}</dd>
						</div>
					{/if}

					{#if item.isBlock && item.hardness != null}
						<div class="stat-row">
							<dt>Hardness</dt>
							<dd>{item.hardness}</dd>
						</div>
					{/if}

					{#if item.isBlock && item.resistance != null}
						<div class="stat-row">
							<dt>Blast Resistance</dt>
							<dd>{item.resistance}</dd>
						</div>
					{/if}
				</dl>
			</McPanel>
		</section>

		<!-- 6. Back button -->
		<div class="back-section">
			<a href="/" class="back-link mc-button">&larr; Back to Items</a>
		</div>
	</div>
{/if}

<style>
	.breadcrumbs {
		font-family: 'Minecraft', monospace;
		font-size: 18px;
		color: var(--mc-white);
		text-shadow: 1px 1px 0 #3e3e3e;
		padding: 4px 0 12px;
		max-width: 800px;
		margin: 0 auto;
		display: flex;
		align-items: center;
		gap: 6px;
	}

	.breadcrumb-link {
		color: var(--mc-gold);
		text-decoration: none;
		padding: 4px 6px;
		min-height: 44px;
		display: inline-flex;
		align-items: center;
	}

	.breadcrumb-link:hover {
		color: var(--mc-yellow);
		text-decoration: underline;
	}

	.breadcrumb-separator {
		color: var(--mc-white);
		opacity: 0.6;
	}

	.breadcrumb-current {
		color: var(--mc-white);
		opacity: 0.8;
	}

	.loading,
	.not-found {
		text-align: center;
		padding: 32px;
		font-family: 'Minecraft', monospace;
		color: var(--mc-white);
		font-size: 18px;
	}

	.loading-pickaxe {
		font-size: 48px;
		display: block;
		animation: mining 0.8s ease-in-out infinite;
		text-shadow: 2px 2px 0 #3e3e3e;
	}

	@keyframes mining {
		0%, 100% {
			transform: rotate(0deg);
		}
		50% {
			transform: rotate(-30deg);
		}
	}

	.item-detail {
		display: flex;
		flex-direction: column;
		gap: 16px;
		max-width: 800px;
		margin: 0 auto;
	}

	/* Header */
	.item-header {
		display: flex;
		align-items: center;
		gap: 24px;
		background-color: var(--mc-panel-bg);
		border: 4px solid;
		border-color: var(--mc-border-shadow) var(--mc-border-highlight) var(--mc-border-highlight) var(--mc-border-shadow);
		outline: 2px solid var(--mc-outline);
		padding: 16px 24px;
	}

	.header-icon {
		flex-shrink: 0;
	}

	.header-info {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.item-name {
		font-family: 'Minecraft', monospace;
		font-size: 28px;
		color: var(--mc-text);
		-webkit-font-smoothing: none;
		line-height: 1.2;
	}

	.item-badges {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}

	.edition-badge {
		font-family: 'Minecraft', monospace;
		font-size: 16px;
		padding: 4px 10px;
		border: 2px solid var(--mc-outline);
		color: var(--mc-white);
	}

	.edition-badge.edition-both {
		background-color: #557700;
	}

	.edition-badge.edition-java {
		background-color: #995500;
	}

	.edition-badge.edition-bedrock {
		background-color: #335588;
	}

	.category-badge {
		font-family: 'Minecraft', monospace;
		font-size: 16px;
		padding: 4px 10px;
		background-color: var(--mc-slot-bg);
		border: 2px solid var(--mc-outline);
		color: var(--mc-white);
	}

	.wiki-link {
		font-family: 'Minecraft', monospace;
		font-size: 16px;
		color: var(--mc-gold);
		text-decoration: none;
		text-shadow: 1px 1px 0 #3e3e3e;
		padding: 4px 0;
		min-height: 44px;
		display: inline-flex;
		align-items: center;
		transition: color 0.15s;
	}

	.wiki-link:hover {
		color: var(--mc-yellow);
		text-decoration: underline;
	}

	/* Sections */
	.detail-section {
		width: 100%;
	}

	/* Recipes list */
	.recipes-list {
		display: flex;
		flex-direction: column;
		gap: 16px;
	}

	.recipe-entry {
		display: flex;
		justify-content: center;
		padding: 8px 0;
	}

	.recipe-entry:not(:last-child) {
		border-bottom: 2px solid var(--mc-border-dark);
	}

	/* Used in grid */
	.used-in-grid {
		display: flex;
		flex-wrap: wrap;
		gap: 12px;
		justify-content: center;
	}

	/* Obtaining list */
	.obtaining-list {
		display: flex;
		flex-direction: column;
		gap: 0;
	}

	.obtaining-row {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 6px 8px;
		border-bottom: 2px solid var(--mc-border-dark);
		flex-wrap: wrap;
	}

	.obtaining-row:last-child {
		border-bottom: none;
	}

	.obtaining-method {
		font-family: 'Minecraft', monospace;
		font-size: 16px;
		color: var(--mc-white);
		background-color: #557700;
		border: 2px solid var(--mc-outline);
		padding: 2px 8px;
		white-space: nowrap;
	}

	.obtaining-source {
		font-family: 'Minecraft', monospace;
		font-size: 16px;
		color: var(--mc-text);
	}

	.obtaining-notes {
		font-family: 'Minecraft', monospace;
		font-size: 14px;
		color: var(--mc-text);
		opacity: 0.7;
	}

	/* Empty message */
	.empty-message {
		font-family: 'Minecraft', monospace;
		font-size: 18px;
		color: var(--mc-text);
		text-align: center;
		padding: 16px;
		opacity: 0.7;
	}

	/* Stats */
	.stats-list {
		display: flex;
		flex-direction: column;
		gap: 0;
	}

	.stat-row {
		display: flex;
		justify-content: space-between;
		align-items: center;
		padding: 6px 8px;
		border-bottom: 2px solid var(--mc-border-dark);
	}

	.stat-row:last-child {
		border-bottom: none;
	}

	.stat-row dt {
		font-family: 'Minecraft', monospace;
		font-size: 18px;
		color: var(--mc-text);
	}

	.stat-row dd {
		font-family: 'Minecraft', monospace;
		font-size: 18px;
		color: var(--mc-text);
		font-weight: bold;
	}

	/* Back button */
	.back-section {
		display: flex;
		justify-content: center;
		padding: 8px 0;
	}

	.back-link {
		display: inline-block;
		text-decoration: none;
		font-size: 18px;
	}

	/* Responsive */
	@media (max-width: 600px) {
		.item-header {
			flex-direction: column;
			text-align: center;
		}

		.item-badges {
			justify-content: center;
		}

		.item-name {
			font-size: 22px;
		}
	}
</style>
