import { Check } from 'lucide-react'
import { useEffect, type ReactNode } from 'react'
import { BrandMark } from '../ui/BrandMark'
import { ThemeProvider } from '../layout/ThemeProvider'

const POINTS = [
  'Quizzes and exam simulations from your own lecture material',
  'A tutor that adapts to the questions you get wrong',
  'Progress, goals and a mistakes notebook that stay yours',
]

/** The frame of the sign-in and register pages: a brand panel beside the form (the form alone on a phone). */
export function AuthShell({ title, subtitle, children, footer }: { title: string; subtitle: string; children: ReactNode; footer: ReactNode }) {
  // These pages sit outside the app layout, which names the browser's tab and provides the theme: they bring their own.
  useEffect(() => {
    document.title = `${title} · StudyForge`
  }, [title])
  return (
    <ThemeProvider>
      <div className="min-h-screen bg-stone-50 md:grid md:grid-cols-2">
        <aside className="relative hidden overflow-hidden bg-leaf-800 bg-linear-to-br from-leaf-800 via-leaf-700 to-emerald-700 p-12 text-white md:flex md:flex-col md:justify-between">
          <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-24 h-80 w-80 rounded-full bg-white/10" />
          <div aria-hidden="true" className="pointer-events-none absolute -bottom-28 -left-16 h-72 w-72 rounded-full bg-emerald-300/10" />
          <div className="relative flex items-center gap-3">
            <BrandMark className="h-10 w-10" />
            <span className="text-xl font-bold text-white [--on:emerald-700]">StudyForge</span>
          </div>
          <div className="relative max-w-md">
            <p className="text-3xl font-bold leading-tight tracking-tight text-white [--on:emerald-700]">
              Turn your lecture notes into practice that sticks.
            </p>
            <ul className="mt-8 space-y-3">
              {POINTS.map((point) => (
                <li key={point} className="flex items-start gap-3 text-sm text-white [--on:emerald-700]">
                  <Check className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  {point}
                </li>
              ))}
            </ul>
          </div>
          <p className="relative text-xs text-white [--on:emerald-700]">Your account is kept on the server this app runs on.</p>
        </aside>

        <main className="flex items-center justify-center px-4 py-10">
          <div className="animate-rise w-full max-w-sm">
            <div className="mb-8 flex items-center gap-2 md:hidden">
              <BrandMark className="h-9 w-9" />
              <span className="font-bold text-stone-900">StudyForge</span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-stone-900">{title}</h1>
            <p className="mt-1 text-sm text-stone-600">{subtitle}</p>
            <div className="mt-6">{children}</div>
            <p className="mt-6 text-sm text-stone-600">{footer}</p>
          </div>
        </main>
      </div>
    </ThemeProvider>
  )
}
