<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useFieldPass } from '~/composables/useFieldPass'
import LoadingSpinner from '~/components/atoms/LoadingSpinner.vue'

useHead({
  title: 'Verify Field Pass Sign-In — Nerd in the Forest',
  meta: [
    { name: 'robots', content: 'noindex, nofollow' }
  ]
})

function sanitizeRedirectTo(raw: unknown): string {
  const str = typeof raw === 'string' ? raw.trim() : ''
  return /^\/(?![/\\])/.test(str) ? str : '/'
}

const route = useRoute()
const router = useRouter()
const { verifyMagicLink, member } = useFieldPass()

const status = ref<'verifying' | 'success' | 'error'>('verifying')
const errorMessage = ref<string | null>(null)
const safeRedirectTo = ref<string>(sanitizeRedirectTo(route.query.redirectTo))

const token = computed(() => {
  const raw = route.query.token
  return typeof raw === 'string' ? raw.trim() : ''
})

onMounted(async () => {
  if (!token.value) {
    status.value = 'error'
    errorMessage.value = 'This sign-in link is missing a verification token.'
    return
  }

  try {
    const res = await verifyMagicLink(token.value)
    const validatedRedirect = sanitizeRedirectTo(res?.redirectTo ?? route.query.redirectTo)
    safeRedirectTo.value = validatedRedirect
    status.value = 'success'

    setTimeout(() => {
      router.replace(validatedRedirect)
    }, 800)
  } catch (err: any) {
    status.value = 'error'
    errorMessage.value =
      err?.data?.statusMessage ||
      err?.message ||
      'This sign-in link is invalid or has expired. Please request a fresh link.'
  }
})
</script>

<template>
  <div class="verify-page">
    <main class="verify-card" role="status" aria-live="polite">
      <div class="verify-kicker font-mono">
        <LoadingSpinner v-if="status === 'verifying'" size="xs" tone="pine" inline decorative />
        <span v-else class="material-symbols-outlined kicker-icon" aria-hidden="true">
          {{ status === 'success' ? 'verified' : 'error' }}
        </span>
        <span>FIELD PASS // MAGIC LINK VERIFICATION</span>
      </div>

      <template v-if="status === 'verifying'">
        <h1 class="verify-title font-serif">Verifying Field Pass...</h1>
        <p class="verify-copy font-serif">
          Checking your single-use sign-in link and activating your session.
        </p>
        <div class="verify-spinner-row">
          <LoadingSpinner size="md" tone="pine" label="ACTIVATING SESSION..." />
        </div>
      </template>

      <template v-else-if="status === 'success'">
        <h1 class="verify-title font-serif">Field Pass Unlocked</h1>
        <p class="verify-copy font-serif">
          Welcome back<span v-if="member?.email">, <strong>{{ member.email }}</strong></span>. Redirecting you to the atlas...
        </p>
        <NuxtLink :to="safeRedirectTo" class="verify-btn font-mono">
          <span>CONTINUE</span>
          <span class="material-symbols-outlined text-[16px]" aria-hidden="true">arrow_forward</span>
        </NuxtLink>
      </template>

      <template v-else>
        <h1 class="verify-title font-serif">Sign-In Link Unavailable</h1>
        <p class="verify-copy font-serif">
          {{ errorMessage }}
        </p>
        <div class="verify-actions font-mono">
          <NuxtLink to="/field-pass" class="verify-btn">
            <span>REQUEST NEW SIGN-IN LINK</span>
          </NuxtLink>
          <NuxtLink to="/" class="verify-back-link">
            <span>RETURN TO ATLAS MAP</span>
          </NuxtLink>
        </div>
      </template>
    </main>
  </div>
</template>

<style scoped>
.verify-page {
  min-height: 100vh;
  background-color: var(--color-surface, #f4ecda);
  color: var(--color-on-surface, #1d1c14);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px 16px 96px;
}

.verify-card {
  width: 100%;
  max-width: 460px;
  padding: 28px 24px;
  border-radius: 12px;
  background-color: var(--color-surface-container-lowest, #ffffff);
  border: 1.5px solid rgba(27, 46, 36, 0.25);
  box-shadow: 0 10px 30px rgba(27, 46, 36, 0.1);
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
}

.verify-spinner-row {
  margin-top: 6px;
}

.verify-kicker {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  border-radius: 9999px;
  background-color: var(--color-surface-container, #eedfc5);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.07em;
  color: var(--color-primary, #1b2e24);
}

.kicker-icon {
  font-size: 14px;
  color: var(--color-secondary, #d9531e);
}

.verify-title {
  font-size: 26px;
  line-height: 1.2;
  color: var(--color-primary, #1b2e24);
  margin: 0;
}

.verify-copy {
  font-size: 15.5px;
  line-height: 1.55;
  color: var(--color-on-surface-variant, #424844);
  margin: 0;
}

.verify-actions {
  display: flex;
  flex-direction: column;
  width: 100%;
  gap: 10px;
}

.verify-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: 100%;
  min-height: 44px;
  padding: 10px 16px;
  border-radius: 8px;
  background-color: var(--color-primary, #1b2e24);
  color: #faf4e8;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-decoration: none;
}

.verify-btn:hover {
  background-color: var(--color-secondary, #d9531e);
}

.verify-back-link {
  font-size: 10.5px;
  font-weight: 600;
  color: var(--color-lichen-slate, #526056);
  text-decoration: none;
  padding: 6px;
}
</style>
