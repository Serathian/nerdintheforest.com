<script setup lang="ts">
import HtmlBlock from '../atoms/HtmlBlock.vue'
import { ref, onMounted, onUnmounted } from 'vue'
import type { MockFieldNote } from '~/data/mockNordicTrail'
import { buildCmsImageSrcset, selectCmsImageUrl } from '~/utils/formatters'

interface Props {
  note: MockFieldNote | null
  isOpen: boolean
}

const props = defineProps<Props>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'back-to-map'): void
}>()

interface ReaderLightboxPhoto {
  url: string
  alt: string
  caption: string
}

const activeLightboxPhoto = ref<ReaderLightboxPhoto | null>(null)

function openContentLightbox(block: { url: string; caption?: string; alt?: string }) {
  const fullUrl = selectCmsImageUrl(block as any, 'full') || block.url
  if (!fullUrl) return
  activeLightboxPhoto.value = {
    url: fullUrl,
    alt: (block.alt || block.caption || props.note?.title || 'Field Photo').trim(),
    caption: (block.caption || block.alt || '').trim()
  }
}

function openGalleryLightbox(item: { url: string; caption?: string }) {
  if (!item?.url) return
  activeLightboxPhoto.value = {
    url: item.url,
    alt: (item.caption || props.note?.title || 'Field Photo').trim(),
    caption: (item.caption || '').trim()
  }
}

function closeLightbox() {
  activeLightboxPhoto.value = null
}

function handleLightboxKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && activeLightboxPhoto.value) {
    e.preventDefault()
    closeLightbox()
  }
}

onMounted(() => {
  if (typeof window !== 'undefined') {
    window.addEventListener('keydown', handleLightboxKeydown)
  }
})

onUnmounted(() => {
  if (typeof window !== 'undefined') {
    window.removeEventListener('keydown', handleLightboxKeydown)
  }
})

function copyShareUrl() {
  if (typeof window !== 'undefined') {
    navigator.clipboard.writeText(window.location.href)
  }
}
</script>

