<script setup lang="ts">
import { computed } from 'vue'
import type { NitfLegalSettings } from '~/types/models'
import { DEFAULT_LEGAL_SETTINGS, parseLegalMarkdown } from '~/utils/legalDefaults'
import BrandLogo from '~/components/atoms/BrandLogo.vue'

interface Props {
  kind: 'terms' | 'privacy' | 'refund'
  settings?: NitfLegalSettings
}

const props = withDefaults(defineProps<Props>(), {
  settings: () => ({ ...DEFAULT_LEGAL_SETTINGS })
})

const meta = computed(() => {
  if (props.kind === 'privacy') {
    return {
      kicker: 'NERD IN THE FOREST // PRIVACY & GDPR',
      title: 'Privacy Policy',
      lead: 'How Nerd in the Forest minimizes personal data, handles Polar payments and Resend sign-in emails, and uses strictly necessary cookies.',
      markdown: props.settings.privacyMarkdown
    }
  }
  if (props.kind === 'refund') {
    return {
      kicker: 'NERD IN THE FOREST // CANCELLATION & REFUNDS',
      title: 'Cancellation & Refund Policy',
      lead: 'Clear, fair rules for Field Pass cancellations, subscriptions, and 14-day refunds processed through Polar.',
      markdown: props.settings.refundMarkdown
    }
  }
  return {
    kicker: 'NERD IN THE FOREST // TERMS & CONDITIONS',
    title: 'Terms & Conditions',
    lead: 'Terms governing Field Pass access, Polar Merchant of Record billing, and responsible outdoor use.',
    markdown: props.settings.termsMarkdown
  }
})

const blocks = computed(() => parseLegalMarkdown(meta.value.markdown))

const formattedLastUpdated = computed(() => {
  const raw = props.settings.lastUpdated
  if (!raw) return null
  const date = new Date(raw)
  if (Number.isNaN(date.getTime())) return raw
  return date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  })
})

const hasPostalAddress = computed(() => Boolean(props.settings.postalAddress?.trim()))
const hasBusinessId = computed(() => Boolean(props.settings.businessId?.trim()))
</script>

<template>
  <div class="legal-page">
    <div class="legal-container">
      <header class="legal-header">
        <BrandLogo variant="horizontal" class="legal-brand-lockup" />
        <div class="legal-kicker font-mono">
          <span>{{ meta.kicker }}</span>
          <span v-if="formattedLastUpdated" class="legal-updated">
            UPDATED {{ formattedLastUpdated.toUpperCase() }}
          </span>
        </div>

        <h1 class="legal-title font-serif">
          {{ meta.title }}
        </h1>

        <p class="legal-lead font-serif">
          {{ meta.lead }}
        </p>

        <nav class="legal-nav font-mono" aria-label="Legal documents">
          <NuxtLink to="/terms" :class="['legal-nav-link', { active: kind === 'terms' }]">
            Terms
          </NuxtLink>
          <NuxtLink to="/privacy" :class="['legal-nav-link', { active: kind === 'privacy' }]">
            Privacy (GDPR)
          </NuxtLink>
          <NuxtLink to="/refund-policy" :class="['legal-nav-link', { active: kind === 'refund' }]">
            Refunds
          </NuxtLink>
          <NuxtLink to="/field-pass" class="legal-nav-link secondary">
            Field Pass
          </NuxtLink>
          <NuxtLink to="/" class="legal-nav-link secondary">
            Atlas Map
          </NuxtLink>
        </nav>
      </header>

      <main class="legal-card">
        <template v-for="(block, idx) in blocks" :key="idx">
          <h2 v-if="block.type === 'heading'" class="policy-heading font-serif">
            <template v-for="(span, sIdx) in block.spans" :key="sIdx">
              <strong v-if="span.type === 'strong'">{{ span.value }}</strong>
              <em v-else-if="span.type === 'em'">{{ span.value }}</em>
              <code v-else-if="span.type === 'code'">{{ span.value }}</code>
              <template v-else>{{ span.value }}</template>
            </template>
          </h2>

          <p v-else-if="block.type === 'paragraph'" class="policy-paragraph font-serif">
            <template v-for="(span, sIdx) in block.spans" :key="sIdx">
              <strong v-if="span.type === 'strong'">{{ span.value }}</strong>
              <em v-else-if="span.type === 'em'">{{ span.value }}</em>
              <code v-else-if="span.type === 'code'">{{ span.value }}</code>
              <template v-else>{{ span.value }}</template>
            </template>
          </p>

          <ul v-else-if="block.type === 'list'" class="policy-list font-serif">
            <li v-for="(item, iIdx) in block.items" :key="iIdx">
              <template v-for="(span, sIdx) in item" :key="sIdx">
                <strong v-if="span.type === 'strong'">{{ span.value }}</strong>
                <em v-else-if="span.type === 'em'">{{ span.value }}</em>
                <code v-else-if="span.type === 'code'">{{ span.value }}</code>
                <template v-else>{{ span.value }}</template>
              </template>
            </li>
          </ul>
        </template>
      </main>

      <!-- Operator & Contact Details (EU/Finnish Compliance) -->
      <aside class="operator-card" aria-labelledby="operator-details-heading">
        <div class="operator-kicker font-mono">
          OPERATOR &amp; TRADER DETAILS
        </div>
        <h2 id="operator-details-heading" class="operator-title font-serif">
          Service Operator Information
        </h2>

        <dl class="operator-grid font-mono">
          <div class="operator-row">
            <dt>OPERATOR</dt>
            <dd>{{ settings.operatorName }}</dd>
          </div>
          <div class="operator-row">
            <dt>COUNTRY</dt>
            <dd>{{ settings.locationCountry }}</dd>
          </div>
          <div class="operator-row">
            <dt>CONTACT EMAIL</dt>
            <dd>
              <a :href="`mailto:${settings.contactEmail}`" class="operator-email">
                {{ settings.contactEmail }}
              </a>
            </dd>
          </div>
          <div v-if="hasPostalAddress" class="operator-row">
            <dt>POSTAL ADDRESS</dt>
            <dd>{{ settings.postalAddress }}</dd>
          </div>
          <div v-if="hasBusinessId" class="operator-row">
            <dt>BUSINESS ID (Y-TUNNUS)</dt>
            <dd>{{ settings.businessId }}</dd>
          </div>
        </dl>

        <p class="operator-mor-note font-serif">
          Payments and tax invoicing for Field Pass are processed by <strong>Polar Software Inc.</strong> as Merchant of Record.
        </p>
      </aside>
    </div>
  </div>
