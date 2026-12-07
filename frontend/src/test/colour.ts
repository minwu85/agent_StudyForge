/**
 * Colour maths for the contrast test: reads Tailwind's own theme file (so the numbers are the ones the browser uses,
 * not a copy that could drift) plus this project's `index.css`, resolves a colour class in the light or the dark
 * theme, and computes the WCAG contrast ratio between two colours.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const ROOT = resolve(__dirname, '../..')
const tailwindThemeCss = readFileSync(resolve(ROOT, 'node_modules/tailwindcss/theme.css'), 'utf8')
const indexCss = readFileSync(resolve(ROOT, 'src/index.css'), 'utf8')

export type Rgb = [number, number, number] // 0 to 1, gamma-encoded sRGB

function srgbEncode(linear: number): number {
  const v = Math.max(0, Math.min(1, linear))
  return v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055
}

export function parseColour(value: string): Rgb {
  const text = value.trim().toLowerCase()
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/.exec(text)
  if (hex) {
    const digits = hex[1].length === 3 ? hex[1].split('').map((d) => d + d).join('') : hex[1]
    return [0, 2, 4].map((i) => parseInt(digits.slice(i, i + 2), 16) / 255) as Rgb
  }
  const oklch = /^oklch\(\s*([\d.]+)%\s+([\d.]+)\s+([\d.]+)/.exec(text)
  if (oklch) {
    const L = Number(oklch[1]) / 100
    const C = Number(oklch[2])
    const h = (Number(oklch[3]) * Math.PI) / 180
    const a = C * Math.cos(h)
    const b = C * Math.sin(h)
    const l = Math.pow(L + 0.3963377774 * a + 0.2158037573 * b, 3)
    const m = Math.pow(L - 0.1055613458 * a - 0.0638541728 * b, 3)
    const s = Math.pow(L - 0.0894841775 * a - 1.291485548 * b, 3)
    return [
      srgbEncode(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
      srgbEncode(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
      srgbEncode(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
    ]
  }
  throw new Error(`Cannot parse the colour "${value}"`)
}

function luminance([r, g, b]: Rgb): number {
  const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4))
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}

/** WCAG 2 contrast ratio, 1 (none) to 21 (black on white). */
export function contrast(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

function variablesIn(css: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const match of css.matchAll(/--color-([a-z0-9-]+):\s*([^;]+);/g)) out[match[1]] = match[2].trim()
  return out
}

const tailwindTheme = variablesIn(tailwindThemeCss)

const lightVariables = { ...tailwindTheme, ...variablesIn(indexCss.slice(0, indexCss.indexOf("[data-theme='dark']"))) }

const darkBlock = /\[data-theme='dark'\]\s*\{([^}]*)\}/.exec(indexCss)?.[1] ?? ''
const darkVariables = { ...lightVariables, ...variablesIn(darkBlock) }

/** `.text-leaf-700 { color: ... }` style rules under [data-theme='dark'], keyed by the class they replace. */
function darkClassOverrides(): Record<string, string> {
  const out: Record<string, string> = {}
  for (const rule of indexCss.matchAll(/\[data-theme='dark'\]\s+([^{]+)\{([^}]*)\}/g)) {
    const value = /(?:background-)?color:\s*(#[0-9a-fA-F]{3,6})\s*;/.exec(rule[2])?.[1]
    if (!value) continue
    for (const selector of rule[1].split(',')) {
      const name = /^\s*(?:\[data-theme='dark'\]\s+)?\.([^\s:{]+(?:\\[/:][^\s:{]*)*)\s*$/.exec(selector.trim())?.[1]
      if (name) out[name.replace(/\\/g, '')] = value
    }
  }
  return out
}

const darkOverrides = darkClassOverrides()

export type Theme = 'light' | 'dark'

/** The colour a token such as `stone-500` or `white` has in a theme, or null for a token with no colour. */
export function tokenColour(token: string, theme: Theme): Rgb | null {
  const variables = theme === 'dark' ? darkVariables : lightVariables
  const value = variables[token]
  return value ? parseColour(value) : null
}

/** The colour of a text or background class (`text-stone-500`, `bg-white`), honouring dark-mode class overrides. */
export function classColour(className: string, theme: Theme): Rgb | null {
  if (theme === 'dark' && darkOverrides[className]) return parseColour(darkOverrides[className])
  return tokenColour(className.replace(/^(text|bg)-/, ''), theme)
}
