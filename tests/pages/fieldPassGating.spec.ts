import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createSSRApp, defineComponent, ref, computed, h, reactive, nextTick } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { parse, compileScript, compileTemplate } from 'vue/compiler-sfc'
import ts from 'typescript'

const ROOT_DIR = resolve(__dirname, '../..')

function loadSource(relPath: string): string {
  return readFileSync(resolve(ROOT_DIR, relPath), 'utf8')
}

interface MountedCapture {
  mountedHooks: Array<() => any>
}

/**
 * Compiles a Vue 3 <script setup lang="ts"> SFC into an executable component definition
 * for Node/Vitest SSR + script/reactivity testing without requiring Vite plugin transforms.
 */
async function loadSfcComponent(
  relPath: string,
  options: {
    stubs?: Record<string, any>
    mocks?: Record<string, any>
    capture?: MountedCapture
  } = {}
) {
  const fullPath = resolve(ROOT_DIR, relPath)
  const source = readFileSync(fullPath, 'utf8')
  const { descriptor } = parse(source, { filename: fullPath })
  const id = relPath.replace(/[^a-zA-Z0-9]/g, '_')

  const compiledScript = compileScript(descriptor, {
    id,
    inlineTemplate: false
  })

  // Rewrite `~/` imports to absolute file:// URLs or stubs
  let scriptCode = compiledScript.content
  scriptCode = scriptCode.replace(/from\s+['"]~\/([^'"]+)['"]/g, (_m, subPath: string) => {
    if (subPath.endsWith('.vue')) {
      return `from '${subPath}'`
    }
    const target = resolve(ROOT_DIR, subPath)
    return `from '${pathToFileURL(target).href}'`
  })
  scriptCode = scriptCode.replace(/from\s+['"]\.\.\/([^'"]+)['"]/g, (m, subPath: string) => {
    if (subPath.endsWith('.vue')) return m
    const baseDir = resolve(fullPath, '..')
    return `from '${pathToFileURL(resolve(baseDir, '..', subPath)).href}'`
  })
  scriptCode = scriptCode.replace(/from\s+['"]\.\/([^'"]+)['"]/g, (m, subPath: string) => {
    if (subPath.endsWith('.vue')) return m
    const baseDir = resolve(fullPath, '..')
    return `from '${pathToFileURL(resolve(baseDir, subPath)).href}'`
  })

  const transpiled = ts.transpileModule(scriptCode, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
      importsNotUsedAsValues: ts.ImportsNotUsedAsValues.Remove
    }
  })

  const templateSource = descriptor.template
    ? descriptor.template.content
        .replace(/<Teleport[^>]*>/g, '<div>')
        .replace(/<\/Teleport>/g, '</div>')
    : ''

  const compiledTemplate = descriptor.template
    ? compileTemplate({
        source: templateSource,
        filename: fullPath,
        id,
        compilerOptions: {
          expressionPlugins: ['typescript'],
          bindingMetadata: compiledScript.bindings
        }
      })
    : null

  // Build module evaluator using AsyncFunction with explicit dependency injection
  const stubMap = options.stubs || {}
  const vueRuntime = await import('vue')
  const fieldPassMod = await import('../../composables/useFieldPass')
  const nitfCmsMod = await import('../../composables/useNitfCms')
  const formattersMod = await import('../../utils/formatters')
  const seoMod = await import('../../utils/seo')
  const geoMod = await import('../../utils/geo')
  const mapViewportMod = await import('../../utils/mapViewport')
  const dispatchInspMod = await import('../../utils/dispatchInspection')
  const fieldNoteFiltersMod = await import('../../utils/fieldNoteFilters')
  const tripNavigationMod = await import('../../utils/tripNavigation')
  const locationUpdatesMod = await import('../../utils/locationUpdates')
  const trailheadNavMod = await import('../../composables/useTrailheadNav')

  // Replace static import statements with destructuring from injected registry
  const importBindings: string[] = []
  let bodyCode = transpiled.outputText
    .replace(
      /import\s+([\s\S]*?)\s+from\s+['"]([^'"]+)['"];?/g,
      (_match, clause: string, spec: string) => {
        const key = JSON.stringify(spec)
        const trimmed = clause.trim()
        if (trimmed.startsWith('{')) {
          const normalized = trimmed.replace(/\s+as\s+/g, ': ')
          importBindings.push(`const ${normalized} = __resolveImport(${key});`)
        } else {
          importBindings.push(`const ${trimmed} = __resolveImport(${key}).default || __resolveImport(${key});`)
        }
        return ''
      }
    )
    .replace(/export\s+default\s+/, 'const __sfc__ = ')
    .replace(/export\s+interface\s+[\s\S]*?\n\}/g, '')

  let renderFn: any = undefined
  if (compiledTemplate) {
    let tplCode = compiledTemplate.code
      .replace(/import\s+\{([^}]+)\}\s+from\s+['"]vue['"];?/, (_m, names: string) => {
        const normalized = names.replace(/\s+as\s+/g, ': ')
        return `const {${normalized}} = __vue__;`
      })
      .replace(/export\s+function\s+render/, 'function render')
    const transpiledTpl = ts.transpileModule(tplCode, {
      compilerOptions: {
        module: ts.ModuleKind.ESNext,
        target: ts.ScriptTarget.ES2022
      }
    })
    const makeRender = new Function('__vue__', `${transpiledTpl.outputText}; return render;`)
    renderFn = makeRender(vueRuntime)
  }

  const resolveImport = (spec: string): any => {
    if (spec === 'vue') return vueRuntime
    if (spec === 'vue-router') {
      return {
        useRoute: () => (globalThis as any).useRoute(),
        useRouter: () => (globalThis as any).useRouter()
      }
    }
    if (spec.includes('useFieldPass')) return fieldPassMod
    if (spec.includes('useNitfCms')) return nitfCmsMod
    if (spec.includes('useTrailheadNav')) return trailheadNavMod
    if (spec.includes('formatters')) return formattersMod
    if (spec.includes('utils/seo')) return seoMod
    if (spec.includes('geo')) return geoMod
    if (spec.includes('mapViewport')) return mapViewportMod
    if (spec.includes('dispatchInspection')) return dispatchInspMod
    if (spec.includes('fieldNoteFilters')) return fieldNoteFiltersMod
    if (spec.includes('tripNavigation')) return tripNavigationMod
    if (spec.includes('locationUpdates')) return locationUpdatesMod
    if (spec.endsWith('.vue')) {
      const baseName = spec.split('/').pop()!.replace('.vue', '')
      if (stubMap[baseName]) return { default: stubMap[baseName] }
      return { default: defineComponent({ name: baseName, render: () => h('div', { 'data-stub': baseName }) }) }
    }
    return {}
  }

  const AsyncFn = Object.getPrototypeOf(async function () {}).constructor
  const factory = new AsyncFn(
    '__resolveImport',
    '__vue__',
    `
    ${importBindings.join('\n')}
    ${bodyCode}
    return __sfc__;
    `
  )
  const sfc = await factory(resolveImport, vueRuntime)
  if (renderFn) {
    sfc.render = renderFn
  }
  return sfc
}

