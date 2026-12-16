<script lang="ts">
  import type { Category } from '#lib/domain/nutrition';
  let { category }: { category: Category } = $props();
</script>

<svg viewBox="0 0 24 24" aria-hidden="true" shape-rendering="crispEdges">
  {#if category === 'pate'}
    <!-- Open tin with a fish on the label. -->
    <path fill="#332836" d="M2 7H4V5H7V4H17V5H20V7H22V19H20V21H4V19H2Z"/>
    <path fill="#b6d1cf" d="M3 8H5V6H8V5H16V6H19V8H21V18H19V20H5V18H3Z"/>
    <path fill="#fff4d9" d="M3 8H5V6H8V5H16V6H8V7H5V9H3ZM5 18H16V19H5Z"/>
    <path fill="#a54e45" d="M5 8H7V7H17V8H19V9H5ZM3 10H21V17H19V18H5V17H3Z"/>
    <path fill="#ed8968" d="M8 7H10V6H14V7H16V8H8ZM5 11H19V17H5Z"/>
    <path fill="#fff0c7" d="M7 13H9V12H13V13H15V12H17V16H15V15H13V16H9V15H7Z"/>
    <path fill="#332836" d="M9 13H10V14H9Z"/>
  {:else if category === 'dry'}
    <!-- Kibble in a wide ceramic bowl. -->
    <path fill="#332836" d="M1 11H3V8H6V6H10V4H15V6H18V8H21V11H23V15H21V18H19V21H5V18H3V15H1Z"/>
    <path fill="#a85e38" d="M4 9H7V7H11V5H14V7H17V9H20V12H4Z"/>
    <path fill="#f2a449" d="M4 9H7V11H4ZM7 7H10V9H7ZM9 10H12V12H9ZM11 5H14V8H11ZM14 8H17V10H14ZM17 10H20V12H17Z"/>
    <path fill="#ffe194" d="M5 9H7V10H5ZM11 5H13V6H11ZM14 8H16V9H14ZM9 10H11V11H9Z"/>
    <path fill="#4c9396" d="M2 12H22V14H20V17H18V20H6V17H4V14H2Z"/>
    <path fill="#94d9bd" d="M2 12H22V13H2ZM4 14H18V16H16V18H6V17H4Z"/>
    <path fill="#fff0c7" d="M3 12H12V13H3ZM6 14H8V16H6Z"/>
  {:else if category === 'chase'}
    <!-- Two fish biscuits with opposing tails, separated by a clear gap. -->
    {#each ['translate(2 3)', 'translate(22 13) scale(-1 1)'] as transform}
      <g {transform}>
        <path fill="#332836" d="M0 2H2V1H4V0H10V1H12V2H13V1H16V7H13V6H12V7H10V8H4V7H2V6H0Z"/>
        <path fill="#cf7540" d="M1 3H3V2H5V1H9V2H11V3H14V2H15V6H14V5H11V6H9V7H5V6H3V5H1Z"/>
        <path fill="#ffc061" d="M1 3H3V2H5V1H9V2H11V3H14V2H15V4H10V5H8V6H5V5H1Z"/>
        <path fill="#fff0c7" d="M3 2H5V1H8V2H5V3H3Z"/>
        <path fill="#663c34" d="M4 3H5V4H4ZM8 3H9V5H8Z"/>
      </g>
    {/each}
  {:else}
    <!-- Sealed squeeze pouch. -->
    <path fill="#332836" d="M6 1H18V5H17V19H18V23H6V19H7V5H6Z"/>
    <path fill="#b85a67" d="M7 2H17V4H16V20H17V22H7V20H8V4H7Z"/>
    <path fill="#fa9890" d="M8 5H14V19H8Z"/>
    <path fill="#fff0c7" d="M7 2H17V3H7ZM7 20H17V21H7ZM9 6H10V9H9ZM9 10H11V11H13V10H15V13H14V14H13V15H11V14H10V13H9Z"/>
  {/if}
</svg>

<style>
  svg { width: 48px; height: 48px; display: block; pointer-events: none; }
</style>
