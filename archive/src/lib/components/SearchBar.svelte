<script lang="ts">
  let { query = $bindable('') }: { query?: string } = $props();

  let internal = $state('');
  let timer: ReturnType<typeof setTimeout>;

  $effect(() => {
    // Read `internal` synchronously so Svelte 5 tracks it as a dependency.
    // Values read only inside async callbacks (like setTimeout) are NOT tracked.
    const value = internal;
    clearTimeout(timer);
    timer = setTimeout(() => {
      query = value;
    }, 150);
    return () => clearTimeout(timer);
  });
</script>

<div class="search-container">
  <input
    type="search"
    class="mc-input"
    bind:value={internal}
    placeholder="Search items..."
  />
</div>

<style>
  .search-container {
    max-width: 600px;
    margin: 0 auto 16px;
  }
</style>