<template>
  <Teleport to="body">
    <Transition name="fade-slide">
      <div
        v-if="isOpen && note"
        class="dispatch-reader-overlay"
      >
      <!-- Top Sticky Surveyor Navigation Bar -->
      <nav class="reader-header">
        <button
          class="reader-back-btn font-mono"
          type="button"
          @click="emit('back-to-map')"
        >
          <span class="material-symbols-outlined text-[16px]">arrow_back</span>
          <span>ATLAS MAP</span>
        </button>

        <div class="reader-header-tag font-mono">
          <span>{{ note.area || 'FIELD DISPATCH' }}</span>
        </div>

        <button
          class="reader-share-btn font-mono"
          type="button"
          title="Copy link"
          @click="copyShareUrl"
        >
          <span class="material-symbols-outlined text-[15px]">share</span>
          <span class="share-label">SHARE</span>
        </button>
      </nav>

      <!-- Scrollable Editorial Story -->
      <main class="reader-content-scroll">
        <article :class="['reader-article', { 'field-pass-edition': note.isFieldPass || note.accessTier === 'field_pass' }]">
          <!-- Hero Image Banner -->
          <div class="reader-hero">
            <img
              :src="note.heroImage"
              :alt="note.title"
              class="reader-hero-img"
            />
            <div class="reader-hero-overlay" />
            <div v-if="note.isFieldPass || note.accessTier === 'field_pass'" class="reader-fp-seal font-mono">
              <span class="material-symbols-outlined text-[12px]" aria-hidden="true">verified</span>
              <span>FIELD PASS // QUIET EDITION</span>
            </div>
            <div v-if="note.area || note.elevation" class="reader-hero-stamp font-mono">
              <span v-if="note.area">{{ note.area }}</span>
              <span v-if="note.area && note.elevation">•</span>
              <span v-if="note.elevation">{{ note.elevation }}M ELEV</span>
            </div>
          </div>

          <!-- Article Header -->
          <header class="article-header">
            <div class="article-metadata font-mono">
              <span class="meta-date">{{ note.date }}</span>
              <span class="meta-dot">/</span>
              <span class="meta-readtime">{{ note.readTime }}</span>
              <span class="meta-dot">/</span>
              <span class="meta-weather">{{ note.weather }}</span>
            </div>

            <h1 class="article-title font-serif">
              {{ note.title }}
            </h1>

            <p class="article-lead font-serif">
              {{ note.description }}
            </p>

            <!-- Amenities Chips -->
            <div class="amenities-row">
              <span
                v-for="(amenity, idx) in note.amenities"
                :key="idx"
                class="amenity-chip font-mono"
              >
                <span class="material-symbols-outlined chip-icon">{{ amenity.icon }}</span>
                <span>{{ amenity.label }}</span>
              </span>
            </div>

            <!-- Link to Location Dossier -->
            <div class="location-link-row font-mono">
              <span class="location-link-label">SURVEY POINT:</span>
              <NuxtLink
                :to="`/locations/${note.slug || note.id}`"
                class="location-dossier-pill"
              >
                <span>{{ note.title }}</span>
                <span class="material-symbols-outlined text-[13px]">open_in_new</span>
              </NuxtLink>
            </div>

            <div class="article-divider" />
          </header>

          <!-- Rich Narrative Body -->
          <div class="article-body font-serif">
            <template
              v-for="(block, pIdx) in note.content"
              :key="pIdx"
            >
              <figure
                v-if="typeof block === 'object' && block !== null && block.type === 'image'"
                class="body-figure"
              >
                <button
                  type="button"
                  class="body-figure-trigger"
                  :aria-label="`View full-size image: ${block.caption || block.alt || note.title}`"
                  @click="openContentLightbox(block)"
                >
                  <img
                    :src="selectCmsImageUrl(block, 'tablet') || block.url"
                    :srcset="buildCmsImageSrcset(block)"
                    sizes="(max-width: 768px) 100vw, 720px"
                    :alt="block.alt || block.caption || note.title"
                    :width="block.width"
                    :height="block.height"
                    loading="lazy"
                    decoding="async"
                    class="body-image"
                  >
                  <span class="body-figure-zoom-badge" aria-hidden="true">
                    <span class="material-symbols-outlined text-[18px]">zoom_in</span>
                  </span>
                </button>
                <figcaption
                  v-if="block.caption || block.alt"
                  class="body-figcaption font-mono"
                >
                  {{ block.caption || block.alt }}
                </figcaption>
              </figure>
              <aside
                v-else-if="typeof block === 'object' && block !== null && block.type === 'location_update'"
                class="inline-location-update-card"
                data-testid="inline-location-update"
              >
                <div class="inline-lu-header font-mono">
                  <span class="inline-lu-badge">
                    <span class="material-symbols-outlined inline-lu-icon" aria-hidden="true">fact_check</span>
                    <span>FIELD CONDITION NOTE</span>
                  </span>
                  <span v-if="block.date" class="inline-lu-date">
                    {{ new Date(block.date).toLocaleDateString('en-US', {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                      timeZone: 'UTC'
                    }) }}
                  </span>
                </div>
                <NuxtLink
                  v-if="typeof block.location === 'object' && block.location !== null && (block.location.slug || block.location.id)"
                  :to="`/locations/${block.location.slug || block.location.id}`"
                  class="inline-lu-location font-mono"
                >
                  <span class="material-symbols-outlined inline-lu-pin" aria-hidden="true">location_on</span>
                  <span>{{ block.location.name || block.location.slug || block.location.id }}</span>
                </NuxtLink>
                <span v-else-if="typeof block.location === 'string' && block.location" class="inline-lu-location font-mono">
                  <span class="material-symbols-outlined inline-lu-pin" aria-hidden="true">location_on</span>
                  <span>{{ block.location }}</span>
                </span>
                <p class="inline-lu-note font-serif">
                  {{ block.conditionNote }}
                </p>
              </aside>
              <HtmlBlock
                v-else-if="typeof block === 'object' && block !== null && block.type === 'html'"
                :html="block.html"
              />
              <p
                v-else-if="typeof block === 'string'"
                class="body-paragraph"
              >
                {{ block }}
              </p>
            </template>
          </div>

          <!-- Photo Gallery (if available) -->
          <section
            v-if="note.gallery && note.gallery.length > 0"
            class="article-gallery"
          >
            <h2 class="gallery-title font-mono">
              SURVEYOR FIELD CAPTURES
            </h2>
            <div class="gallery-grid">
              <figure
                v-for="(item, gIdx) in note.gallery"
                :key="gIdx"
                class="gallery-item"
              >
                <button
                  type="button"
                  class="gallery-item-trigger"
                  :aria-label="`View full-size photo: ${item.caption || note.title}`"
                  @click="openGalleryLightbox(item)"
                >
                  <img
                    :src="item.url"
                    :alt="item.caption"
                    loading="lazy"
                    decoding="async"
                    class="gallery-img"
                  />
                </button>
                <figcaption class="gallery-caption font-mono">
                  {{ item.caption }}
                </figcaption>
              </figure>
            </div>
          </section>

          <!-- Surveyor Footer / Back to Map Anchor -->
          <footer class="article-footer">
            <div class="footer-signoff font-mono">
              <span>NERD IN THE FOREST // FIELD NOTES ARCHIVE</span>
              <span>OSLO BOREAL HIGHLANDS • 2026</span>
            </div>

            <button
              class="footer-back-btn font-mono"
              type="button"
              @click="emit('back-to-map')"
            >
              <span class="material-symbols-outlined text-[16px]">map</span>
              <span>RETURN TO ATLAS MAP</span>
            </button>
          </footer>
        </article>
      </main>
    </div>
    </Transition>

    <div
      v-if="activeLightboxPhoto"
      class="reader-lightbox-overlay"
      role="dialog"
      aria-modal="true"
      :aria-label="activeLightboxPhoto.caption || 'Full-size dispatch photo'"
      @click="closeLightbox"
    >
      <button
        type="button"
        class="reader-lightbox-close font-mono"
        aria-label="Close photo"
        @click.stop="closeLightbox"
      >
        <span class="material-symbols-outlined">close</span>
      </button>

      <div class="reader-lightbox-content" @click.stop>
        <img
          :src="activeLightboxPhoto.url"
          :alt="activeLightboxPhoto.alt"
          class="reader-lightbox-image"
          decoding="async"
        />
        <div v-if="activeLightboxPhoto.caption" class="reader-lightbox-caption font-serif">
          {{ activeLightboxPhoto.caption }}
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.dispatch-reader-overlay {
  position: fixed;
  inset: 0;
  z-index: 100;
  background-color: var(--color-surface);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

/* TOP STICKY BAR */
.reader-header {
  position: sticky;
  top: 0;
  height: 52px;
  background-color: rgba(248, 243, 231, 0.95);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border-bottom: 1px solid rgba(194, 200, 194, 0.4);
  padding: 0 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  z-index: 10;
  flex-shrink: 0;
}

.reader-back-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  background: transparent;
  border: none;
  color: var(--color-primary);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.05em;
  cursor: pointer;
  padding: 6px 0;
}

