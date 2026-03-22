<script lang="ts">
  import type { Item } from '$lib/types';
  import InventorySlot from './InventorySlot.svelte';
  import { getSizeConfig } from '$lib/stores/size.svelte';

  let { items }: { items: Item[] } = $props();
  let config = $derived(getSizeConfig());

  let visibleCount = $state(60);
  let sentinel = $state<HTMLDivElement>();

  // Reset when items change
  $effect(() => {
    items;
    visibleCount = 60;
  });

  $effect(() => {
    if (!sentinel) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          visibleCount = Math.min(visibleCount + 60, items.length);
        }
      },
      { rootMargin: '200px' }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  });

  let visibleItems = $derived(items.slice(0, visibleCount));
</script>

<div class="item-grid" style="grid-template-columns: repeat(auto-fill, minmax({config.gridMinSize}px, 1fr));">
  {#each visibleItems as item (item.id)}
    <InventorySlot {item} showName={true} size={config.slotSize} />
  {/each}
</div>
{#if visibleCount < items.length}
  <div bind:this={sentinel} class="sentinel"></div>
{/if}

<style>
  .item-grid {
    display: grid;
    gap: 12px;
    justify-items: center;
  }
  .sentinel {
    height: 1px;
  }

  @media (max-width: 600px) {
    .item-grid {
      gap: 8px;
    }
  }
</style>
