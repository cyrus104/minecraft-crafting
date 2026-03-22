<script lang="ts">
	import Fuse from 'fuse.js';
	import type { Item } from '$lib/types';
	import { loadAll } from '$lib/data/loader';
	import { filterByEdition } from '$lib/stores/edition.svelte';
	import SearchBar from '$lib/components/SearchBar.svelte';
	import CategoryTabs from '$lib/components/CategoryTabs.svelte';
	import SizeControls from '$lib/components/SizeControls.svelte';
	import ItemGrid from '$lib/components/ItemGrid.svelte';

	let allItems = $state<Item[]>([]);
	let query = $state('');
	let selectedCategory = $state('all');
	let fuse = $state<Fuse<Item> | null>(null);
	let loaded = $state(false);

	$effect(() => {
		loadAll().then(({ items }) => {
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
			loaded = true;
		});
	});

	let filteredItems = $derived.by(() => {
		let items = filterByEdition(allItems);

		if (selectedCategory !== 'all') {
			items = items.filter((item) => item.category === selectedCategory);
		}

		if (query.length >= 2 && fuse) {
			const results = fuse.search(query);
			const matchedIds = new Set(results.map((r) => r.item.id));
			items = items.filter((item) => matchedIds.has(item.id));
			// Preserve Fuse.js relevance ordering
			items.sort((a, b) => {
				const aIdx = results.findIndex((r) => r.item.id === a.id);
				const bIdx = results.findIndex((r) => r.item.id === b.id);
				return aIdx - bIdx;
			});
		}

		return items;
	});

	let totalCount = $derived(filterByEdition(allItems).length);
</script>

{#if !loaded}
	<div class="loading-screen">
		<div class="loading-pickaxe">
			<span class="pickaxe-icon">&#x26CF;</span>
		</div>
		<p class="loading-text">Loading<span class="loading-dots"></span></p>
	</div>
{:else}
	<div class="home-page">
		<SearchBar bind:query />
		<CategoryTabs bind:selected={selectedCategory} />
		<SizeControls />

		<div class="item-count">
			Showing {filteredItems.length} of {totalCount} items
		</div>

		{#if filteredItems.length > 0}
			<ItemGrid items={filteredItems} />
		{:else}
			<div class="empty-state">
				<p class="empty-message">No items found! Try a different search.</p>
			</div>
		{/if}
	</div>
{/if}

<style>
	.home-page {
		padding: 8px;
	}

	.item-count {
		font-family: 'Minecraft', monospace;
		font-size: 18px;
		color: var(--mc-white);
		text-shadow: 2px 2px 0 #3e3e3e;
		text-align: center;
		margin-bottom: 12px;
	}

	/* Loading screen */
	.loading-screen {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		padding: 64px 16px;
	}

	.loading-pickaxe {
		animation: mining 0.8s ease-in-out infinite;
	}

	.pickaxe-icon {
		font-size: 48px;
		display: block;
		color: var(--mc-white);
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

	.loading-text {
		font-family: 'Minecraft', monospace;
		font-size: 18px;
		color: var(--mc-white);
		text-shadow: 2px 2px 0 #3e3e3e;
		margin-top: 16px;
	}

	.loading-dots::after {
		content: '';
		animation: dots 1.5s steps(4, end) infinite;
	}

	@keyframes dots {
		0% { content: ''; }
		25% { content: '.'; }
		50% { content: '..'; }
		75% { content: '...'; }
	}

	/* Empty state */
	.empty-state {
		text-align: center;
		padding: 32px 16px;
	}

	.empty-message {
		font-family: 'Minecraft', monospace;
		font-size: 16px;
		color: var(--mc-white);
		text-shadow: 2px 2px 0 #3e3e3e;
		opacity: 0.9;
	}
</style>
