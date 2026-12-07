import {
  BarChart3,
  Bot,
  ClipboardList,
  Code,
  FileText,
  GraduationCap,
  History,
  Home as HomeIcon,
  Layers,
  NotebookPen,
  Settings as SettingsIcon,
  Sparkles,
  Upload,
  type LucideIcon,
} from 'lucide-react'

export interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  end: boolean
}

export interface NavGroup {
  title: string | null
  items: NavItem[]
}

/** The sidebar, in reading order. The mobile bar shows the same links flat. */
export const NAV_GROUPS: NavGroup[] = [
  { title: null, items: [{ to: '/', label: 'Home', icon: HomeIcon, end: true }] },
  {
    title: 'Learn',
    items: [
      { to: '/assistant', label: 'Assistant', icon: Bot, end: false },
      { to: '/documents', label: 'Documents', icon: FileText, end: false },
      { to: '/study', label: 'Study', icon: Sparkles, end: false },
      { to: '/tutor', label: 'Tutor', icon: GraduationCap, end: false },
    ],
  },
  {
    title: 'Practice',
    items: [
      { to: '/topics', label: 'Topics', icon: Layers, end: false },
      { to: '/quiz/setup', label: 'Quiz', icon: ClipboardList, end: false },
      { to: '/mistakes', label: 'Mistakes', icon: NotebookPen, end: false },
      { to: '/coding', label: 'Coding', icon: Code, end: false },
    ],
  },
  {
    title: 'Track',
    items: [
      { to: '/history', label: 'History', icon: History, end: false },
      { to: '/progress', label: 'Progress', icon: BarChart3, end: false },
    ],
  },
  { title: 'Preferences', items: [{ to: '/settings', label: 'Settings', icon: SettingsIcon, end: false }] },
]

export const NAV_ITEMS: NavItem[] = NAV_GROUPS.flatMap((group) => group.items)

export interface Command {
  label: string
  to: string
  icon: LucideIcon
  /** Extra words that should find this command, so "pdf" finds "Upload a document". */
  keywords: string
}

export const COMMANDS: Command[] = [
  ...NAV_ITEMS.map((item) => ({ label: `Go to ${item.label}`, to: item.to, icon: item.icon, keywords: item.label })),
  { label: 'Start a new quiz', to: '/quiz/setup', icon: ClipboardList, keywords: 'exam test practice timed' },
  { label: 'Generate practice questions', to: '/quiz/setup', icon: Sparkles, keywords: 'quiz agent create make' },
  { label: 'Upload a document', to: '/documents', icon: Upload, keywords: 'pdf notes lecture file add' },
  { label: 'Practice my mistakes', to: '/mistakes', icon: NotebookPen, keywords: 'wrong errors notebook review again retry' },
  { label: 'Review my past quizzes', to: '/history', icon: History, keywords: 'retake resume previous old' },
  { label: 'See my weak topics', to: '/progress', icon: BarChart3, keywords: 'memory mistakes recommendation' },
  { label: 'Change the theme or daily goal', to: '/settings', icon: SettingsIcon, keywords: 'dark light appearance goal preferences reset shortcuts' },
  { label: 'Browse what each topic covers', to: '/topics', icon: Layers, keywords: 'subjects content questions breakdown difficulty weeks' },
  { label: 'Run code against tests', to: '/coding', icon: Code, keywords: 'python programming sandbox' },
]

const TITLES: [prefix: string, title: string][] = [
  ['/quiz/setup', 'Quiz'],
  ['/results/', 'Results'],
  ['/quiz/', 'Exam'],
]

/** True when `pathname` is `prefix` itself or something under it, so "/historyx" is not "/history". */
function isUnder(pathname: string, prefix: string): boolean {
  const base = prefix.endsWith('/') ? prefix : `${prefix}/`
  return pathname === prefix || pathname.startsWith(base)
}

/** The heading shown in the top bar for a path. */
export function titleFor(pathname: string): string {
  if (pathname === '/') return 'Home'
  const special = TITLES.find(([prefix]) => isUnder(pathname, prefix))
  if (special) return special[1]
  const nav = NAV_ITEMS.find((item) => item.to !== '/' && isUnder(pathname, item.to))
  return nav?.label ?? 'StudyForge'
}

/** Every word typed must appear in the label or its keywords; an empty query lists everything. */
export function filterCommands(query: string): Command[] {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  if (words.length === 0) return COMMANDS
  return COMMANDS.filter((command) => {
    const haystack = `${command.label} ${command.keywords}`.toLowerCase()
    return words.every((word) => haystack.includes(word))
  })
}
