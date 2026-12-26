export function EmptyCircles() {
  return (
    <div style={{ textAlign: 'center', padding: '24px 0 16px' }}>
      <svg
        viewBox="0 0 200 220"
        width="200"
        height="220"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        style={{ display: 'block', margin: '0 auto' }}
      >
        {/* Roots / lotus base */}
        <ellipse cx="100" cy="206" rx="32" ry="10" fill="#e8f0e9" stroke="#133e36" strokeWidth="2" />
        <path d="M80 206 Q100 192 120 206" fill="#e8f0e9" stroke="#133e36" strokeWidth="1.5" />
        <path d="M74 206 Q100 188 126 206" fill="none" stroke="#133e36" strokeWidth="1" />

        {/* Trunk */}
        <rect x="94" y="142" width="12" height="64" rx="6" fill="#e8f0e9" stroke="#133e36" strokeWidth="2.5" />
        <path
          d="M97 152 L103 152 M97 162 L103 162 M97 172 L103 172 M97 182 L103 182 M97 192 L103 192"
          stroke="#b24d27"
          strokeWidth="1"
          strokeLinecap="round"
        />

        {/* Branches */}
        <path d="M100 182 Q73 172 50 160" stroke="#133e36" strokeWidth="4" strokeLinecap="round" />
        <path d="M100 162 Q76 148 58 132" stroke="#133e36" strokeWidth="3.5" strokeLinecap="round" />
        <path d="M100 182 Q127 172 150 160" stroke="#133e36" strokeWidth="4" strokeLinecap="round" />
        <path d="M100 162 Q124 148 142 132" stroke="#133e36" strokeWidth="3.5" strokeLinecap="round" />
        <path d="M100 142 L100 112" stroke="#133e36" strokeWidth="3.5" strokeLinecap="round" />

        {/* Leaf pairs on main branches */}
        <ellipse
          cx="72"
          cy="168"
          rx="9"
          ry="4.5"
          fill="#e8f0e9"
          stroke="#133e36"
          strokeWidth="1.5"
          transform="rotate(-25 72 168)"
        />
        <ellipse
          cx="128"
          cy="168"
          rx="9"
          ry="4.5"
          fill="#e8f0e9"
          stroke="#133e36"
          strokeWidth="1.5"
          transform="rotate(25 128 168)"
        />

        {/* Centre junction flower */}
        <circle cx="100" cy="142" r="5" fill="#b24d27" />
        <circle cx="100" cy="142" r="8" fill="none" stroke="#b24d27" strokeWidth="1" strokeDasharray="2 2" />

        {/* Person nodes */}
        {/* Bottom-left */}
        <circle cx="43" cy="155" r="19" fill="#faf8f0" stroke="#133e36" strokeWidth="2.5" />
        <circle cx="43" cy="150" r="6" fill="#b24d27" />
        <path d="M34 164 Q43 159 52 164" stroke="#133e36" strokeWidth="2" strokeLinecap="round" />
        <circle cx="37" cy="157" r="1.5" fill="#b24d27" />
        <circle cx="49" cy="157" r="1.5" fill="#b24d27" />

        {/* Upper-left */}
        <circle cx="52" cy="126" r="19" fill="#faf8f0" stroke="#133e36" strokeWidth="2.5" />
        <circle cx="52" cy="121" r="6" fill="#b24d27" />
        <path d="M43 135 Q52 130 61 135" stroke="#133e36" strokeWidth="2" strokeLinecap="round" />
        <circle cx="46" cy="128" r="1.5" fill="#b24d27" />
        <circle cx="58" cy="128" r="1.5" fill="#b24d27" />

        {/* Top-centre */}
        <circle cx="100" cy="105" r="21" fill="#faf8f0" stroke="#133e36" strokeWidth="2.5" />
        <circle cx="100" cy="100" r="7" fill="#b24d27" />
        <path d="M88 114 Q100 109 112 114" stroke="#133e36" strokeWidth="2" strokeLinecap="round" />
        <circle cx="93" cy="107" r="1.5" fill="#b24d27" />
        <circle cx="107" cy="107" r="1.5" fill="#b24d27" />

        {/* Upper-right */}
        <circle cx="148" cy="126" r="19" fill="#faf8f0" stroke="#133e36" strokeWidth="2.5" />
        <circle cx="148" cy="121" r="6" fill="#b24d27" />
        <path d="M139 135 Q148 130 157 135" stroke="#133e36" strokeWidth="2" strokeLinecap="round" />
        <circle cx="142" cy="128" r="1.5" fill="#b24d27" />
        <circle cx="154" cy="128" r="1.5" fill="#b24d27" />

        {/* Bottom-right */}
        <circle cx="157" cy="155" r="19" fill="#faf8f0" stroke="#133e36" strokeWidth="2.5" />
        <circle cx="157" cy="150" r="6" fill="#b24d27" />
        <path d="M148 164 Q157 159 166 164" stroke="#133e36" strokeWidth="2" strokeLinecap="round" />
        <circle cx="151" cy="157" r="1.5" fill="#b24d27" />
        <circle cx="163" cy="157" r="1.5" fill="#b24d27" />

        {/* Madhubani accent dots - corners */}
        <circle cx="22" cy="40" r="4" fill="#b24d27" opacity="0.35" />
        <circle cx="178" cy="40" r="4" fill="#b24d27" opacity="0.35" />
        <circle cx="14" cy="60" r="2.5" fill="#133e36" opacity="0.25" />
        <circle cx="186" cy="60" r="2.5" fill="#133e36" opacity="0.25" />

        {/* Top crown / sun motif */}
        <path d="M100 18 L103 8 L100 14 L97 8z" fill="#b24d27" opacity="0.5" />
        <path d="M88 24 L80 16 L86 22 L82 30z" fill="#b24d27" opacity="0.4" />
        <path d="M112 24 L120 16 L114 22 L118 30z" fill="#b24d27" opacity="0.4" />
        <circle cx="100" cy="22" r="6" fill="#e8f0e9" stroke="#b24d27" strokeWidth="1.5" />
        <circle cx="100" cy="22" r="2.5" fill="#b24d27" />
      </svg>

      <p style={{ color: 'var(--soft-ink)', fontSize: '0.9rem', marginTop: 12 }}>Your circles will appear here.</p>
    </div>
  )
}
