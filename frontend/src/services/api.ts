import axios from 'axios'

export const api = axios.create({
  baseURL: '/api',
  headers: {
    'Content-Type': 'application/json',
  },
})

let onUnauthorized: (() => void) | null = null

/** The auth provider registers itself here, so a 401 from any page (session ended elsewhere, or after 14 days) signs the app out. */
export function setUnauthorizedHandler(handler: (() => void) | null) {
  onUnauthorized = handler
}

api.interceptors.response.use(
  (response) => response,
  (error) => {
    // A 401 from /auth/* is a normal answer ("wrong password", "nobody signed in"), not an ended session.
    const url: string = error?.config?.url ?? ''
    if (error?.response?.status === 401 && !url.startsWith('/auth/')) onUnauthorized?.()
    return Promise.reject(error)
  },
)
