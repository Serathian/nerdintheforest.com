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

describe('MapCanvas trailhead pin', () => {
  it('renders only the parking icon without a text label on nitf-trailhead-icon', () => {
    const source = readFileSync(resolve(ROOT, 'components/atoms/MapCanvas.vue'), 'utf8')
    const layerMatch = source.match(/id:\s*'nitf-trailhead-icon'[\s\S]*?id:\s*'nitf-cluster-circle'/)
    expect(layerMatch).not.toBeNull()
    expect(layerMatch![0]).toContain("'icon-image'")
    expect(layerMatch![0]).not.toContain("'text-field'")
  })
})