</template>

<style scoped>
.legal-page {
  min-height: 100vh;
  min-height: 100dvh;
  padding-top: 56px;
  padding-bottom: 96px;
  background-color: var(--color-surface, #f7f4ec);
}

.legal-container {
  max-width: 720px;
  margin: 0 auto;
  padding: 20px 16px;
}

.legal-header {
  margin-bottom: 20px;
}

.legal-brand-lockup {
  width: 210px;
  max-width: 100%;
  height: auto;
  margin-bottom: 10px;
}

.legal-kicker {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 10px;
  letter-spacing: 0.08em;
  color: var(--color-on-surface-muted, #5a665d);
  margin-bottom: 8px;
}

.legal-updated {
  padding: 2px 8px;
  border-radius: 9999px;
  background-color: rgba(27, 46, 36, 0.07);
}

.legal-title {
  margin: 0 0 8px;
  font-size: 32px;
  line-height: 1.15;
  font-weight: 700;
  color: var(--color-primary, #1b2e24);
}

.legal-lead {
  margin: 0 0 16px;
  font-size: 16px;
  line-height: 1.55;
  color: var(--color-on-surface-muted, #47544b);
}

.legal-nav {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.legal-nav-link {
  display: inline-flex;
  align-items: center;
  padding: 6px 12px;
  border-radius: 9999px;
  border: 1px solid rgba(27, 46, 36, 0.22);
  font-size: 11px;
  letter-spacing: 0.04em;
  text-decoration: none;
  color: var(--color-primary, #1b2e24);
  background-color: rgba(255, 255, 255, 0.65);
  transition: all 150ms ease;
}

.legal-nav-link:hover {
  border-color: var(--color-primary, #1b2e24);
  background-color: #ffffff;
}

.legal-nav-link.active {
  background-color: var(--color-primary, #1b2e24);
  border-color: var(--color-primary, #1b2e24);
  color: #ffffff;
}

.legal-nav-link.secondary {
  color: var(--color-on-surface-muted, #47544b);
}

.legal-card {
  background-color: var(--color-surface-container-lowest, #ffffff);
  border: 1px solid rgba(27, 46, 36, 0.16);
  border-radius: 12px;
  padding: 24px 22px;
  box-shadow: 0 4px 16px rgba(27, 46, 36, 0.05);
  margin-bottom: 18px;
}

.policy-heading {
  margin: 22px 0 8px;
  font-size: 20px;
  line-height: 1.3;
  font-weight: 700;
  color: var(--color-primary, #1b2e24);
}

.policy-heading:first-child {
  margin-top: 0;
}

.policy-paragraph {
  margin: 0 0 12px;
  font-size: 15.5px;
  line-height: 1.65;
  color: var(--color-on-surface, #243129);
}

.policy-paragraph code,
.policy-list code {
  font-family: var(--font-mono, monospace);
  font-size: 0.88em;
  padding: 1px 5px;
  border-radius: 4px;
  background-color: rgba(27, 46, 36, 0.08);
}

.policy-list {
  margin: 0 0 14px;
  padding-left: 20px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  font-size: 15px;
  line-height: 1.6;
  color: var(--color-on-surface, #243129);
}

.operator-card {
  background-color: var(--color-surface-container-low, #f1ede2);
  border: 1px solid rgba(27, 46, 36, 0.18);
  border-radius: 12px;
  padding: 20px 22px;
}

.operator-kicker {
  font-size: 10px;
  letter-spacing: 0.08em;
  color: var(--color-secondary, #d9531e);
  font-weight: 700;
  margin-bottom: 4px;
}

.operator-title {
  margin: 0 0 12px;
  font-size: 20px;
  color: var(--color-primary, #1b2e24);
}

.operator-grid {
  margin: 0 0 12px;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
  gap: 12px;
}

.operator-row {
  margin: 0;
}

.operator-row dt {
  font-size: 10px;
  letter-spacing: 0.06em;
  color: var(--color-on-surface-muted, #5a665d);
  margin-bottom: 2px;
}

.operator-row dd {
  margin: 0;
  font-size: 12.5px;
  color: var(--color-primary, #1b2e24);
  font-weight: 600;
  word-break: break-word;
}

.operator-email {
  color: var(--color-primary, #1b2e24);
  text-decoration: underline;
  text-underline-offset: 3px;
}

.operator-mor-note {
  margin: 0;
  font-size: 13.5px;
  line-height: 1.5;
  color: var(--color-on-surface-muted, #47544b);
}
</style>
