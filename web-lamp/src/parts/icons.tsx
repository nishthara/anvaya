/** The names of grey's icons. Flat, as if cut from the same paper as everything else. */
const PATHS = {
  back: <path d="M14.500 3.500L6 12l8.500 8.500 2.600-2.600L11.200 12l5.900-5.900z" />,
  play: <path d="M7 3.500l13.500 8.500L7 20.500z" />,
  stop: <path d="M6 6h12v12H6z" />,
  microphone: (
    <path d="M12 2a3.800 3.800 0 013.800 3.800v5.400a3.800 3.800 0 01-7.600 0V5.800A3.800 3.800 0 0112 2zM4.500 11h2.600a4.900 4.900 0 009.800 0h2.600a7.500 7.500 0 01-6.200 7.300V22h-2.600v-3.700A7.500 7.500 0 014.500 11z" />
  ),
  pen: (
    <path d="M3.500 20.500l1.300-5.600L15.600 4.100l4.300 4.300L9.100 19.200zM16.800 2.900l1.600-1.200 4 4-1.300 1.500z" />
  ),
  picture: <path fillRule="evenodd" d="M2 5h5l2-2.500h6L17 5h5v15H2zM12 8a4.500 4.500 0 100 9 4.500 4.500 0 000-9z" />,
  page: <path fillRule="evenodd" d="M5 2h9l5 5v15H5zM8 10v2h8v-2zM8 14.500v2h8v-2z" />,
  lock: (
    <path
      fillRule="evenodd"
      d="M4.500 10H7V7.500a5 5 0 0110 0V10h2.500v11h-15zM9.500 10h5V7.500a2.500 2.500 0 00-5 0z"
    />
  ),
  globe: (
    <path
      fillRule="evenodd"
      d="M12 2a10 10 0 100 20 10 10 0 000-20zM12 4.300c1.600 1.900 2.500 4.600 2.500 7.700s-.900 5.800-2.500 7.700c-1.600-1.900-2.500-4.600-2.500-7.700s.900-5.800 2.500-7.700zM8.300 5.300C7.500 7.200 7 9.500 7 12s.500 4.800 1.300 6.700a7.700 7.700 0 010-13.400zM15.700 5.300a7.700 7.700 0 010 13.400c.800-1.900 1.300-4.200 1.300-6.700s-.500-4.800-1.300-6.700z"
    />
  ),
  home: <path d="M12 2.500L22 11.500 20.300 13.400 19 12.200V21h-5v-6h-4v6H5v-8.800L3.700 13.400 2 11.500z" />,
  circles: (
    <path
      fillRule="evenodd"
      d="M12 2a10 10 0 100 20 10 10 0 000-20zM12 4.600a7.400 7.400 0 110 14.800 7.400 7.400 0 010-14.800zM12 8a4 4 0 100 8 4 4 0 000-8z"
    />
  ),
}

export function Icon({ name }: { name: keyof typeof PATHS }) {
  return (
    <svg className="cut-out" viewBox="0 0 24 24" aria-hidden="true">
      {PATHS[name]}
    </svg>
  )
}
