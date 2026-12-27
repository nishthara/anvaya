/** Drawn here, so that nobody real is in them. A phone turns each into a photo. */

const picture = (from: string, to: string, inside: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900">
    <linearGradient id="sky" x2="1" y2="1"><stop stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient>
    <rect width="1200" height="900" fill="url(#sky)"/>${inside}
  </svg>`

/** Somebody who smiles. `more` lies behind the face, and `jewels` on it. */
const face = (x: number, y: number, size: number, more: string, jewels = '') =>
  `<g transform="translate(${String(x)} ${String(y)}) scale(${String(size)})">${more}
    <path d="M-120 20C-140-150 140-150 120 20L118 60-118 60Z" fill="#2b1d18"/>
    <ellipse cy="25" rx="96" ry="112" fill="#b87a52"/>
    <path d="M-98 5C-110-150 110-150 98 5 50-55-40-60-98 5Z" fill="#2b1d18"/>
    <g fill="none" stroke-linecap="round" stroke-width="8">
      <path d="M-55 25q18-16 36 0M20 25q18-16 36 0" stroke="#2b1d18"/>
      <path d="M-38 72q38 42 76 0" stroke="#7c2f26"/>
    </g>
    <circle cy="-18" r="8" fill="#9f2a2a"/>${jewels}
  </g>`

const leaves = (x: number) =>
  [0, 1, 2, 3, 4]
    .map(
      (n) =>
        `<ellipse rx="22" ry="64" fill="${n % 2 ? '#5f8a55' : '#7ba46a'}" transform="translate(${String(x + n * 46)} ${String(645 + (n % 2) * 34)}) rotate(${String(n * 25 - 50)})"/>`,
    )
    .join('')

/** Beside his name. */
export const ARJUN = picture(
  '#cfe0ea',
  '#9fbfd1',
  `<path d="M300 900C310 640 890 640 900 900Z" fill="#33566b"/>
  <path d="M555 600h90v110h-90z" fill="#a96b45"/>${face(600, 420, 1.9, '')}`,
)

/** On the balcony, with tea. */
export const MEERA = picture(
  '#f7d9a8',
  '#eda574',
  `<circle cx="930" cy="210" r="100" fill="#fff2cf"/>
  <path d="M0 690h1200v210H0z" fill="#a8643f"/>${leaves(80)}${leaves(920)}
  <path d="M360 900C370 660 830 660 840 900Z" fill="#1f7a72"/>
  <path d="M430 900C520 690 700 660 790 800l50 100Z" fill="#d9a22f"/>
  <path d="M565 560h70v130h-70z" fill="#a96b45"/>
  ${face(
    ...([600, 430, 1.35] as const),
    '<path d="M80-20C190 40 150 230 120 330 90 260 110 110 70 60Z" fill="#2b1d18"/>',
    '<g fill="#e4b33c"><circle cx="-98" cy="62" r="9"/><circle cx="98" cy="62" r="9"/></g>',
  )}
  <rect x="700" y="735" width="110" height="100" rx="18" fill="#fbf4e6"/>
  <path d="M810 757q48 24 0 54" stroke="#fbf4e6" stroke-width="13" fill="none"/>`,
)

/** On the floor, with her blocks. */
export const KUTTIMA = picture(
  '#dfe9e0',
  '#b9d0c4',
  `<path d="M0 620h1200v280H0z" fill="#d8b98c"/>
  <ellipse cx="560" cy="800" rx="430" ry="70" fill="#c4583f"/>
  <ellipse cx="560" cy="800" rx="360" ry="52" fill="#e6b04c"/>
  <path d="M430 800C430 590 690 590 690 800Z" fill="#e2684a"/>
  <g fill="#b87a52"><ellipse cx="455" cy="800" rx="75" ry="34"/><ellipse cx="665" cy="800" rx="75" ry="34"/></g>
  ${face(560, 480, 1.3, '<g fill="#2b1d18"><circle cx="-95" cy="-95" r="42"/><circle cx="95" cy="-95" r="42"/></g>')}
  <rect x="820" y="720" width="100" height="100" rx="12" fill="#3f7f9a"/>
  <rect x="930" y="720" width="100" height="100" rx="12" fill="#e6b04c"/>
  <rect x="872" y="616" width="100" height="100" rx="12" fill="#5f8a55"/>`,
)

export const MANGOES = picture(
  '#cfe6ee',
  '#f6ecd0',
  `<path d="M0 700h1200v200H0z" fill="#8aa866"/><path d="M560 380h80v380h-80z" fill="#7a5436"/>
  <ellipse cx="600" cy="330" rx="360" ry="230" fill="#4f7d48"/>
  <ellipse cx="470" cy="270" rx="190" ry="140" fill="#639458"/>
  <g fill="#efa62f">
    <ellipse cx="380" cy="420" rx="36" ry="48"/><ellipse cx="500" cy="480" rx="36" ry="48"/>
    <ellipse cx="640" cy="440" rx="36" ry="48"/><ellipse cx="760" cy="400" rx="36" ry="48"/>
    <ellipse cx="700" cy="260" rx="36" ry="48"/><ellipse cx="450" cy="260" rx="36" ry="48"/>
  </g>`,
)
