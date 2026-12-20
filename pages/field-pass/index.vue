<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useRoute } from 'vue-router'
import { useFieldPass } from '~/composables/useFieldPass'
import LoadingSpinner from '~/components/atoms/LoadingSpinner.vue'

useHead({
  title: 'Field Pass — Quiet Locations & GPX Tracks | Nerd in the Forest',
  meta: [
    {
      name: 'description',
      content: 'Field Pass subscription unlocking lower-traffic quiet places, in-depth field notes, and direct GPX paths.'
    }
  ]
})

const route = useRoute()
const {
  hasFieldPass,
  member,
  devCapabilities,
  isLoading,
  startCheckout,
  requestMagicLink,
  completeCheckout,
  logout
} = useFieldPass()

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function sanitizeReturnTo(raw: unknown): string {
  const str = typeof raw === 'string' ? raw.trim() : ''
  return /^\/(?![/\\])/.test(str) ? str : '/'
}

const safeReturnTo = computed(() => sanitizeReturnTo(route.query.returnTo))

const checkoutEmail = ref('')
const magicEmail = ref('')
const magicEmailInputRef = ref<HTMLInputElement | null>(null)
const emailTouched = ref(false)
const submitAttempted = ref(false)

const statusMessage = ref<string | null>(null)
const errorMessage = ref<string | null>(null)
const checkoutState = ref<'idle' | 'completing' | 'activated' | 'pending' | 'error'>('idle')

// Dev-only testing state (panel strictly hidden when devCapabilities are false)
const mockEmail = ref('fieldpass-dev@example.com')
const mockStatus = ref<string | null>(null)
const devOutbox = ref<Array<{ to: string; subject: string; verifyUrl?: string; token?: string; sentAt?: string }>>([])
const isDevBusy = ref(false)

const isMagicEmailInvalid = computed(() => {
  const val = magicEmail.value.trim()
  return !val || !EMAIL_REGEX.test(val)
})

const showMagicEmailError = computed(() => {
  return (emailTouched.value || submitAttempted.value) && isMagicEmailInvalid.value
})

const hasDevTools = computed(() => {
  return Boolean(devCapabilities.value.mockCheckout || devCapabilities.value.devOutbox)
})

let isUnmounted = false

onUnmounted(() => {
  isUnmounted = true
})

async function runCheckoutCompletion(checkoutId: string) {
  checkoutState.value = 'completing'
  errorMessage.value = null
  const maxAttempts = 5

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    if (isUnmounted) return
    try {
      const res = await completeCheckout(checkoutId)
      if (res?.activated) {
        checkoutState.value = 'activated'
        statusMessage.value = 'Field Pass activated! Quiet locations and GPX tracks are now unlocked.'
        return
      }
    } catch (err: any) {
      if (attempt === maxAttempts - 1) {
        checkoutState.value = 'error'
        errorMessage.value =
          err?.data?.statusMessage ||
          err?.message ||
          'Could not verify checkout session automatically. Use your email below for a sign-in link.'
        return
      }
    }
    if (attempt < maxAttempts - 1) {
      await new Promise((resolve) => setTimeout(resolve, 1000))
    }
  }

  if (!isUnmounted) {
    checkoutState.value = 'pending'
    statusMessage.value =
      'Payment received — confirmation is still finalizing. Check your email for a sign-in link or refresh shortly.'
  }
}

onMounted(async () => {
  const checkoutParam = String(route.query.checkout || '')
  const checkoutId = String(route.query.checkout_id || '').trim()
  if (checkoutParam === 'success' && checkoutId) {
    await runCheckoutCompletion(checkoutId)
  }
})

function handleMagicEmailBlur() {
  if (magicEmail.value.trim().length > 0) {
    emailTouched.value = true
  }
}

function handleMagicEmailInput() {
  errorMessage.value = null
  if (!isMagicEmailInvalid.value) {
    emailTouched.value = false
  }
}

async function handleCheckoutSubmit() {
  errorMessage.value = null
  statusMessage.value = null
  try {
    await startCheckout(checkoutEmail.value.trim() || undefined, safeReturnTo.value)
  } catch (err: any) {
    errorMessage.value = err?.data?.statusMessage || err?.message || 'Unable to launch Polar checkout.'
  }
}

