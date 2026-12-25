<script setup lang="ts">
import { computed } from 'vue'
import { useFieldPass } from '~/composables/useFieldPass'

interface Props {
  kind?: 'location' | 'dispatch'
  slug?: string
  returnTo?: string
}

const props = withDefaults(defineProps<Props>(), {
  kind: 'location',
  slug: '',
  returnTo: ''
})

const { openAuthModal } = useFieldPass()

const resolvedReturnTo = computed(() => {
  if (props.returnTo && /^\/(?![/\\])/.test(props.returnTo)) {
    return props.returnTo
  }
  if (props.slug) {
    return props.kind === 'dispatch' ? `/dispatches/${props.slug}` : `/locations/${props.slug}`
  }
  return '/'
})

const heading = computed(() =>
  props.kind === 'dispatch' ? 'Private Field Dispatch' : 'Quiet Location Dossier'
)

const description = computed(() =>
  props.kind === 'dispatch'
    ? 'This expedition dispatch references one or more quiet Field Pass locations. Unlock with a Field Pass subscription to read the full story, inspect waypoints, and download the GPX path.'
    : 'This quiet place is kept off the open atlas out of respect for its tranquility. Unlock with a Field Pass subscription to reveal exact coordinates, trailhead access, shelter capacity, and linked dispatches.'
)

function handleUnlock() {
  openAuthModal({
    reason: props.kind === 'dispatch' ? 'quiet_dispatch' : 'quiet_location',
    returnTo: resolvedReturnTo.value
  })
}
</script>

<template>
  <section class="field-pass-gate-card" aria-labelledby="gate-card-heading">
    <div class="gate-stamp font-mono">
      <span class="material-symbols-outlined stamp-icon" aria-hidden="true">lock</span>
      <span>FIELD PASS // QUIET ENTRY</span>
    </div>

    <h1 id="gate-card-heading" class="gate-heading font-serif">
      {{ heading }}
    </h1>

    <p class="gate-body font-serif">
      {{ description }}
    </p>

    <div class="gate-perks font-mono">
      <span class="perk-chip">
        <span class="material-symbols-outlined perk-icon" aria-hidden="true">explore</span>
        <span>Quiet coordinates &amp; trailheads</span>
      </span>
      <span class="perk-chip">
        <span class="material-symbols-outlined perk-icon" aria-hidden="true">download</span>
        <span>Downloadable .GPX tracks</span>
      </span>
    </div>

    <p class="gate-free-note font-mono">
      Public shelters, open dispatches, Equipment Locker &amp; Field Loadouts remain 100% free.
    </p>

    <div class="gate-actions font-mono">
      <button type="button" class="gate-primary-btn" @click="handleUnlock">
        <span class="material-symbols-outlined text-[16px]" aria-hidden="true">key</span>
        <span>UNLOCK WITH FIELD PASS</span>
      </button>

      <NuxtLink :to="`/field-pass?returnTo=${encodeURIComponent(resolvedReturnTo)}`" class="gate-secondary-btn">
        <span class="material-symbols-outlined text-[16px]" aria-hidden="true">mail</span>
        <span>SIGN IN / PASS DETAILS</span>
      </NuxtLink>

      <NuxtLink to="/" class="gate-back-link">
        <span class="material-symbols-outlined text-[15px]" aria-hidden="true">arrow_back</span>
        <span>RETURN TO ATLAS MAP</span>
      </NuxtLink>
    </div>

    <nav class="gate-legal-links font-mono" aria-label="Legal policies">
      <NuxtLink to="/terms">Terms</NuxtLink>
      <span aria-hidden="true">·</span>
      <NuxtLink to="/privacy">Privacy (GDPR)</NuxtLink>
      <span aria-hidden="true">·</span>
      <NuxtLink to="/refund-policy">Refunds</NuxtLink>
    </nav>
  </section>
</template>

<style scoped>
.field-pass-gate-card {
  max-width: 580px;
  margin: 56px auto;
  padding: 28px 24px;
  background-color: var(--color-surface-container-lowest, #ffffff);
  border: 1.5px solid rgba(27, 46, 36, 0.25);
  border-radius: 12px;
  box-shadow: 0 8px 28px rgba(27, 46, 36, 0.08);
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
}

.gate-stamp {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  border-radius: 9999px;
  background-color: rgba(217, 83, 30, 0.12);
  border: 1px solid rgba(217, 83, 30, 0.35);
  color: var(--color-secondary, #d9531e);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.08em;
}

.stamp-icon {
  font-size: 14px;
}

.gate-heading {
  font-size: 28px;
  line-height: 1.2;
  color: var(--color-primary, #1b2e24);
  margin: 0;
}

.gate-body {
  font-size: 16px;
  line-height: 1.6;
  color: var(--color-on-surface-variant, #424844);
  max-width: 48ch;
  margin: 0;
}

.gate-perks {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px;
}

.perk-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 10px;
  border-radius: 6px;
  background-color: var(--color-surface-container-low, #f7f0e2);
  border: 1px solid rgba(115, 120, 116, 0.3);
  font-size: 10px;
  font-weight: 600;
  color: var(--color-primary, #1b2e24);
}

.perk-icon {
  font-size: 14px;
  color: var(--color-secondary, #d9531e);
}

.gate-free-note {
  font-size: 10px;
  color: var(--color-lichen-slate, #526056);
  margin: 0;
}

.gate-actions {
  display: flex;
  flex-direction: column;
  width: 100%;
  max-width: 340px;
  gap: 10px;
  margin-top: 6px;
}

.gate-primary-btn {
  width: 100%;
  min-height: 44px;
  padding: 10px 16px;
  border-radius: 6px;
  border: 1px solid var(--color-primary, #1b2e24);
  background-color: var(--color-primary, #1b2e24);
  color: #faf4e8;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.07em;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  cursor: pointer;
  transition: background-color 0.16s ease, border-color 0.16s ease;
}

.gate-primary-btn:hover {
  background-color: var(--color-secondary, #d9531e);
  border-color: var(--color-secondary, #d9531e);
}

.gate-secondary-btn {
  width: 100%;
  min-height: 42px;
  padding: 9px 16px;
  border-radius: 6px;
  border: 1px solid rgba(27, 46, 36, 0.3);
  background-color: var(--color-surface-container-low, #f7f0e2);
  color: var(--color-primary, #1b2e24);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-decoration: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  transition: border-color 0.16s ease, background-color 0.16s ease;
}

.gate-secondary-btn:hover {
  border-color: var(--color-secondary, #d9531e);
  background-color: var(--color-surface-container, #eedfc5);
}

.gate-back-link {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  font-size: 10.5px;
  font-weight: 600;
  color: var(--color-lichen-slate, #526056);
  text-decoration: none;
  padding: 6px;
}

.gate-back-link:hover {
  color: var(--color-secondary, #d9531e);
}

.gate-legal-links {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 8px;
  margin-top: 4px;
  padding-top: 10px;
  width: 100%;
  border-top: 1px solid rgba(27, 46, 36, 0.12);
  font-size: 10px;
  color: var(--color-lichen-slate, #526056);
}

.gate-legal-links a {
  color: inherit;
  text-decoration: underline;
  text-underline-offset: 2px;
}

.gate-legal-links a:hover {
  color: var(--color-primary, #1b2e24);
}
</style>
