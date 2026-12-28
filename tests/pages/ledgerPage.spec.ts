import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createSSRApp, defineComponent, ref, computed } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { parse, compileScript, compileTemplate } from 'vue/compiler-sfc'
import ts from 'typescript'
import { MARKER_STYLES, getMarkerStyle } from '../../utils/mapMarkers'

const ROOT_DIR = resolve(__dirname, '../..')

function loadSource(relPath: string): string {
  return readFileSync(resolve(ROOT_DIR, relPath), 'utf8')
}

async function compileSfc(
  relPath: string,
  resolveImport: (spec: string) => any
) {
  const fullPath = resolve(ROOT_DIR, relPath)
  const source = readFileSync(fullPath, 'utf8')
  const { descriptor } = parse(source, { filename: fullPath })
  const id = relPath.replace(/[^a-zA-Z0-9]/g, '_')

  const compiledScript = compileScript(descriptor, {
    id,
    inlineTemplate: false
  })

  const transpiled = ts.transpileModule(compiledScript.content, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
      importsNotUsedAsValues: ts.ImportsNotUsedAsValues.Remove
    }
  })

  const compiledTemplate = descriptor.template
    ? compileTemplate({
        source: descriptor.template.content,
        filename: fullPath,
        id,
        compilerOptions: {
          expressionPlugins: ['typescript'],
          bindingMetadata: compiledScript.bindings
        }
      })
    : null

  const vueRuntime = await import('vue')

  const importBindings: string[] = []
  const bodyCode = transpiled.outputText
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

  let renderFn: any = undefined
  if (compiledTemplate) {
    const tplCode = compiledTemplate.code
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
    renderFn = new Function('__vue__', `${transpiledTpl.outputText}; return render;`)(vueRuntime)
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

async function renderComponentToHtml(comp: any, props: Record<string, any> = {}): Promise<string> {
  const Wrapper = defineComponent({
    name: 'LedgerTestApp',
    setup() {
      return { comp, props }
    },
    template: `<Suspense><component :is="comp" v-bind="props" /></Suspense>`
  })
  const app = createSSRApp(Wrapper)
  const ctx: { teleports?: Record<string, string> } = {}
  const html = await renderToString(app, ctx)
  return `${html}${ctx.teleports?.body || ''}`
}

describe('Ledger Page Location Badge Icons (Issue #65)', () => {
  const stateStore = new Map<string, any>()

  beforeEach(() => {
    stateStore.clear()
    vi.stubGlobal('useState', (key: string, init?: () => any) => {
      if (!stateStore.has(key)) {
        stateStore.set(key, ref(init ? init() : undefined))
      }
      return stateStore.get(key)
    })
    vi.stubGlobal('useRuntimeConfig', () => ({
      public: { cmsUrl: 'http://localhost:3000/api' },
      cmsApiInternal: ''
    }))
    vi.stubGlobal('useRequestHeaders', () => ({}))
    vi.stubGlobal('useRequestEvent', () => null)
    vi.stubGlobal('useHead', () => {})
    vi.stubGlobal('useRouter', () => ({ push: vi.fn(), replace: vi.fn() }))
    vi.stubGlobal('useRoute', () => ({ path: '/ledger', query: {}, params: {} }))
    vi.stubGlobal('useAsyncData', async (_key: string, handler: () => Promise<any>) => {
      const data = ref(await handler())
      return { data, pending: ref(false), error: ref(null), refresh: vi.fn() }
    })
    vi.stubGlobal('computed', computed)
    vi.stubGlobal('ref', ref)
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ docs: [] }), {
        status: 200,
        headers: { 'content-type': 'application/json' }
      })
    ))
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('uses CategoryIcon instead of Material Symbols getCategoryIcon in pages/ledger.vue', () => {
    const ledgerSource = loadSource('pages/ledger.vue')
    expect(ledgerSource).toContain('<CategoryIcon')
    expect(ledgerSource).not.toContain('getCategoryIcon(')
  })

  it('renders CategoryIcon with the exact atlas map SVG path for every category in MARKER_STYLES', async () => {
    const vueRuntime = await import('vue')
    const mapMarkersMod = await import('../../utils/mapMarkers')
    const CategoryIcon = await compileSfc('components/atoms/CategoryIcon.vue', (spec) => {
      if (spec === 'vue') return vueRuntime
      if (spec.includes('mapMarkers')) return mapMarkersMod
      return {}
    })

    for (const [category, style] of Object.entries(MARKER_STYLES)) {
      const html = await renderComponentToHtml(CategoryIcon, { category, size: 12 })
      expect(html).toContain('<svg')
      expect(html).toContain(`d="${style.icon}"`)
    }

    const fallbackHtml = await renderComponentToHtml(CategoryIcon, { category: 'unknown_type', size: 12 })
    expect(fallbackHtml).toContain(`d="${getMarkerStyle('unknown_type').icon}"`)
  })

  it('renders ledger dispatch card location badges with the exact same SVG icons as the atlas map', async () => {
    const vueRuntime = await import('vue')
    const mapMarkersMod = await import('../../utils/mapMarkers')
    const formattersMod = await import('../../utils/formatters')
    const seoMod = await import('../../utils/seo')
    const tripNavigationMod = await import('../../utils/tripNavigation')
    const nitfCmsMod = await import('../../composables/useNitfCms')
    const fieldPassMod = await import('../../composables/useFieldPass')

    const CategoryIcon = await compileSfc('components/atoms/CategoryIcon.vue', (spec) => {
      if (spec === 'vue') return vueRuntime
      if (spec.includes('mapMarkers')) return mapMarkersMod
      return {}
    })

    const LedgerFilterModal = await compileSfc('components/organisms/LedgerFilterModal.vue', (spec) => {
      if (spec === 'vue') return vueRuntime
      if (spec.includes('CategoryIcon.vue')) return { default: CategoryIcon }
      if (spec.includes('formatters')) return formattersMod
      if (spec.includes('utils/seo')) return seoMod
      if (spec.includes('useNitfCms')) return nitfCmsMod
      return {}
    })

    const LoadingSpinner = defineComponent({
      name: 'LoadingSpinner',
      props: ['size', 'tone', 'inline', 'label'],
      template: '<div class="loading-spinner-stub" />'
    })

    const LedgerPage = await compileSfc('pages/ledger.vue', (spec) => {
      if (spec === 'vue') return vueRuntime
      if (spec === 'vue-router') {
        return {
          useRouter: () => (globalThis as any).useRouter(),
          useRoute: () => (globalThis as any).useRoute()
        }
      }
      if (spec.includes('CategoryIcon.vue')) return { default: CategoryIcon }
      if (spec.includes('LedgerFilterModal.vue')) return { default: LedgerFilterModal }
      if (spec.includes('LoadingSpinner.vue')) return { default: LoadingSpinner }
      if (spec.includes('formatters')) return formattersMod
      if (spec.includes('utils/seo')) return seoMod
      if (spec.includes('tripNavigation')) return tripNavigationMod
      if (spec.includes('useNitfCms')) return nitfCmsMod
      if (spec.includes('useFieldPass')) return fieldPassMod
      return {}
    })

    const cms = nitfCmsMod.useNitfCms()
    cms.areas.value = [
      { id: 'area-1', slug: 'pirkanmaa', name: 'Pirkanmaa', country: 'Finland', description: 'Forest', center: [23.8, 61.5] }
    ]
    cms.locations.value = [
      {
        id: 'loc-lean',
        slug: 'loc-lean',
        name: 'Kuusijärvi Laavu',
        category: 'lean_to',
        area: 'pirkanmaa',
        amenities: [],
        latitude: 61.5,
        longitude: 23.8
      },
      {
        id: 'loc-hut',
        slug: 'loc-hut',
        name: 'Korsbekken Kota',
        category: 'lappish_hut',
        area: 'pirkanmaa',
        amenities: [],
        latitude: 61.6,
        longitude: 23.9
      },
      {
        id: 'loc-fire',
        slug: 'loc-fire',
        name: 'Harju Hearth',
        category: 'fire_pit',
        area: 'pirkanmaa',
        amenities: [],
        latitude: 61.7,
        longitude: 24.0
      }
    ]
    cms.dispatches.value = [
      {
        id: 'disp-1',
        slug: 'ridge-traverse',
        title: 'Ridge Traverse',
        status: 'published',
        publishedAt: '2026-10-12T00:00:00.000Z',
        excerpt: 'Autumn ridge survey.',
        content: 'Survey notes.',
        locations: ['loc-lean', 'loc-hut', 'loc-fire']
      }
    ]

    const html = await renderComponentToHtml(LedgerPage)

    expect(html).toContain('Kuusijärvi Laavu')
    expect(html).toContain('Korsbekken Kota')
    expect(html).toContain('Harju Hearth')

    // Each location badge must render the exact atlas map SVG path from getMarkerStyle
    expect(html).toContain(`d="${getMarkerStyle('lean_to').icon}"`)
    expect(html).toContain(`d="${getMarkerStyle('lappish_hut').icon}"`)
    expect(html).toContain(`d="${getMarkerStyle('fire_pit').icon}"`)
    expect(html).toContain('class="category-svg-icon shrink-0 tag-icon"')
  })

  it('sorts dispatches by expedition date (startDate / endDate) descending rather than publishedAt (Issue #89)', async () => {
    const vueRuntime = await import('vue')
    const mapMarkersMod = await import('../../utils/mapMarkers')
    const formattersMod = await import('../../utils/formatters')
    const seoMod = await import('../../utils/seo')
    const tripNavigationMod = await import('../../utils/tripNavigation')
    const nitfCmsMod = await import('../../composables/useNitfCms')
    const fieldPassMod = await import('../../composables/useFieldPass')

    const CategoryIcon = await compileSfc('components/atoms/CategoryIcon.vue', (spec) => {
      if (spec === 'vue') return vueRuntime
      if (spec.includes('mapMarkers')) return mapMarkersMod
      return {}
    })

    const LedgerPage = await compileSfc('pages/ledger.vue', (spec) => {
      if (spec === 'vue') return vueRuntime
      if (spec === 'vue-router') {
        return {
          useRouter: () => (globalThis as any).useRouter(),
          useRoute: () => (globalThis as any).useRoute()
        }
      }
      if (spec.includes('CategoryIcon.vue')) return { default: CategoryIcon }
      if (spec.includes('formatters')) return formattersMod
      if (spec.includes('utils/seo')) return seoMod
      if (spec.includes('tripNavigation')) return tripNavigationMod
      if (spec.includes('useNitfCms')) return nitfCmsMod
      if (spec.includes('useFieldPass')) return fieldPassMod
      return {}
    })

    const cms = nitfCmsMod.useNitfCms()
    cms.areas.value = [
      { id: 'area-1', slug: 'pirkanmaa', name: 'Pirkanmaa', country: 'Finland', description: 'Forest', center: [23.8, 61.5] }
    ]
    cms.locations.value = []
    cms.dispatches.value = [
      {
        id: 'disp-old-trip-new-pub',
        slug: 'august-trip-published-late',
        title: 'August Trip Published Late',
        status: 'published',
        startDate: '2026-08-10T00:00:00.000Z',
        publishedAt: '2026-11-20T00:00:00.000Z',
        excerpt: 'Older trip published later.',
        content: 'Notes.',
        locations: []
      },
      {
        id: 'disp-new-trip-old-pub',
        slug: 'october-trip-published-early',
        title: 'October Trip Published Early',
        status: 'published',
        startDate: '2026-10-15T00:00:00.000Z',
        publishedAt: '2026-09-01T00:00:00.000Z',
        excerpt: 'Newer trip.',
        content: 'Notes.',
        locations: []
      }
    ]

    const html = await renderComponentToHtml(LedgerPage)
    const octIdx = html.indexOf('October Trip Published Early')
    const augIdx = html.indexOf('August Trip Published Late')
    expect(octIdx).toBeGreaterThan(-1)
    expect(augIdx).toBeGreaterThan(-1)
    expect(octIdx).toBeLessThan(augIdx)
  })
})

