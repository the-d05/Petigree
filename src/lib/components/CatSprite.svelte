<svg viewBox="0 0 28 24" aria-hidden="true" shape-rendering="crispEdges">
  <!-- A generic tabby. The face has no dependency on feeding or care state. -->
  <path fill="#332836" d="M4 2H9V4H11V6H17V4H19V2H24V12H25V18H23V20H20V22H8V20H5V18H3V12H4Z"/>
  <path fill="#d48250" d="M5 3H8V5H10V7H18V5H20V3H23V13H24V17H22V19H19V21H9V19H6V17H4V13H5Z"/>
  <path fill="#f9bd72" d="M5 3H8V5H10V7H18V5H20V3H23V7H22V11H23V16H20V18H8V16H5V11H6V7H5Z"/>
  <path fill="#fff0c7" d="M5 3H8V4H6V6H5ZM20 3H23V4H20ZM10 7H18V8H10Z"/>
  <path fill="#a45646" d="M6 6H8V8H10V9H8V11H6ZM22 6H20V8H18V9H20V11H22ZM10 8H12V10H10ZM13 8H15V11H13ZM16 8H18V10H16ZM4 13H7V15H4ZM21 13H24V15H21Z"/>
  <path fill="#f59687" d="M6 8H8V10H6ZM20 8H22V10H20Z"/>
  <path fill="#ffecc6" d="M12 14H16V15H19V16H21V18H19V20H17V21H11V20H9V18H7V16H9V15H12Z"/>
  <path fill="#332836" d="M8 14H11V15H8ZM17 14H20V15H17ZM13 16H15V18H13ZM11 18H13V19H11ZM15 18H17V19H15Z"/>
  <g class="eyes">
    <path fill="#332836" d="M8 12H11V14H8ZM17 12H20V14H17Z"/>
    <path fill="#fff8df" d="M8 12H9V13H8ZM17 12H18V13H17Z"/>
  </g>
  <path fill="#b55d5b" d="M12 15H16V16H15V17H13V16H12Z"/>
  <path fill="#ffecc6" d="M1 16H6V17H1ZM22 16H27V17H22ZM2 19H5V20H2ZM23 19H26V20H23Z"/>
</svg>

<style>
  svg { width: 56px; height: 48px; flex-shrink: 0; pointer-events: none; }
  /* Keep a one-pixel lid visible without rescaling the eye between frames. */
  @media (prefers-reduced-motion: no-preference) {
    .eyes { animation: blink 7s steps(1, end) infinite; }
  }
  @keyframes blink {
    0%, 98%, 100% { opacity: 1; }
    96% { opacity: 0; }
  }
</style>
