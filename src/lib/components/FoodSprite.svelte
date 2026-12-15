<script lang="ts">
 import type {Category} from '#lib/domain/nutrition';
 let {category}:{category:Category}=$props();
</script>
<svg viewBox="0 0 32 32" aria-hidden="true" shape-rendering="crispEdges">
 {#if category==='pate'}
 <path fill="#3d3130" d="M5 8H27V26H5Z"/><path fill="#ad735c" d="M7 10H25V24H7Z"/><path fill="#e0a48a" d="M8 6H24V9H8Z"/><path fill="#c38a72" d="M9 12H23V17H9Z"/><path fill="#f2d0a4" d="M7 22H25V24H7Z"/>
 {:else if category==='dry'}
 <path fill="#b5b6a6" d="M3 15H29V22H26V26H6V22H3Z"/><path fill="#e6d5b3" d="M5 13H27V18H5Z"/><path fill="#9f6946" d="M8 9H13V14H8ZM17 8H22V13H17ZM12 14H17V18H12ZM22 13H26V17H22Z"/><path fill="#777f80" d="M6 23H26V26H6Z"/>
 {:else if category==='chase'}
 <path fill="#bd8960" d="M6 8H12V6H20V8H26V14H20V18H26V24H20V26H12V24H6V18H12V14H6Z"/><path fill="#e3b37c" d="M8 9H12V12H8ZM20 9H24V12H20ZM14 12H18V20H14ZM8 20H12V23H8ZM20 20H24V23H20Z"/>
 {:else}
 <path fill="#e6c583" d="M11 5H21V8H23V27H9V8H11Z"/><path fill="#b88780" d="M9 13H23V22H9Z"/><path fill="#fff0cc" d="M12 9H20V12H12ZM12 24H20V26H12Z"/>
 {/if}
</svg>
<style>svg{width:48px;height:48px;display:block;image-rendering:pixelated}</style>
