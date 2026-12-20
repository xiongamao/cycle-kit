export interface GearingStageDefsIds {
  halo: string
  grid: string
  nodeGlow: string
  envelopeFill: string
}

export function gearingStageDefsIds(idPrefix: string): GearingStageDefsIds {
  return {
    halo: `${idPrefix}-halo`,
    grid: `${idPrefix}-grid`,
    nodeGlow: `${idPrefix}-node-glow`,
    envelopeFill: `${idPrefix}-envelope-fill`,
  }
}

export interface GearingStageDefsProps {
  ids: GearingStageDefsIds
}

export function GearingStageDefs({ ids }: GearingStageDefsProps) {
  return (
    <defs>
      <radialGradient id={ids.halo} cx="52%" cy="44%" r="66%">
        <stop offset="0" stopColor="#294238" stopOpacity={0.48} />
        <stop offset="1" stopColor="#121a17" stopOpacity={0} />
      </radialGradient>

      <pattern id={ids.grid} width={40} height={40} patternUnits="userSpaceOnUse">
        <path
          d="M 40 0 L 0 0 0 40"
          fill="none"
          stroke="#26372f"
          strokeWidth={0.7}
          opacity={0.5}
        />
      </pattern>

      <radialGradient id={ids.nodeGlow}>
        <stop offset="0" stopColor="#c9f56a" stopOpacity={0.55} />
        <stop offset="1" stopColor="#c9f56a" stopOpacity={0} />
      </radialGradient>

      <linearGradient id={ids.envelopeFill} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#93a89f" stopOpacity={0.2} />
        <stop offset="1" stopColor="#93a89f" stopOpacity={0.03} />
      </linearGradient>
    </defs>
  )
}
