import type { ChildStory } from '@anvaya/shared'
import type { ReactNode } from 'react'

type Place = NonNullable<ChildStory['scenes'][number]['place']>

/** A coconut palm, leaning, from its foot. */
const palm = (x: number, size: number) => (
  <g transform={`translate(${String(x)} 200) scale(${String(size)} ${String(Math.abs(size))})`}>
    <path d="M-5 0Q-4-60 14-108L20-106Q8-60 7 0Z" />
    <path
      className="dim"
      d="M17-108Q-4-128-28-106Q-6-116 17-104ZM17-108Q2-142-22-138Q2-130 14-104ZM17-108Q20-144 44-146Q24-130 20-104ZM17-108Q42-128 60-104Q38-114 17-104ZM17-108Q42-108 46-82Q34-100 16-103Z"
    />
  </g>
)

const home = (
  <>
    <path d="M72 116H248V200H72Z" />
    <path className="dim" d="M160 44L270 122H50Z" />
    <path className="dim" d="M80 122H88V200H80ZM232 122H240V200H232ZM142 146H178V200H142Z" />
    <path className="dim" d="M100 146H124V170H100ZM196 146H220V170H196Z" />
    <path className="gap" d="M110 146V170M100 158H124M208 146V170M196 158H220M160 146V200" />
    <path className="gap" d="M136 66H184M114 82H206M91 98H229" />
  </>
)

const school = (
  <>
    <path d="M26 110H294V200H26Z" />
    <path className="dim" d="M18 98H302V112H18ZM130 98V68L160 46L190 68V98Z" />
    <path className="gap" d="M160 92V80M150 88Q151 70 160 70Q169 70 170 88Z" />
    <path className="dim" d="M142 200V152Q160 132 178 152V200Z" />
    <path className="dim" d="M42 130H68V160H42ZM84 130H110V160H84ZM210 130H236V160H210ZM252 130H278V160H252Z" />
    <path className="gap" d="M55 130V160M97 130V160M223 130V160M265 130V160" />
  </>
)

const street = (
  <>
    <path d="M8 122H74V200H8ZM92 134H146V200H92ZM246 118H312V200H246ZM184 138H232V200H184Z" />
    <path
      className="dim"
      d="M0 126L41 88L82 126ZM86 138L119 108L152 138ZM238 122L279 84L320 122ZM178 142L208 114L238 142Z"
    />
    <path className="dim" d="M32 156H50V200H32ZM112 164H126V200H112ZM270 154H288V200H270ZM202 168H214V200H202Z" />
    {palm(158, 0.86)}
  </>
)

const temple = (
  <>
    <path d="M58 158H262V200H58Z" />
    <path d="M92 158L104 124H216L228 158ZM106 122L115 92H205L214 122ZM117 90L125 62H195L203 90ZM127 60L133 40Q160 20 187 40L193 60Z" />
    <path className="dim" d="M88 152H232V160H88ZM102 118H218V125H102ZM113 87H207V93H113ZM123 57H197V63H123Z" />
    <path className="dim" d="M142 200V168Q160 146 178 168V200Z" />
    <path
      className="dim"
      d="M136 42Q129 34 138 30V25H140V30Q149 34 142 42ZM155 33Q146 23 159 19V11H161V19Q174 23 165 33ZM178 42Q171 34 180 30V25H182V30Q191 34 184 42Z"
    />
    <path
      className="dim"
      d="M152 146V136Q160 126 168 136V146ZM153 114V106Q160 97 167 106V114ZM154 83V76Q160 69 166 76V83Z"
    />
    <path className="gap" d="M118 144h16M186 144h16M126 110h14M180 110h14M134 78h10M176 78h10" />
  </>
)

const riverbank = (
  <>
    {palm(38, 1.1)}
    {palm(290, -0.86)}
    <path className="water" d="M-4 152Q80 142 160 150T324 148V210H-4Z" />
    <path className="ripple" d="M20 164h34M92 160h52M196 162h30M262 160h40M58 176h40M136 174h58M232 177h34" />
  </>
)

/** Far behind the people, in the colours of the light itself. All of them end at 200. */
export const PLACES: Record<Place, ReactNode> = { home, school, village_street: street, temple, riverbank }