.reader-header-tag {
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.1em;
  color: var(--color-secondary);
}

.reader-share-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  background: transparent;
  border: 1px solid rgba(115, 120, 116, 0.3);
  padding: 4px 8px;
  border-radius: 4px;
  color: var(--color-lichen-slate);
  font-size: 10px;
  cursor: pointer;
  transition: all 0.15s ease;
}

.reader-share-btn:hover {
  background-color: var(--color-surface-container);
  color: var(--color-primary);
}

/* SCROLLABLE MAIN BODY */
.reader-content-scroll {
  flex: 1;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
}

.reader-article {
  max-width: 680px;
  margin: 0 auto;
  padding-bottom: 80px;
}

.reader-article.field-pass-edition {
  border-top: 3.5px solid #d4a338;
  background-color: #fffdf8;
}

.reader-fp-seal {
  position: absolute;
  top: 12px;
  left: 14px;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 10px;
  border-radius: 9999px;
  background-color: rgba(27, 46, 36, 0.92);
  border: 1px solid #d4a338;
  color: #f5d27a;
  font-size: 9.5px;
  font-weight: 700;
  letter-spacing: 0.08em;
}

/* HERO BANNER */
.reader-hero {
  position: relative;
  width: 100%;
  height: 280px;
  overflow: hidden;
  background-color: var(--color-surface-container-high);
}

