import { useState, useEffect, useRef } from 'react'
import { call } from '../../api/index'
import { en } from '../../copy/en'
import { CirclesIcon, CocoonIcon, HomeIcon } from '../ui/icons'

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

interface AccountCardProps {
  name: string
  onClose: () => void
  navigate: (path: string) => void
}

function AccountCard({ name, onClose, navigate }: AccountCardProps) {
  const [signingOut, setSigningOut] = useState(false)

  async function signOut() {
    setSigningOut(true)
    await call('signOut', {})
    navigate('/sign-in')
  }

  function go(path: string) {
    onClose()
    navigate(path)
  }

  return (
    <div className="account-card" role="dialog" aria-label="Account">
      <div className="account-card-top">
        <div className="account-card-avatar" style={{ background: faceColor(name) }} aria-hidden="true">
          {initials(name)}
        </div>
        <p className="account-card-name">{name}</p>
      </div>
      <div className="account-card-actions">
        <button
          type="button"
          className="account-card-item"
          onClick={() => {
            go('/cocoon')
          }}
        >
          <span className="account-card-item-icon" aria-hidden="true">
            <CocoonIcon />
          </span>
          {en.nav.addMemory}
        </button>
        <button
          type="button"
          className="account-card-item account-card-item--danger"
          disabled={signingOut}
          onClick={() => {
            void signOut()
          }}
        >
          <span className="account-card-item-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none">
              <path
                d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
              <polyline
                points="16 17 21 12 16 7"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <line x1="21" y1="12" x2="9" y2="12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </span>
          {signingOut ? 'Signing out…' : en.actions.signOut}
        </button>
      </div>
    </div>
  )
}

interface BottomBarProps {
  navigate: (path: string) => void
  currentPath?: string
}

function activeTabFor(path: string): 'home' | 'circles' | 'cocoon' | null {
  if (path === '/') return 'home'
  if (path.startsWith('/circles')) return 'circles'
  if (path === '/cocoon') return 'cocoon'
  return null
}

export function BottomBar({ navigate, currentPath = window.location.pathname }: BottomBarProps) {
  const activeTab = activeTabFor(currentPath)
  const [myName, setMyName] = useState<string | undefined>(undefined)
  const [actionsOpen, setActionsOpen] = useState(false)
  const [accountOpen, setAccountOpen] = useState(false)
  const actionsRef = useRef<HTMLDivElement>(null)
  const accountRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    void call('seeProfile', {}).then((res) => {
      if (res.ok) setMyName(res.data.name)
    })
  }, [])

  useEffect(() => {
    if (!actionsOpen && !accountOpen) return
    function handleClick(e: MouseEvent) {
      const target = e.target as Node
      if (actionsOpen && actionsRef.current !== null && !actionsRef.current.contains(target)) {
        setActionsOpen(false)
      }
      if (accountOpen && accountRef.current !== null && !accountRef.current.contains(target)) {
        setAccountOpen(false)
      }
    }
    document.addEventListener('click', handleClick)
    return () => {
      document.removeEventListener('click', handleClick)
    }
  }, [actionsOpen, accountOpen])

  function go(path: string) {
    setActionsOpen(false)
    setAccountOpen(false)
    navigate(path)
  }

  return (
    <nav className="bottom-bar" aria-label="Main navigation">
      <button
        type="button"
        className={`bottom-bar-btn${activeTab === 'home' ? ' bottom-bar-btn--active' : ''}`}
        onClick={() => {
          go('/')
        }}
      >
        <HomeIcon />
        <span className="bottom-bar-label">{en.nav.home}</span>
      </button>

      <button
        type="button"
        className={`bottom-bar-btn${activeTab === 'circles' ? ' bottom-bar-btn--active' : ''}`}
        onClick={() => {
          go('/circles')
        }}
      >
        <CirclesIcon />
        <span className="bottom-bar-label">{en.nav.circles}</span>
      </button>

      <div className="bottom-bar-center-wrap" ref={actionsRef}>
        {actionsOpen && (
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
          aria-expanded={actionsOpen}
          onClick={() => {
            setActionsOpen((prev) => !prev)
            setAccountOpen(false)
          }}
        >
          +
        </button>
      </div>

      <button
        type="button"
        className={`bottom-bar-btn${activeTab === 'cocoon' ? ' bottom-bar-btn--active' : ''}`}
        onClick={() => {
          go('/cocoon')
        }}
      >
        <CocoonIcon />
        <span className="bottom-bar-label">{en.nav.cocoon}</span>
      </button>

      <div className="bottom-bar-account-wrap" ref={accountRef}>
        {accountOpen && myName !== undefined && (
          <AccountCard
            name={myName}
            onClose={() => {
              setAccountOpen(false)
            }}
            navigate={navigate}
          />
        )}
        <button
          type="button"
          className="bottom-bar-btn bottom-bar-account-btn"
          aria-label="Account"
          aria-expanded={accountOpen}
          onClick={() => {
            if (myName !== undefined) {
              setAccountOpen((prev) => !prev)
              setActionsOpen(false)
            } else {
              go('/sign-in')
            }
          }}
        >
          {myName !== undefined ? (
            <span className="face face--sm" style={{ background: faceColor(myName) }} aria-hidden="true">
              <span className="face-initials">{initials(myName)}</span>
            </span>
          ) : (
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" aria-hidden="true">
              <circle cx="12" cy="8" r="4" stroke="currentColor" strokeWidth="1.8" />
              <path d="M4 20c0-4 3.58-7 8-7s8 3 8 7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
          )}
          <span className="bottom-bar-label">{en.nav.account}</span>
        </button>
      </div>
    </nav>
  )
}
