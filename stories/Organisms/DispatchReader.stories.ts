import type { Meta, StoryObj } from '@storybook/vue3-vite'
import DispatchReader from '~/components/organisms/DispatchReader.vue'
import type { MockFieldNote } from '~/data/mockNordicTrail'

const sampleNote: MockFieldNote = {
  id: 'story-dispatch-1',
  slug: 'story-dispatch-1',
  title: 'Autumn Frost & Morning Mist at Langvatnet',
  numberTag: 'LOG 04',
  areaId: 'nordmarka',
  area: 'Nordmarka',
  description: 'Overnight frost survey across the upper granite ridge and timber gapahuk.',
  timeAgo: '2d ago',
  visitedCount: 3,
  amenities: [
    { icon: 'cabin', label: 'Timber Shelter' },
    { icon: 'local_fire_department', label: 'Stone Hearth' }
  ],
  footerFeature: 'Gapahuk',
  footerIcon: 'cabin',
  metrics: '14.2 KM',
  latitude: 60.12,
  longitude: 10.65,
  elevation: 410,
  distanceKm: 14.2,
  category: 'SHELTER',
  date: 'OCT 14, 2026',
  readTime: '4 MIN READ',
  weather: '-2°C • CLEAR FROST',
  heroImage: 'https://images.unsplash.com/photo-1510312305653-8ed496efae75?auto=format&fit=crop&w=1200&q=80',
  gallery: [
    {
      url: 'https://images.unsplash.com/photo-1448375240586-882707db888b?auto=format&fit=crop&w=1200&q=80',
      caption: 'Morning mist lifting off the spruce ridge at 06:45'
    }
  ],
  content: [
    'We reached the upper timberline just as the valley floor settled below freezing.',
    {
      type: 'image',
      url: 'https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?auto=format&fit=crop&w=1400&q=80',
      alt: 'Frost-covered ridge trail overlooking the valley',
      caption: 'Click image to open full-screen lightbox with caption — Ridge view at 410m'
    },
    'The gapahuk hearth held embers well past midnight with dry birch split from the sheltered stack.'
  ]
}

const meta: Meta<typeof DispatchReader> = {
  title: 'Organisms/DispatchReader',
  component: DispatchReader,
  tags: ['autodocs'],
  render: (args) => ({
    components: { DispatchReader },
    setup: () => ({ args }),
    template: '<div style="min-height: 640px;"><DispatchReader v-bind="args" /></div>'
  })
}

export default meta
type Story = StoryObj<typeof DispatchReader>

export const Default: Story = {
  args: {
    note: sampleNote,
    isOpen: true
  }
}
