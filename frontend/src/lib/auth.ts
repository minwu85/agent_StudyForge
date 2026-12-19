/** Same shape check the server uses: something@something.something, no spaces. The server stays the authority. */
export function looksLikeEmail(value: string): boolean {
  const email = value.trim()
  return email.length <= 254 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)
}

export const MIN_PASSWORD = 8
export const MAX_PASSWORD = 128

/**
 * Where to go after signing in. Only a path inside this app is accepted: `//evil.example`, `/\evil`,
 * `https://evil.example` and `javascript:` would all turn a login link into a redirect to someone else's site.
 */
export function safeNext(next: string | null): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return '/'
  if ([...next].some((character) => character.charCodeAt(0) < 32)) return '/' // a control character, e.g. a line break
  return next
}