describe('Ledger Page Filter Button & LedgerFilterModal (Issue #92)', () => {
  const stateStore = new Map<string, any>()

  beforeEach(() => {
    stateStore.clear()
    vi.stubGlobal('useState', (key: string, init?: () => any) => {
      if (!stateStore.has(key)) {
        stateStore.set(key, ref(init ? init() : undefined))
      }
      return stateStore.get(key)
    })
    vi.stubGlobal('useRuntimeConfig', () => ({
      public: { cmsUrl: 'http://localhost:3000/api' },
      cmsApiInternal: ''
    }))
    vi.stubGlobal('useRequestHeaders', () => ({}))
    vi.stubGlobal('useRequestEvent', () => null)
    vi.stubGlobal('useHead', () => {})
    vi.stubGlobal('useRouter', () => ({ push: vi.fn(), replace: vi.fn() }))
    vi.stubGlobal('useRoute', () => ({ path: '/ledger', query: {}, params: {} }))
    vi.stubGlobal('useAsyncData', async (_key: string, handler: () => Promise<any>) => {
      const data = ref(await handler())
      return { data, pending: ref(false), error: ref(null), refresh: vi.fn() }
    })
    vi.stubGlobal('computed', computed)
    vi.stubGlobal('ref', ref)
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ docs: [] }), {
        status: 200,
        headers: { 'content-type': 'application/json' }
      })
    ))
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('condenses always-visible filter pills into a Filter button in pages/ledger.vue', async () => {
    const ledgerSource = loadSource('pages/ledger.vue')
    expect(ledgerSource).not.toContain('filter-chips-row')
    expect(ledgerSource).toContain('<LedgerFilterModal')
    expect(ledgerSource).toContain('data-testid="ledger-filter-btn"')

    const vueRuntime = await import('vue')
    const mapMarkersMod = await import('../../utils/mapMarkers')
    const formattersMod = await import('../../utils/formatters')
    const seoMod = await import('../../utils/seo')
    const nitfCmsMod = await import('../../composables/useNitfCms')
    const fieldPassMod = await import('../../composables/useFieldPass')

    const CategoryIcon = await compileSfc('components/atoms/CategoryIcon.vue', (spec) => {
      if (spec === 'vue') return vueRuntime
      if (spec.includes('mapMarkers')) return mapMarkersMod
      return {}
    })
    const LedgerFilterModal = await compileSfc('components/organisms/LedgerFilterModal.vue', (spec) => {
      if (spec === 'vue') return vueRuntime
      if (spec.includes('CategoryIcon.vue')) return { default: CategoryIcon }
      if (spec.includes('formatters')) return formattersMod
      if (spec.includes('utils/seo')) return seoMod
      if (spec.includes('useNitfCms')) return nitfCmsMod
      return {}
    })
    const LoadingSpinner = defineComponent({
      name: 'LoadingSpinner',
      props: ['size', 'tone', 'inline', 'label'],
      template: '<div class="loading-spinner-stub" />'
    })
    const tripNavigationMod = await import('../../utils/tripNavigation')
    const LedgerPage = await compileSfc('pages/ledger.vue', (spec) => {
      if (spec === 'vue') return vueRuntime
      if (spec === 'vue-router') {
        return {
          useRouter: () => (globalThis as any).useRouter(),
          useRoute: () => (globalThis as any).useRoute()
        }
      }
      if (spec.includes('CategoryIcon.vue')) return { default: CategoryIcon }
      if (spec.includes('LedgerFilterModal.vue')) return { default: LedgerFilterModal }
      if (spec.includes('LoadingSpinner.vue')) return { default: LoadingSpinner }
      if (spec.includes('formatters')) return formattersMod
      if (spec.includes('utils/seo')) return seoMod
      if (spec.includes('tripNavigation')) return tripNavigationMod
      if (spec.includes('useNitfCms')) return nitfCmsMod
      if (spec.includes('useFieldPass')) return fieldPassMod
      return {}
    })

    const html = await renderComponentToHtml(LedgerPage)
    expect(html).toContain('data-testid="ledger-filter-btn"')
    expect(html).toContain('>Filter<')
    expect(html).not.toContain('data-testid="ledger-filter-badge"')
    expect(html).not.toContain('data-testid="ledger-filter-modal"')
  })

  it('renders LedgerFilterModal with category pills, expedition areas, and live matching count', async () => {
    const vueRuntime = await import('vue')
    const mapMarkersMod = await import('../../utils/mapMarkers')
    const formattersMod = await import('../../utils/formatters')
    const seoMod = await import('../../utils/seo')
    const nitfCmsMod = await import('../../composables/useNitfCms')

    const cms = nitfCmsMod.useNitfCms()
    cms.areas.value = [
      { id: 'area-1', slug: 'pirkanmaa', name: 'Pirkanmaa', country: 'Finland', description: 'Forest', center: [23.8, 61.5] },
      { id: 'area-2', slug: 'nordmarka', name: 'Nordmarka', country: 'Norway', description: 'Woods', center: [10.7, 60.0] }
    ]

    const CategoryIcon = await compileSfc('components/atoms/CategoryIcon.vue', (spec) => {
      if (spec === 'vue') return vueRuntime
      if (spec.includes('mapMarkers')) return mapMarkersMod
      return {}
    })
    const LedgerFilterModal = await compileSfc('components/organisms/LedgerFilterModal.vue', (spec) => {
      if (spec === 'vue') return vueRuntime
      if (spec.includes('CategoryIcon.vue')) return { default: CategoryIcon }
      if (spec.includes('formatters')) return formattersMod
      if (spec.includes('utils/seo')) return seoMod
      if (spec.includes('useNitfCms')) return nitfCmsMod
      return {}
    })

    const sampleDispatches = [
      {
        isVideo: true,
        primaryArea: 'Pirkanmaa',
        resolvedLocs: [{ category: 'LEAN_TO', areaId: 'pirkanmaa', areaName: 'Pirkanmaa' }]
      },
      {
        isVideo: false,
        primaryArea: 'Nordmarka',
        resolvedLocs: [{ category: 'LAPPISH_HUT', areaId: 'nordmarka', areaName: 'Nordmarka' }]
      }
    ]

    const htmlDefault = await renderComponentToHtml(LedgerFilterModal, {
      isOpen: true,
      activeFilters: { category: 'ALL', area: 'ALL' },
      matchingCount: 2,
      dispatches: sampleDispatches
    })

    expect(htmlDefault).toContain('data-testid="ledger-filter-modal"')
    expect(htmlDefault).toContain('Dispatch Filters')
    expect(htmlDefault).toContain('All Dispatches')
    expect(htmlDefault).toContain('Field Films')
    expect(htmlDefault).toContain('Lean-to')
    expect(htmlDefault).toContain('Pirkanmaa')
    expect(htmlDefault).toContain('Nordmarka')
    expect(htmlDefault).toContain('APPLY // 2 FOUND')
    expect(htmlDefault).toContain('disabled')

    const htmlFiltered = await renderComponentToHtml(LedgerFilterModal, {
      isOpen: true,
      activeFilters: { category: 'VIDEO', area: 'pirkanmaa' },
      matchingCount: 1,
      dispatches: sampleDispatches
    })

    expect(htmlFiltered).toContain('APPLY // 1 FOUND')
    expect(htmlFiltered).toContain('data-testid="ledger-filter-category-VIDEO"')
    expect(htmlFiltered).toContain('data-testid="ledger-filter-area-pirkanmaa"')
  })
})
