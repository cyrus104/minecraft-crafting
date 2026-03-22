<script lang="ts">
	import type { Snippet } from 'svelte';

	let { title, children }: { title?: string; children: Snippet } = $props();
</script>

<div class="mc-panel">
	{#if title}
		<div class="mc-panel-title">{title}</div>
	{/if}
	{@render children()}
</div>
