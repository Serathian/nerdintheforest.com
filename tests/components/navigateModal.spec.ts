import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const ROOT = resolve(__dirname, '../..')

describe('NavigateModal', () => {
  it('does not display trailheadName in the destination info', () => {
    const source = readFileSync(resolve(ROOT, 'components/organisms/NavigateModal.vue'), 'utf8')
    expect(source).not.toContain('navTarget.trailheadName')
    expect(source).toContain('navTarget.locationName')
  })
})
