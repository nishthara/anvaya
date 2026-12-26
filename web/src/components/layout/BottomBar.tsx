import { useState, useEffect, useRef } from 'react'
import { en } from '../../copy/en'

function faceColor(name: string): string {
  const hue = name.split('').reduce((acc, c) => acc + c.charCodeAt(0), 0) % 360
  return `hsl(${String(hue)}, 45%, 60%)`
}

function initials(name: string): string {
  return name
    .split(' ')
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase()
}

interface BottomBarProps {
  navigate: (path: string) => void
  myName?: string
}

export function BottomBar({ navigate, myName }: BottomBarProps) {
  const [open, setOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    function handleClick(e: MouseEvent) {
      if (wrapRef.current !== null && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('click', handleClick)
    return () => {
      document.removeEventListener('click', handleClick)
    }
  }, [open])

  function go(path: string) {
    setOpen(false)
    navigate(path)
  }

  return (
    <nav className="bottom-bar" aria-label="Main navigation">
      <button
        type="button"
        className="bottom-bar-btn"
        onClick={() => {
          go('/')
        }}
      >
        {en.nav.home}
      </button>

      <div className="bottom-bar-center-wrap" ref={wrapRef}>
        {open && (
          <div className="bottom-bar-menu" role="menu">
            <button
              type="button"
              className="bottom-bar-menu-item"
              role="menuitem"
              onClick={() => {
                go('/ask')
              }}
            >
              {en.nav.askQuestion}
            </button>
            <button
              type="button"
              className="bottom-bar-menu-item"
              role="menuitem"
              onClick={() => {
                go('/cocoon')
              }}
            >
              {en.nav.addMemory}
            </button>
            <button
              type="button"
              className="bottom-bar-menu-item"
              role="menuitem"
              onClick={() => {
                go('/circles')
              }}
            >
              {en.nav.newCircle}
            </button>
          </div>
        )}
        <button
          type="button"
          className="bottom-bar-center"
          aria-label="Open actions menu"
          aria-expanded={open}
          onClick={() => {
            setOpen((prev) => !prev)
          }}
        >
          +
        </button>
      </div>

      <button
        type="button"
        className="bottom-bar-btn"
        onClick={() => {
          go('/cocoon')
        }}
        aria-label={en.nav.justMe}
      >
        {myName !== undefined ? (
          <span
            className="face face--sm"
            style={{ background: faceColor(myName), display: 'inline-flex' }}
            aria-hidden="true"
          >
            <span className="face-initials">{initials(myName)}</span>
          </span>
        ) : (
          en.nav.justMe
        )}
      </button>
    </nav>
  )
}
