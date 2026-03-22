<script lang="ts">
	const categories = [
		'all',
		'building',
		'tools',
		'combat',
		'armor',
		'food',
		'redstone',
		'brewing',
		'misc'
	];
	const labels: Record<string, string> = {
		all: 'All',
		building: 'Building',
		tools: 'Tools',
		combat: 'Combat',
		armor: 'Armor',
		food: 'Food',
		redstone: 'Redstone',
		brewing: 'Brewing',
		misc: 'Misc'
	};

	let { selected = $bindable('all') }: { selected?: string } = $props();
</script>

<div class="category-tabs">
	{#each categories as cat}
		<button class="mc-button" class:active={selected === cat} onclick={() => (selected = cat)}>
			{labels[cat]}
		</button>
	{/each}
</div>

<style>
	.category-tabs {
		display: flex;
		justify-content: center;
		flex-wrap: wrap;
		gap: 4px;
		overflow-x: auto;
		padding: 8px 4px;
		margin-bottom: 12px;
		-ms-overflow-style: none;
		scrollbar-width: none;
		-webkit-overflow-scrolling: touch;
	}
	.category-tabs::-webkit-scrollbar {
		display: none;
	}
</style>
