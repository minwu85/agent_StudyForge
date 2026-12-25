/**
 * The Content-Security-Policy of the built app (0.27.0): only its own files may load or run, so text that found its way
 * into a page could not bring in a script or send data elsewhere. It is added at build time only, because the dev server
 * needs inline scripts and a websocket.
 *
 * A `<meta>` policy cannot forbid framing, so whatever serves the built files must also send `frame-ancestors`
 * (`vite preview` does, see vite.config.ts).
 */
import { createHash } from 'node:crypto'
import type { Plugin } from 'vite'

const POLICY = {
  'default-src': "'self'",
  'style-src': "'self'",
  'img-src': "'self' data:",
  'font-src': "'self'",
  'connect-src': "'self'",
  'object-src': "'none'",
  'base-uri': "'none'",
  'form-action': "'self'",
}

/** The policy for a page, allowing exactly the inline scripts it has (the theme script in index.html), by their hash. */
export function policyFor(html: string): string {
  const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(
    ([, body]) => `'sha256-${createHash('sha256').update(body.replace(/\r\n/g, '\n')).digest('base64')}'`,
  )
  const policy = { ...POLICY, 'script-src': ["'self'", ...inline].join(' ') }
  return Object.entries(policy)
    .map(([name, value]) => `${name} ${value}`)
    .join('; ')
}

export function contentSecurityPolicy(): Plugin {
  return {
    name: 'studyforge-content-security-policy',
    apply: 'build',
    transformIndexHtml: {
      order: 'post', // after the build has written the script and style tags
      handler: (html) => [
        {
          tag: 'meta',
          attrs: { 'http-equiv': 'Content-Security-Policy', content: policyFor(html) },
          injectTo: 'head-prepend',
        },
      ],
    },
  }
}
