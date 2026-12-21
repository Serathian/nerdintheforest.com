import type { Meta, StoryObj } from '@storybook/vue3-vite'
import MobileDrawer from '~/components/organisms/MobileDrawer.vue'
import { mockFieldNotes, mockAreas } from '~/data/mockNordicTrail'
import { setNuxtState } from '../../.storybook/nuxt-stubs'

const meta: Meta<typeof MobileDrawer> = {
  title: 'Organisms/MobileDrawer',
  component: MobileDrawer,
  tags: ['autodocs'],
  parameters: {
    viewport: { defaultViewport: 'mobile390' }
  },
  render: (args) => ({
    components: { MobileDrawer },
    setup: () => ({ args }),
    template: '<div style="height: 760px; position: relative; max-width: 390px;"><MobileDrawer v-bind="args" /></div>'
  })
}

export default meta
type Story = StoryObj<typeof MobileDrawer>

export const Default: Story = {
  args: {
    fieldNotes: mockFieldNotes.slice(0, 4) as any,
    hasAnyLocations: true,
    isLoading: false,
    selectedArea: 'ALL',
    activeCategory: 'ALL'
  },
  decorators: [
    (story) => {
      setNuxtState('nitf-areas', mockAreas.map(a => ({ ...a, lockedCount: 2 })))
      return story()
    }
  ]
}

export const Loading: Story = {
  args: {
    fieldNotes: [],
    hasAnyLocations: false,
    isLoading: true,
    initialRecentOpen: true
  }
}

export const Empty: Story = {
  args: {
    fieldNotes: [],
    hasAnyLocations: true,
    isLoading: false,
    initialRecentOpen: true
  }
}

export const RecentlyUpdatedStrip: Story = {
  args: {
    fieldNotes: mockFieldNotes.slice(0, 4) as any,
    hasAnyLocations: true,
    isLoading: false,
    initialRecentOpen: true,
    initialRecentExpanded: false
  }
}

export const RecentlyUpdatedExpanded: Story = {
  args: {
    fieldNotes: mockFieldNotes.slice(0, 4) as any,
    hasAnyLocations: true,
    isLoading: false,
    initialRecentOpen: true,
    initialRecentExpanded: true
  }
}

export const LocationSelected: Story = {
  args: {
    fieldNotes: mockFieldNotes.slice(0, 4) as any,
    hasAnyLocations: true,
    isLoading: false,
    selectedId: mockFieldNotes[0].id,
    initialPeekExpanded: false
  }
}

export const LocationPeekExpanded: Story = {
  args: {
    fieldNotes: mockFieldNotes.slice(0, 4) as any,
    hasAnyLocations: true,
    isLoading: false,
    selectedId: mockFieldNotes[0].id,
    initialPeekExpanded: true
  }
}

export const LocationDispatchesStrip: Story = {
  args: {
    fieldNotes: mockFieldNotes.slice(0, 4) as any,
    hasAnyLocations: true,
    isLoading: false,
    selectedId: mockFieldNotes[0].id,
    initialDispatchesOpen: true,
    initialDispatchesExpanded: false
  }
}

export const LocationDispatchesExpanded: Story = {
  args: {
    fieldNotes: mockFieldNotes.slice(0, 4) as any,
    hasAnyLocations: true,
    isLoading: false,
    selectedId: mockFieldNotes[0].id,
    initialDispatchesOpen: true,
    initialDispatchesExpanded: true
  }
}