function createGenericStub(name: string) {
  return defineComponent({
    name,
    props: {
      to: { type: [String, Object], required: false },
      selectedArea: { type: String, required: false },
      kind: { type: String, required: false },
      slug: { type: String, required: false }
    },
    setup(props, { slots, attrs }) {
      return () =>
        h(
          name === 'NuxtLink' ? 'a' : 'div',
          {
            'data-comp': name,
            ...(props.to ? { href: String(props.to) } : {}),
            ...attrs
          },
          slots.default ? slots.default() : []
        )
    }
  })
}

async function renderSfcToHtml(
  sfc: any,
  props: Record<string, any> = {},
  extraComponents: Record<string, any> = {}
): Promise<string> {
  const app = createSSRApp({
    render: () => h(sfc, props)
  })
  app.component('NuxtLink', createGenericStub('NuxtLink'))
  app.component('ClientOnly', defineComponent({
    setup(_p, { slots }) {
      return () => (slots.default ? slots.default() : null)
    }
  }))
  app.component('Teleport', defineComponent({
    setup(_p, { slots }) {
      return () => (slots.default ? slots.default() : null)
    }
  }))
  app.component('Transition', defineComponent({
    setup(_p, { slots }) {
      return () => (slots.default ? slots.default() : null)
    }
  }))
  for (const [name, comp] of Object.entries(extraComponents)) {
    app.component(name, comp)
  }
  return renderToString(app)
}

