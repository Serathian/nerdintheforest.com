<script setup lang="ts">
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { useFieldPass } from '~/composables/useFieldPass'
import LoadingSpinner from '~/components/atoms/LoadingSpinner.vue'

const route = useRoute()

const {
  hasFieldPass,
  member,
  isLoading,
  isAuthModalOpen,
  authModalContext,
  mapQuietOnly,
  toggleMapQuietOnly,
  closeAuthModal,
  startCheckout,
  requestMagicLink,
  logout
} = useFieldPass()

const isMapRoute = computed(() => route.path === '/')

const dialogRef = ref<HTMLDialogElement | null>(null)
const magicEmailInputRef = ref<HTMLInputElement | null>(null)

const checkoutEmail = ref('')
const magicEmail = ref('')
const emailTouched = ref(false)
const submitAttempted = ref(false)
const statusMessage = ref<string | null>(null)
const errorMessage = ref<string | null>(null)

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const safeReturnTo = computed(() => {
  const raw = authModalContext.value?.returnTo || '/'
  return /^\/(?![/\\])/.test(raw) ? raw : '/'
})

const isEmailInvalid = computed(() => {
  const trimmed = magicEmail.value.trim()
  return !trimmed || !EMAIL_REGEX.test(trimmed)
})

const showEmailError = computed(() => {
  return (emailTouched.value || submitAttempted.value) && isEmailInvalid.value
})

const contextHeadline = computed(() => {
  if (authModalContext.value?.areaName) {
    return `Quiet places in ${authModalContext.value.areaName}`
  }
  if (authModalContext.value?.reason === 'gpx_download') {
    return 'Download direct .GPX paths'
  }
  if (authModalContext.value?.reason === 'quiet_dispatch') {
    return 'Read quiet field dispatches'
  }
  if (authModalContext.value?.reason === 'quiet_location') {
    return 'Unlock quiet, low-traffic places'
  }
  return 'Unlock quiet places & .GPX paths'
})

function resetFeedback() {
  statusMessage.value = null
  errorMessage.value = null
  emailTouched.value = false
  submitAttempted.value = false
}

function handleClose() {
  if (dialogRef.value?.open) {
    dialogRef.value.close()
  }
  closeAuthModal()
}

function handleDialogCloseEvent() {
  if (dialogRef.value) {
    dialogRef.value.returnValue = ''
  }
  if (isAuthModalOpen.value) {
    closeAuthModal()
  }
}

function syncDialogState(open: boolean) {
  const dialog = dialogRef.value
  if (!dialog) return
  if (open) {
    resetFeedback()
    if (!dialog.open && typeof dialog.showModal === 'function') {
      dialog.showModal()
    }
  } else if (dialog.open && typeof dialog.close === 'function') {
    dialog.close()
  }
}

watch(isAuthModalOpen, (open) => {
  syncDialogState(open)
})

let cleanupLightDismiss: (() => void) | null = null

onMounted(() => {
  const dialog = dialogRef.value
  if (dialog && typeof window !== 'undefined' && !('closedBy' in HTMLDialogElement.prototype)) {
    let pressedOutside = false
    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect()
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom
    }
    const onDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e)
    }
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e) && dialog.open) {
        dialog.close()
      }
      pressedOutside = false
    }
    dialog.addEventListener('pointerdown', onDown)
    dialog.addEventListener('pointerup', onUp)
    cleanupLightDismiss = () => {
      dialog.removeEventListener('pointerdown', onDown)
      dialog.removeEventListener('pointerup', onUp)
    }
  }

  if (isAuthModalOpen.value) {
    syncDialogState(true)
  }
})

onUnmounted(() => {
  cleanupLightDismiss?.()
})

function handleEmailBlur() {
  if (magicEmail.value.trim().length > 0) {
    emailTouched.value = true
  }
}

function handleEmailInput() {
  errorMessage.value = null
  if (!isEmailInvalid.value) {
    emailTouched.value = false
  }
}

async function handleCheckout() {
  errorMessage.value = null
  statusMessage.value = null
  try {
    await startCheckout(checkoutEmail.value.trim() || undefined, safeReturnTo.value)
  } catch (err: any) {
    errorMessage.value = err?.data?.statusMessage || err?.message || 'Unable to start Field Pass checkout right now.'
  }
}

