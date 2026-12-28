import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createSSRApp, defineComponent } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { parse, compileScript, compileTemplate } from 'vue/compiler-sfc'
import { mockDispatches, mockLocations } from '../../data/mockNordicTrail'
import { calculateReadTime } from '../../utils/formatters'

describe('Dedicated Dispatch Page Data Layer (/dispatches/[slug])', () => {
  it('resolves dispatch details by slug with full metadata', () => {
    const dispatch = mockDispatches.find(d => d.slug === 'langvatnet-gapahuk')
    expect(dispatch).toBeDefined()
    expect(dispatch?.title).toBe('Autumn Frost & Morning Mist at Langvatnet')
    expect(dispatch?.weather).toContain('MIST')
    expect(dispatch?.locations).toBeInstanceOf(Array)
    expect(dispatch?.locations.length).toBeGreaterThanOrEqual(1)
  })

  it('resolves all linked locations visited during the dispatch outing', () => {
    const dispatch = mockDispatches.find(d => d.slug === 'langvatnet-gapahuk')!
    expect(dispatch).toBeDefined()

    // Dispatch 1 links multiple locations (note-1 and note-3)
    const linked = mockLocations.filter(loc => {
      return dispatch.locations.some(l => {
        const id = typeof l === 'object' ? (l.id || l.slug) : l
        return id === loc.id || id === loc.slug
      })
    })

    expect(linked.length).toBeGreaterThanOrEqual(2)
    const names = linked.map(l => l.name)
    expect(names.some(n => n.includes('Langvatnet'))).toBe(true)
    expect(names.some(n => n.includes('Korsbekken'))).toBe(true)
  })

  it('calculates reading time from dispatch content', () => {
    const dispatch = mockDispatches.find(d => d.slug === 'langvatnet-gapahuk')!
    const time = calculateReadTime(dispatch.content)
    expect(time).toMatch(/^\d+ MIN READ$/)
  })

  it('contains survey photo gallery with per-photo location tagging', () => {
    const dispatch = mockDispatches.find(d => d.slug === 'langvatnet-gapahuk')!
    expect(dispatch.gallery).toBeDefined()
    expect(dispatch.gallery!.length).toBeGreaterThanOrEqual(2)

    const taggedPhoto = dispatch.gallery!.find(g => g.location === 'note-1')
    expect(taggedPhoto).toBeDefined()
    expect(taggedPhoto?.caption).toBeDefined()
  })

  it('calculates reading time cleanly when content contains image blocks', () => {
    const time = calculateReadTime([
      'Short trail log.',
      {
        type: 'image',
        url: '/api/cms/nitf_media/file/shelter.jpg',
        alt: 'Timber shelter',
        caption: 'Early frost'
      }
    ])
    expect(time).toBe('1 MIN READ')
  })

  it('renders inline CMS image blocks in DispatchReader.vue and dispatches/[slug].vue', async () => {
    const sfcPath = resolve(process.cwd(), 'components/organisms/DispatchReader.vue')
    const source = readFileSync(sfcPath, 'utf8')
    const { descriptor } = parse(source, { filename: sfcPath })
    const script = compileScript(descriptor, { id: 'dispatch-reader-test', inlineTemplate: true })
    const { buildCmsImageSrcset, normalizeCmsMediaUrl, selectCmsImageUrl } = await import('../../utils/formatters')

    // Compile template in SSR mode and render with a mock note containing an image block
    const templateResult = compileTemplate({
      source: descriptor.template!.content,
      filename: sfcPath,
      id: 'dispatch-reader-render',
      ssr: true,
      compilerOptions: {
        bindingMetadata: script.bindings
      }
    })
    expect(templateResult.errors).toEqual([])

    const vueHelpers = await import('vue')
    const ssrHelpers = await import('vue/server-renderer')
    const ssrBody = templateResult.code
      .replace(/^import .* from .*\n/gm, '')
      .replace('export function ssrRender(', 'return function ssrRender(')

    const scope: Record<string, any> = {}
    for (const [k, v] of Object.entries(vueHelpers)) scope[`_${k}`] = v
    for (const [k, v] of Object.entries(ssrHelpers)) scope[`_${k}`] = v

    const keys = Object.keys(scope).filter(k => /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(k))
    const ssrRender = new Function(...keys, ssrBody)(...keys.map(k => scope[k]))

    const Comp = defineComponent({
      props: ['note', 'isOpen'],
      setup(props) {
        return {
          ...props,
          buildCmsImageSrcset,
          normalizeCmsMediaUrl,
          selectCmsImageUrl,
          emit: () => {},
          copyShareUrl: () => {}
        }
      },
      ssrRender
    })

    const app = createSSRApp(Comp, {
      isOpen: true,
      note: {
        id: 'note-test',
        slug: 'note-test',
        title: 'Test Ridge Note',
        numberTag: 'LOG 01',
        areaId: 'pirkanmaa',
        area: 'Pirkanmaa',
        description: 'Desc',
        timeAgo: '1d ago',
        visitedCount: 1,
        amenities: [],
        footerFeature: 'Shelter',
        footerIcon: 'cabin',
        metrics: '100m',
        latitude: 61.5,
        longitude: 23.8,
        elevation: 120,
        distanceKm: 2,
        category: 'SHELTER',
        date: 'OCT 10, 2026',
        readTime: '1 MIN READ',
        weather: '4°C',
        heroImage: '/hero.jpg',
        gallery: [],
        content: [
          'Opening paragraph.',
          {
            type: 'image',
            url: '/api/nitf_media/file/ridge.jpg',
            alt: 'Morning frost on ridge',
            caption: 'Frost at 06:30',
            width: 1200,
            height: 800
          },
          {
            type: 'location_update',
            location: {
              id: 'kintulammi-laavu',
              slug: 'kintulammi-laavu',
              name: 'Kintulammi Lean-to',
              area: 'pirkanmaa',
              category: 'lean_to',
              latitude: 61.64,
              longitude: 24.02,
              amenities: []
            },
            conditionNote: 'Dry firewood stocked; stove ash cleared.',
            date: '2026-11-02'
          }
        ]
      }
    })

    const ctx: { teleports?: Record<string, string> } = {}
    app.component('NuxtLink', {
      props: ['to'],
      template: '<a :href="to"><slot /></a>'
    })
    const html = await renderToString(app, ctx)
    const rendered = ctx.teleports?.body || html
    expect(rendered).toContain('<p class="body-paragraph">Opening paragraph.</p>')
    expect(rendered).toContain('<figure class="body-figure">')
    expect(rendered).toContain('src="/api/cms/nitf_media/file/ridge.jpg"')
    expect(rendered).toContain('alt="Morning frost on ridge"')
    expect(rendered).toContain('Frost at 06:30')
    expect(rendered).toContain('data-testid="inline-location-update"')
    expect(rendered).toContain('Kintulammi Lean-to')
    expect(rendered).toContain('Dry firewood stocked; stove ash cleared.')

    // Also verify pages/dispatches/[slug].vue compiles cleanly with image block rendering
    const dispatchPagePath = resolve(process.cwd(), 'pages/dispatches/[slug].vue')
    const dispatchPageSource = readFileSync(dispatchPagePath, 'utf8')
    const dispatchParsed = parse(dispatchPageSource, { filename: dispatchPagePath })
    const dispatchTemplate = compileTemplate({
      source: dispatchParsed.descriptor.template!.content,
      filename: dispatchPagePath,
      id: 'dispatch-page-render'
    })
    expect(dispatchTemplate.errors).toEqual([])
    expect(dispatchParsed.descriptor.template!.content).toContain("block.type === 'image'")
    expect(dispatchParsed.descriptor.template!.content).toContain("selectCmsImageUrl(block, 'tablet')")
    expect(dispatchParsed.descriptor.template!.content).toContain('class="content-figure"')
  })
  it('guards optional dispatch excerpt paragraphs across ledger, location, and dispatch templates', () => {
    const ledgerSource = readFileSync(resolve(process.cwd(), 'pages/ledger.vue'), 'utf8')
    const locationSource = readFileSync(resolve(process.cwd(), 'pages/locations/[slug].vue'), 'utf8')
    const dispatchSource = readFileSync(resolve(process.cwd(), 'pages/dispatches/[slug].vue'), 'utf8')

    expect(ledgerSource).toContain('v-if="entry.dispatch.excerpt" class="card-excerpt')
    expect(locationSource).toContain('v-if="dispatch.excerpt" class="dispatch-excerpt')
    expect(dispatchSource).toContain('v-if="currentDispatch.excerpt" class="article-lead')
    expect(calculateReadTime('')).toBe('1 MIN READ')
  })

  it('supports keyboard-accessible full-screen lightbox for inline content images and visible captions (Issues #71 & #90)', () => {
    const dispatchSource = readFileSync(resolve(process.cwd(), 'pages/dispatches/[slug].vue'), 'utf8')
    const readerSource = readFileSync(resolve(process.cwd(), 'components/organisms/DispatchReader.vue'), 'utf8')

    // Issue #71: Inline content images in pages/dispatches/[slug].vue & DispatchReader.vue are keyboard-accessible triggers
    expect(dispatchSource).toContain('class="content-figure-trigger"')
    expect(dispatchSource).toContain('@click="openContentLightbox(block)"')
    expect(dispatchSource).toContain("e.key === 'Escape'")
    expect(dispatchSource).toContain('role="dialog"')
    expect(dispatchSource).toContain('aria-modal="true"')

    expect(readerSource).toContain('class="body-figure-trigger"')
    expect(readerSource).toContain('@click="openContentLightbox(block)"')
    expect(readerSource).toContain('class="reader-lightbox-overlay"')
    expect(readerSource).toContain("e.key === 'Escape'")

    // Issue #90: Lightbox caption text has light contrast color on dark overlay
    expect(dispatchSource).toMatch(/\.lightbox-caption\s+\.caption-text\s*\{[^}]*color:\s*#fef9ed/s)
  })
})
