export interface StageDefsIds {
  frameGradient: string
  riderGradient: string
  saddleGradient: string
  contactShadow: string
  stageHalo: string
  stageGrid: string
  softGlow: string
  frameShadow: string
}

export function stageDefsIds(idPrefix: string): StageDefsIds {
  return {
    frameGradient: `${idPrefix}-frame-gradient`,
    riderGradient: `${idPrefix}-rider-gradient`,
    saddleGradient: `${idPrefix}-saddle-gradient`,
    contactShadow: `${idPrefix}-contact-shadow`,
    stageHalo: `${idPrefix}-stage-halo`,
    stageGrid: `${idPrefix}-stage-grid`,
    softGlow: `${idPrefix}-soft-glow`,
    frameShadow: `${idPrefix}-frame-shadow`,
  }
}

export interface StageDefsProps {
  idPrefix: string
}

export function StageDefs({ idPrefix }: StageDefsProps) {
  const ids = stageDefsIds(idPrefix)

  return (
    <defs>
      <linearGradient
        id={ids.frameGradient}
        gradientUnits="userSpaceOnUse"
        x1={330}
        y1={180}
        x2={850}
        y2={700}
      >
        <stop offset="0" stopColor="#78baff" />
        <stop offset="0.5" stopColor="#338ced" />
        <stop offset="1" stopColor="#2370cd" />
      </linearGradient>

      <linearGradient
        id={ids.riderGradient}
        gradientUnits="userSpaceOnUse"
        x1={540}
        y1={100}
        x2={780}
        y2={680}
      >
        <stop offset="0" stopColor="#ffc5a8" />
        <stop offset="0.35" stopColor="#ed8050" />
        <stop offset="0.7" stopColor="#e76624" />
        <stop offset="1" stopColor="#b94318" />
      </linearGradient>

      <linearGradient id={ids.saddleGradient} x1={0} y1={0} x2={0} y2={1}>
        <stop offset="0" stopColor="#829aa4" />
        <stop offset="0.35" stopColor="#405760" />
        <stop offset="1" stopColor="#17272c" />
      </linearGradient>

      <radialGradient id={ids.contactShadow}>
        <stop offset="0" stopColor="#020604" stopOpacity={0.62} />
        <stop offset="1" stopColor="#020604" stopOpacity={0} />
      </radialGradient>

      <radialGradient id={ids.stageHalo} cx="55%" cy="42%" r="62%">
        <stop offset="0" stopColor="#294238" stopOpacity={0.48} />
        <stop offset="1" stopColor="#121a17" stopOpacity={0} />
      </radialGradient>

      <pattern id={ids.stageGrid} width={40} height={40} patternUnits="userSpaceOnUse">
        <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#26372f" strokeWidth={0.7} opacity={0.58} />
      </pattern>

      <filter id={ids.softGlow} x="-60%" y="-60%" width="220%" height="220%">
        <feGaussianBlur stdDeviation={7} />
      </filter>

      <filter id={ids.frameShadow} x="-30%" y="-30%" width="160%" height="160%">
        <feDropShadow dx={0} dy={5} stdDeviation={5} floodColor="#050907" floodOpacity={0.45} />
      </filter>
    </defs>
  )
}
