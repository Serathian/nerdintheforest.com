import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createSSRApp, defineComponent, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { parse, compileScript, compileTemplate } from 'vue/compiler-sfc'
import ts from 'typescript'
import { convertLoadoutToKit } from '../../utils/gearKitTransformers'
import type { Loadout, GearSet } from '../../types/models'

const ROOT_DIR = resolve(__dirname, '../..')

async function compileLoadoutDetailView() {
  const fullPath = resolve(ROOT_DIR, 'components/gear/LoadoutDetailView.vue')
  const source = readFileSync(fullPath, 'utf8')
  const { descriptor } = parse(source, { filename: fullPath })
  const id = 'loadout_detail_view_test'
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
  const gearLedgerMod = await import('../../utils/gearLedger')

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
  const renderFn = new Function('__vue__', `${transpiledTpl.outputText}; return render;`)(vueRuntime)

  const factory = new Function(
    '__resolveImport',
    '__vue__',
    `
    ${importBindings.join('\n')}
    ${bodyCode}
    return __sfc__;
    `
  )
  const sfc = factory((spec: string) => {
    if (spec === 'vue') return vueRuntime
    if (spec.includes('gearLedger')) return gearLedgerMod
    return {}
  }, vueRuntime)
  sfc.render = renderFn
  return sfc
}

describe('LoadoutDetailView custom_note rendering (Issue #88)', () => {
  it('renders custom_note on standalone gear items in LoadoutDetailView', async () => {
    const LoadoutDetailView = await compileLoadoutDetailView()

    const loadout: Loadout = {
      id: 'loadout-note-test',
      slug: 'loadout-note-test',
      title: 'Autumn Note Test Kit',
      season: 'autumn',
      tempRange: '0°C',
      description: 'Testing custom_note rendering.',
      items: [
        {
          item: {
            id: 'stove-1',
            slug: 'trangia-27',
            name: 'Trangia 27-1 UL',
            brand: 'Trangia',
            category: 'cook',
            weightGrams: 690,
            notes: 'Default catalog note'
          },
          status: 'packed',
          customNote: 'Pack 500ml bio-ethanol bottle separately in side pocket'
        }
      ]
    }

    const kit = convertLoadoutToKit(loadout, [], [], [] as GearSet[])
    const NuxtLinkStub = defineComponent({
      name: 'NuxtLink',
      props: ['to'],
      setup(_props, { slots }) {
        return () => h('a', {}, slots.default?.())
      }
    })

    const app = createSSRApp(LoadoutDetailView, { loadout: kit, gearInsights: [] })
    app.component('NuxtLink', NuxtLinkStub)
    const html = await renderToString(app)

    expect(html).toContain('Trangia 27-1 UL')
    expect(html).toContain('Pack 500ml bio-ethanol bottle separately in side pocket')
    expect(html).toContain('class="item-note item-row-note font-serif"')
  })
})
