import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { ref } from 'vue'
import { useFieldPass } from '../../composables/useFieldPass'
import {
  useNitfCms,
  transformCmsArea,
  transformCmsLocation,
  transformCmsDispatch,
  getFetchHeaders
} from '../../composables/useNitfCms'

describe('useFieldPass Composable', () => {
  let stateStore: Map<string, ReturnType<typeof ref>>

  beforeEach(() => {
    vi.unstubAllGlobals()
    stateStore = new Map()
    vi.stubGlobal('useState', (key: string, init: () => any) => {
      if (!stateStore.has(key)) {
        stateStore.set(key, ref(init()))
      }
      return stateStore.get(key)!
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('initializes with unauthenticated default state and disabled dev capabilities', () => {
    const {
      hasFieldPass,
      member,
      devCapabilities,
      isLoading,
      isAuthModalOpen,
      authModalContext
    } = useFieldPass()

    expect(hasFieldPass.value).toBe(false)
    expect(member.value).toBeNull()
    expect(devCapabilities.value).toEqual({ mockCheckout: false, devOutbox: false })
    expect(isLoading.value).toBe(false)
    expect(isAuthModalOpen.value).toBe(false)
    expect(authModalContext.value).toBeNull()
  })

  it('opens and closes auth modal with optional context', () => {
    const { isAuthModalOpen, authModalContext, openAuthModal, closeAuthModal } = useFieldPass()

    openAuthModal({ reason: 'quiet_location', areaName: 'Koli', returnTo: '/locations/koli-quiet-tarn' })
    expect(isAuthModalOpen.value).toBe(true)
    expect(authModalContext.value).toEqual({
      reason: 'quiet_location',
      areaName: 'Koli',
      returnTo: '/locations/koli-quiet-tarn'
    })

    closeAuthModal()
    expect(isAuthModalOpen.value).toBe(false)
    expect(authModalContext.value).toBeNull()
  })

  it('fetchSession forwards SSR cookie header and hydrates member & devCapabilities', async () => {
    vi.stubGlobal('useRequestHeaders', () => ({
      cookie: 'other=1; nitf_field_pass=v1.abc.sig'
    }))

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        authenticated: true,
        member: { email: 'hiker@example.com', status: 'active', purchasedAt: '2026-12-01T10:00:00Z' },
        devCapabilities: { mockCheckout: true, devOutbox: true }
      })
    })
    vi.stubGlobal('fetch', fetchMock)

    const { fetchSession, hasFieldPass, member, devCapabilities } = useFieldPass()
    await fetchSession()

    expect(fetchMock).toHaveBeenCalledWith('/api/field-pass/session', {
      method: 'GET',
      headers: { cookie: 'other=1; nitf_field_pass=v1.abc.sig' },
      body: undefined
    })
    expect(hasFieldPass.value).toBe(true)
    expect(member.value?.email).toBe('hiker@example.com')
    expect(devCapabilities.value).toEqual({ mockCheckout: true, devOutbox: true })
  })

  it('fetchSession resets gracefully on network or HTTP error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))

    const { fetchSession, hasFieldPass, member, devCapabilities } = useFieldPass()
    await fetchSession()

    expect(hasFieldPass.value).toBe(false)
    expect(member.value).toBeNull()
    expect(devCapabilities.value).toEqual({ mockCheckout: false, devOutbox: false })
  })

  it('startCheckout posts to /api/field-pass/checkout and redirects browser', async () => {
    const fakeWindow = { location: { href: '' } }
    vi.stubGlobal('window', fakeWindow)

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        checkoutUrl: 'https://polar.sh/checkout/chk_123',
        checkoutId: 'chk_123',
        mode: 'polar'
      })
    })
    vi.stubGlobal('fetch', fetchMock)

    const { startCheckout, isLoading } = useFieldPass()
    const result = await startCheckout('hiker@example.com', '/dispatches/quiet-ridge')

    expect(result.checkoutId).toBe('chk_123')
    expect(fakeWindow.location.href).toBe('https://polar.sh/checkout/chk_123')
    expect(isLoading.value).toBe(false)
  })

  it('verifyMagicLink refreshes session and reloads CMS areas, locations, and dispatches', async () => {
    const fetchMock = vi.fn().mockImplementation(async (url: string) => {
      if (url === '/api/field-pass/magic-link/verify') {
        return {
          ok: true,
          json: async () => ({
            ok: true,
            member: { email: 'member@example.com', status: 'active' },
            redirectTo: '/locations/quiet-tarn'
          })
        }
      }
      if (url === '/api/field-pass/session') {
        return {
          ok: true,
          json: async () => ({
            authenticated: true,
            member: { email: 'member@example.com', status: 'active' },
            devCapabilities: { mockCheckout: false, devOutbox: false }
          })
        }
      }
      if (url.includes('/nitf_areas')) {
        return { ok: true, json: async () => ({ docs: [{ id: 'a1', slug: 'koli', name: 'Koli', locked_count: 0 }] }) }
      }
      if (url.includes('/nitf_locations')) {
        return {
          ok: true,
          json: async () => ({
            docs: [
              {
                id: 'l1',
                slug: 'koli-quiet-tarn',
                name: 'Quiet Tarn',
                area: { id: 'a1', slug: 'koli', name: 'Koli' },
                category: 'shelter',
                access_tier: 'field_pass',
                latitude: 63.1,
                longitude: 29.8,
                amenities: []
              }
            ]
          })
        }
      }
      if (url.includes('/nitf_dispatches')) {
        return { ok: true, json: async () => ({ docs: [] }) }
      }
      return { ok: true, json: async () => ({}) }
    })
    vi.stubGlobal('fetch', fetchMock)

    const { verifyMagicLink, hasFieldPass } = useFieldPass()
    const { locations, totalLockedCount } = useNitfCms()

    const res = await verifyMagicLink('tok-123')
    expect(res.redirectTo).toBe('/locations/quiet-tarn')
    expect(hasFieldPass.value).toBe(true)
    expect(locations.value).toHaveLength(1)
    expect(locations.value[0].accessTier).toBe('field_pass')
    expect(totalLockedCount.value).toBe(0)
  })

  it('completeCheckout activates session and refreshes CMS only when activated', async () => {
    const calls: string[] = []
    const fetchMock = vi.fn().mockImplementation(async (url: string) => {
      calls.push(url)
      if (url === '/api/field-pass/checkout-complete') {
        return {
          ok: true,
          json: async () => ({ activated: false, member: null })
        }
      }
      return { ok: true, json: async () => ({ docs: [] }) }
    })
    vi.stubGlobal('fetch', fetchMock)

    const { completeCheckout } = useFieldPass()
    const pendingRes = await completeCheckout('chk_pending')
    expect(pendingRes.activated).toBe(false)
    expect(calls).toEqual(['/api/field-pass/checkout-complete'])
  })

  it('logout clears session state and reloads redacted CMS lists', async () => {
    const fetchMock = vi.fn().mockImplementation(async (url: string) => {
      if (url === '/api/field-pass/session') {
        return {
          ok: true,
          json: async () => ({
            authenticated: true,
            member: { email: 'member@example.com', status: 'active' },
            devCapabilities: { mockCheckout: false, devOutbox: false }
          })
        }
      }
      if (url === '/api/field-pass/logout') {
        return { ok: true, json: async () => ({ ok: true }) }
      }
      if (url.includes('/nitf_areas')) {
        return { ok: true, json: async () => ({ docs: [{ id: 'a1', slug: 'koli', name: 'Koli', locked_count: 2 }] }) }
      }
      if (url.includes('/nitf_locations')) {
        return { ok: true, json: async () => ({ docs: [] }) }
      }
      if (url.includes('/nitf_dispatches')) {
        return { ok: true, json: async () => ({ docs: [] }) }
      }
      return { ok: true, json: async () => ({}) }
    })
    vi.stubGlobal('fetch', fetchMock)

    const { fetchSession, logout, hasFieldPass, member, mapQuietOnly, toggleMapQuietOnly, setMapQuietOnly } = useFieldPass()
    const { totalLockedCount } = useNitfCms()

    expect(toggleMapQuietOnly()).toBe(false)
    expect(mapQuietOnly.value).toBe(false)

    await fetchSession()
    expect(hasFieldPass.value).toBe(true)

    expect(toggleMapQuietOnly()).toBe(true)
    expect(mapQuietOnly.value).toBe(true)
    setMapQuietOnly(false)
    expect(mapQuietOnly.value).toBe(false)
    expect(toggleMapQuietOnly()).toBe(true)

    await logout()
    expect(hasFieldPass.value).toBe(false)
    expect(member.value).toBeNull()
    expect(mapQuietOnly.value).toBe(false)
    expect(totalLockedCount.value).toBe(2)
  })
})

