import { ref, computed, type Ref } from 'vue'
import type {
  FieldPassSessionState,
  FieldPassMember,
  FieldPassDevCapabilities,
  FieldPassAuthModalContext
} from '../types/models'
import { useNitfCms, captureSsrCookieHeader } from './useNitfCms'

const DEFAULT_DEV_CAPABILITIES: FieldPassDevCapabilities = {
  mockCheckout: false,
  devOutbox: false
}

const DEFAULT_SESSION_STATE = (): FieldPassSessionState => ({
  authenticated: false,
  member: null,
  devCapabilities: { ...DEFAULT_DEV_CAPABILITIES }
})

function sharedRef<T>(key: string, init: () => T): Ref<T> {
  try {
    if (typeof useState === 'function') {
      return useState<T>(key, init)
    }
  } catch {
    // Outside Nuxt context (e.g., unit tests)
  }
  return ref<T>(init()) as Ref<T>
}

async function apiRequest<T>(
  url: string,
  options?: { method?: string; body?: Record<string, any>; cookieHeader?: string }
): Promise<T> {
  const headers: Record<string, string> = {}
  if (typeof window === 'undefined') {
    const cookie = options?.cookieHeader !== undefined
      ? options.cookieHeader
      : captureSsrCookieHeader()
    if (cookie) {
      headers.cookie = cookie
    }
  }

  if (typeof $fetch !== 'undefined') {
    return $fetch<T>(url, {
      method: (options?.method || 'GET') as any,
      headers: Object.keys(headers).length > 0 ? headers : undefined,
      body: options?.body
    }) as Promise<T>
  }

  if (typeof fetch !== 'undefined') {
    const fetchHeaders: Record<string, string> = { ...headers }
    if (options?.body !== undefined) {
      fetchHeaders['Content-Type'] = 'application/json'
    }
    const res = await fetch(url, {
      method: options?.method || 'GET',
      headers: Object.keys(fetchHeaders).length > 0 ? fetchHeaders : undefined,
      body: options?.body !== undefined ? JSON.stringify(options.body) : undefined
    })
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}))
      const err: any = new Error(
        errData?.statusMessage || errData?.error || `HTTP error ${res.status}`
      )
      err.statusCode = res.status
      err.data = errData
      throw err
    }
    return res.json() as Promise<T>
  }

  throw new Error('No fetch implementation available')
}

