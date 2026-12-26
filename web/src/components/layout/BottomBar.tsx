import { useState, useEffect, useRef } from 'react'
import { en } from '../../copy/en'

interface BottomBarProps {
  navigate: (path: string) => void
}

export function BottomBar({ navigate }: BottomBarProps) {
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
      >
        {en.nav.justMe}
      </button>
    </nav>
  )
}