describe('useNitfCms Field Pass Extensions', () => {
  beforeEach(() => {
    vi.unstubAllGlobals()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('maps locked_count on areas, access_tier on locations, and has_gpx_file/gpx_file on dispatches', () => {
    const area = transformCmsArea({ id: 1, slug: 'koli', name: 'Koli', locked_count: 3 })
    expect(area.lockedCount).toBe(3)

    const pubLoc = transformCmsLocation({
      id: 1,
      slug: 'pub',
      name: 'Public Spot',
      latitude: 61,
      longitude: 23,
      amenities: []
    })
    expect(pubLoc.accessTier).toBe('public')

    const privLoc = transformCmsLocation({
      id: 2,
      slug: 'priv',
      name: 'Quiet Spot',
      access_tier: 'field_pass',
      latitude: 63,
      longitude: 29,
      amenities: []
    })
    expect(privLoc.accessTier).toBe('field_pass')

    const lockedDispatch = transformCmsDispatch({
      id: 10,
      slug: 'ridge-walk',
      title: 'Ridge Walk',
      has_gpx_file: true,
      locations: [],
      content: 'Walked the ridge.'
    })
    expect(lockedDispatch.hasGpxFile).toBe(true)
    expect(lockedDispatch.gpxFile).toBeUndefined()

    const unlockedDispatch = transformCmsDispatch({
      id: 10,
      slug: 'ridge-walk',
      title: 'Ridge Walk',
      has_gpx_file: true,
      gpx_file: { id: 99, url: '/api/nitf_media/file/ridge.gpx', filename: 'ridge.gpx' },
      locations: [],
      content: 'Walked the ridge.'
    })
    expect(unlockedDispatch.hasGpxFile).toBe(true)
    expect(unlockedDispatch.gpxFile).toEqual({
      id: '99',
      url: '/api/nitf_media/file/ridge.gpx',
      alt: 'ridge.gpx',
      mimeType: 'application/gpx+xml'
    })
  })

  it('getFetchHeaders extracts nitf_field_pass cookie on SSR and skips on client', () => {
    vi.stubGlobal('useRequestHeaders', () => ({
      cookie: 'foo=bar; nitf_field_pass=v1.payload%2Bval.sig; baz=1'
    }))

    expect(getFetchHeaders()).toEqual({
      'x-field-pass-session': 'v1.payload+val.sig'
    })

    vi.stubGlobal('window', {})
    expect(getFetchHeaders()).toEqual({})
  })
})
