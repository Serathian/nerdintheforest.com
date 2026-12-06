import { describe, it, expect } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const ROOT = resolve(__dirname, '../..')

describe('Brand Logo & Favicon Integration', () => {
  it('includes all required favicon, touch icon, manifest, and brand SVG assets in public/', () => {
    const requiredPublicFiles = [
      'public/favicon.ico',
      'public/favicon.svg',
      'public/apple-touch-icon.png',
      'public/icon-192.png',
      'public/icon-512.png',
      'public/maskable-512.png',
      'public/site.webmanifest',
      'public/brand/nitf-symbol-color.svg',
      'public/brand/nitf-symbol-small.svg',
      'public/brand/nitf-symbol-on-dark.svg',
      'public/brand/nitf-horizontal-color.svg',
      'public/brand/nitf-horizontal-on-dark.svg'
    ]

    for (const relPath of requiredPublicFiles) {
      expect(existsSync(resolve(ROOT, relPath)), `Missing ${relPath}`).toBe(true)
    }

    const manifest = JSON.parse(readFileSync(resolve(ROOT, 'public/site.webmanifest'), 'utf8'))
    expect(manifest.name).toBe('Nerd in the Forest')
    expect(manifest.theme_color).toBe('#1b2e24')
    expect(manifest.icons.map((i: { src: string }) => i.src)).toEqual([
      '/icon-192.png',
      '/icon-512.png',
      '/maskable-512.png'
    ])
  })

  it('configures favicon, apple-touch-icon, manifest, and theme-color in nuxt.config.ts', () => {
    const configSource = readFileSync(resolve(ROOT, 'nuxt.config.ts'), 'utf8')
    expect(configSource).toContain("href: '/favicon.ico'")
    expect(configSource).toContain("href: '/favicon.svg'")
    expect(configSource).toContain("href: '/apple-touch-icon.png'")
    expect(configSource).toContain("href: '/site.webmanifest'")
    expect(configSource).toContain("name: 'theme-color', content: '#1b2e24'")
  })

  it('renders BrandLogo atom with official Code & Canopy palette and integrates into app.vue and ethos.vue', () => {
    const brandLogoSource = readFileSync(resolve(ROOT, 'components/atoms/BrandLogo.vue'), 'utf8')
    expect(brandLogoSource).toContain('#1b2e24')
    expect(brandLogoSource).toContain('#d9531e')
    expect(brandLogoSource).toContain('#fef9ed')
    expect(brandLogoSource).toContain('0 0 960 256')
    expect(brandLogoSource).toContain('0 0 256 256')

    const appSource = readFileSync(resolve(ROOT, 'app.vue'), 'utf8')
    expect(appSource).toContain('<BrandLogo variant="symbol-small"')

    const ethosSource = readFileSync(resolve(ROOT, 'pages/ethos.vue'), 'utf8')
    expect(ethosSource).toContain('<BrandLogo variant="horizontal"')
  })
})
