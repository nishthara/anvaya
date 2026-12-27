import type { ReactNode } from 'react'
import { Arm, at, EYE, FEET, GLASSES, Hairline, HEAD, Holes, Line } from './head'

/** What is on a head. Each goes with each body, and could be anybody's: neither a he nor a she, and of no age. */
const HEADS = {
  curls: (
    <>
      <path d="M22-41Q28-55 13-56Q7-64-4-60Q-15-64-20-54Q-31-50-28-39Q-34-30-26-23Q-26-13-15-13Q-11-20-10-27Q-6-38 4-42Q14-45 22-41Z" />
      <Hairline d="M18-40Q8-44 0-38Q-8-31-10-20" />
    </>
  ),
  parted: (
    <>
      <path d="M19-40Q8-58-8-55Q-24-50-23-28Q-22-20-12-20Q-10-36 4-43Q12-46 19-40Z" />
      <Hairline d="M18-42Q8-47-2-40Q-9-32-11-20" />
    </>
  ),
  bob: (
    <>
      <path d="M20-38Q16-62-4-60Q-32-58-27-22Q-26-8-13-8Q-14-24-6-36Q6-46 20-38Z" />
      <Hairline d="M17-41Q6-46-4-37Q-11-28-12-14" />
      {GLASSES}
    </>
  ),
  cap: (
    <>
      <path d="M-22-36Q-24-16-13-12L-9-32Z" />
      <path d="M-24-34Q-28-62 0-62Q20-61 21-42L38-38Q38-33 20-35Z" />
      <Line d="M-20-40Q0-48 20-41" />
    </>
  ),
  ringlets: (
    <>
      <path d="M21-42Q26-54 14-57Q10-68-2-63Q-14-70-21-59Q-33-57-30-44Q-39-36-31-27Q-35-16-24-12Q-18-5-12-13Q-14-26-5-37Q6-46 21-42Z" />
      <Holes d="M-24-22Q-26-46-4-54" apart={11} size={3.4} />
    </>
  ),
  topknot: (
    <>
      <circle cx="-14" cy="-64" r="12" />
      <path d="M20-39Q14-57-4-56Q-24-52-23-30Q-22-18-13-14Q-12-30-4-39Q8-46 20-39Z" />
      <Line d="M-19-54Q-13-50-6-55" />
    </>
  ),
}

/** What they wear, and what they do. A scarf or a bag may lie over the neck. */
const BODIES = {
  bag: (head: ReactNode) => (
    <>
      {FEET}
      <path d="M-12-82H4L2-6H-13ZM4-82H20L18-6H6Z" />
      <path d="M-17-158Q4-165 20-156L22-122L26-62Q4-55-24-62L-22-122Q-26-150-17-158Z" />
      <Holes d="M-19-68Q4-61 22-68" />
      <Line d="M8-156L9-118" width={1.6} />
      {head}
      <Line d="M-24-148L18-84" width={2.4} />
      <path d="M10-92L34-88L30-58L6-62Z" />
      <Line d="M12-78L30-75" />
      <Arm d="M-12-146L-28-116L-16-88" joints={[[-28, -116]]} />
      <Arm
        d="M14-146L40-132L50-162"
        joints={[
          [14, -146],
          [40, -132],
        ]}
      />
      <path d="M42-184h13v26h-13z" />
    </>
  ),
  shawl: (head: ReactNode) => (
    <>
      {FEET}
      <path d="M-10-60H18L20-6H-14Z" />
      <path d="M-16-156Q6-164 22-152Q38-120 34-52L14-40L-34-50Q-34-130-16-156Z" />
      <Holes d="M-29-58L13-49L29-59" />
      <Line d="M20-150Q0-120-24-104" />
      <Line d="M24-138Q6-104-26-84" width={1.6} />
      {head}
      <Arm d="M16-122L38-104L30-92" joints={[[38, -104]]} />
    </>
  ),
  book: (head: ReactNode) => (
    <>
      {FEET}
      <path d="M-12-70H4L2-6H-13ZM4-70H20L18-6H6Z" />
      <path d="M-18-158Q4-166 20-156L24-110L30-48Q4-40-28-48L-22-110Q-28-150-18-158Z" />
      <Holes d="M-23-55Q4-47 26-55" />
      <Holes d="M9-140L11-72" apart={13} size={2.6} />
      {head}
      <path d="M-20-166Q2-152 22-162L24-148Q2-140-22-152ZM-20-156L-8-152L-16-104L-32-108Z" />
      <Line d="M-20-160Q2-147 22-156" />
      <Line d="M-29-112L-16-109" />
      <Arm d="M14-140L34-108L52-122" joints={[[34, -108]]} />
      <path d="M44-142L64-150V-116L44-108ZM68-150L86-140V-106L68-116Z" />
    </>
  ),
  jacket: (head: ReactNode) => (
    <>
      {FEET}
      <path d="M-13-92H4L2-6H-13ZM4-92H21L18-6H6Z" />
      <path d="M-20-156Q4-166 24-154L27-122L25-84Q4-78-22-84L-25-122Q-30-148-20-156Z" />
      <Line d="M6-158L7-84" />
      <Line d="M12-112H22" />
      <Line d="M-18-90Q4-84 21-90" width={1.6} />
      {head}
      <Arm d="M-14-144L-32-116L-22-90" joints={[[-32, -116]]} />
      <Arm d="M16-144L46-142L58-176" joints={[[46, -142]]} />
      <path d="M52-178Q48-194 53-197Q57-196 57-188L62-200Q67-199 65-188Q74-190 71-182L62-170Z" />
    </>
  ),
  cup: (head: ReactNode) => (
    <>
      {FEET}
      <path d="M-12-80H4L2-6H-13ZM4-80H20L18-6H6Z" />
      <path d="M-19-157Q4-165 22-155L26-118L28-70Q4-62-26-70L-23-118Q-28-148-19-157Z" />
      <Line d="M-22-128Q4-120 25-128" />
      <Line d="M-23-112Q4-104 26-112" />
      <Line d="M-24-96Q4-88 27-96" />
      {head}
      <Arm d="M14-142L38-116L46-142" joints={[[38, -116]]} />
      <path d="M40-162H62L59-140H43Z" />
      <path d="M61-158q10 1 8 8q-2 6-9 5" fill="none" stroke="currentColor" strokeWidth="4" />
    </>
  ),
  umbrella: (head: ReactNode) => (
    <>
      {FEET}
      <path d="M-10-66H16L19-6H-13Z" />
      <path d="M-17-158Q4-165 20-156L23-116L36-58Q4-48-32-58L-21-116Q-26-150-17-158Z" />
      <Holes d="M-26-65Q4-55 31-65" />
      <Holes d="M-19-112Q4-104 21-112" />
      {head}
      <Arm d="M14-142L36-114L54-122" joints={[[36, -114]]} />
      <path d="M55-126V-8" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
      <path d="M55-134q0-9 8-9q7 0 7 7" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
      <path d="M51-110H59L64-40L55-14L46-40Z" />
    </>
  ),
}

export interface Anybody {
  head: keyof typeof HEADS
  body: keyof typeof BODIES
}

export const drawAnybody = ({ head, body }: Anybody) =>
  BODIES[body](
    at(
      5,
      -159,
      <>
        {HEAD}
        {HEADS[head]}
        {EYE}
      </>,
    ),
  )
