import { describe, it, expect } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const ROOT = resolve(__dirname, '../..')

describe('Field Pass Legal Pages & Links', () => {
  it('provides dedicated /terms, /privacy, and /refund-policy pages backed by LegalPolicyView', () => {
    for (const routeFile of ['pages/terms.vue', 'pages/privacy.vue', 'pages/refund-policy.vue']) {
      const fullPath = resolve(ROOT, routeFile)
      expect(existsSync(fullPath), `Missing ${routeFile}`).toBe(true)
      const content = readFileSync(fullPath, 'utf8')
      expect(content).toContain('fetchLegalSettings')
      expect(content).toContain('<LegalPolicyView')
    }
  })

  it('conditionally renders postal_address and business_id only when present', () => {
    const viewSource = readFileSync(resolve(ROOT, 'components/organisms/LegalPolicyView.vue'), 'utf8')
    expect(viewSource).toContain('v-if="hasPostalAddress"')
    expect(viewSource).toContain('v-if="hasBusinessId"')
    expect(viewSource).toContain('Polar Software Inc.')
  })

  it('links /terms, /privacy, and /refund-policy from FieldPassModal, FieldPassGateCard, and ethos.vue', () => {
    for (const relPath of [
      'components/organisms/FieldPassModal.vue',
      'components/molecules/FieldPassGateCard.vue',
      'pages/ethos.vue'
    ]) {
      const src = readFileSync(resolve(ROOT, relPath), 'utf8')
      expect(src, `${relPath} missing /terms link`).toContain('to="/terms"')
      expect(src, `${relPath} missing /privacy link`).toContain('to="/privacy"')
      expect(src, `${relPath} missing /refund-policy link`).toContain('to="/refund-policy"')
    }
  })
})
