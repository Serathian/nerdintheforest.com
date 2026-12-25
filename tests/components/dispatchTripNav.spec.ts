import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createSSRApp, defineComponent, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { parse, compileScript, compileTemplate } from 'vue/compiler-sfc'
import ts from 'typescript'
import { buildTripNavigation } from '../../utils/tripNavigation'
import type { Dispatch, Trip } from '../../types/models'

const ROOT_DIR = resolve(__dirname, '../..')

async function compileDispatchTripNav() {
  const fullPath = resolve(ROOT_DIR, 'components/DispatchTripNav.vue')
  const source = readFileSync(fullPath, 'utf8')
  const { descriptor } = parse(source, { filename: fullPath })
  const id = 'DispatchTripNav_test'
  const compiledScript = compileScript(descriptor, { id, inlineTemplate: false })
  const transpiled = ts.transpileModule(compiledScript.content, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
      importsNotUsedAsValues: ts.ImportsNotUsedAsValues.Remove
    }
  })

  const compiledTemplate = compileTemplate({
    source: descriptor.template!.content,
    filename: fullPath,
    id,
    compilerOptions: {
      expressionPlugins: ['typescript'],
      bindingMetadata: compiledScript.bindings
    }
  })

  const vueRuntime = await import('vue')
  const tplCode = compiledTemplate.code
    .replace(/import\s+\{([^}]+)\}\s+from\s+['"]vue['"];?/, (_m, names: string) => {
      const normalized = names.replace(/\s+as\s+/g, ': ')
      return `const {${normalized}} = __vue__;`
    })
    .replace(/export\s+function\s+render/, 'function render')
  const transpiledTpl = ts.transpileModule(tplCode, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 }
  })
  const renderFn = new Function('__vue__', `${transpiledTpl.outputText}; return render;`)(vueRuntime)

  const bodyCode = transpiled.outputText
    .replace(/import\s+\{([^}]+)\}\s+from\s+['"]vue['"];?/g, (_m, names: string) => {
      const normalized = names.replace(/\s+as\s+/g, ': ')
      return `const {${normalized}} = __vue__;`
    })
    .replace(/export\s+default\s+/, 'const __sfc__ = ')
  const sfc = new Function('__vue__', `${bodyCode}; return __sfc__;`)(vueRuntime)
  sfc.render = renderFn
  return sfc
}

const NuxtLinkStub = defineComponent({
  name: 'NuxtLink',
  props: ['to'],
  setup(props, { slots, attrs }) {
    return () => h('a', { ...attrs, href: String(props.to || '#') }, slots.default?.())
  }
})

const trip: Trip = {
  id: 'trip-1',
  slug: 'seitseminen-traverse',
  title: 'Seitseminen Traverse',
  totalDays: 4
}

function makeDay(dayNumber: number, slug: string, title: string): Dispatch {
  return {
    id: slug,
    slug,
    title,
    publishedAt: '2026-02-10T10:00:00Z',
    status: 'published',
    trip,
    dayNumber,
    locations: [],
    content: ['Notes']
  }
}

describe('DispatchTripNav.vue & Ledger Trip Badge', () => {
  it('renders Day X of Y header, published previous day, and Coming soon next day', async () => {
    const Comp = await compileDispatchTripNav()
    const day1 = makeDay(1, 'day-1-mire', 'Across the Frozen Mire')
    const day2 = makeDay(2, 'day-2-ridge', 'Ridge Shelter Camp')
    const day4 = makeDay(4, 'day-4-out', 'Ski Out to Kovero')

    const nav = buildTripNavigation(day2, [day1, day2, day4])!
    const app = createSSRApp({
      render: () => h(Comp, { navigation: nav })
    })
    app.component('NuxtLink', NuxtLinkStub)

    const html = await renderToString(app)
    expect(html).toContain('Seitseminen Traverse')
    expect(html).toContain('DAY 2 OF 4')
    expect(html).toContain('PREVIOUS DAY · DAY 1')
    expect(html).toContain('Across the Frozen Mire')
    expect(html).toContain('/dispatches/day-1-mire')
    expect(html).toContain('NEXT DAY · DAY 3')
    expect(html).toContain('Coming soon')
    expect(html).toContain('/dispatches/day-4-out')
  })

  it('renders Coming soon for previous day when Day 1 is unpublished', async () => {
    const Comp = await compileDispatchTripNav()
    const day2 = makeDay(2, 'day-2-ridge', 'Ridge Shelter Camp')

    const nav = buildTripNavigation(day2, [day2])!
    const app = createSSRApp({
      render: () => h(Comp, { navigation: nav })
    })
    app.component('NuxtLink', NuxtLinkStub)

    const html = await renderToString(app)
    expect(html).toContain('PREVIOUS DAY · DAY 1')
    expect(html).toContain('NEXT DAY · DAY 3')
    expect(html).toContain('Coming soon')
  })

  it('omits Previous Day on Day 1 and omits Next Day on Day N', async () => {
    const Comp = await compileDispatchTripNav()
    const day1 = makeDay(1, 'day-1-mire', 'Across the Frozen Mire')
    const day4 = makeDay(4, 'day-4-out', 'Ski Out to Kovero')

    const navDay1 = buildTripNavigation(day1, [day1, day4])!
    const app1 = createSSRApp({ render: () => h(Comp, { navigation: navDay1 }) })
    app1.component('NuxtLink', NuxtLinkStub)
    const html1 = await renderToString(app1)
    expect(html1).not.toContain('PREVIOUS DAY')
    expect(html1).toContain('NEXT DAY · DAY 2')

    const navDay4 = buildTripNavigation(day4, [day1, day4])!
    const app4 = createSSRApp({ render: () => h(Comp, { navigation: navDay4 }) })
    app4.component('NuxtLink', NuxtLinkStub)
    const html4 = await renderToString(app4)
    expect(html4).toContain('PREVIOUS DAY · DAY 3')
    expect(html4).not.toContain('NEXT DAY')
  })

  it('renders trip pill badge in pages/ledger.vue and trip badge in pages/dispatches/[slug].vue', () => {
    const ledgerSrc = readFileSync(resolve(ROOT_DIR, 'pages/ledger.vue'), 'utf8')
    expect(ledgerSrc).toContain('entry.dispatch.tripInfo')
    expect(ledgerSrc).toContain('trip-pill')

    const dispatchSrc = readFileSync(resolve(ROOT_DIR, 'pages/dispatches/[slug].vue'), 'utf8')
    expect(dispatchSrc).toContain('trip-day-badge')
    expect(dispatchSrc).toContain('DispatchTripNav')
    expect(dispatchSrc).toContain('buildTripNavigation')
  })
})