.reader-hero-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.reader-hero-overlay {
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, rgba(6, 25, 16, 0.1) 0%, rgba(6, 25, 16, 0.6) 100%);
}

.reader-hero-stamp {
  position: absolute;
  bottom: 12px;
  left: 16px;
  right: 16px;
  color: #ffffff;
  font-size: 10px;
  letter-spacing: 0.08em;
  opacity: 0.95;
  text-shadow: 0 1px 3px rgba(0, 0, 0, 0.6);
  display: flex;
  gap: 8px;
}

/* ARTICLE HEADER */
.article-header {
  padding: 24px 20px 16px;
}

.article-metadata {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  font-size: 10px;
  letter-spacing: 0.05em;
  color: var(--color-lichen-slate);
  margin-bottom: 10px;
}

.meta-dot {
  opacity: 0.4;
}

.article-title {
  font-size: 32px;
  font-weight: 500;
  line-height: 1.15;
  color: var(--color-primary);
  margin-bottom: 14px;
  letter-spacing: -0.015em;
}

.article-lead {
  font-size: 17px;
  line-height: 1.6;
  color: var(--color-on-surface-variant);
  font-style: italic;
  margin-bottom: 18px;
}

.amenities-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 20px;
}

.amenity-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 8px;
  background-color: var(--color-surface-container);
  border: 1px solid rgba(194, 200, 194, 0.6);
  border-radius: 4px;
  font-size: 10px;
  color: var(--color-primary);
}

.chip-icon {
  font-size: 12px;
  color: var(--color-secondary);
}

.location-link-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 14px;
  margin-bottom: 4px;
  font-size: 11px;
}

