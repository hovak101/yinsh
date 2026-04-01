export function WoodBackground() {
  return (
    <div className="fixed inset-0 -z-10 wood-texture will-change-transform">
      <svg className="absolute inset-0 w-full h-full pointer-events-none opacity-50 dark:opacity-[0.15]" preserveAspectRatio="none"
        style={{ mixBlendMode: 'soft-light' }}>
        <filter id="globalWoodGrain">
          <feTurbulence type="fractalNoise" baseFrequency="0.02 0.5" numOctaves={5} seed={2}
            stitchTiles="stitch" result="fine" />
          <feTurbulence type="fractalNoise" baseFrequency="0.005 0.04" numOctaves={3} seed={7}
            stitchTiles="stitch" result="broad" />
          <feBlend in="fine" in2="broad" mode="multiply" result="combined" />
          <feColorMatrix type="saturate" values="0" in="combined" />
        </filter>
        <rect width="100%" height="100%" filter="url(#globalWoodGrain)" />
      </svg>
    </div>
  );
}
