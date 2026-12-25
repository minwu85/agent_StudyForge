import { Menu, Moon, Search, Sun } from 'lucide-react'
import { Suspense, useEffect, useRef, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigationType } from 'react-router-dom'
import { useTheme } from '../../hooks/useTheme'
import { useUnreadCount } from '../../lib/useUnreadCount'
import type { Theme } from '../../lib/theme'
import { LeafDecoration } from '../common/LeafDecoration'
import { ACCENTS } from '../ui/accents'
import { BrandMark } from '../ui/BrandMark'
import { ErrorBoundary } from '../ui/ErrorBoundary'
import { CommandPalette } from './CommandPalette'
import { MessageBell } from './MessageBell'
import { MobileMenu } from './MobileMenu'
import { UserMenu } from './UserMenu'
import { ThemeProvider } from './ThemeProvider'
import { MOBILE_TABS, NAV_GROUPS, pageName, titleFor, type NavItem } from './navigation'

/** One sidebar link: a tinted icon in the section's colour, and a bar beside it while it is the current page. */
function NavItemLink({ to, label, icon: Icon, end, accent }: NavItem) {
  const colours = ACCENTS[accent]
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        `group relative flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
          isActive ? colours.active : 'text-stone-600 hover:bg-stone-100 hover:text-stone-900'
        }`
      }
    >
      {({ isActive }) => (
        <>
          {isActive && <span aria-hidden="true" className={`absolute inset-y-2 -left-3 w-1 rounded-r-full ${colours.bar}`} />}
          <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${colours.chip}`}>
            <Icon className="h-4 w-4" aria-hidden="true" />
          </span>
          {label}
        </>
      )}
    </NavLink>
  )
}

/** The phone's bottom bar: four main places and a button for everything else. */
function BottomBar({ onMore }: { onMore: () => void }) {
  const tab =
    'flex flex-1 flex-col items-center gap-0.5 rounded-lg px-2 py-1.5 text-[11px] font-medium text-stone-600 aria-[current=page]:text-leaf-800'
  return (
    <nav
      aria-label="Main (mobile)"
      className="md:hidden fixed bottom-0 inset-x-0 z-20 flex items-stretch gap-1 border-t border-stone-200 bg-white px-2 pb-[max(0.25rem,env(safe-area-inset-bottom))] pt-1"
    >
      {MOBILE_TABS.map(({ to, label, icon: Icon, end }) => (
        <NavLink key={to} to={to} end={end} className={tab}>
          <Icon className="h-5 w-5" aria-hidden="true" />
          {label}
        </NavLink>
      ))}
      <button onClick={onMore} className={tab}>
        <Menu className="h-5 w-5" aria-hidden="true" />
        More
      </button>
    </nav>
  )
}

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)
const SHORTCUT = isMac ? '⌘K' : 'Ctrl K'

function SearchButton({ onClick, className = '' }: { onClick: () => void; className?: string }) {
  return (
    <button
      onClick={onClick}
      aria-label="Search pages and actions"
      aria-keyshortcuts="Control+K Meta+K"
      className={`flex items-center gap-2 rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-sm text-stone-500 hover:border-leaf-300 hover:text-stone-800 ${className}`}
    >
      <Search className="h-4 w-4" aria-hidden="true" />
      <span className="hidden sm:inline">Search</span>
      <kbd className="hidden sm:inline rounded border border-stone-200 px-1.5 py-0.5 text-[10px] text-stone-500">
        {SHORTCUT}
      </kbd>
    </button>
  )
}

function ThemeToggle({ theme, onToggle }: { theme: Theme; onToggle: () => void }) {
  const Icon = theme === 'dark' ? Sun : Moon
  return (
    <button
      onClick={onToggle}
      aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
      className="flex h-9 w-9 items-center justify-center rounded-lg border border-stone-200 bg-white text-stone-500 hover:border-leaf-300 hover:text-stone-800"
    >
      <Icon className="h-4 w-4" aria-hidden="true" />
    </button>
  )
}

function Shell() {
  const { pathname } = useLocation()
  const { theme, toggle: toggleTheme } = useTheme()
  const unread = useUnreadCount()
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)

  // The browser names and announces a page only when it loads one, so a change of page is named and said here.
  useEffect(() => {
    document.title = `${pageName(pathname)} · StudyForge`
  }, [pathname])
  // Nothing is said about the page that was loaded: the browser has just said it.
  const [shown, setShown] = useState({ path: pathname, moved: false })
  if (shown.path !== pathname) setShown({ path: pathname, moved: true })

  // A new page starts at the top. Going back leaves the position to the browser.
  const navigationType = useNavigationType()
  const lastPath = useRef(pathname)
  const main = useRef<HTMLElement>(null)
  useEffect(() => {
    if (lastPath.current === pathname) return
    lastPath.current = pathname
    if (navigationType !== 'POP') window.scrollTo(0, 0)
    // A link inside the old page went with it, leaving focus nowhere. One that is still there keeps it.
    if (document.activeElement === document.body) main.current?.focus({ preventScroll: true })
  }, [pathname, navigationType])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPaletteOpen((open) => !open)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  return (
    <div className="min-h-screen flex bg-stone-50">
      <a
        href="#main"
        onClick={(e) => {
          e.preventDefault() // the address stays as it is
          main.current?.focus()
        }}
        className="sr-only rounded-lg bg-white text-sm font-semibold text-leaf-800 shadow-(--shadow-card) focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:px-4 focus:py-2"
      >
        Skip to main content
      </a>
      <p aria-live="polite" data-testid="page-announcer" className="sr-only">
        {shown.moved ? `${pageName(pathname)} page` : ''}
      </p>
      <aside className="hidden md:flex md:w-64 md:shrink-0 md:flex-col md:sticky md:top-0 md:h-screen border-r border-stone-200 bg-white">
        <NavLink to="/" className="flex items-center gap-3 px-6 py-5">
          <BrandMark />
          <span>
            <span className="block text-lg font-bold leading-tight text-stone-900">StudyForge</span>
            <span className="block text-[11px] text-stone-500">Learn, practise, improve</span>
          </span>
        </NavLink>
        <nav aria-label="Main" className="flex-1 px-6 space-y-4 overflow-y-auto">
          {NAV_GROUPS.map((group) => (
            <div key={group.title ?? 'home'} className="space-y-1">
              {group.title && (
                <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                  {group.title}
                </p>
              )}
              {group.items.map((item) => (
                <NavItemLink key={item.to} {...item} />
              ))}
            </div>
          ))}
        </nav>
        <div className="relative h-28 overflow-hidden">
          <LeafDecoration className="absolute inset-0 w-full h-full" />
        </div>
      </aside>

      <div className="md:hidden fixed top-0 inset-x-0 z-20 bg-white border-b border-stone-200">
        <div className="flex items-center justify-between gap-2 px-4 py-2.5">
          <div className="flex items-center gap-2">
            <BrandMark className="h-8 w-8" />
            <span className="font-bold text-stone-900">StudyForge</span>
          </div>
          <div className="flex items-center gap-2">
            {/* The narrowest phones have no room for four: the theme is still in Settings, which search finds. */}
            <span className="max-[359px]:hidden">
              <ThemeToggle theme={theme} onToggle={toggleTheme} />
            </span>
            <SearchButton onClick={() => setPaletteOpen(true)} />
            <MessageBell unread={unread} />
            <UserMenu />
          </div>
        </div>
      </div>

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="hidden md:flex sticky top-0 z-10 items-center justify-between border-b border-stone-200 bg-stone-50/90 px-10 py-3 backdrop-blur">
          <div className="flex items-baseline gap-3">
            <p className="text-sm font-semibold text-stone-800">{titleFor(pathname)}</p>
            <time dateTime={new Date().toISOString().slice(0, 10)} className="hidden lg:block text-xs text-stone-500">
              {new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}
            </time>
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle theme={theme} onToggle={toggleTheme} />
            <SearchButton onClick={() => setPaletteOpen(true)} />
            <MessageBell unread={unread} />
            <UserMenu />
          </div>
        </header>

        <main id="main" ref={main} tabIndex={-1} className="flex-1 pt-20 pb-24 md:pt-8 md:pb-8 px-4 py-8 md:px-10">
          <div className="max-w-5xl mx-auto w-full">
            {/* Keyed by the path, so the fade runs on every new page. A change of query string alone keeps the page. */}
            <div key={pathname} className="motion-page">
              <ErrorBoundary>
                <Suspense
                  fallback={
                    <p role="status" className="motion-late text-sm text-stone-500">
                      Loading the page…
                    </p>
                  }
                >
                  <Outlet />
                </Suspense>
              </ErrorBoundary>
            </div>
          </div>
        </main>
      </div>

      <BottomBar onMore={() => setMenuOpen(true)} />
      {menuOpen && <MobileMenu onClose={() => setMenuOpen(false)} />}
      {paletteOpen && <CommandPalette onClose={() => setPaletteOpen(false)} />}
    </div>
  )
}

export function Layout() {
  return (
    <ThemeProvider>
      <Shell />
    </ThemeProvider>
  )
}
