/**
 * The colours a section or tile can wear. Each accent is a whole set of class strings (never built by joining
 * pieces), so Tailwind finds them and the contrast guard in `test/contrast.test.ts` can read them. The dark theme
 * redefines the scales in `index.css`, so the same classes read correctly in both themes.
 */
export type Accent = 'leaf' | 'sky' | 'violet' | 'rose' | 'amber' | 'teal' | 'stone'

export interface AccentClasses {
  /** The tinted square that holds an icon. */
  chip: string
  /** A link or row that is selected. */
  active: string
  /** The thin indicator beside a selected link. */
  bar: string
  /** The border a tile takes on hover. */
  hover: string
}

export const ACCENTS: Record<Accent, AccentClasses> = {
  leaf: { chip: 'bg-leaf-100 text-leaf-800', active: 'bg-leaf-50 text-leaf-900', bar: 'bg-leaf-600', hover: 'hover:border-leaf-400' },
  sky: { chip: 'bg-sky-100 text-sky-800', active: 'bg-sky-50 text-sky-900', bar: 'bg-sky-600', hover: 'hover:border-sky-400' },
  violet: { chip: 'bg-violet-100 text-violet-800', active: 'bg-violet-50 text-violet-900', bar: 'bg-violet-600', hover: 'hover:border-violet-400' },
  rose: { chip: 'bg-rose-100 text-rose-800', active: 'bg-rose-50 text-rose-900', bar: 'bg-rose-600', hover: 'hover:border-rose-400' },
  amber: { chip: 'bg-amber-100 text-amber-800', active: 'bg-amber-50 text-amber-900', bar: 'bg-amber-600', hover: 'hover:border-amber-400' },
  teal: { chip: 'bg-teal-100 text-teal-800', active: 'bg-teal-50 text-teal-900', bar: 'bg-teal-600', hover: 'hover:border-teal-400' },
  stone: { chip: 'bg-stone-100 text-stone-800', active: 'bg-stone-100 text-stone-900', bar: 'bg-stone-600', hover: 'hover:border-stone-400' },
}
