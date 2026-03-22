<script lang="ts">
  import type { Recipe, Item } from '$lib/types';
  import InventorySlot from './InventorySlot.svelte';

  let { recipe, getItem }: { recipe: Recipe; getItem: (id: number) => Item | undefined } = $props();

  let resultItem = $derived(getItem(recipe.resultId));
</script>

<div class="crafting-grid">
  {#if recipe.type === 'shaped' && recipe.grid}
    <div class="crafting-area mc-panel">
      <div class="grid-3x3">
        {#each recipe.grid as row, rowIndex (rowIndex)}
          {#each row as cell, colIndex (colIndex)}
            <InventorySlot item={cell != null ? (getItem(cell) ?? null) : null} size={60} />
          {/each}
        {/each}
      </div>
    </div>
  {:else if recipe.type === 'shapeless' && recipe.ingredients}
    <div class="crafting-area mc-panel">
      <div class="ingredients-row">
        {#each recipe.ingredients as ingredientId, i (i)}
          <InventorySlot item={getItem(ingredientId) ?? null} size={60} />
        {/each}
      </div>
    </div>
  {/if}

  <div class="crafting-arrow">▶</div>

  <div class="result-area">
    <InventorySlot item={resultItem ?? null} size={60} count={recipe.resultCount} />
  </div>
</div>

<style>
  .crafting-grid {
    display: flex;
    align-items: center;
    gap: 16px;
    flex-wrap: wrap;
    justify-content: center;
  }

  .crafting-area {
    display: inline-block;
  }

  .grid-3x3 {
    display: grid;
    grid-template-columns: repeat(3, 60px);
    grid-template-rows: repeat(3, 60px);
    gap: 2px;
  }

  .ingredients-row {
    display: flex;
    flex-wrap: wrap;
    gap: 2px;
  }

  .crafting-arrow {
    font-size: 36px;
    color: var(--mc-white);
    text-shadow: 2px 2px 0 #3e3e3e;
    user-select: none;
    line-height: 1;
  }

  .result-area {
    display: flex;
    align-items: center;
    justify-content: center;
  }
</style>
