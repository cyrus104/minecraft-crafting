<script lang="ts">
  import type { Item } from '$lib/types';
  import { getSpriteStyle } from '$lib/sprites';

  let {
    item = null,
    size = 80,
    showName = false,
    count = 1,
    linkable = true
  }: {
    item?: Item | null;
    size?: number;
    showName?: boolean;
    count?: number;
    linkable?: boolean;
  } = $props();

  let showTooltip = $state(false);
  let imgError = $state(false);

  const imgSize = $derived(Math.round(size * 0.667));

  // Try sprite sheet first, fall back to individual image or letter
  const spriteStyle = $derived(
    item ? getSpriteStyle(item.texturePath, imgSize) : null
  );

  // Category-based colors for the fallback icon
  const categoryColors: Record<string, string> = {
    combat: '#ff5555',
    tools: '#ffaa00',
    armor: '#55ffff',
    food: '#55ff55',
    redstone: '#ff5555',
    brewing: '#ff55ff',
    building: '#aa8855',
    misc: '#aaaaaa'
  };

  const fallbackColor = $derived(
    item ? (categoryColors[item.category] || '#aaaaaa') : '#666'
  );

  const fallbackLetter = $derived(
    item ? item.displayName.charAt(0).toUpperCase() : '?'
  );
</script>

{#snippet slotContent()}
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div
    class="inventory-slot"
    style="width: {size}px; height: {size}px;"
    onmouseenter={() => (showTooltip = true)}
    onmouseleave={() => (showTooltip = false)}
    onfocus={() => (showTooltip = true)}
    onblur={() => (showTooltip = false)}
    role={item && !linkable ? 'button' : item ? undefined : 'img'}
    aria-label={item ? item.displayName : 'Empty slot'}
    tabindex={item && !linkable ? 0 : undefined}
  >
    {#if item}
      {#if showTooltip}
        <div class="mc-tooltip slot-tooltip">
          {item.displayName}
        </div>
      {/if}

      {#if spriteStyle}
        <div class="sprite-icon" style={spriteStyle}></div>
      {:else if !imgError}
        <img
          src={item.texturePath}
          alt={item.displayName}
          width={imgSize}
          height={imgSize}
          onerror={() => (imgError = true)}
        />
      {:else}
        <span
          class="fallback-icon"
          style="font-size: {imgSize * 0.55}px; color: {fallbackColor};"
        >{fallbackLetter}</span>
      {/if}

      {#if count > 1}
        <span class="stack-count">{count}</span>
      {/if}
    {/if}
  </div>
{/snippet}

<div class="slot-wrapper">
  {#if item && linkable}
    <a href="/item/{item.id}">
      {@render slotContent()}
    </a>
  {:else}
    {@render slotContent()}
  {/if}

  {#if showName && item}
    <div class="slot-name" style="max-width: {size + 32}px; font-size: {Math.max(12, Math.min(22, Math.round(size * 0.2)))}px;">
      {item.displayName}
    </div>
  {/if}
</div>

<style>
  .slot-wrapper {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
  }

  .slot-wrapper a {
    display: block;
    text-decoration: none;
    color: inherit;
  }

  .inventory-slot {
    position: relative;
  }

  .slot-tooltip {
    bottom: 100%;
    left: 50%;
    transform: translateX(-50%);
    margin-bottom: 6px;
  }

  .sprite-icon {
    image-rendering: pixelated;
  }

  .stack-count {
    position: absolute;
    bottom: 2px;
    right: 2px;
    font-family: 'Minecraft', monospace;
    font-size: 14px;
    color: #fff;
    text-shadow:
      2px 2px 0 #3e3e3e,
      -1px -1px 0 #3e3e3e,
      1px -1px 0 #3e3e3e,
      -1px 1px 0 #3e3e3e;
    line-height: 1;
    pointer-events: none;
    z-index: 1;
  }

  .fallback-icon {
    font-family: 'Minecraft', monospace;
    text-shadow: 2px 2px 0 rgba(0,0,0,0.5);
    line-height: 1;
    font-weight: bold;
  }

  .slot-name {
    font-family: 'Minecraft', monospace;
    color: var(--mc-white);
    text-shadow: 1px 1px 0 #3e3e3e;
    text-align: center;
    word-wrap: break-word;
    overflow-wrap: break-word;
    line-height: 1.3;
  }
</style>
