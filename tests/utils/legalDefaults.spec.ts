import { describe, it, expect } from 'vitest'
import {
  DEFAULT_LEGAL_SETTINGS,
  mapCmsLegalSettings,
  parseInlineMarkdown,
  parseLegalMarkdown
} from '../../utils/legalDefaults'

describe('legalDefaults', () => {
  it('parses headings, paragraphs, and bullet lists from legal markdown', () => {
    const blocks = parseLegalMarkdown(`## 1. Overview
**Nerd in the Forest** is operated from Finland with \`email_hash\` storage.

- **Polar**: Merchant of Record
- *Resend*: Transactional email`)

    expect(blocks).toHaveLength(3)
    expect(blocks[0]?.type).toBe('heading')
    expect(blocks[1]?.type).toBe('paragraph')
    expect(blocks[2]?.type).toBe('list')
    expect(blocks[2]?.items).toHaveLength(2)
  })

  it('parses inline bold, italic, and code spans', () => {
    const spans = parseInlineMarkdown('Use **Polar**, *GDPR*, and `nitf_field_pass`.')
    expect(spans).toEqual([
      { type: 'text', value: 'Use ' },
      { type: 'strong', value: 'Polar' },
      { type: 'text', value: ', ' },
      { type: 'em', value: 'GDPR' },
      { type: 'text', value: ', and ' },
      { type: 'code', value: 'nitf_field_pass' },
      { type: 'text', value: '.' }
    ])
  })

  it('maps CMS nitf_legal_settings with safe fallbacks and optional fields', () => {
    const mappedEmpty = mapCmsLegalSettings(null)
    expect(mappedEmpty).toEqual(DEFAULT_LEGAL_SETTINGS)

    const mappedCustom = mapCmsLegalSettings({
      operator_name: 'Jake Reddy',
      contact_email: 'legal@nerdintheforest.com',
      location_country: 'Finland',
      postal_address: '  ',
      business_id: '3123456-7',
      terms_markdown: '## Custom Terms\nHello'
    })

    expect(mappedCustom.contactEmail).toBe('legal@nerdintheforest.com')
    expect(mappedCustom.postalAddress).toBeNull()
    expect(mappedCustom.businessId).toBe('3123456-7')
    expect(mappedCustom.termsMarkdown).toBe('## Custom Terms\nHello')
    expect(mappedCustom.privacyMarkdown).toBe(DEFAULT_LEGAL_SETTINGS.privacyMarkdown)
  })
})
