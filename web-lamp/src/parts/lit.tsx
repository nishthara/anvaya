import type { ReactNode } from 'react'

/** The moon of the teaser, which is the lamp once one is at home. */
export function Moon({ x, y, r }: { x: number; y: number; r: number }) {
  return (
    <g transform={`translate(${String(x)} ${String(y)}) scale(${String(r / 100)})`}>
      <circle className="moon" r="100" />
      <g className="craters">
        <circle cx="-46" cy="-44" r="15" />
        <circle cx="-66" cy="8" r="7" />
        <circle cx="52" cy="-58" r="9" />
        <circle cx="70" cy="14" r="13" />
      </g>
    </g>
  )
}

export function Stars() {
  return (
    <g className="stars">
      <circle cx="4" cy="52" r="2.500" />
      <circle cx="38" cy="4" r="1.800" />
      <circle cx="318" cy="16" r="2.200" />
      <circle cx="352" cy="74" r="1.800" />
      <circle cx="-120" cy="30" r="2.200" />
      <circle cx="-300" cy="90" r="2" />
      <circle cx="520" cy="40" r="2.400" />
      <circle cx="700" cy="110" r="1.800" />
    </g>
  )
}

/** Somebody in front of the one light of this page, standing on a hill. */
export function Lit({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <svg
      className="lit"
      viewBox="0 0 360 330"
      preserveAspectRatio="xMidYMax meet"
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
    >
      <Stars />
      <path
        className="far-hill"
        d="M-900 330V262Q-420 176-120 262Q20 300 180 280Q340 262 470 230Q800 160 1260 262V330Z"
      />
      <Moon x={180} y={166} r={150} />
      <path className="near-hill" d="M-900 330V300Q-300 250 -40 292Q180 318 400 288Q700 250 1260 300V330Z" />
      <path className="hill-line" d="M-900 332Q180 262 1260 332V340H-900Z" />
      {children}
    </svg>
  )
}

/** Nothing new: a thin moon, and a lamp that nobody has lit yet. */
export function QuietNight() {
  return (
    <svg className="lit low" viewBox="0 0 360 212" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
      <path className="moon" d="M268 22a62 62 0 10 34 106a72 72 0 01-34-106z" />
      <Stars />
      <path className="near-hill" d="M-900 214Q180 120 1260 214V216H-900Z" />
      <g transform="translate(180 176)">
        <path className="lamp-body" d="M-46-26H46Q40-6 14-3V8H24V16H-24V8H-14V-3Q-40-6-46-26Z" />
        <path className="wick" d="M0-58Q15-42 0-28Q-15-42 0-58Z" />
      </g>
    </svg>
  )
}
