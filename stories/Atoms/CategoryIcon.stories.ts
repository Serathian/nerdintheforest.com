import type { Meta, StoryObj } from '@storybook/vue3-vite'
import CategoryIcon from '~/components/atoms/CategoryIcon.vue'

const meta: Meta<typeof CategoryIcon> = {
  title: 'Atoms/CategoryIcon',
  component: CategoryIcon,
  tags: ['autodocs']
}

export default meta
type Story = StoryObj<typeof CategoryIcon>

export const Gallery: Story = {
  render: () => ({
    components: { CategoryIcon },
    data: () => ({
      categories: ['LEAN_TO', 'LAPPISH_HUT', 'WILD_CAMP', 'CABIN', 'SUMMIT', 'TRAILHEAD']
    }),
    template: `
      <div class="flex flex-wrap gap-4 p-4">
        <div
          v-for="cat in categories"
          :key="cat"
          class="flex items-center gap-2 px-3 py-2 rounded-lg border border-outline/25 bg-surface-container-lowest"
        >
          <CategoryIcon :category="cat" :size="18" class="text-primary" />
          <span class="font-mono text-on-surface" style="font-size: 11px;">{{ cat }}</span>
        </div>
      </div>
    `
  })
}
