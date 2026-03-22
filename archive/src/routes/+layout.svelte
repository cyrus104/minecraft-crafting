<script lang="ts">
	import '../app.css';
	import favicon from '$lib/assets/favicon.svg';
	import { getEdition, setEdition, type Edition } from '$lib/stores/edition.svelte';

	let { children } = $props();

	const editionOptions: { value: Edition; label: string }[] = [
		{ value: 'java', label: 'Java' },
		{ value: 'bedrock', label: 'Bedrock' },
		{ value: 'both', label: 'Both' }
	];
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<title>CraftGuide - Minecraft Crafting Reference</title>
</svelte:head>

<div class="mc-background">
	<header class="site-header">
		<div class="header-panel">
			<a href="/" class="logo">CraftGuide</a>
			<nav class="edition-toggle" aria-label="Edition filter">
				{#each editionOptions as opt (opt.value)}
					<button
						class="mc-button edition-btn"
						class:active={getEdition() === opt.value}
						onclick={() => setEdition(opt.value)}
						aria-pressed={getEdition() === opt.value}
					>
						{opt.label}
					</button>
				{/each}
			</nav>
		</div>
	</header>
	<main class="main-content">
		{@render children()}
	</main>
</div>

<style>
	.site-header {
		padding: 8px 16px;
		display: flex;
		justify-content: center;
	}

	.header-panel {
		background-color: var(--mc-panel-bg);
		border: 4px solid;
		border-color: var(--mc-border-shadow) var(--mc-border-highlight) var(--mc-border-highlight) var(--mc-border-shadow);
		outline: 2px solid var(--mc-outline);
		padding: 8px 24px;
		display: flex;
		align-items: center;
		gap: 16px;
		margin-top: 8px;
		flex-wrap: wrap;
		justify-content: center;
	}

	.logo {
		font-family: 'Minecraft', monospace;
		font-size: 28px;
		color: var(--mc-gold);
		text-decoration: none;
		-webkit-font-smoothing: none;
		letter-spacing: 2px;
		text-shadow: 2px 2px 0 #3e3e3e;
		min-height: 44px;
		display: flex;
		align-items: center;
	}

	.logo:hover {
		color: var(--mc-yellow);
	}

	.edition-toggle {
		display: flex;
		gap: 4px;
	}

	.edition-btn {
		font-size: 14px;
		padding: 4px 10px;
		min-height: 40px;
		min-width: 56px;
	}

	.main-content {
		padding: 16px;
		max-width: 1200px;
		margin: 0 auto;
	}

	@media (max-width: 600px) {
		.site-header {
			padding: 4px 8px;
		}

		.header-panel {
			flex-direction: column;
			gap: 8px;
			padding: 6px 12px;
			max-width: calc(100vw - 16px);
		}

		.logo {
			font-size: 20px;
		}

		.main-content {
			padding: 8px;
		}
	}
</style>