async function handleMagicLinkSubmit() {
  submitAttempted.value = true
  errorMessage.value = null
  statusMessage.value = null

  if (isMagicEmailInvalid.value) {
    magicEmailInputRef.value?.focus()
    return
  }

  try {
    const res = await requestMagicLink(magicEmail.value.trim(), safeReturnTo.value)
    statusMessage.value =
      res?.message || 'If an active Field Pass exists for that email, a sign-in link has been sent.'
  } catch (err: any) {
    errorMessage.value = err?.data?.statusMessage || err?.message || 'Unable to send magic sign-in link.'
  }
}

async function handleLogout() {
  errorMessage.value = null
  statusMessage.value = null
  try {
    await logout()
    checkoutState.value = 'idle'
    statusMessage.value = 'Signed out of Field Pass.'
  } catch (err: any) {
    errorMessage.value = err?.message || 'Unable to sign out.'
  }
}

async function handleMockComplete() {
  if (!devCapabilities.value.mockCheckout) return
  isDevBusy.value = true
  mockStatus.value = null
  try {
    const checkoutId = String(route.query.checkout_id || '').trim() || undefined
    await $fetch('/api/field-pass/mock-complete', {
      method: 'POST',
      body: {
        email: mockEmail.value.trim(),
        checkoutId
      }
    })
    mockStatus.value = `Mock fulfillment completed for ${mockEmail.value.trim()}.`
    if (checkoutId) {
      await runCheckoutCompletion(checkoutId)
    }
    if (devCapabilities.value.devOutbox) {
      await loadDevOutbox()
    }
  } catch (err: any) {
    mockStatus.value = err?.data?.statusMessage || err?.message || 'Mock fulfillment failed.'
  } finally {
    isDevBusy.value = false
  }
}

async function loadDevOutbox() {
  if (!devCapabilities.value.devOutbox) return
  isDevBusy.value = true
  try {
    const res = await $fetch<{ emails?: Array<{ to: string; subject: string; verifyUrl?: string; token?: string; sentAt?: string }> }>(
      '/api/field-pass/dev/outbox'
    )
    devOutbox.value = Array.isArray(res?.emails) ? res.emails : []
  } catch (err: any) {
    mockStatus.value = err?.data?.statusMessage || err?.message || 'Failed to load dev outbox.'
  } finally {
    isDevBusy.value = false
  }
}
</script>

