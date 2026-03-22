<script lang="ts">
	import { getSize, setSize, type SizePreset } from '$lib/stores/size.svelte';

	const options: { value: SizePreset; label: string }[] = [
		{ value: 'small', label: 'S' },
		{ value: 'medium', label: 'M' },
		{ value: 'large', label: 'L' }
	];
</script>

<div class="size-controls" aria-label="Display size">
	{#each options as opt (opt.value)}
		<button
			class="mc-button size-btn"
			class:active={getSize() === opt.value}
			onclick={() => setSize(opt.value)}
			aria-pressed={getSize() === opt.value}
			title="Size: {opt.value}"
		>
			{opt.label}
		</button>
	{/each}
	<button
		class="mc-button size-btn reset-btn"
		onclick={() => setSize('medium')}
		title="Reset to medium"
		aria-label="Reset size to medium"
	>
		&#x21BA;
	</button>
</div>

<style>
	.size-controls {
		display: flex;
		gap: 4px;
		justify-content: center;
		margin-bottom: 10px;
	}

	.size-btn {
		font-size: 14px;
		padding: 4px 10px;
		min-height: 40px;
		min-width: 40px;
	}

	.reset-btn {
		font-size: 18px;
	}
</style>
