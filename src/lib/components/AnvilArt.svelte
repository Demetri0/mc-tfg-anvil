<script lang="ts">
  /** Decorative anvil with a glowing ingot and sparks for the welcome screen. */
  let { size = 160 }: { size?: number } = $props()
</script>

<svg class="anvil" width={size} height={size * 0.75} viewBox="0 0 128 96" aria-hidden="true">
  <defs>
    <linearGradient id="anvil-hot" x1="0" x2="1">
      <stop offset="0" stop-color="#d8401a" />
      <stop offset=".55" stop-color="#f28a24" />
      <stop offset="1" stop-color="#fff4c8" />
    </linearGradient>
    <linearGradient id="anvil-iron" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#6b717b" />
      <stop offset="1" stop-color="#2e333b" />
    </linearGradient>
    <filter id="anvil-glow" x="-50%" y="-80%" width="200%" height="260%">
      <feGaussianBlur stdDeviation="5" />
    </filter>
  </defs>
  <ellipse cx="68" cy="30" rx="30" ry="9" fill="#f28a24" opacity=".55" filter="url(#anvil-glow)" />
  <rect x="48" y="22" width="40" height="11" rx="3" fill="url(#anvil-hot)" />
  <path
    fill="url(#anvil-iron)"
    stroke="var(--line)"
    stroke-width="1.5"
    stroke-linejoin="round"
    d="M8 38 L30 34 H104 V54 H86 L82 70 L104 75 V88 H26 V75 L48 70 L44 54 H30 C19 54 12 47 8 38 Z"
  />
  <g class="sparks" fill="#f9cf55">
    <circle cx="60" cy="18" r="1.6" />
    <circle cx="76" cy="14" r="1.3" />
    <circle cx="90" cy="20" r="1.1" />
    <circle cx="52" cy="12" r="1" />
  </g>
</svg>

<style>
  .anvil {
    display: block;
    margin: 0 auto;
    overflow: visible;
  }
  @media (prefers-reduced-motion: no-preference) {
    .sparks circle {
      animation: spark 2.4s ease-out infinite;
    }
    .sparks circle:nth-child(2) {
      animation-delay: 0.6s;
    }
    .sparks circle:nth-child(3) {
      animation-delay: 1.2s;
    }
    .sparks circle:nth-child(4) {
      animation-delay: 1.8s;
    }
  }
  @keyframes spark {
    0% {
      transform: translate(0, 0);
      opacity: 0;
    }
    15% {
      opacity: 1;
    }
    100% {
      transform: translate(6px, -18px);
      opacity: 0;
    }
  }
</style>
