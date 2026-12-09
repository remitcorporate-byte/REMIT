const base = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1') + '/platform'
let token = ''
let user: any = null
let refreshing: Promise<any> | null = null
export const platformStore = { user: () => user, clear: () => { token = ''; user = null }, save: (t: string, u: any) => { token = t; user = u } }
export async function platformRequest(path: string, init: RequestInit = {}, retry = true): Promise<any> {
  const headers = new Headers(init.headers)
  if (init.body) headers.set('Content-Type', 'application/json')
  if (token) headers.set('Authorization', `Bearer ${token}`)
  const response = await fetch(base + path, { ...init, headers, credentials: 'include' })
  const payload = await response.json().catch(() => ({}))
  if (response.status === 401 && retry && !path.startsWith('/auth/')) {
    if (await platformRefresh()) return platformRequest(path, init, false)
  }
  if (!response.ok) throw new Error(payload.error || `Request failed (${response.status})`)
  return payload
}
export async function platformRefresh() {
  if (!refreshing) refreshing = platformRequest('/auth/refresh', { method: 'POST' }, false).then((x) => { platformStore.save(x.data.accessToken, x.data.user); return x.data.user }).catch(() => { platformStore.clear(); return null }).finally(() => { refreshing = null })
  return refreshing
}
export const platformApi = {
  get: (path: string) => platformRequest(path).then(x => x.data),
  list: (path: string) => platformRequest(path),
  post: (path: string, body?: unknown) => platformRequest(path, { method: 'POST', body: JSON.stringify(body || {}) }),
  patch: (path: string, body: unknown) => platformRequest(path, { method: 'PATCH', body: JSON.stringify(body) }),
  logout: () => platformRequest('/auth/logout', { method: 'POST' }).finally(platformStore.clear),
}