export function useFieldPass() {
  // Capture SSR cookie synchronously before any await (Nuxt 3 loses instance context after await).
  // Kept strictly in closure memory — never stored in useState.
  const ssrCookieHeader = typeof window === 'undefined' ? (captureSsrCookieHeader() ?? '') : undefined
  const sessionState = sharedRef<FieldPassSessionState>(
    'nitf-field-pass-session',
    DEFAULT_SESSION_STATE
  )
  const isLoading = sharedRef<boolean>('nitf-field-pass-loading', () => false)
  const isAuthModalOpen = sharedRef<boolean>('nitf-field-pass-modal-open', () => false)
  const authModalContext = sharedRef<FieldPassAuthModalContext | null>(
    'nitf-field-pass-modal-context',
    () => null
  )
  const mapQuietOnly = sharedRef<boolean>('nitf-map-quiet-only', () => false)

  const hasFieldPass = computed<boolean>(() => Boolean(sessionState.value.authenticated))
  const member = computed<FieldPassMember | null>(() => sessionState.value.member)
  const devCapabilities = computed<FieldPassDevCapabilities>(
    () => sessionState.value.devCapabilities || DEFAULT_DEV_CAPABILITIES
  )

  function toggleMapQuietOnly(): boolean {
    if (!hasFieldPass.value) {
      mapQuietOnly.value = false
      return false
    }
    mapQuietOnly.value = !mapQuietOnly.value
    return mapQuietOnly.value
  }

  function setMapQuietOnly(value: boolean) {
    mapQuietOnly.value = hasFieldPass.value ? Boolean(value) : false
  }

  function openAuthModal(context?: FieldPassAuthModalContext) {
    authModalContext.value = context || null
    isAuthModalOpen.value = true
  }

  function closeAuthModal() {
    isAuthModalOpen.value = false
    authModalContext.value = null
  }

  async function refreshCmsData() {
    const { fetchWaypoints, fetchPosts } = useNitfCms({ cookieHeader: ssrCookieHeader })
    await Promise.all([fetchWaypoints(), fetchPosts()])
  }

  async function fetchSession(): Promise<FieldPassSessionState> {
    try {
      const data = await apiRequest<FieldPassSessionState>('/api/field-pass/session', {
        cookieHeader: ssrCookieHeader
      })
      sessionState.value = {
        authenticated: Boolean(data?.authenticated),
        member: data?.authenticated ? (data.member ?? null) : null,
        devCapabilities: {
          mockCheckout: Boolean(data?.devCapabilities?.mockCheckout),
          devOutbox: Boolean(data?.devCapabilities?.devOutbox)
        }
      }
    } catch {
      sessionState.value = DEFAULT_SESSION_STATE()
    }
    return sessionState.value
  }

  async function startCheckout(email?: string, returnTo?: string): Promise<{
    checkoutUrl: string
    checkoutId: string
    mode: string
  }> {
    isLoading.value = true
    try {
      const data = await apiRequest<{
        checkoutUrl: string
        checkoutId: string
        mode: string
      }>('/api/field-pass/checkout', {
        method: 'POST',
        body: { email, returnTo },
        cookieHeader: ssrCookieHeader
      })
      if (typeof window !== 'undefined' && data?.checkoutUrl) {
        window.location.href = data.checkoutUrl
      }
      return data
    } finally {
      isLoading.value = false
    }
  }

  async function requestMagicLink(
    email: string,
    redirectTo?: string
  ): Promise<{ ok: boolean; message?: string }> {
    isLoading.value = true
    try {
      return await apiRequest<{ ok: boolean; message?: string }>(
        '/api/field-pass/magic-link/request',
        {
          method: 'POST',
          body: { email, redirectTo },
          cookieHeader: ssrCookieHeader
        }
      )
    } finally {
      isLoading.value = false
    }
  }

  async function verifyMagicLink(token: string): Promise<{
    ok: boolean
    member: FieldPassMember | null
    redirectTo: string
  }> {
    isLoading.value = true
    try {
      const data = await apiRequest<{
        ok: boolean
        member: FieldPassMember | null
        redirectTo: string
      }>('/api/field-pass/magic-link/verify', {
        method: 'POST',
        body: { token },
        cookieHeader: ssrCookieHeader
      })
      await fetchSession()
      await refreshCmsData()
      return data
    } finally {
      isLoading.value = false
    }
  }

  async function completeCheckout(checkoutId: string): Promise<{
    activated: boolean
    member: FieldPassMember | null
  }> {
    isLoading.value = true
    try {
      const data = await apiRequest<{
        activated: boolean
        member: FieldPassMember | null
      }>('/api/field-pass/checkout-complete', {
        method: 'POST',
        body: { checkoutId },
        cookieHeader: ssrCookieHeader
      })
      if (data?.activated) {
        await fetchSession()
        await refreshCmsData()
      }
      return data
    } finally {
      isLoading.value = false
    }
  }

  async function logout(): Promise<{ ok: boolean }> {
    isLoading.value = true
    try {
      const data = await apiRequest<{ ok: boolean }>('/api/field-pass/logout', {
        method: 'POST',
        cookieHeader: ssrCookieHeader
      })
      sessionState.value = {
        authenticated: false,
        member: null,
        devCapabilities: sessionState.value.devCapabilities || { ...DEFAULT_DEV_CAPABILITIES }
      }
      mapQuietOnly.value = false
      await refreshCmsData()
      return data
    } finally {
      isLoading.value = false
    }
  }

  return {
    hasFieldPass,
    member,
    devCapabilities,
    isLoading,
    isAuthModalOpen,
    authModalContext,
    mapQuietOnly,
    toggleMapQuietOnly,
    setMapQuietOnly,
    openAuthModal,
    closeAuthModal,
    fetchSession,
    startCheckout,
    requestMagicLink,
    verifyMagicLink,
    completeCheckout,
    logout
  }
}