<template>
  <div class="field-pass-page">
    <main class="field-pass-container">
      <header class="page-header">
        <div class="header-kicker font-mono">
          <span class="material-symbols-outlined kicker-icon" aria-hidden="true">
            verified
          </span>
          <span>NERD IN THE FOREST // FIELD PASS</span>
        </div>

        <h1 class="page-title font-serif">
          {{ hasFieldPass ? 'Field Pass Active' : 'Quiet Places & Direct GPX Paths' }}
        </h1>

        <p class="page-subtitle font-serif">
          A Field Pass subscription supports independent Nordic field mapping and gives you access to lower-traffic places kept quiet out of respect for their tranquility — along with in-depth field notes and direct <code>.gpx</code> paths.
        </p>
      </header>

      <!-- Checkout Redirect Banner -->
      <section
        v-if="checkoutState !== 'idle'"
        class="checkout-banner font-mono"
        role="status"
        aria-live="polite"
      >
        <LoadingSpinner
          v-if="checkoutState === 'completing' || checkoutState === 'pending'"
          size="sm"
          tone="pine"
          inline
          decorative
          class="banner-icon"
        />
        <span v-else class="material-symbols-outlined banner-icon" aria-hidden="true">
          {{ checkoutState === 'activated' ? 'check_circle' : 'error' }}
        </span>
        <div class="banner-content">
          <strong v-if="checkoutState === 'completing'">ACTIVATING FIELD PASS...</strong>
          <strong v-else-if="checkoutState === 'activated'">FIELD PASS ACTIVATED</strong>
          <strong v-else-if="checkoutState === 'pending'">CHECKOUT PROCESSING</strong>
          <strong v-else>CHECKOUT VERIFICATION</strong>
          <p v-if="statusMessage">{{ statusMessage }}</p>
          <NuxtLink v-if="checkoutState === 'activated'" :to="safeReturnTo" class="banner-link">
            Continue to {{ safeReturnTo === '/' ? 'Atlas Map' : safeReturnTo }} →
          </NuxtLink>
        </div>
      </section>

      <!-- Active Member Card -->
      <section v-if="hasFieldPass" class="member-card">
        <div class="member-badge-row font-mono">
          <span class="active-pill">
            <span class="material-symbols-outlined text-[14px]" aria-hidden="true">verified</span>
            <span>PASS ACTIVE</span>
          </span>
          <span v-if="member?.purchasedAt" class="member-since">
            ISSUED {{ new Date(member.purchasedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).toUpperCase() }}
          </span>
        </div>

        <h2 class="card-heading font-serif">
          Signed in as {{ member?.email || 'Field Pass Member' }}
        </h2>

        <p class="card-copy font-serif">
          All quiet backcountry locations, exact trailhead coordinates, shelter capacities, private dispatches, and downloadable <code>.gpx</code> track files are unlocked.
        </p>

        <div class="member-actions font-mono">
          <NuxtLink :to="safeReturnTo" class="primary-btn">
            <span class="material-symbols-outlined text-[16px]" aria-hidden="true">explore</span>
            <span>OPEN ATLAS MAP</span>
          </NuxtLink>

          <button
            type="button"
            class="outline-btn"
            :disabled="isLoading"
            @click="handleLogout"
          >
            <LoadingSpinner v-if="isLoading" size="xs" tone="pine" inline decorative />
            <span v-else class="material-symbols-outlined text-[16px]" aria-hidden="true">logout</span>
            <span>{{ isLoading ? 'SIGNING OUT...' : 'SIGN OUT' }}</span>
          </button>
        </div>
      </section>

      <!-- Guest Purchase & Sign-In Grid -->
      <div v-else class="guest-grid">
        <!-- Left: Field Pass Subscription Checkout -->
        <section class="panel-card" aria-labelledby="checkout-heading">
          <span class="panel-kicker font-mono">01 // FIELD PASS PLANS</span>
          <h2 id="checkout-heading" class="card-heading font-serif">
            Get Field Pass
          </h2>
          <p class="card-copy font-serif">
            Choose a monthly, annual, or lifetime plan via Polar to unlock lower-traffic quiet places, in-depth field notes, and direct GPX paths across the atlas.
          </p>

          <ul class="perk-list font-mono">
            <li>
              <span class="material-symbols-outlined perk-icon" aria-hidden="true">location_on</span>
              <span>Quiet location pins, exact coordinates &amp; trailhead parking</span>
            </li>
            <li>
              <span class="material-symbols-outlined perk-icon" aria-hidden="true">cabin</span>
              <span>Shelter &amp; tent space capacities + private dispatch dossiers</span>
            </li>
            <li>
              <span class="material-symbols-outlined perk-icon" aria-hidden="true">download</span>
              <span>Downloadable <code>.gpx</code> tracks on expedition dispatches</span>
            </li>
          </ul>

          <div class="free-note font-mono">
            <strong>Always 100% Free:</strong> Open atlas map, public shelters, public dispatches, Equipment Locker &amp; Field Loadouts.
          </div>

          <form class="panel-form" @submit.prevent="handleCheckoutSubmit">
            <div class="form-group">
              <label for="fp-checkout-email" class="field-label font-mono">
                Receipt Email (optional)
              </label>
              <span id="fp-checkout-hint" class="field-hint font-mono">
                Pre-fills Polar checkout so your pass links automatically.
              </span>
              <input
                id="fp-checkout-email"
                v-model="checkoutEmail"
                type="email"
                name="checkoutEmail"
                autocomplete="email"
                autocorrect="off"
                autocapitalize="none"
                spellcheck="false"
                placeholder="you@example.com"
                aria-describedby="fp-checkout-hint"
                class="text-input font-mono"
              />
            </div>

            <button
              type="submit"
              class="primary-btn font-mono"
              :disabled="isLoading"
            >
              <LoadingSpinner v-if="isLoading" size="xs" tone="inverse" inline decorative />
              <span v-else class="material-symbols-outlined text-[16px]" aria-hidden="true">explore</span>
              <span>{{ isLoading ? 'REDIRECTING TO POLAR...' : 'GET FIELD PASS' }}</span>
            </button>
          </form>
        </section>

        <!-- Right: Passwordless Magic-Link Sign-In -->
        <section class="panel-card" aria-labelledby="signin-heading">
          <span class="panel-kicker font-mono">02 // ALREADY A MEMBER?</span>
          <h2 id="signin-heading" class="card-heading font-serif">
            Passwordless Sign-In
          </h2>
          <p class="card-copy font-serif">
            Enter the email address used for your Field Pass purchase and we will send a single-use sign-in link.
          </p>

          <form class="panel-form" novalidate @submit.prevent="handleMagicLinkSubmit">
            <div class="form-group">
              <label for="fp-magic-email" class="field-label font-mono">
                Member Email <span aria-hidden="true">*</span>
              </label>
              <span id="fp-magic-hint" class="field-hint font-mono">
                Format: you@example.com
              </span>
              <input
                id="fp-magic-email"
                ref="magicEmailInputRef"
                v-model="magicEmail"
                type="email"
                name="email"
                required
                autocomplete="email"
                autocorrect="off"
                autocapitalize="none"
                spellcheck="false"
                enterkeyhint="send"
                placeholder="hiker@example.com"
                :class="['text-input font-mono', { 'user-invalid-fallback': showMagicEmailError }]"
                :aria-invalid="showMagicEmailError ? 'true' : 'false'"
                :aria-describedby="showMagicEmailError ? 'fp-magic-hint fp-magic-error' : 'fp-magic-hint'"
                @blur="handleMagicEmailBlur"
                @input="handleMagicEmailInput"
              />
              <div
                v-if="showMagicEmailError"
                id="fp-magic-error"
                class="field-error font-mono"
              >
                <span class="material-symbols-outlined text-[14px]" aria-hidden="true">error</span>
                <span>Enter an email address in the format you@example.com.</span>
              </div>
            </div>

            <button
              type="submit"
              class="outline-btn font-mono"
              :disabled="isLoading"
            >
              <LoadingSpinner v-if="isLoading" size="xs" tone="pine" inline decorative />
              <span v-else class="material-symbols-outlined text-[16px]" aria-hidden="true">mail</span>
              <span>{{ isLoading ? 'SENDING LINK...' : 'SEND MAGIC SIGN-IN LINK' }}</span>
            </button>
          </form>
        </section>
      </div>

      <!-- Status / Error Live Region -->
      <div role="status" aria-live="polite" class="live-region">
        <p v-if="errorMessage" class="feedback-msg error font-mono">
          {{ errorMessage }}
        </p>
        <p v-else-if="statusMessage && checkoutState === 'idle'" class="feedback-msg success font-mono">
          {{ statusMessage }}
        </p>
      </div>

      <!-- Dev-Only Testing Helper Panel (strictly hidden unless devCapabilities enabled) -->
      <section
        v-if="hasDevTools"
        data-testid="field-pass-dev-panel"
        class="dev-panel"
        aria-label="Field Pass Local Dev Test Helper"
      >
        <div class="dev-panel-header font-mono">
          <span class="material-symbols-outlined text-[16px]" aria-hidden="true">build</span>
          <span>DEV TESTING TOOLS (NON-PRODUCTION ONLY)</span>
        </div>

        <div v-if="devCapabilities.mockCheckout" class="dev-section">
          <label for="fp-dev-mock-email" class="field-label font-mono">
            Mock Polar Fulfillment Email
          </label>
          <div class="dev-row">
            <input
              id="fp-dev-mock-email"
              v-model="mockEmail"
              type="email"
              class="text-input font-mono"
            />
            <button
              type="button"
              class="dev-btn font-mono"
              :disabled="isDevBusy"
              @click="handleMockComplete"
            >
              SIMULATE POLAR PURCHASE
            </button>
          </div>
        </div>

        <div v-if="devCapabilities.devOutbox" class="dev-section">
          <div class="dev-row">
            <button
              type="button"
              class="dev-btn font-mono"
              :disabled="isDevBusy"
              @click="loadDevOutbox"
            >
              REFRESH DEV OUTBOX ({{ devOutbox.length }})
            </button>
          </div>

          <ul v-if="devOutbox.length > 0" class="outbox-list font-mono">
            <li v-for="(mail, idx) in devOutbox" :key="idx" class="outbox-item">
              <div class="outbox-meta">
                <strong>{{ mail.to }}</strong> — {{ mail.subject }}
              </div>
              <NuxtLink
                v-if="mail.token"
                :to="`/field-pass/verify?token=${encodeURIComponent(mail.token)}`"
                class="outbox-verify-link"
              >
                Verify Magic Link →
              </NuxtLink>
              <a
                v-else-if="mail.verifyUrl"
                :href="mail.verifyUrl"
                class="outbox-verify-link"
              >
                Open Verification URL →
              </a>
            </li>
          </ul>
        </div>

        <p v-if="mockStatus" class="dev-status font-mono">
          {{ mockStatus }}
        </p>
      </section>
    </main>
  </div>