describe('Field Pass Milestone 4 — Frontend Gating UI, Quiet Banners & Page Tests', () => {
  let stateStore: Map<string, ReturnType<typeof ref>>
  let capturedHeads: any[]
  let currentRoute: any
  let routerMock: any

  beforeEach(() => {
    vi.unstubAllGlobals()
    stateStore = new Map()
    capturedHeads = []
    currentRoute = reactive({
      path: '/',
      fullPath: '/',
      params: {},
      query: {}
    })
    routerMock = {
      push: vi.fn(),
      replace: vi.fn()
    }

    vi.stubGlobal('useState', (key: string, init: () => any) => {
      if (!stateStore.has(key)) {
        stateStore.set(key, ref(init()))
      }
      return stateStore.get(key)!
    })
    vi.stubGlobal('useRoute', () => currentRoute)
    vi.stubGlobal('useRouter', () => routerMock)
    vi.stubGlobal('useHead', (headInput: any) => {
      capturedHeads.push(headInput)
    })
    vi.stubGlobal('useRuntimeConfig', () => ({
      public: {
        cmsApiBase: '/api/cms',
        siteUrl: 'https://nerdintheforest.com'
      }
    }))
    vi.stubGlobal('useRequestHeaders', () => ({}))
    vi.stubGlobal('useAsyncData', async (_key: string, handler: () => Promise<any>) => {
      const data = ref(await handler())
      return {
        data,
        refresh: async () => {
          data.value = await handler()
          return data.value
        }
      }
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  describe('Free Content Preservation', () => {
    it('keeps ethos.vue, gear.vue, mockGearData.ts, and MapCanvas.vue completely open without Field Pass gating, and keeps ledger.vue open with zero-leak teaser cards', () => {
      for (const freeFile of [
        'pages/ethos.vue',
        'pages/gear/index.vue',
        'pages/gear/locker.vue',
        'pages/gear/loadouts/index.vue',
        'pages/gear/loadouts/[slug].vue',
        'pages/gear/items/[slug].vue',
        'pages/gear/reviews/[slug].vue',
        'pages/gear/[slug].vue',
        'data/mockGearData.ts',
        'components/atoms/MapCanvas.vue'
      ]) {
        const src = loadSource(freeFile)
        expect(src).not.toContain('FieldPassGateCard')
        expect(src).not.toContain('useFieldPass')
        expect(src).not.toContain('hasFieldPass')
      }

      // ledger.vue remains open (no full-page FieldPassGateCard) and renders zero-leak blurred teaser cards
      const ledgerSrc = loadSource('pages/ledger.vue')
      expect(ledgerSrc).not.toContain('FieldPassGateCard')
      expect(ledgerSrc).toContain('locked-teaser-card')
      expect(ledgerSrc).toContain('locked-filler-blur')
      expect(ledgerSrc).toContain('UNLOCK WITH FIELD PASS')

      // Verify Field Loadouts in gearKitTransformers.ts, mockGearData.ts, and gear.vue still expose tempRange and customNote
      const gearKitTransformersSrc = loadSource('utils/gearKitTransformers.ts')
      expect(gearKitTransformersSrc).toContain('customNote')
      const mockGearSrc = loadSource('data/mockGearData.ts')
      expect(mockGearSrc).toContain('tempRange')
      const gearSrc = loadSource('pages/gear/loadouts/index.vue')
      expect(gearSrc).toContain('tempRange')
      expect(gearSrc).toContain('loadoutKits')
    })

    it('renders blurred locked dispatch teaser cards on ledger.vue when signed out and hides them when signed in', async () => {
      const { useFieldPass } = await import('../../composables/useFieldPass')
      const { useNitfCms } = await import('../../composables/useNitfCms')
      const LedgerPage = await loadSfcComponent('pages/ledger.vue')

      vi.stubGlobal('fetch', vi.fn().mockImplementation(async (url: string) => {
        if (String(url).includes('/field-pass/dispatch-teasers')) {
          return new Response(
            JSON.stringify({
              docs: [
                {
                  id: 'locked-dispatch-1',
                  locked: true,
                  areaName: 'Pirkanmaa',
                  heroImageUrl: 'https://cdn.example.com/ridge-hero.jpg',
                  publishedAt: '2026-10-18T00:00:00.000Z'
                }
              ]
            }),
            { status: 200, headers: { 'content-type': 'application/json' } }
          )
        }
        return new Response(JSON.stringify({ docs: [] }), {
          status: 200,
          headers: { 'content-type': 'application/json' }
        })
      }))

      // Signed out: blurred teaser card is rendered with visible area tag and hero image
      useFieldPass()
      const cms = useNitfCms()
      cms.lockedDispatchTeasers.value = [
        {
          id: 'locked-dispatch-1',
          locked: true,
          areaName: 'Pirkanmaa',
          heroImageUrl: 'https://cdn.example.com/ridge-hero.jpg',
          publishedAt: '2026-10-18T00:00:00.000Z'
        }
      ]

      const anonHtml = await renderSfcToHtml(LedgerPage)
      expect(anonHtml).toContain('data-testid="locked-dispatch-teaser"')
      expect(anonHtml).toContain('https://cdn.example.com/ridge-hero.jpg')
      expect(anonHtml).toContain('Pirkanmaa')
      expect(anonHtml).toContain('locked-filler-blur')
      expect(anonHtml).toContain('UNLOCK WITH FIELD PASS')

      // Signed in: teaser card is hidden (real unlocked dispatches appear instead)
      const sessionRef = stateStore.get('nitf-field-pass-session')!
      sessionRef.value = {
        authenticated: true,
        member: { email: 'a@b.com', status: 'active' },
        devCapabilities: { mockCheckout: false, devOutbox: false }
      }
      const memberHtml = await renderSfcToHtml(LedgerPage)
      expect(memberHtml).not.toContain('data-testid="locked-dispatch-teaser"')
    })

    it('renders blurred locked quiet location cards chronologically in MobileRecentLocationsCarousel', async () => {
      const Carousel = await loadSfcComponent('components/molecules/MobileRecentLocationsCarousel.vue')
      const html = await renderSfcToHtml(Carousel, {
        fieldNotes: [
          {
            id: 'public-1',
            title: 'Public Shelter',
            area: 'Pirkanmaa',
            date: 'OCT 15, 2026',
            visitedCount: 1,
            amenities: []
          }
        ],
        lockedTeasers: [
          {
            id: 'locked-location-1',
            locked: true,
            areaName: 'Pirkanmaa',
            areaSlug: 'pirkanmaa',
            updatedAt: '2026-11-02T07:30:00.000Z'
          }
        ]
      })

      expect(html).toContain('data-stub="LockedRecentCard"')
      expect(html).toContain('Pirkanmaa')
      // Locked teaser (Nov 2) appears before public card (Oct 15)
      expect(html.indexOf('data-stub="LockedRecentCard"')).toBeLessThan(html.indexOf('data-stub="RecentCard"'))

      const LockedCard = await loadSfcComponent('components/molecules/LockedRecentCard.vue')
      const lockedHtml = await renderSfcToHtml(LockedCard, { areaName: 'Pirkanmaa' })
      expect(lockedHtml).toContain('data-testid="locked-location-teaser"')
      expect(lockedHtml).toContain('Pirkanmaa')
      expect(lockedHtml).toContain('locked-filler-body')
      expect(lockedHtml).toContain('UNLOCK WITH FIELD PASS')
    })
  })

  describe('QuietLocationsBanner, MobileDrawer, MobileSearchSection & FilterModal', () => {
    it('renders aggregated quiet-location count for ALL areas and per-area count when filtered, and hides once unlocked', async () => {
      const { useNitfCms } = await import('../../composables/useNitfCms')
      const { areas } = useNitfCms()
      areas.value = [
        { id: 'koli-national-park', slug: 'koli-national-park', name: 'Koli National Park', country: 'Finland', center: [29.8, 63.1], lockedCount: 2 },
        { id: 'pirkanmaa', slug: 'pirkanmaa', name: 'Pirkanmaa', country: 'Finland', center: [23.8, 61.8], lockedCount: 1 },
        { id: 'seitseminen', slug: 'seitseminen', name: 'Seitseminen', country: 'Finland', center: [23.4, 61.9], lockedCount: 0 }
      ]

      const Banner = await loadSfcComponent('components/molecules/QuietLocationsBanner.vue')

      // 1. ALL areas -> aggregated across 2 areas with lockedCount > 0
      const htmlAll = await renderSfcToHtml(Banner, { selectedArea: 'ALL' })
      expect(htmlAll).toContain('+3 quiet locations across 2 areas')
      expect(htmlAll).toContain('Unlock with Field Pass')

      // 2. Specific area with lockedCount > 0
      const htmlKoli = await renderSfcToHtml(Banner, { selectedArea: 'koli-national-park' })
      expect(htmlKoli).toContain('+2 quiet locations in Koli National Park')
      expect(htmlKoli).toContain('Unlock with Field Pass')

      // 3. Specific area with 1 locked location uses singular noun
      const htmlPirkanmaa = await renderSfcToHtml(Banner, { selectedArea: 'pirkanmaa' })
      expect(htmlPirkanmaa).toContain('+1 quiet location in Pirkanmaa')
      expect(htmlPirkanmaa).toContain('Unlock with Field Pass')

      // 4. Area with 0 locked locations renders nothing
      const htmlEmpty = await renderSfcToHtml(Banner, { selectedArea: 'seitseminen' })
      expect(htmlEmpty).not.toContain('Unlock with Field Pass')

      // 5. Unlocked Field Pass hides banner completely
      const sessionRef = stateStore.get('nitf-field-pass-session')!
      sessionRef.value = { authenticated: true, member: { email: 'a@b.com', status: 'active' }, devCapabilities: { mockCheckout: false, devOutbox: false } }
      const htmlUnlocked = await renderSfcToHtml(Banner, { selectedArea: 'ALL' })
      expect(htmlUnlocked).not.toContain('Unlock with Field Pass')
    })

    it('shows +X quiet badges on FilterModal area chips only when locked', async () => {
      const { useNitfCms } = await import('../../composables/useNitfCms')
      const { areas } = useNitfCms()
      areas.value = [
        { id: 'koli', slug: 'koli', name: 'Koli', country: 'Finland', center: [29.8, 63.1], lockedCount: 2 },
        { id: 'open', slug: 'open', name: 'Open Park', country: 'Finland', center: [24.0, 61.0], lockedCount: 0 }
      ]

      const FilterModal = await loadSfcComponent('components/organisms/FilterModal.vue')
      const activeFilters = { category: 'ALL', area: 'ALL', visitStatus: 'ALL', maxDistanceKm: 0, amenities: [] }

      const htmlLocked = await renderSfcToHtml(FilterModal, {
        isOpen: true,
        activeFilters,
        matchingCount: 4
      })
      expect(htmlLocked).toContain('+2 quiet')
      expect(htmlLocked).not.toContain('+0 quiet')
      expect(htmlLocked).toContain('data-testid="quiet-places-filter-toggle"')
      expect(htmlLocked).toContain('Filter by Quiet Places')
      expect(htmlLocked).toContain('UNLOCK')

      const sessionRef = stateStore.get('nitf-field-pass-session')!
      sessionRef.value = { authenticated: true, member: { email: 'a@b.com', status: 'active' }, devCapabilities: { mockCheckout: false, devOutbox: false } }
      const htmlUnlocked = await renderSfcToHtml(FilterModal, {
        isOpen: true,
        activeFilters,
        matchingCount: 6
      })
      expect(htmlUnlocked).not.toContain('+2 quiet')
      expect(htmlUnlocked).toContain('Quiet Places Only')
      expect(htmlUnlocked).not.toContain('>UNLOCK<')
    })

    it('renders universal Field Pass sub-tab in app.vue and wires QuietLocationsBanner in MobileDrawer', async () => {
      const appSrc = loadSource('app.vue')
      expect(appSrc).toContain('notch-pass-tab')
      expect(appSrc).toContain('PASS ACTIVE')
      expect(appSrc).toContain('FIELD PASS')
      expect(appSrc).not.toContain('hide-mobile-atlas')

      const drawerSrc = loadSource('components/organisms/MobileDrawer.vue')
      expect(drawerSrc).toContain('selectedArea?: string')
      expect(drawerSrc).toContain('<QuietLocationsBanner :selected-area="props.selectedArea"')
    })
  })

  describe('Gated Location & Dispatch Pages (Zero Leakage & Unlock/Logout Reactivity)', () => {
    it('renders FieldPassGateCard on locked /locations/[slug] with zero private metadata or JSON-LD, then unlocks and clears on logout', async () => {
      currentRoute.path = '/locations/koli-quiet-tarn'
      currentRoute.fullPath = '/locations/koli-quiet-tarn'
      currentRoute.params = { slug: 'koli-quiet-tarn' }

      let isAuthenticated = false
      const secretLoc = {
        id: 77,
        slug: 'koli-quiet-tarn',
        name: 'Secret Koli Tarn Laavu',
        access_tier: 'field_pass',
        area: { id: 1, slug: 'koli', name: 'Koli' },
        category: 'shelter',
        latitude: 63.12345,
        longitude: 29.87654,
        elevation: 312,
        shelter_capacity: 5,
        tent_spaces: 4,
        summary: 'Confidential quiet tarn bivouac ledge.',
        amenities: ['timber_shelter'],
        trailhead: { id: 78, slug: 'koli-hidden-parking', name: 'Secret Trailhead', latitude: 63.111, longitude: 29.811 }
      }

      vi.stubGlobal('fetch', vi.fn().mockImplementation(async (url: string) => {
        if (url.includes('/api/field-pass/gate-status')) {
          return { ok: true, json: async () => ({ exists: true, locked: !isAuthenticated }) }
        }
        if (url.includes('/nitf_locations')) {
          return { ok: true, json: async () => ({ docs: isAuthenticated ? [secretLoc] : [] }) }
        }
        if (url.includes('/nitf_areas')) {
          return { ok: true, json: async () => ({ docs: [{ id: 1, slug: 'koli', name: 'Koli', locked_count: isAuthenticated ? 0 : 1 }] }) }
        }
        return { ok: true, json: async () => ({ docs: [] }) }
      }))

      const GateCard = await loadSfcComponent('components/molecules/FieldPassGateCard.vue')
      const LocationPage = await loadSfcComponent('pages/locations/[slug].vue', {
        stubs: { FieldPassGateCard: GateCard }
      })

      // 1. Locked SSR render
      const lockedHtml = await renderSfcToHtml(LocationPage)
      expect(lockedHtml).toContain('Quiet Location Dossier')
      expect(lockedHtml).toContain('UNLOCK WITH FIELD PASS')
      expect(lockedHtml).not.toContain('Waypoint Survey Not Found')
      // Zero leaked private metadata
      expect(lockedHtml).not.toContain('Secret Koli Tarn Laavu')
      expect(lockedHtml).not.toContain('63.12345')
      expect(lockedHtml).not.toContain('29.87654')
      expect(lockedHtml).not.toContain('Confidential quiet tarn bivouac ledge')
      expect(lockedHtml).not.toContain('Secret Trailhead')

      // Head JSON-LD must be empty when locked
      const headObj = capturedHeads[capturedHeads.length - 1]
      expect(headObj.script.value).toEqual([])
      expect(headObj.title.value).toContain('Field Pass Required')
      expect(headObj.title.value).not.toContain('Secret Koli Tarn Laavu')

      // 2. Simulate unlock (false -> true)
      isAuthenticated = true
      const sessionRef = stateStore.get('nitf-field-pass-session')!
      sessionRef.value = {
        authenticated: true,
        member: { email: 'member@example.com', status: 'active' },
        devCapabilities: { mockCheckout: false, devOutbox: false }
      }
      await nextTick()
      await new Promise(r => setTimeout(r, 20))

      const unlockedHtml = await renderSfcToHtml(LocationPage)
      expect(unlockedHtml).toContain('Secret Koli Tarn Laavu')
      expect(unlockedHtml).toContain('5 PEOPLE')
      expect(unlockedHtml).toContain('4 TENTS')
      expect(unlockedHtml).toContain('Secret Trailhead')

      // 3. Simulate logout (true -> false) -> must clear immediately
      isAuthenticated = false
      sessionRef.value = {
        authenticated: false,
        member: null,
        devCapabilities: { mockCheckout: false, devOutbox: false }
      }
      await nextTick()
      await new Promise(r => setTimeout(r, 20))

      const relockedHtml = await renderSfcToHtml(LocationPage)
      expect(relockedHtml).toContain('Quiet Location Dossier')
      expect(relockedHtml).not.toContain('Secret Koli Tarn Laavu')
      expect(relockedHtml).not.toContain('Secret Trailhead')
    })

    it('renders FieldPassGateCard on locked /dispatches/[slug], gates GPX button when locked, and reveals download link when unlocked', async () => {
      currentRoute.path = '/dispatches/quiet-ridge-bivouac'
      currentRoute.fullPath = '/dispatches/quiet-ridge-bivouac'
      currentRoute.params = { slug: 'quiet-ridge-bivouac' }

      let isAuthenticated = false
      let returnPublicDispatchWithGpx = false

      const secretDispatch = {
        id: 88,
        slug: 'quiet-ridge-bivouac',
        title: 'Secret Ridge Bivouac Log',
        status: 'published',
        excerpt: 'Private dispatch excerpt that must not leak.',
        content: 'Confidential campsite narrative.',
        hero_image: { url: 'https://cdn.example.com/private-hero.jpg' },
        has_gpx_file: true,
        gpx_file: { id: 90, url: '/api/nitf_media/file/secret.gpx', filename: 'secret.gpx' },
        locations: []
      }

      const publicDispatchWithGpx = {
        id: 89,
        slug: 'public-trail-loop',
        title: 'Public Trail Loop',
        status: 'published',
        excerpt: 'Public dispatch summary.',
        content: 'Open public trail story.',
        has_gpx_file: true,
        locations: []
      }

      vi.stubGlobal('fetch', vi.fn().mockImplementation(async (url: string) => {
        if (url.includes('/api/field-pass/gate-status')) {
          return { ok: true, json: async () => ({ exists: true, locked: !isAuthenticated && !returnPublicDispatchWithGpx }) }
        }
        if (url.includes('/nitf_dispatches')) {
          if (returnPublicDispatchWithGpx) {
            return { ok: true, json: async () => ({ docs: [publicDispatchWithGpx] }) }
          }
          return { ok: true, json: async () => ({ docs: isAuthenticated ? [secretDispatch] : [] }) }
        }
        return { ok: true, json: async () => ({ docs: [] }) }
      }))

      const GateCard = await loadSfcComponent('components/molecules/FieldPassGateCard.vue')
      const DispatchPage = await loadSfcComponent('pages/dispatches/[slug].vue', {
        stubs: { FieldPassGateCard: GateCard }
      })

      // 1. Locked private dispatch
      const lockedHtml = await renderSfcToHtml(DispatchPage)
      expect(lockedHtml).toContain('Private Field Dispatch')
      expect(lockedHtml).not.toContain('Dispatch Not Found')
      expect(lockedHtml).not.toContain('Secret Ridge Bivouac Log')
      expect(lockedHtml).not.toContain('Private dispatch excerpt')
      expect(lockedHtml).not.toContain('Confidential campsite narrative')
      expect(lockedHtml).not.toContain('private-hero.jpg')
      const lockedHead = capturedHeads[capturedHeads.length - 1]
      expect(lockedHead.script.value).toEqual([])
      expect(lockedHead.title.value).not.toContain('Secret Ridge Bivouac Log')

      // 2. Public dispatch with hasGpxFile while logged out -> gated GPX button, NO download link
      returnPublicDispatchWithGpx = true
      currentRoute.params = { slug: 'public-trail-loop' }
      stateStore.clear()
      capturedHeads = []
      const PublicDispatchPageLocked = await loadSfcComponent('pages/dispatches/[slug].vue', {
        stubs: { FieldPassGateCard: GateCard }
      })
      const publicLockedHtml = await renderSfcToHtml(PublicDispatchPageLocked)
      expect(publicLockedHtml).toContain('Public Trail Loop')
      expect(publicLockedHtml).toContain('DOWNLOAD .GPX — FIELD PASS')
      expect(publicLockedHtml).not.toContain('/api/dispatches/public-trail-loop/gpx')

      // 3. Public dispatch with hasGpxFile while signed in -> active GPX download link
      isAuthenticated = true
      stateStore.get('nitf-field-pass-session')!.value = {
        authenticated: true,
        member: { email: 'member@example.com', status: 'active' },
        devCapabilities: { mockCheckout: false, devOutbox: false }
      }
      const publicUnlockedHtml = await renderSfcToHtml(PublicDispatchPageLocked)
      expect(publicUnlockedHtml).toContain('href="/api/dispatches/public-trail-loop/gpx"')
      expect(publicUnlockedHtml).toContain('DOWNLOAD GPX TRACK')
      expect(publicUnlockedHtml).toContain('POINT-BY-POINT GPX COVERAGE')
      expect(publicUnlockedHtml).toContain('CHECK ON ATLAS MAP')
    })

    it('renders loadout CTA with stats, GPX clarity copy, and Trailhead / Start flag when dispatchPrefixLeg exists', async () => {
      currentRoute.path = '/dispatches/taiga-ridge-loop'
      currentRoute.fullPath = '/dispatches/taiga-ridge-loop'
      currentRoute.params = { slug: 'taiga-ridge-loop' }

      let withPrefixLeg = true

      const mockLoadout = {
        id: 'loadout-1',
        slug: 'autumn-taiga-kit',
        title: 'Autumn Taiga Kit',
        season: 'autumn',
        tempRange: '-2°C to 8°C',
        items: [
          {
            status: 'packed',
            item: { id: 'g1', name: 'Tarp', brand: 'DD', category: 'shelter', weightGrams: 1500 }
          },
          {
            status: 'essential',
            item: { id: 'g2', name: 'Quilt', brand: 'Cumulus', category: 'sleep', weightGrams: 1000 }
          }
        ],
        gearSets: []
      }

      const firstLoc = {
        id: 'loc-1',
        slug: 'langvatnet-gapahuk',
        name: 'Langvatnet Gapahuk',
        area: 'pirkanmaa',
        category: 'lean_to',
        latitude: 61.5,
        longitude: 23.9,
        elevation: 145,
        access_tier: 'public'
      }

      const secondLoc = {
        id: 'loc-2',
        slug: 'korsbekken-spring',
        name: 'Korsbekken Spring',
        area: 'pirkanmaa',
        category: 'water_source',
        latitude: 61.51,
        longitude: 23.92,
        elevation: 160,
        access_tier: 'public'
      }

      vi.stubGlobal('fetch', vi.fn().mockImplementation(async (url: string) => {
        if (url.includes('/nitf_dispatches')) {
          return {
            ok: true,
            json: async () => ({
              docs: [
                {
                  id: 91,
                  slug: 'taiga-ridge-loop',
                  title: 'Taiga Ridge Loop',
                  status: 'published',
                  excerpt: 'Frosty ridge traverse.',
                  content: ['Trail log body.'],
                  has_gpx_file: true,
                  loadout: mockLoadout,
                  locations: [firstLoc, secondLoc],
                  trail_geometry: withPrefixLeg
                    ? [
                        [23.88, 61.49], // ~1.5km before firstLoc -> produces dispatchPrefixLeg
                        [23.9, 61.5],
                        [23.92, 61.51]
                      ]
                    : [
                        [23.9, 61.5], // starts right at firstLoc -> no prefix leg
                        [23.92, 61.51]
                      ]
                }
              ]
            })
          }
        }
        if (url.includes('/nitf_locations')) {
          return { ok: true, json: async () => ({ docs: [firstLoc, secondLoc] }) }
        }
        if (url.includes('/nitf_loadouts')) {
          return { ok: true, json: async () => ({ docs: [mockLoadout] }) }
        }
        return { ok: true, json: async () => ({ docs: [] }) }
      }))

      const GateCard = await loadSfcComponent('components/molecules/FieldPassGateCard.vue')
      const DispatchPageWithPrefix = await loadSfcComponent('pages/dispatches/[slug].vue', {
        stubs: { FieldPassGateCard: GateCard }
      })

      const htmlWithPrefix = await renderSfcToHtml(DispatchPageWithPrefix)
      // #85 Loadout CTA + stats
      expect(htmlWithPrefix).toContain('loadout-cta-card')
      expect(htmlWithPrefix).toContain('CHECK OUT WHAT GEAR I WAS CARRYING')
      expect(htmlWithPrefix).toContain('Autumn Taiga Kit')
      expect(htmlWithPrefix).toContain('2.50 KG BASE')
      expect(htmlWithPrefix).toContain('2 ITEMS')
      expect(htmlWithPrefix).toContain('/gear/autumn-taiga-kit')

      // #86 GPX clarity copy
      expect(htmlWithPrefix).toContain('POINT-BY-POINT GPX COVERAGE')
      expect(htmlWithPrefix).toContain('gps_fixed')
      expect(htmlWithPrefix).toContain('Point-by-point GPS track recorded for this expedition.')
      expect(htmlWithPrefix).toContain('CHECK ON ATLAS MAP')

      // #84 Starting flag when dispatchPrefixLeg exists
      expect(htmlWithPrefix).toContain('timeline-start-flag')
      expect(htmlWithPrefix).toContain('Trailhead / Start')
      expect(htmlWithPrefix).toContain('flag')

      // Without prefix leg -> no starting flag
      withPrefixLeg = false
      stateStore.clear()
      const DispatchPageNoPrefix = await loadSfcComponent('pages/dispatches/[slug].vue', {
        stubs: { FieldPassGateCard: GateCard }
      })
      const htmlNoPrefix = await renderSfcToHtml(DispatchPageNoPrefix)
      expect(htmlNoPrefix).not.toContain('timeline-start-flag')
      expect(htmlNoPrefix).not.toContain('Trailhead / Start')
    })
  })

  describe('app.vue, pages/index.vue, FieldPassModal, field-pass.vue & verify.vue', () => {
    it('app.vue hydrates nitf-field-pass-session via useAsyncData and mounts FieldPassModal', () => {
      const appSrc = loadSource('app.vue')
      expect(appSrc).toContain("useAsyncData('nitf-field-pass-session', () => fetchSession())")
      expect(appSrc).toContain('<FieldPassModal />')
    })

    it('AtlasMapView.vue passes selectedArea, watches hasFieldPass for unlock/logout cleanup, and gates locked deep-links', () => {
      const indexSrc = loadSource('components/organisms/AtlasMapView.vue')
      expect(indexSrc).toContain(':selected-area="filters.area"')
      expect(indexSrc).toContain('/api/field-pass/gate-status')
      expect(indexSrc).toContain('watch(hasFieldPass')
      expect(indexSrc).toContain('asyncFetchedDispatch.value = null')
      expect(indexSrc).toContain("selectedNoteId.value = ''")
      expect(indexSrc).toContain('activeDispatchInspection.value = null')
    })

    it('FieldPassModal renders native dialog with closedby="any" and hides/shows member vs guest views', async () => {
      const Modal = await loadSfcComponent('components/organisms/FieldPassModal.vue')

      const guestHtml = await renderSfcToHtml(Modal)
      expect(guestHtml).toContain('<dialog')
      expect(guestHtml).toContain('closedby="any"')
      expect(guestHtml).toContain('GET FIELD PASS')
      expect(guestHtml).toContain('SEND SIGN-IN LINK')
      expect(guestHtml).toContain('100% free')

      stateStore.get('nitf-field-pass-session')!.value = {
        authenticated: true,
        member: { email: 'hiker@example.com', status: 'active' },
        devCapabilities: { mockCheckout: false, devOutbox: false }
      }
      currentRoute.path = '/'
      currentRoute.fullPath = '/'
      const memberHtmlOnMap = await renderSfcToHtml(Modal)
      expect(memberHtmlOnMap).toContain('PASS ACTIVE')
      expect(memberHtmlOnMap).toContain('hiker@example.com')
      expect(memberHtmlOnMap).toContain('SIGN OUT')
      expect(memberHtmlOnMap).toContain('FILTER BY QUIET SPOTS')
      expect(memberHtmlOnMap).toContain('data-testid="notch-quiet-filter-btn"')
      expect(memberHtmlOnMap).toContain('aria-pressed="false"')

      stateStore.get('nitf-map-quiet-only')!.value = true
      const memberHtmlQuietActive = await renderSfcToHtml(Modal)
      expect(memberHtmlQuietActive).toContain('aria-pressed="true"')
      expect(memberHtmlQuietActive).toContain('>ON<')

      currentRoute.path = '/ledger'
      currentRoute.fullPath = '/ledger'
      const memberHtmlOffMap = await renderSfcToHtml(Modal)
      expect(memberHtmlOffMap).not.toContain('FILTER BY QUIET SPOTS')
      expect(memberHtmlOffMap).not.toContain('notch-quiet-filter-btn')
    })

    it('app.vue and AtlasMapView.vue wire nitf-map-quiet-only for the top notch quiet spots filter', () => {
      const appSrc = loadSource('app.vue')
      expect(appSrc).toContain('isMapQuietFilterActive')
      expect(appSrc).toContain('QUIET ONLY')

      const indexSrc = loadSource('components/organisms/AtlasMapView.vue')
      expect(indexSrc).toContain('watch(mapQuietOnly')
      expect(indexSrc).toContain('setMapQuietOnly')
    })

    it('pages/field-pass/index.vue strictly hides dev helper panel unless devCapabilities flags are enabled', async () => {
      const FieldPassPage = await loadSfcComponent('pages/field-pass/index.vue')

      // Production defaults: devCapabilities = { mockCheckout: false, devOutbox: false }
      const prodHtml = await renderSfcToHtml(FieldPassPage)
      expect(prodHtml).toContain('GET FIELD PASS')
      expect(prodHtml).toContain('SEND MAGIC SIGN-IN LINK')
      expect(prodHtml).not.toContain('data-testid="field-pass-dev-panel"')
      expect(prodHtml).not.toContain('SIMULATE POLAR PURCHASE')

      // Local dev mode: devCapabilities = { mockCheckout: true, devOutbox: true }
      stateStore.get('nitf-field-pass-session')!.value = {
        authenticated: false,
        member: null,
        devCapabilities: { mockCheckout: true, devOutbox: true }
      }
      const devHtml = await renderSfcToHtml(FieldPassPage)
      expect(devHtml).toContain('data-testid="field-pass-dev-panel"')
      expect(devHtml).toContain('SIMULATE POLAR PURCHASE')
      expect(devHtml).toContain('REFRESH DEV OUTBOX')
    })

    it('pages/field-pass/verify.vue verifies via POST on mount only and rejects open-redirect URLs', async () => {
      const fetchMock = vi.fn().mockImplementation(async (url: string) => {
        if (url === '/api/field-pass/magic-link/verify') {
          return {
            ok: true,
            json: async () => ({
              ok: true,
              member: { email: 'user@example.com', status: 'active' },
              redirectTo: '//evil.com'
            })
          }
        }
        if (url === '/api/field-pass/session') {
          return {
            ok: true,
            json: async () => ({
              authenticated: true,
              member: { email: 'user@example.com', status: 'active' },
              devCapabilities: { mockCheckout: false, devOutbox: false }
            })
          }
        }
        return { ok: true, json: async () => ({ docs: [] }) }
      })
      vi.stubGlobal('fetch', fetchMock)

      currentRoute.path = '/field-pass/verify'
      currentRoute.query = { token: 'magic-tok-123', redirectTo: 'https://evil.com/phish' }

      const VerifyPage = await loadSfcComponent('pages/field-pass/verify.vue')

      // SSR render must NOT call verify endpoint (prevents GET prefetch token consumption)
      const ssrHtml = await renderSfcToHtml(VerifyPage)
      expect(ssrHtml).toContain('Verifying Field Pass...')
      expect(fetchMock).not.toHaveBeenCalled()

      // Verify POST verification + open-redirect sanitization logic
      const { useFieldPass } = await import('../../composables/useFieldPass')
      const { verifyMagicLink } = useFieldPass()
      const verifyRes = await verifyMagicLink('magic-tok-123')
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/field-pass/magic-link/verify',
        expect.objectContaining({ method: 'POST' })
      )

      const sanitize = (raw: unknown) => {
        const str = typeof raw === 'string' ? raw.trim() : ''
        return /^\/(?![/\\])/.test(str) ? str : '/'
      }
      expect(sanitize(verifyRes.redirectTo)).toBe('/')
      expect(sanitize('/\\evil.com')).toBe('/')
      expect(sanitize('https://evil.com')).toBe('/')
      expect(sanitize('/locations/koli-quiet-tarn')).toBe('/locations/koli-quiet-tarn')

      const verifySrc = loadSource('pages/field-pass/verify.vue')
      expect(verifySrc).toContain('onMounted(')
      expect(verifySrc).toContain('verifyMagicLink(token.value)')
      expect(verifySrc).toContain('/^\\/(?![/\\\\])/')
    })
  })

  describe('SSR Post-Await Context Loss Regression Tests', () => {
    function assertNoCookieInUseState(store: Map<string, ReturnType<typeof ref>>, token: string) {
      const serialized = JSON.stringify(
        Array.from(store.entries()).map(([k, r]) => [k, r.value])
      )
      expect(serialized).not.toContain('nitf_field_pass=')
      expect(serialized).not.toContain(token)
    }

    it('pages/locations/[slug].vue preserves SSR cookie & cmsApiInternal after await Promise.all and unlocks private location without leaking cookie to useState', async () => {
      const token = 'v1.ssr-location-member.sig'
      const cookieHeader = `theme=nordic; nitf_field_pass=${token}`
      let contextLost = false

      vi.stubGlobal('useRequestHeaders', () => {
        if (contextLost) {
          throw new Error('Nuxt instance is unavailable after await')
        }
        return { cookie: cookieHeader }
      })
      vi.stubGlobal('useRuntimeConfig', () => {
        if (contextLost) {
          throw new Error('Nuxt instance is unavailable after await')
        }
        return {
          cmsApiInternal: 'http://internal-cms:3000/api',
          public: { cmsApiBase: '/api/cms', siteUrl: 'https://nerdintheforest.com' }
        }
      })

      // Flip contextLost = true after the first await boundary inside useAsyncData
      vi.stubGlobal('useAsyncData', async (_key: string, handler: () => Promise<any>) => {
        const promise = handler()
        contextLost = true
        const data = ref(await promise)
        return {
          data,
          refresh: async () => {
            data.value = await handler()
            return data.value
          }
        }
      })

      currentRoute.path = '/locations/pirkanmaa-quiet-ridge'
      currentRoute.fullPath = '/locations/pirkanmaa-quiet-ridge'
      currentRoute.params = { slug: 'pirkanmaa-quiet-ridge' }

      const cmsRequests: Array<{ url: string; headers?: Record<string, string> }> = []
      const gateRequests: Array<{ url: string; headers?: Record<string, string> }> = []
      let forceMissingLocation = false

      const secretLoc = {
        id: 77,
        slug: 'pirkanmaa-quiet-ridge',
        name: 'Pirkanmaa Quiet Ridge Bivouac',
        access_tier: 'field_pass',
        area: { id: 1, slug: 'pirkanmaa', name: 'Pirkanmaa' },
        category: 'shelter',
        latitude: 61.7142,
        longitude: 23.9415,
        elevation: 215,
        shelter_capacity: 2,
        tent_spaces: 2,
        summary: 'Quiet pine ridge bivouac unlocked for Field Pass holders.',
        amenities: ['timber_shelter']
      }

      vi.stubGlobal('fetch', vi.fn().mockImplementation(async (url: string, init?: { headers?: Record<string, string> }) => {
        // Every fetch happens after async boundary; ensure contextLost is active
        contextLost = true

        if (url.includes('/api/field-pass/gate-status')) {
          gateRequests.push({ url, headers: init?.headers })
          const hasCookie = init?.headers?.cookie?.includes(token)
          return { ok: true, json: async () => ({ exists: true, locked: !hasCookie }) }
        }

        cmsRequests.push({ url, headers: init?.headers })
        const hasSession = init?.headers?.['x-field-pass-session'] === token

        if (url.includes('/nitf_locations')) {
          return {
            ok: true,
            json: async () => ({ docs: hasSession && !forceMissingLocation ? [secretLoc] : [] })
          }
        }
        if (url.includes('/nitf_areas')) {
          return { ok: true, json: async () => ({ docs: [{ id: 1, slug: 'pirkanmaa', name: 'Pirkanmaa', locked_count: hasSession ? 0 : 1 }] }) }
        }
        return { ok: true, json: async () => ({ docs: [] }) }
      }))

      const GateCard = await loadSfcComponent('components/molecules/FieldPassGateCard.vue')
      const LocationPage = await loadSfcComponent('pages/locations/[slug].vue', {
        stubs: { FieldPassGateCard: GateCard }
      })

      const unlockedHtml = await renderSfcToHtml(LocationPage)
      expect(unlockedHtml).toContain('Pirkanmaa Quiet Ridge Bivouac')
      expect(unlockedHtml).toContain('FIELD PASS // QUIET DOSSIER')
      expect(unlockedHtml).toContain('field-pass-dossier')
      expect(unlockedHtml).not.toContain('UNLOCK WITH FIELD PASS')
      expect(cmsRequests.length).toBeGreaterThanOrEqual(4)
      for (const req of cmsRequests) {
        expect(req.url.startsWith('http://internal-cms:3000/api/')).toBe(true)
        expect(req.headers).toEqual({ 'x-field-pass-session': token })
      }
      assertNoCookieInUseState(stateStore, token)

      // Also verify checkGateStatus forwards cookie after await Promise.all + await fetchLocationBySlug
      stateStore.clear()
      contextLost = false
      forceMissingLocation = true
      currentRoute.params = { slug: 'revoked-or-missing-quiet-spot' }
      const LocationPageGateCheck = await loadSfcComponent('pages/locations/[slug].vue', {
        stubs: { FieldPassGateCard: GateCard }
      })
      await renderSfcToHtml(LocationPageGateCheck)
      expect(gateRequests).toHaveLength(1)
      expect(gateRequests[0].headers).toEqual({ cookie: cookieHeader })
      assertNoCookieInUseState(stateStore, token)
    })

    it('pages/dispatches/[slug].vue preserves SSR cookie & cmsApiInternal after await Promise.all and forwards cookie to checkGateStatus without leaking cookie to useState', async () => {
      const token = 'v1.ssr-dispatch-member.sig'
      const cookieHeader = `nitf_field_pass=${token}`
      let contextLost = false

      vi.stubGlobal('useRequestHeaders', () => {
        if (contextLost) {
          throw new Error('Nuxt instance is unavailable after await')
        }
        return { cookie: cookieHeader }
      })
      vi.stubGlobal('useRuntimeConfig', () => {
        if (contextLost) {
          throw new Error('Nuxt instance is unavailable after await')
        }
        return {
          cmsApiInternal: 'http://internal-cms:3000/api',
          public: { cmsApiBase: '/api/cms', siteUrl: 'https://nerdintheforest.com' }
        }
      })

      vi.stubGlobal('useAsyncData', async (_key: string, handler: () => Promise<any>) => {
        const promise = handler()
        contextLost = true
        const data = ref(await promise)
        return {
          data,
          refresh: async () => {
            data.value = await handler()
            return data.value
          }
        }
      })

      currentRoute.path = '/dispatches/quiet-ridge-bivouac'
      currentRoute.fullPath = '/dispatches/quiet-ridge-bivouac'
      currentRoute.params = { slug: 'quiet-ridge-bivouac' }

      const cmsRequests: Array<{ url: string; headers?: Record<string, string> }> = []
      const gateRequests: Array<{ url: string; headers?: Record<string, string> }> = []
      let forceMissingDispatch = false

      const secretDispatch = {
        id: 88,
        slug: 'quiet-ridge-bivouac',
        title: 'Quiet Ridge Bivouac Log',
        status: 'published',
        excerpt: 'Private dispatch unlocked on SSR.',
        content: 'Full quiet ridge bivouac field log.',
        has_gpx_file: true,
        gpx_file: { id: 90, url: '/api/nitf_media/file/quiet-ridge.gpx', filename: 'quiet-ridge.gpx' },
        locations: [
          {
            id: 91,
            slug: 'pirkanmaa-quiet-ridge',
            name: 'Pirkanmaa Quiet Ridge Bivouac',
            access_tier: 'field_pass',
            category: 'shelter',
            latitude: 61.7142,
            longitude: 23.9415
          }
        ]
      }

      vi.stubGlobal('fetch', vi.fn().mockImplementation(async (url: string, init?: { headers?: Record<string, string> }) => {
        contextLost = true

        if (url.includes('/api/field-pass/gate-status')) {
          gateRequests.push({ url, headers: init?.headers })
          const hasCookie = init?.headers?.cookie?.includes(token)
          return { ok: true, json: async () => ({ exists: true, locked: !hasCookie }) }
        }

        cmsRequests.push({ url, headers: init?.headers })
        const hasSession = init?.headers?.['x-field-pass-session'] === token

        if (url.includes('/nitf_dispatches')) {
          return {
            ok: true,
            json: async () => ({ docs: hasSession && !forceMissingDispatch ? [secretDispatch] : [] })
          }
        }
        return { ok: true, json: async () => ({ docs: [] }) }
      }))

      const GateCard = await loadSfcComponent('components/molecules/FieldPassGateCard.vue')
      const DispatchPage = await loadSfcComponent('pages/dispatches/[slug].vue', {
        stubs: { FieldPassGateCard: GateCard }
      })

      const unlockedHtml = await renderSfcToHtml(DispatchPage)
      expect(unlockedHtml).toContain('Quiet Ridge Bivouac Log')
      expect(unlockedHtml).toContain('Full quiet ridge bivouac field log.')
      expect(unlockedHtml).toContain('FIELD PASS EDITION // SUBSCRIBER QUIET ROUTE REPORT')
      expect(unlockedHtml).toContain('field-pass-edition')
      expect(unlockedHtml).not.toContain('UNLOCK WITH FIELD PASS')
      expect(cmsRequests.length).toBeGreaterThanOrEqual(4)
      for (const req of cmsRequests) {
        expect(req.url.startsWith('http://internal-cms:3000/api/')).toBe(true)
        expect(req.headers).toEqual({ 'x-field-pass-session': token })
      }
      assertNoCookieInUseState(stateStore, token)

      // Verify checkGateStatus forwards cookie even after await Promise.all + await fetchDispatchBySlug
      stateStore.clear()
      contextLost = false
      forceMissingDispatch = true
      const DispatchPageGateCheck = await loadSfcComponent('pages/dispatches/[slug].vue', {
        stubs: { FieldPassGateCard: GateCard }
      })
      await renderSfcToHtml(DispatchPageGateCheck)
      expect(gateRequests).toHaveLength(1)
      expect(gateRequests[0].headers).toEqual({ cookie: cookieHeader })
      assertNoCookieInUseState(stateStore, token)
    })

    it('useFieldPass.fetchSession forwards synchronously captured SSR cookie even if called after await', async () => {
      const token = 'v1.ssr-session.sig'
      let contextLost = false

      vi.stubGlobal('useRequestHeaders', () => {
        if (contextLost) {
          throw new Error('Nuxt instance is unavailable after await')
        }
        return { cookie: `nitf_field_pass=${token}` }
      })

      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          authenticated: true,
          member: { email: 'hiker@example.com', status: 'active' },
          devCapabilities: { mockCheckout: false, devOutbox: false }
        })
      })
      vi.stubGlobal('fetch', fetchMock)

      const { useFieldPass } = await import('../../composables/useFieldPass')
      const { fetchSession, hasFieldPass } = useFieldPass()

      await Promise.resolve()
      contextLost = true

      await fetchSession()
      expect(hasFieldPass.value).toBe(true)
      expect(fetchMock).toHaveBeenCalledWith('/api/field-pass/session', {
        method: 'GET',
        headers: { cookie: `nitf_field_pass=${token}` },
        body: undefined
      })
      assertNoCookieInUseState(stateStore, token)
    })
  })
})
