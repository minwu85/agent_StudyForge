import { Leaf, Moon, Search, Sun } from 'lucide-react'
import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useTheme } from '../../hooks/useTheme'
import type { Theme } from '../../lib/theme'
import { LeafDecoration } from '../common/LeafDecoration'
import { CommandPalette } from './CommandPalette'
import { ThemeProvider } from './ThemeProvider'
import { NAV_GROUPS, NAV_ITEMS, titleFor, type NavItem } from './navigation'

const linkClass = ({ isActive }: { isActive: boolean }) =>
  `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
    isActive ? 'bg-leaf-100 text-leaf-800' : 'text-stone-600 hover:bg-stone-100 hover:text-stone-900'
  }`

function NavItemLink({ to, label, icon: Icon, end }: NavItem) {
  return (
    <NavLink to={to} end={end} className={linkClass}>
      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
      {label}
    </NavLink>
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
  const [paletteOpen, setPaletteOpen] = useState(false)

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
      <aside className="hidden md:flex md:w-60 md:shrink-0 md:flex-col md:sticky md:top-0 md:h-screen border-r border-leaf-100 bg-white">
        <NavLink to="/" className="flex items-center gap-2 px-6 py-5">
          <Leaf className="h-6 w-6 text-leaf-600" aria-hidden="true" />
          <span className="font-semibold text-lg text-stone-900">StudyForge</span>
        </NavLink>
        <nav aria-label="Main" className="flex-1 px-3 space-y-4 overflow-y-auto">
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

      <div className="md:hidden fixed top-0 inset-x-0 z-20 bg-white border-b border-leaf-100">
        <div className="flex items-center justify-between gap-2 px-4 py-3">
          <div className="flex items-center gap-2">
            <Leaf className="h-5 w-5 text-leaf-600" aria-hidden="true" />
            <span className="font-semibold text-stone-900">StudyForge</span>
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle theme={theme} onToggle={toggleTheme} />
            <SearchButton onClick={() => setPaletteOpen(true)} />
          </div>
        </div>
        <nav aria-label="Main (mobile)" className="flex gap-1 px-3 pb-2 overflow-x-auto">
          {NAV_ITEMS.map((item) => (
            <NavItemLink key={item.to} {...item} />
          ))}
        </nav>
      </div>

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="hidden md:flex sticky top-0 z-10 items-center justify-between border-b border-stone-200 bg-stone-50/90 px-10 py-3 backdrop-blur">
          <p className="text-sm font-medium text-stone-500">{titleFor(pathname)}</p>
          <div className="flex items-center gap-2">
            <ThemeToggle theme={theme} onToggle={toggleTheme} />
            <SearchButton onClick={() => setPaletteOpen(true)} />
          </div>
        </header>

        <main className="flex-1 pt-28 md:pt-8 px-4 py-8 md:px-10">
          <div className="max-w-5xl mx-auto w-full">
            <Outlet />
          </div>
        </main>
      </div>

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
