import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createSSRApp, defineComponent, ref, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { parse, compileScript, compileTemplate } from 'vue/compiler-sfc'
import ts from 'typescript'
import { useNitfCms } from '../../composables/useNitfCms'

const ROOT_DIR = resolve(__dirname, '../..')

function loadSource(relPath: string): string {
  return readFileSync(resolve(ROOT_DIR, relPath), 'utf8')
}

async function loadSfc(
  relPath: string,
  options: {
    stubs?: Record<string, any>
    mocks?: Record<string, any>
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

  let scriptCode = compiledScript.content
  scriptCode = scriptCode.replace(/from\s+['"]~\/([^'"]+)['"]/g, (_m, subPath: string) => {
    if (subPath.endsWith('.vue')) return `from '${subPath}'`
    return `from '${pathToFileURL(resolve(ROOT_DIR, subPath)).href}'`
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

  const stubMap = options.stubs || {}
  const vueRuntime = await import('vue')
  const fieldPassMod = await import('../../composables/useFieldPass')
  const nitfCmsMod = await import('../../composables/useNitfCms')
  const formattersMod = await import('../../utils/formatters')
  const seoMod = await import('../../utils/seo')
  const geoMod = await import('../../utils/geo')
  const gearLedgerMod = await import('../../utils/gearLedger')
  const tripNavigationMod = await import('../../utils/tripNavigation')
  const mockGearMod = await import('../../data/mockGearData')
  const trailheadNavMod = await import('../../composables/useTrailheadNav')

  let transformedScript = transpiled.outputText
  const importRegex = /^import\s+([\s\S]*?)\s+from\s+['"]([^'"]+)['"];?\s*$/gm
  transformedScript = transformedScript.replace(importRegex, (_m, clause: string, spec: string) => {
    const cleanClause = clause.trim()
    if (cleanClause.startsWith('{')) {
      const inner = cleanClause.slice(1, -1).replace(/\s+as\s+/g, ': ')
      return `const { ${inner} } = __resolveImport(${JSON.stringify(spec)});`
    }
    return `const ${cleanClause} = __resolveImport(${JSON.stringify(spec)}).default;`
  })
  transformedScript = transformedScript.replace(/export\s+default\s+/, 'const __sfc_main__ = ')

  let templateCode = compiledTemplate ? compiledTemplate.code : 'export function render() { return null }'
  templateCode = ts.transpileModule(templateCode, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
      importsNotUsedAsValues: ts.ImportsNotUsedAsValues.Remove
    }
  }).outputText
  templateCode = templateCode.replace(importRegex, (_m, clause: string, spec: string) => {
    const cleanClause = clause.trim()
    if (cleanClause.startsWith('{')) {
      const inner = cleanClause.slice(1, -1).replace(/\s+as\s+/g, ': ')
      return `const { ${inner} } = __resolveImport(${JSON.stringify(spec)});`
    }
    return `const ${cleanClause} = __resolveImport(${JSON.stringify(spec)}).default;`
  })
  templateCode = templateCode.replace(/export\s+function\s+render/, 'function render')

  const resolveImport = (spec: string) => {
    if (spec === 'vue') return vueRuntime
    if (spec === 'vue-router') {
      return {
        useRoute: options.mocks?.useRoute || (() => ({ params: {}, query: {}, fullPath: '/', path: '/' })),
        useRouter: options.mocks?.useRouter || (() => ({ push: vi.fn(), replace: vi.fn() }))
      }
    }
    if (spec.endsWith('.vue')) {
      const fileName = spec.split('/').pop() || spec
      const compName = fileName.replace('.vue', '')
      const stub = stubMap[compName] || stubMap[spec] || defineComponent({
        name: compName,
        props: ['size', 'tone', 'label', 'inline', 'decorative', 'kind', 'slug'],
        template: `<div class="stub-${compName}" :data-label="label"><slot /></div>`
      })
      return { default: stub }
    }
    if (spec.includes('useFieldPass')) return fieldPassMod
    if (spec.includes('useNitfCms')) return nitfCmsMod
    if (spec.includes('formatters')) return formattersMod
    if (spec.includes('utils/seo')) return seoMod
    if (spec.includes('geo')) return geoMod
    if (spec.includes('gearLedger')) return gearLedgerMod
    if (spec.includes('tripNavigation')) return tripNavigationMod
    if (spec.includes('mockGearData')) return mockGearMod
    if (spec.includes('useTrailheadNav')) return trailheadNavMod
    return {}
  }

  const AsyncFn = Object.getPrototypeOf(async function () {}).constructor
  const factory = new AsyncFn(
    '__resolveImport',
    `
    ${transformedScript}
    ${templateCode}
    __sfc_main__.render = render;
    return __sfc_main__;
    `
  )

  return { factory, resolveImport, vueRuntime }
}

async function renderSfc(
  relPath: string,
  options: {
    props?: Record<string, any>
    stubs?: Record<string, any>
    mocks?: Record<string, any>
    globals?: Record<string, any>
  } = {}
): Promise<string> {
  const { factory, resolveImport, vueRuntime } = await loadSfc(relPath, options)

  const g = globalThis as any
  const savedGlobals: Record<string, any> = {}
  const defaultGlobals: Record<string, any> = {
    useHead: vi.fn(),
    useRoute: options.mocks?.useRoute || (() => ({ params: {}, query: {}, fullPath: '/', path: '/' })),
    useRouter: options.mocks?.useRouter || (() => ({ push: vi.fn(), replace: vi.fn() })),
    useState: (_key: string, init?: () => any) => ref(init ? init() : undefined),
    useAsyncData: async (_key: string, fn: () => Promise<any>) => {
      const data = ref(await fn())
      return { data, pending: ref(false), refresh: vi.fn() }
    },
    useRuntimeConfig: () => ({ public: { cmsApiBase: '/api/cms' }, cmsApiInternal: '' }),
    useRequestHeaders: () => ({}),
    ...(options.globals || {})
  }

  for (const [k, v] of Object.entries(defaultGlobals)) {
    savedGlobals[k] = g[k]
    g[k] = v
  }

  try {
    const sfc = await factory(resolveImport)
    const Wrapper = defineComponent({
      async setup() {
        return {}
      },
      render() {
        return h(sfc, options.props || {})
      }
    })

    const app = createSSRApp(Wrapper)
    app.component('NuxtLink', defineComponent({
      props: ['to'],
      template: '<a :href="to"><slot /></a>'
    }))
    app.component('ClientOnly', defineComponent({
      template: '<slot name="fallback" /><slot />'
    }))
    for (const [name, stub] of Object.entries(options.stubs || {})) {
      app.component(name, stub)
    }

    return await renderToString(app)
  } finally {
    for (const [k, v] of Object.entries(savedGlobals)) {
      if (v === undefined) delete g[k]
      else g[k] = v
    }
  }
}

describe('LoadingSpinner & Async Loading States (#31)', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('renders LoadingSpinner atom with role="status", SVG ring, tone/size classes, and optional label', async () => {
    const htmlWithLabel = await renderSfc('components/atoms/LoadingSpinner.vue', {
      props: { size: 'lg', tone: 'beacon', label: 'LOADING FIELD DISPATCH...' }
    })
    expect(htmlWithLabel).toContain('data-testid="loading-spinner"')
    expect(htmlWithLabel).toContain('role="status"')
    expect(htmlWithLabel).toContain('aria-live="polite"')
    expect(htmlWithLabel).toContain('nitf-spinner--lg')
    expect(htmlWithLabel).toContain('nitf-spinner--beacon')
    expect(htmlWithLabel).toContain('width="32"')
    expect(htmlWithLabel).toContain('height="32"')
    expect(htmlWithLabel).toContain('LOADING FIELD DISPATCH...')

    const htmlDecorative = await renderSfc('components/atoms/LoadingSpinner.vue', {
      props: { size: 'xs', tone: 'inverse', inline: true, decorative: true }
    })
    expect(htmlDecorative).toContain('nitf-spinner--inline')
    expect(htmlDecorative).toContain('aria-hidden="true"')
    expect(htmlDecorative).not.toContain('role="status"')
  })

  it('keeps useNitfCms.isLoading true until all concurrent fetches complete', async () => {
    let resolvePosts!: (val: any) => void
    let resolveWaypoints!: (val: any) => void

    const fetchMock = vi.fn((url: string) => {
      if (url.includes('/nitf_dispatches')) {
        return new Promise((resolve) => {
          resolvePosts = resolve
        })
      }
      if (url.includes('/nitf_areas')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({ docs: [] })
        })
      }
      return new Promise((resolve) => {
        resolveWaypoints = resolve
      })
    })
    vi.stubGlobal('fetch', fetchMock)

    const cms = useNitfCms({ apiBase: 'https://cms.test/api', cookieHeader: '' })
    expect(cms.isLoading.value).toBe(false)

    const p1 = cms.fetchPosts()
    const p2 = cms.fetchWaypoints()
    expect(cms.isLoading.value).toBe(true)

    resolvePosts({ ok: true, json: async () => ({ docs: [] }) })
    await p1
    // Waypoints is still pending, so isLoading must remain true
    expect(cms.isLoading.value).toBe(true)

    resolveWaypoints({ ok: true, json: async () => ({ docs: [] }) })
    await p2
    expect(cms.isLoading.value).toBe(false)
  })

  it('renders LoadingSpinner in MobileRecentLocationsCarousel when isLoading is true and list is empty', async () => {
    const LoadingSpinnerComp = (await loadSfc('components/atoms/LoadingSpinner.vue')).factory
    const { factory, resolveImport } = await loadSfc('components/atoms/LoadingSpinner.vue')
    const spinnerSfc = await factory(resolveImport)

    const htmlLoading = await renderSfc('components/molecules/MobileRecentLocationsCarousel.vue', {
      props: {
        fieldNotes: [],
        lockedTeasers: [],
        hasAnyLocations: false,
        isLoading: true
      },
      stubs: {
        LoadingSpinner: spinnerSfc
      }
    })
    expect(htmlLoading).toContain('data-testid="loading-spinner"')
    expect(htmlLoading).toContain('LOADING WAYPOINTS...')
    expect(htmlLoading).not.toContain('No locations published yet')

    const htmlIdleEmpty = await renderSfc('components/molecules/MobileRecentLocationsCarousel.vue', {
      props: {
        fieldNotes: [],
        lockedTeasers: [],
        hasAnyLocations: false,
        isLoading: false
      },
      stubs: {
        LoadingSpinner: spinnerSfc
      }
    })
    expect(htmlIdleEmpty).toContain('No locations published yet')
    expect(htmlIdleEmpty).not.toContain('LOADING WAYPOINTS...')
    expect(LoadingSpinnerComp).toBeDefined()
  })

  it('renders LoadingSpinner instead of Not Found while pages/locations/[slug].vue or pages/dispatches/[slug].vue is pending', async () => {
    const { factory, resolveImport } = await loadSfc('components/atoms/LoadingSpinner.vue')
    const spinnerSfc = await factory(resolveImport)

    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ docs: [], exists: false, locked: false }) })))

    const locationHtml = await renderSfc('pages/locations/[slug].vue', {
      mocks: {
        useRoute: () => ({ params: { slug: 'pending-shelter' }, query: {}, fullPath: '/locations/pending-shelter' })
      },
      globals: {
        useAsyncData: async () => ({
          data: ref({ location: null, gateLocked: false }),
          pending: ref(true),
          refresh: vi.fn()
        })
      },
      stubs: {
        LoadingSpinner: spinnerSfc
      }
    })
    expect(locationHtml).toContain('data-testid="loading-spinner"')
    expect(locationHtml).toContain('LOADING WAYPOINT DOSSIER...')
    expect(locationHtml).not.toContain('Waypoint Survey Not Found')

    const dispatchHtml = await renderSfc('pages/dispatches/[slug].vue', {
      mocks: {
        useRoute: () => ({ params: { slug: 'pending-dispatch' }, query: {}, fullPath: '/dispatches/pending-dispatch' })
      },
      globals: {
        useAsyncData: async () => ({
          data: ref({ dispatch: null, gateLocked: false }),
          pending: ref(true),
          refresh: vi.fn()
        })
      },
      stubs: {
        LoadingSpinner: spinnerSfc
      }
    })
    expect(dispatchHtml).toContain('data-testid="loading-spinner"')
    expect(dispatchHtml).toContain('LOADING FIELD DISPATCH...')
    expect(dispatchHtml).not.toContain('Dispatch Not Found')
  })

  it('renders LoadingSpinner on pages/ledger.vue and pages/gear/items/[slug].vue while pending', async () => {
    const { factory, resolveImport } = await loadSfc('components/atoms/LoadingSpinner.vue')
    const spinnerSfc = await factory(resolveImport)

    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ docs: [] }) })))

    const ledgerHtml = await renderSfc('pages/ledger.vue', {
      globals: {
        useAsyncData: async () => ({
          data: ref([]),
          pending: ref(true),
          refresh: vi.fn()
        })
      },
      stubs: {
        LoadingSpinner: spinnerSfc
      }
    })
    expect(ledgerHtml).toContain('data-testid="loading-spinner"')
    expect(ledgerHtml).toContain('LOADING FIELD DISPATCHES...')
    expect(ledgerHtml).not.toContain('No field dispatches published yet.')

    const gearProductHtml = await renderSfc('pages/gear/items/[slug].vue', {
      mocks: {
        useRoute: () => ({ params: { slug: 'pending-tent' }, query: {}, fullPath: '/gear/items/pending-tent' })
      },
      globals: {
        useAsyncData: async () => ({
          data: ref(null),
          pending: ref(true),
          refresh: vi.fn()
        })
      },
      stubs: {
        LoadingSpinner: spinnerSfc
      }
    })
    expect(gearProductHtml).toContain('data-testid="loading-spinner"')
    expect(gearProductHtml).toContain('LOADING GEAR SPECIFICATIONS...')
    expect(gearProductHtml).not.toContain('Gear Item Not Found')
  })

  it('renders LoadingSpinner in FieldPassModal when isLoading is true and on pages/field-pass/verify.vue during verification', async () => {
    const { factory, resolveImport } = await loadSfc('components/atoms/LoadingSpinner.vue')
    const spinnerSfc = await factory(resolveImport)

    const modalHtml = await renderSfc('components/organisms/FieldPassModal.vue', {
      globals: {
        useState: (key: string, init?: () => any) => {
          if (key === 'nitf-field-pass-loading') return ref(true)
          if (key === 'nitf-field-pass-modal-open') return ref(true)
          return ref(init ? init() : undefined)
        }
      },
      stubs: {
        LoadingSpinner: spinnerSfc
      }
    })
    expect(modalHtml).toContain('data-testid="loading-spinner"')
    expect(modalHtml).toContain('OPENING CHECKOUT...')
    expect(modalHtml).toContain('SENDING LINK...')

    const verifyHtml = await renderSfc('pages/field-pass/verify.vue', {
      mocks: {
        useRoute: () => ({ query: { token: 'sample-token' } })
      },
      stubs: {
        LoadingSpinner: spinnerSfc
      }
    })
    expect(verifyHtml).toContain('data-testid="loading-spinner"')
    expect(verifyHtml).toContain('Verifying Field Pass...')
    expect(verifyHtml).toContain('ACTIVATING SESSION...')
  })

  it('verifies AtlasMapView.vue, pages/gear/index.vue, and pages/field-pass/index.vue wire LoadingSpinner', () => {
    const indexSrc = loadSource('components/organisms/AtlasMapView.vue')
    expect(indexSrc).toContain('LoadingSpinner')
    expect(indexSrc).toContain('isAtlasLoading')
    expect(indexSrc).toContain('isDeepLinkLoading')

    const gearIndexSrc = loadSource('pages/gear/index.vue')
    expect(gearIndexSrc).toContain('LoadingSpinner')
    expect(gearIndexSrc).toContain('isGearLoading')

    const fieldPassIndexSrc = loadSource('pages/field-pass/index.vue')
    expect(fieldPassIndexSrc).toContain('LoadingSpinner')
  })
})