</template>

<style scoped>
.field-pass-page {
  min-height: 100vh;
  background-color: var(--color-surface, #f4ecda);
  color: var(--color-on-surface, #1d1c14);
  padding: 64px 16px 104px;
}

.field-pass-container {
  max-width: 880px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.page-header {
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
}

.header-kicker {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 12px;
  border-radius: 9999px;
  background-color: var(--color-surface-container, #eedfc5);
  border: 1px solid rgba(115, 120, 116, 0.35);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: var(--color-primary, #1b2e24);
}

.kicker-icon {
  font-size: 14px;
  color: var(--color-secondary, #d9531e);
}

.page-title {
  font-size: clamp(28px, 5vw, 40px);
  line-height: 1.15;
  font-weight: 500;
  color: var(--color-primary, #1b2e24);
  margin: 0;
}

.page-subtitle {
  max-width: 56ch;
  font-size: 16.5px;
  line-height: 1.55;
  color: var(--color-on-surface-variant, #424844);
  margin: 0;
}

.checkout-banner {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 14px 16px;
  border-radius: 10px;
  background-color: var(--color-surface-container-lowest, #ffffff);
  border: 1.5px solid rgba(217, 83, 30, 0.45);
  font-size: 11px;
  color: var(--color-primary, #1b2e24);
}

.banner-icon {
  color: var(--color-secondary, #d9531e);
  font-size: 20px;
}

.banner-content p {
  margin: 4px 0 6px;
  font-weight: 500;
}

.banner-link {
  color: var(--color-secondary, #d9531e);
  font-weight: 700;
  text-decoration: none;
}

.guest-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 20px;
}

@media (min-width: 768px) {
  .guest-grid {
    grid-template-columns: 1.15fr 0.85fr;
  }
}

.panel-card,
.member-card {
  background-color: var(--color-surface-container-lowest, #ffffff);
  border: 1px solid rgba(115, 120, 116, 0.35);
  border-radius: 12px;
  padding: 24px;
  box-shadow: 0 4px 18px rgba(27, 46, 36, 0.06);
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.panel-kicker {
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: var(--color-secondary, #d9531e);
}

.card-heading {
  font-size: 24px;
  line-height: 1.2;
  color: var(--color-primary, #1b2e24);
  margin: 0;
}

.card-copy {
  font-size: 15px;
  line-height: 1.55;
  color: var(--color-on-surface-variant, #424844);
  margin: 0;
}

.perk-list {
  list-style: none;
  margin: 0;
  padding: 12px;
  border-radius: 8px;
  background-color: var(--color-surface-container-low, #f7f0e2);
  border: 1px solid rgba(115, 120, 116, 0.25);
  display: flex;
  flex-direction: column;
  gap: 8px;
  font-size: 10.5px;
  color: var(--color-primary, #1b2e24);
}

.perk-list li {
  display: flex;
  align-items: center;
  gap: 8px;
}

.perk-icon {
  font-size: 15px;
  color: var(--color-secondary, #d9531e);
  flex-shrink: 0;
}

.free-note {
  font-size: 10.5px;
  line-height: 1.45;
  color: var(--color-lichen-slate, #526056);
  padding: 8px 10px;
  border-radius: 6px;
  background-color: rgba(27, 46, 36, 0.05);
}

.panel-form {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-top: auto;
}

.form-group {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.field-label {
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--color-primary, #1b2e24);
}

.field-hint {
  font-size: 10px;
  color: var(--color-lichen-slate, #526056);
}

.text-input {
  width: 100%;
  min-height: 46px;
  padding: 9px 12px;
  border-radius: 6px;
  border: 1px solid rgba(115, 120, 116, 0.45);
  background-color: #ffffff;
  color: var(--color-on-surface, #1d1c14);
  font-size: max(1rem, 13px);
  box-sizing: border-box;
}

.text-input:focus-visible {
  outline: 2px solid var(--color-secondary, #d9531e);
  outline-offset: 1px;
}

.text-input:is(:user-invalid, .user-invalid-fallback) {
  border-color: #b3261e;
  background-color: #fff6f5;
}

.field-error {
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 10px;
  font-weight: 600;
  color: #b3261e;
}

.primary-btn,
.outline-btn {
  width: 100%;
  min-height: 46px;
  padding: 10px 16px;
  border-radius: 8px;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.06em;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  text-decoration: none;
  cursor: pointer;
  transition: all 0.16s ease;
}

.primary-btn {
  background-color: var(--color-primary, #1b2e24);
  border: 1px solid var(--color-primary, #1b2e24);
  color: #faf4e8;
}

.primary-btn:hover:not(:disabled) {
  background-color: var(--color-secondary, #d9531e);
  border-color: var(--color-secondary, #d9531e);
}

.outline-btn {
  background-color: var(--color-surface-container-low, #f7f0e2);
  border: 1px solid rgba(27, 46, 36, 0.35);
  color: var(--color-primary, #1b2e24);
}

.outline-btn:hover:not(:disabled) {
  border-color: var(--color-secondary, #d9531e);
  background-color: #ffffff;
}

.member-badge-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
}

.active-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 10px;
  border-radius: 9999px;
  background-color: var(--color-primary, #1b2e24);
  color: #faf4e8;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.07em;
}

.member-since {
  font-size: 10px;
  color: var(--color-lichen-slate, #526056);
  font-weight: 600;
}

.member-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.member-actions > * {
  flex: 1 1 200px;
}

.feedback-msg {
  margin: 0;
  padding: 12px 14px;
  border-radius: 8px;
  font-size: 11px;
  font-weight: 600;
}

.feedback-msg.success {
  background-color: rgba(27, 46, 36, 0.1);
  border: 1px solid rgba(27, 46, 36, 0.3);
  color: var(--color-primary, #1b2e24);
}

.feedback-msg.error {
  background-color: #fff3f2;
  border: 1px solid rgba(179, 38, 30, 0.35);
  color: #b3261e;
}

.dev-panel {
  padding: 18px;
  border-radius: 10px;
  background-color: var(--color-surface-container-high, #e5d6b8);
  border: 1.5px dashed rgba(217, 83, 30, 0.6);
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.dev-panel-header {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  font-weight: 700;
  color: var(--color-secondary, #d9531e);
}

.dev-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.dev-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.dev-row .text-input {
  flex: 1 1 220px;
}

.dev-btn {
  min-height: 44px;
  padding: 8px 14px;
  border-radius: 6px;
  border: 1px solid var(--color-primary, #1b2e24);
  background-color: var(--color-primary, #1b2e24);
  color: #faf4e8;
  font-size: 10.5px;
  font-weight: 700;
  cursor: pointer;
}

.outbox-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.outbox-item {
  padding: 10px 12px;
  border-radius: 6px;
  background-color: #ffffff;
  border: 1px solid rgba(115, 120, 116, 0.3);
  font-size: 10.5px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.outbox-verify-link {
  color: var(--color-secondary, #d9531e);
  font-weight: 700;
  text-decoration: none;
}

.dev-status {
  font-size: 10.5px;
  font-weight: 600;
  color: var(--color-primary, #1b2e24);
  margin: 0;
}
</style>
