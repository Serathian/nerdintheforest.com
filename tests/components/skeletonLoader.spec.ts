import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createSSRApp, defineComponent, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { parse, compileScript, compileTemplate } from 'vue/compiler-sfc'
import ts from 'typescript'

const ROOT_DIR = resolve(__dirname, '../..')

async function renderSkeleton(props: Record<string, any> = {}): Promise<string> {
  const sfcPath = resolve(ROOT_DIR, 'components/atoms/SkeletonLoader.vue')
  const source = readFileSync(sfcPath, 'utf8')
  const { descriptor } = parse(source, { filename: sfcPath })
  const compiledScript = compileScript(descriptor, { id: 'skeleton-loader-test', inlineTemplate: false })

  const transpiled = ts.transpileModule(compiledScript.content, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
      importsNotUsedAsValues: ts.ImportsNotUsedAsValues.Remove
    }
  })

  const compiledTemplate = compileTemplate({
    source: descriptor.template!.content,
    filename: sfcPath,
    id: 'skeleton-loader-render',
    compilerOptions: {
      expressionPlugins: ['typescript'],
      bindingMetadata: compiledScript.bindings
    }
  })

  const vueRuntime = await import('vue')
  const importRegex = /^import\s+([\s\S]*?)\s+from\s+['"]([^'"]+)['"];?\s*$/gm

  let scriptCode = transpiled.outputText
    .replace(importRegex, (_m, clause: string, spec: string) => {
      const clean = clause.trim()
      if (clean.startsWith('{')) {
        const inner = clean.slice(1, -1).replace(/\s+as\s+/g, ': ')
        return `const { ${inner} } = __resolve(${JSON.stringify(spec)});`
      }
      return `const ${clean} = __resolve(${JSON.stringify(spec)}).default;`
    })
    .replace(/export\s+default\s+/, 'const __sfc__ = ')

  let templateCode = ts.transpileModule(compiledTemplate.code, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
      importsNotUsedAsValues: ts.ImportsNotUsedAsValues.Remove
    }
  }).outputText
    .replace(importRegex, (_m, clause: string, spec: string) => {
      const clean = clause.trim()
      if (clean.startsWith('{')) {
        const inner = clean.slice(1, -1).replace(/\s+as\s+/g, ': ')
        return `const { ${inner} } = __resolve(${JSON.stringify(spec)});`
      }
      return `const ${clean} = __resolve(${JSON.stringify(spec)}).default;`
    })
    .replace(/export\s+function\s+render/, 'function render')

  const AsyncFn = Object.getPrototypeOf(async function () {}).constructor
  const factory = new AsyncFn('__resolve', `${scriptCode}\n${templateCode}\n__sfc__.render = render;\nreturn __sfc__;`)
  const comp = await factory((spec: string) => (spec === 'vue' ? vueRuntime : {}))

  const app = createSSRApp(defineComponent({
    render: () => h(comp, props)
  }))
  return renderToString(app)
}

describe('SkeletonLoader Atom (#57)', () => {
  it('renders accessible aria-busy, inert, and role="status" live region', async () => {
    const html = await renderSkeleton({
      variant: 'recent-card',
      count: 2,
      layout: 'horizontal',
      label: 'Loading waypoints...'
    })
    expect(html).toContain('data-testid="skeleton-loader"')
    expect(html).toContain('role="status"')
    expect(html).toContain('Loading waypoints...')
    expect(html).toContain('aria-busy="true"')
    expect(html).toContain('aria-hidden="true"')
    expect(html).toContain('inert')
    expect(html).toContain('nitf-skeleton-container--recent-card')
    expect(html).toContain('nitf-skeleton-container--horizontal')
    expect((html.match(/skeleton-recent-card/g) || []).length).toBe(2)
  })

  it('supports dispatch-card, location-peek, list-row, and block variants', async () => {
    const dispatchHtml = await renderSkeleton({ variant: 'dispatch-card', layout: 'vertical', count: 2 })
    expect(dispatchHtml).toContain('nitf-skeleton-container--vertical')
    expect((dispatchHtml.match(/skeleton-dispatch-card/g) || []).length).toBe(2)

    const peekHtml = await renderSkeleton({ variant: 'location-peek', tone: 'parchment' })
    expect(peekHtml).toContain('nitf-skeleton-wrapper--parchment')
    expect(peekHtml).toContain('skeleton-peek-card')

    const listHtml = await renderSkeleton({ variant: 'list-row', layout: 'vertical', count: 3 })
    expect((listHtml.match(/skeleton-list-row/g) || []).length).toBe(3)

    const blockHtml = await renderSkeleton({ variant: 'block', lines: 4 })
    expect((blockHtml.match(/class="sk-bar /g) || []).length).toBe(4)
  })

  it('respects prefers-reduced-motion and forced-colors in CSS', () => {
    const css = readFileSync(resolve(ROOT_DIR, 'components/atoms/SkeletonLoader.vue'), 'utf8')
    expect(css).toContain('prefers-reduced-motion: no-preference')
    expect(css).toContain('forced-colors: active')
    expect(css).toContain('forced-color-adjust: none')
  })
})
