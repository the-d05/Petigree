<script lang="ts">
  import type { FoodRecord } from '#lib/domain/feeding';
  import { feedingRecap } from '#lib/domain/recap';

  let { records, zone, day }: { records: FoodRecord[]; zone: string; day: string } = $props();
  const recap = $derived(feedingRecap(records, zone, day));
</script>

{#if recap}
  <details>
    <summary>
      <strong>Last feeding</strong> · {recap.meal} · <time datetime={recap.servedAt}>{recap.when}</time>
    </summary>
    <p>{recap.category} · Offered {recap.offered} · {recap.consumed}
      {#if recap.discarded} · Discarded {recap.discarded}{/if}
      {#if recap.unresolved} · Unresolved {recap.unresolved}{/if}
    </p>
    {#if recap.outstandingDry.length}
      <p>Outstanding dry food</p>
      <ul>
        {#each recap.outstandingDry as item (item.version)}
          <li>{item.amount} · Version <bdi>{item.version}</bdi></li>
        {/each}
      </ul>
      <p class="note">These amounts are still open in the log. They do not count as intake or confirm what is in the bowl.</p>
    {/if}
  </details>
{/if}

<style>
  details { background: #2d3945; margin: 10px 0; border-radius: 8px; overflow-wrap: anywhere; }
  summary { padding: 14px; line-height: 20px; cursor: pointer; }
  summary::marker { color: #9cd6c0; }
  summary:focus-visible { outline: 3px solid #9cd6c0; outline-offset: 2px; }
  strong { color: #ffe194; font-family: monospace; font-size: 1rem; }
  time { display: inline-block; }
  p, ul { margin: 0; padding: 0 14px 10px; }
  ul { padding-left: 34px; }
  .note { color: #c7dcd9; font-size: .9rem; }
</style>