async function handleMagicLinkSubmit() {
  submitAttempted.value = true
  errorMessage.value = null
  statusMessage.value = null

  if (isEmailInvalid.value) {
    magicEmailInputRef.value?.focus()
    return
  }

  try {
    const res = await requestMagicLink(magicEmail.value.trim(), safeReturnTo.value)
    statusMessage.value =
      res?.message || 'If an active Field Pass exists for that email, a sign-in link has been sent.'
  } catch (err: any) {
    errorMessage.value = err?.data?.statusMessage || err?.message || 'Could not request sign-in link.'
  }
}

async function handleLogout() {
  errorMessage.value = null
  statusMessage.value = null
  try {
    await logout()
    handleClose()
  } catch (err: any) {
    errorMessage.value = err?.message || 'Unable to sign out right now.'
  }
}

function handleToggleQuietSpots() {
  toggleMapQuietOnly()
  handleClose()
}
</script>

<template>
  <dialog
    ref="dialogRef"
    class="field-pass-dialog"
    closedby="any"
    aria-labelledby="field-pass-modal-title"
    @close="handleDialogCloseEvent"
  >
    <div class="dialog-card">
      <!-- Header -->
      <div class="dialog-header font-mono">
        <div class="header-left">
          <span :class="['header-badge', { active: hasFieldPass }]">
            <span class="material-symbols-outlined text-[15px]" aria-hidden="true">
              verified
            </span>
          </span>
          <span class="header-kicker">
            {{ hasFieldPass ? 'PASS ACTIVE' : 'FIELD PASS // MEMBERSHIP' }}
          </span>
        </div>

        <button
          class="close-btn"
          type="button"
          aria-label="Close Field Pass dialog"
          @click="handleClose"
        >
          <span class="material-symbols-outlined text-[16px]" aria-hidden="true">close</span>
        </button>
      </div>

      <!-- Body -->
      <div class="dialog-body">
        <template v-if="hasFieldPass">
          <h1 id="field-pass-modal-title" class="dialog-title font-serif">
            Field Pass Active
          </h1>
          <p class="dialog-lead font-serif">
            Signed in as <strong>{{ member?.email || 'Field Pass Member' }}</strong>. Lower-traffic quiet places, in-depth dispatches, and direct <code>.gpx</code> paths are unlocked across the atlas.
          </p>

          <div class="member-status-box font-mono">
            <span class="status-pill">STATUS: ACTIVE</span>
            <span v-if="member?.purchasedAt" class="status-date">
              SINCE {{ new Date(member.purchasedAt).toLocaleDateString('en-US', { month: 'short', year: 'numeric' }).toUpperCase() }}
            </span>
          </div>

          <div class="modal-actions-stack font-mono">
            <button
              v-if="isMapRoute"
              type="button"
              data-testid="notch-quiet-filter-btn"
              :class="['quiet-filter-action-btn', { active: mapQuietOnly }]"
              :aria-pressed="mapQuietOnly ? 'true' : 'false'"
              @click="handleToggleQuietSpots"
            >
              <span class="quiet-filter-action-label">
                <span class="material-symbols-outlined text-[15px]" aria-hidden="true">
                  {{ mapQuietOnly ? 'filter_alt_off' : 'filter_alt' }}
                </span>
                <span>FILTER BY QUIET SPOTS</span>
              </span>
              <span :class="['quiet-action-pill', { on: mapQuietOnly }]">
                {{ mapQuietOnly ? 'ON' : 'OFF' }}
              </span>
            </button>

            <NuxtLink to="/field-pass" class="secondary-btn" @click="handleClose">
              <span class="material-symbols-outlined text-[15px]" aria-hidden="true">badge</span>
              <span>MANAGE FIELD PASS</span>
            </NuxtLink>

            <button
              type="button"
              class="logout-btn"
              :disabled="isLoading"
              @click="handleLogout"
            >
              <LoadingSpinner v-if="isLoading" size="xs" tone="pine" inline decorative />
              <span v-else class="material-symbols-outlined text-[15px]" aria-hidden="true">logout</span>
              <span>{{ isLoading ? 'SIGNING OUT...' : 'SIGN OUT' }}</span>
            </button>
          </div>
        </template>

        <template v-else>
          <h1 id="field-pass-modal-title" class="dialog-title font-serif">
            {{ contextHeadline }}
          </h1>

          <p class="dialog-lead font-serif">
            A Field Pass subscription supports independent Nordic field mapping and gives you access to lower-traffic places kept quiet out of respect for their tranquility — along with in-depth field notes and direct <code>.gpx</code> paths.
          </p>

          <ul class="benefits-list font-mono">
            <li>
              <span class="material-symbols-outlined benefit-icon" aria-hidden="true">location_on</span>
              <span>Lower-traffic quiet places shared with respect to preserve their tranquility</span>
            </li>
            <li>
              <span class="material-symbols-outlined benefit-icon" aria-hidden="true">cabin</span>
              <span>In-depth field details, shelter notes &amp; quiet expedition dispatches</span>
            </li>
            <li>
              <span class="material-symbols-outlined benefit-icon" aria-hidden="true">download</span>
              <span>Direct <code>.gpx</code> paths so you can hit the trail without the hassle</span>
            </li>
          </ul>

          <p class="free-preservation-note font-mono">
            Public shelters, open dispatches, Gear Ledger &amp; Field Loadouts stay 100% free.
          </p>

          <!-- Subscription / Membership Checkout (Polar) -->
          <div class="checkout-box">
            <button
              type="button"
              class="checkout-btn font-mono"
              :disabled="isLoading"
              @click="handleCheckout"
            >
              <LoadingSpinner v-if="isLoading" size="xs" tone="inverse" inline decorative />
              <span v-else class="material-symbols-outlined text-[16px]" aria-hidden="true">explore</span>
              <span>{{ isLoading ? 'OPENING CHECKOUT...' : 'GET FIELD PASS' }}</span>
            </button>
          </div>

          <div class="section-divider font-mono">
            <span>ALREADY A MEMBER?</span>
          </div>

          <!-- Passwordless Magic-Link Sign-In Form -->
          <form class="magic-link-form" novalidate @submit.prevent="handleMagicLinkSubmit">
            <div class="form-field">
              <label for="fp-modal-email" class="field-label font-mono">
                Member Email <span aria-hidden="true">*</span>
              </label>
              <span id="fp-modal-email-hint" class="field-hint font-mono">
                Format: you@example.com — we'll send a one-click sign-in link.
              </span>
              <input
                id="fp-modal-email"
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
                :class="['email-input font-mono', { 'user-invalid-fallback': showEmailError }]"
                :aria-invalid="showEmailError ? 'true' : 'false'"
                :aria-describedby="showEmailError ? 'fp-modal-email-hint fp-modal-email-error' : 'fp-modal-email-hint'"
                @blur="handleEmailBlur"
                @input="handleEmailInput"
              />
              <div
                v-if="showEmailError"
                id="fp-modal-email-error"
                class="field-error font-mono"
              >
                <span class="material-symbols-outlined text-[14px]" aria-hidden="true">error</span>
                <span>Enter an email address in the format you@example.com.</span>
              </div>
            </div>

            <button
              type="submit"
              class="magic-submit-btn font-mono"
              :disabled="isLoading"
            >
              <LoadingSpinner v-if="isLoading" size="xs" tone="pine" inline decorative />
              <span v-else class="material-symbols-outlined text-[15px]" aria-hidden="true">mail</span>
              <span>{{ isLoading ? 'SENDING LINK...' : 'SEND SIGN-IN LINK' }}</span>
            </button>
          </form>

          <div class="modal-footer-link font-mono">
            <NuxtLink :to="`/field-pass?returnTo=${encodeURIComponent(safeReturnTo)}`" @click="handleClose">
              Open full Field Pass page →
            </NuxtLink>
          </div>
        </template>

        <nav class="modal-legal-links font-mono" aria-label="Legal policies">
          <NuxtLink to="/terms" @click="handleClose">Terms</NuxtLink>
          <span aria-hidden="true">·</span>
          <NuxtLink to="/privacy" @click="handleClose">Privacy (GDPR)</NuxtLink>
          <span aria-hidden="true">·</span>
          <NuxtLink to="/refund-policy" @click="handleClose">Refunds</NuxtLink>
        </nav>

        <!-- Polite Live Feedback Region -->
        <div role="status" aria-live="polite" class="live-feedback">
          <p v-if="statusMessage" class="feedback-banner success font-mono">
            {{ statusMessage }}
          </p>
          <p v-else-if="errorMessage" class="feedback-banner error font-mono">
            {{ errorMessage }}
          </p>
        </div>
      </div>
    </div>
  </dialog>
