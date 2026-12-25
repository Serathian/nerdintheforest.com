import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createSSRApp, defineComponent, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { parse, compileScript, compileTemplate } from 'vue/compiler-sfc'
import ts from 'typescript'
import { buildTripNavigation, buildLedgerEntries } from '../../utils/tripNavigation'
import * as formattersMod from '../../utils/formatters'
import type { Dispatch, Trip } from '../../types/models'

const ROOT_DIR = resolve(__dirname, '../..')

async function compileSfc(relPath: string, extraImports: Record<string, any> = {}) {
  const fullPath = resolve(ROOT_DIR, relPath)
  const source = readFileSync(fullPath, 'utf8')
  const { descriptor } = parse(source, { filename: fullPath })
  const id = relPath.replace(/[^a-zA-Z0-9]/g, '_')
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

  const resolveImport = (spec: string) => {
    if (spec === 'vue') return vueRuntime
    if (spec.includes('formatters')) return formattersMod
    if (extraImports[spec]) return extraImports[spec]
    return {}
  }

  const factory = new Function('__resolveImport', '__vue__', `${importBindings.join('\n')}\n${bodyCode}\nreturn __sfc__;`)
  const sfc = factory(resolveImport, vueRuntime)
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
    const Comp = await compileSfc('components/DispatchTripNav.vue')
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
    const Comp = await compileSfc('components/DispatchTripNav.vue')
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
    const Comp = await compileSfc('components/DispatchTripNav.vue')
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

  it('renders LedgerTripGroup vertical left-side waypoint trail with published #day slots and Coming soon entry, and keeps ledger cards free of trip pills', async () => {
    const GroupComp = await compileSfc('components/molecules/LedgerTripGroup.vue')
    const day1 = { ...makeDay(1, 'day-1-mire', 'Across the Frozen Mire'), distanceKm: 8.4 }
    const day2 = { ...makeDay(2, 'day-2-ridge', 'Ridge Shelter Camp'), distanceKm: 12.1 }
    const entries = buildLedgerEntries([day1, day2])
    const groupEntry = entries[0]
    expect(groupEntry.kind).toBe('trip_group')

    if (groupEntry.kind === 'trip_group') {
      const app = createSSRApp({
        render: () => h(
          GroupComp,
          {
            trip: { ...trip, totalDays: 3, summary: 'Three days across frozen mires.' },
            days: [
              ...groupEntry.days.slice(0, 2),
              { dayNumber: 3, status: 'coming_soon' }
            ],
            publishedCount: 2
          },
          {
            day: ({ day }: { day: any }) =>
              h('article', { class: 'ledger-card' }, `Card: ${day.title}`)
          }
        )
      })
      app.component('NuxtLink', NuxtLinkStub)

      const html = await renderToString(app)
      expect(html).toContain('EXPEDITION')
      expect(html).toContain('Seitseminen Traverse')
      expect(html).toContain('2 / 3 DAYS')
      expect(html).toContain('DAY 1')
      expect(html).toContain('DAY 2')
      expect(html).toContain('DAY 3')
      expect(html).toContain('Card: Across the Frozen Mire')
      expect(html).toContain('Card: Ridge Shelter Camp')
      expect(html).toContain('DAY 3 · FIELD DISPATCH COMING SOON')
    }

    const ledgerSrc = readFileSync(resolve(ROOT_DIR, 'pages/ledger.vue'), 'utf8')
    expect(ledgerSrc).toContain('LedgerTripGroup')
    expect(ledgerSrc).toContain('buildLedgerEntries')
    expect(ledgerSrc).toContain('#day="{ day')
    expect(ledgerSrc).not.toContain('trip-pill')

    const dispatchSrc = readFileSync(resolve(ROOT_DIR, 'pages/dispatches/[slug].vue'), 'utf8')
    expect(dispatchSrc).toContain('trip-day-badge')
    expect(dispatchSrc).toContain('DispatchTripNav')
    expect(dispatchSrc).toContain('buildTripNavigation')
  })
})
