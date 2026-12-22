import type { Meta, StoryObj } from '@storybook/vue3-vite'
import LegalPolicyView from '~/components/organisms/LegalPolicyView.vue'
import { DEFAULT_LEGAL_SETTINGS } from '~/utils/legalDefaults'

const meta: Meta<typeof LegalPolicyView> = {
  title: 'Organisms/LegalPolicyView',
  component: LegalPolicyView,
  tags: ['autodocs'],
  argTypes: {
    kind: { control: 'select', options: ['terms', 'privacy', 'refund'] }
  }
}

export default meta
type Story = StoryObj<typeof LegalPolicyView>

export const PrivacyPolicy: Story = {
  args: {
    kind: 'privacy',
    settings: DEFAULT_LEGAL_SETTINGS
  }
}

export const TermsAndConditions: Story = {
  args: {
    kind: 'terms',
    settings: DEFAULT_LEGAL_SETTINGS
  }
}

export const RefundPolicy: Story = {
  args: {
    kind: 'refund',
    settings: DEFAULT_LEGAL_SETTINGS
  }
}

export const WithRegisteredBusinessDetails: Story = {
  args: {
    kind: 'terms',
    settings: {
      ...DEFAULT_LEGAL_SETTINGS,
      postalAddress: 'Polku 12, 33100 Tampere, Finland',
      businessId: '1234567-8'
    }
  }
}