</template>

<style scoped>
.field-pass-dialog {
  margin: auto;
  padding: 0;
  border: none;
  background: transparent;
  width: min(440px, calc(100vw - 24px));
  max-height: calc(100dvh - 32px);
  overflow: visible;
}

.field-pass-dialog:modal {
  overscroll-behavior: contain;
}

.field-pass-dialog::backdrop {
  overflow: hidden;
  overscroll-behavior: contain;
  background-color: rgba(6, 25, 16, 0.52);
  backdrop-filter: blur(4px);
  -webkit-backdrop-filter: blur(4px);
}

.dialog-card {
  width: 100%;
  max-height: calc(100dvh - 32px);
  border-radius: 12px;
  background-color: var(--color-floating-bg, #faf4e8);
  border: 1.5px solid rgba(27, 46, 36, 0.25);
  box-shadow: 0 20px 48px rgba(6, 25, 16, 0.32);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.dialog-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px;
  background-color: var(--color-surface-container-high, #e5d6b8);
  border-bottom: 1px solid rgba(115, 120, 116, 0.35);
  flex-shrink: 0;
}

.header-left {
  display: flex;
  align-items: center;
  gap: 8px;
}

.header-badge {
  width: 24px;
  height: 24px;
  border-radius: 6px;
  background-color: var(--color-secondary, #d9531e);
  color: #ffffff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.header-badge.active {
  background-color: var(--color-primary, #1b2e24);
}

.header-kicker {
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: var(--color-primary, #1b2e24);
}

.close-btn {
  width: 30px;
  height: 30px;
  border-radius: 9999px;
  background-color: rgba(250, 244, 232, 0.85);
  border: 1px solid rgba(115, 120, 116, 0.35);
  color: var(--color-on-surface, #1d1c14);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

.close-btn:hover {
  background-color: var(--color-secondary, #d9531e);
  border-color: var(--color-secondary, #d9531e);
  color: #ffffff;
}

.dialog-body {
  padding: 18px 18px 20px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.dialog-title {
  font-size: 23px;
  line-height: 1.2;
  font-weight: 500;
  color: var(--color-primary, #1b2e24);
  margin: 0;
}

.dialog-lead {
  font-size: 14.5px;
  line-height: 1.5;
  color: var(--color-on-surface-variant, #424844);
  margin: 0;
}

.benefits-list {
  list-style: none;
  margin: 0;
  padding: 10px 12px;
  border-radius: 8px;
  background-color: var(--color-surface-container-low, #f7f0e2);
  border: 1px solid rgba(115, 120, 116, 0.25);
  display: flex;
  flex-direction: column;
  gap: 7px;
  font-size: 10.5px;
  color: var(--color-primary, #1b2e24);
}

.benefits-list li {
  display: flex;
  align-items: center;
  gap: 8px;
}

.benefit-icon {
  font-size: 15px;
  color: var(--color-secondary, #d9531e);
  flex-shrink: 0;
}

.free-preservation-note {
  font-size: 10px;
  color: var(--color-lichen-slate, #526056);
  margin: 0;
}

.checkout-btn {
  width: 100%;
  min-height: 46px;
  padding: 10px 16px;
  border-radius: 8px;
  border: 1px solid var(--color-primary, #1b2e24);
  background-color: var(--color-primary, #1b2e24);
  color: #faf4e8;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.06em;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  cursor: pointer;
  transition: background-color 0.16s ease;
}

.checkout-btn:hover:not(:disabled) {
  background-color: var(--color-secondary, #d9531e);
  border-color: var(--color-secondary, #d9531e);
}

.checkout-btn:disabled {
  opacity: 0.65;
  cursor: wait;
}

.section-divider {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 9.5px;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: var(--color-lichen-slate, #526056);
}

.section-divider::before,
.section-divider::after {
  content: '';
  flex: 1;
  height: 1px;
  background-color: rgba(115, 120, 116, 0.25);
}

.magic-link-form {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.form-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.field-label {
  font-size: 10.5px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--color-primary, #1b2e24);
}

.field-hint {
  font-size: 10px;
  color: var(--color-lichen-slate, #526056);
}

.email-input {
  width: 100%;
  min-height: 44px;
  padding: 8px 12px;
  border-radius: 6px;
  border: 1px solid rgba(115, 120, 116, 0.45);
  background-color: #ffffff;
  color: var(--color-on-surface, #1d1c14);
  font-size: max(1rem, 13px);
  box-sizing: border-box;
}

.email-input:focus-visible {
  outline: 2px solid var(--color-secondary, #d9531e);
  outline-offset: 1px;
}

.email-input:is(:user-invalid, .user-invalid-fallback) {
  border-color: #b3261e;
  background-color: #fff6f5;
}

.field-error {
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 10px;
  color: #b3261e;
  font-weight: 600;
}

.magic-submit-btn {
  width: 100%;
  min-height: 44px;
  padding: 9px 14px;
  border-radius: 6px;
  border: 1px solid rgba(27, 46, 36, 0.35);
  background-color: var(--color-surface-container, #eedfc5);
  color: var(--color-primary, #1b2e24);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.06em;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  cursor: pointer;
}

.magic-submit-btn:hover:not(:disabled) {
  border-color: var(--color-secondary, #d9531e);
  background-color: #ffffff;
}

.member-status-box {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 12px;
  border-radius: 8px;
  background-color: rgba(27, 46, 36, 0.08);
  border: 1px solid rgba(27, 46, 36, 0.22);
  font-size: 10.5px;
  font-weight: 700;
  color: var(--color-primary, #1b2e24);
}

.modal-actions-stack {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.quiet-filter-action-btn {
  width: 100%;
  min-height: 44px;
  padding: 9px 14px;
  border-radius: 6px;
  border: 1px solid rgba(212, 163, 56, 0.55);
  background-color: rgba(254, 249, 237, 0.96);
  color: var(--color-primary, #1b2e24);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.06em;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  cursor: pointer;
  transition: background-color 0.16s ease, border-color 0.16s ease, color 0.16s ease;
}

.quiet-filter-action-btn:hover {
  border-color: #d4a338;
  background-color: #ffffff;
}

.quiet-filter-action-btn.active {
  background-color: var(--color-primary, #1b2e24);
  border-color: #d4a338;
  color: #faf4e8;
}

.quiet-filter-action-btn.active:hover {
  background-color: #233a2e;
}

.quiet-filter-action-label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.quiet-action-pill {
  padding: 2px 7px;
  border-radius: 4px;
  font-size: 9.5px;
  font-weight: 700;
  letter-spacing: 0.06em;
  background-color: rgba(27, 46, 36, 0.1);
  color: var(--color-primary, #1b2e24);
}

.quiet-action-pill.on {
  background-color: #d4a338;
  color: #1b2e24;
}

.secondary-btn,
.logout-btn {
  width: 100%;
  min-height: 44px;
  padding: 9px 14px;
  border-radius: 6px;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.06em;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  text-decoration: none;
  cursor: pointer;
}

.secondary-btn {
  background-color: var(--color-primary, #1b2e24);
  color: #faf4e8;
  border: 1px solid var(--color-primary, #1b2e24);
}

.logout-btn {
  background-color: #ffffff;
  color: var(--color-primary, #1b2e24);
  border: 1px solid rgba(115, 120, 116, 0.4);
}

.logout-btn:hover:not(:disabled) {
  border-color: var(--color-secondary, #d9531e);
  color: var(--color-secondary, #d9531e);
}

.modal-footer-link {
  text-align: center;
  font-size: 10.5px;
}

.modal-footer-link a {
  color: var(--color-secondary, #d9531e);
  text-decoration: none;
  font-weight: 600;
}

.modal-footer-link a:hover {
  text-decoration: underline;
}

.modal-legal-links {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding-top: 6px;
  border-top: 1px solid rgba(27, 46, 36, 0.1);
  font-size: 10px;
  color: var(--color-on-surface-muted, #5a665d);
}

.modal-legal-links a {
  color: var(--color-on-surface-muted, #5a665d);
  text-decoration: underline;
  text-underline-offset: 2px;
}

.modal-legal-links a:hover {
  color: var(--color-primary, #1b2e24);
}

.live-feedback {
  min-height: 0;
}

.feedback-banner {
  margin: 0;
  padding: 9px 12px;
  border-radius: 6px;
  font-size: 10.5px;
  line-height: 1.4;
  font-weight: 600;
}

.feedback-banner.success {
  background-color: rgba(27, 46, 36, 0.1);
  border: 1px solid rgba(27, 46, 36, 0.3);
  color: var(--color-primary, #1b2e24);
}

.feedback-banner.error {
  background-color: #fff3f2;
  border: 1px solid rgba(179, 38, 30, 0.35);
  color: #b3261e;
}
</style>