.location-link-label {
  color: var(--color-tertiary, #526056);
  font-weight: 500;
  letter-spacing: 0.05em;
}

.location-dossier-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  background-color: var(--color-surface-container, #f3ede1);
  border: 1px solid var(--color-outline-variant, #c2c8c2);
  border-radius: 4px;
  padding: 3px 8px;
  color: var(--color-secondary, #d9531e);
  font-weight: 600;
  text-decoration: none;
  transition: all 0.15s ease;
}

.location-dossier-pill:hover {
  background-color: var(--color-primary, #1b2e24);
  color: #ffffff;
  border-color: var(--color-primary, #1b2e24);
}

.article-divider {
  width: 100%;
  height: 1px;
  background-color: rgba(194, 200, 194, 0.4);
}

/* BODY COPY */
.article-body {
  padding: 0 20px 24px;
}

.body-paragraph {
  font-size: 16px;
  line-height: 1.75;
  color: var(--color-on-surface);
  margin-bottom: 18px;
}

.body-paragraph:first-of-type::first-letter {
  font-size: 42px;
  line-height: 1;
  float: left;
  margin-right: 8px;
  font-weight: 500;
  color: var(--color-secondary);
}

.body-figure {
  margin: 20px 0;
  border: 1px solid rgba(194, 200, 194, 0.5);
  border-radius: 4px;
  overflow: hidden;
  background-color: var(--color-surface-container-low, #f4f1ea);
}

.body-image {
  display: block;
  width: 100%;
  height: auto;
  max-height: 460px;
  object-fit: cover;
}

.body-figcaption {
  padding: 8px 12px;
  font-size: 11px;
  line-height: 1.45;
  letter-spacing: 0.04em;
  color: var(--color-lichen-slate);
  border-top: 1px solid rgba(194, 200, 194, 0.4);
}

/* GALLERY */
.article-gallery {
  padding: 0 20px 32px;
}

.gallery-title {
  font-size: 10px;
  letter-spacing: 0.1em;
  color: var(--color-lichen-slate);
  margin-bottom: 12px;
  padding-bottom: 6px;
  border-bottom: 1px solid rgba(194, 200, 194, 0.4);
}

.gallery-grid {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.gallery-item {
  margin: 0;
  border-radius: 4px;
  overflow: hidden;
  border: 1px solid rgba(194, 200, 194, 0.5);
  background-color: var(--color-surface-container-low);
}

.gallery-img {
  width: 100%;
  height: 220px;
  object-fit: cover;
  display: block;
}

.gallery-caption {
  padding: 8px 12px;
  font-size: 10px;
  color: var(--color-lichen-slate);
  background-color: var(--color-surface-container-low);
}

/* FOOTER */
.article-footer {
  padding: 32px 20px;
  border-top: 1px solid rgba(194, 200, 194, 0.4);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 20px;
  text-align: center;
}

.footer-signoff {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 9px;
  color: var(--color-lichen-slate);
  letter-spacing: 0.08em;
}

.footer-back-btn {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 10px 18px;
  background-color: var(--color-primary);
  color: #ffffff;
  border-radius: 4px;
  border: none;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.05em;
  cursor: pointer;
  transition: all 0.15s ease;
}

.footer-back-btn:hover {
  background-color: var(--color-secondary);
}

.body-figure-trigger {
  position: relative;
  display: block;
  width: 100%;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: zoom-in;
  text-align: left;
}

.body-figure-trigger:focus-visible {
  outline: 2px solid var(--color-secondary, #d9531e);
  outline-offset: -2px;
}

.body-figure-zoom-badge {
  position: absolute;
  right: 10px;
  bottom: 10px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  border-radius: 50%;
  background: rgba(27, 46, 36, 0.78);
  color: #fef9ed;
  opacity: 0.75;
  pointer-events: none;
}

.gallery-item-trigger {
  display: block;
  width: 100%;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: zoom-in;
}

.reader-lightbox-overlay {
  position: fixed;
  inset: 0;
  z-index: 120;
  background-color: rgba(27, 46, 36, 0.95);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
}

.reader-lightbox-close {
  position: absolute;
  top: 24px;
  right: 24px;
  background: transparent;
  border: 1px solid rgba(255, 255, 255, 0.3);
  color: #ffffff;
  border-radius: 50%;
  width: 40px;
  height: 40px;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

.reader-lightbox-content {
  max-width: 900px;
  max-height: 85vh;
  display: flex;
  flex-direction: column;
}

.reader-lightbox-image {
  max-width: 100%;
  max-height: 75vh;
  object-fit: contain;
  border-radius: 4px;
}

.reader-lightbox-caption {
  margin-top: 12px;
  font-size: 15px;
  line-height: 1.5;
  color: #fef9ed;
}

/* TRANSITION */
.fade-slide-enter-active,
.fade-slide-leave-active {
  transition: transform 0.3s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.25s ease;
}

.fade-slide-enter-from,
.fade-slide-leave-to {
  transform: translateY(20px);
  opacity: 0;
}

.inline-location-update-card {
  margin: 20px 0;
  padding: 14px 18px;
  border-radius: 6px;
  background-color: var(--color-surface-container-low, #f7f0e2);
  border: 1px solid var(--color-card-border, rgba(27, 46, 36, 0.16));
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.inline-lu-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.inline-lu-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: var(--color-secondary, #d9531e);
}

.inline-lu-icon {
  font-size: 13px;
}

.inline-lu-date {
  color: var(--color-tertiary, #526056);
}

.inline-lu-location {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 11px;
  font-weight: 600;
  color: var(--color-primary, #1b2e24);
  text-decoration: none;
  width: 100%;
  padding-bottom: 6px;
  border-bottom: 1px dashed rgba(27, 46, 36, 0.14);
}

a.inline-lu-location:hover {
  color: var(--color-secondary, #d9531e);
  text-decoration: underline;
}

.inline-lu-pin {
  font-size: 13px;
  color: var(--color-secondary, #d9531e);
}

.inline-lu-note {
  margin: 0;
  font-size: 15px;
  line-height: 1.65;
  color: var(--color-on-surface, #1d1c14);
  background-image: linear-gradient(
    to bottom,
    transparent calc(1.65em - 1px),
    rgba(27, 46, 36, 0.08) 1.65em
  );
  background-size: 100% 1.65em;
}
</style>
