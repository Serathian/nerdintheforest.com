<script setup lang="ts">
import { ref, computed } from 'vue'

interface Props {
  youtubeId?: string
  youtubeUrl?: string
  title: string
  posterImage?: string
  eager?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  eager: false
})
const isPlaying = ref(false)

const resolvedId = computed(() => {
  if (props.youtubeId) return props.youtubeId
  if (!props.youtubeUrl) return ''
  const match = props.youtubeUrl.match(/(?:v=|youtu\.be\/|embed\/|shorts\/)([a-zA-Z0-9_-]{11})/)
  return match?.[1] || ''
})

const thumbnailUrl = computed(() => {
  if (props.posterImage) return props.posterImage
  return resolvedId.value ? `https://i.ytimg.com/vi/${resolvedId.value}/hqdefault.jpg` : ''
})

const embedUrl = computed(() => {
  return resolvedId.value
    ? `https://www.youtube-nocookie.com/embed/${resolvedId.value}?autoplay=1&rel=0`
    : ''
})
</script>

<template>
  <div class="yt-frame-wrapper">
    <iframe
      v-if="isPlaying && embedUrl"
      :src="embedUrl"
      :title="title"
      class="yt-iframe"
      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
      allowfullscreen
    />
    <button
      v-else
      type="button"
      class="yt-facade"
      :aria-label="`Play video: ${title}`"
      @click="isPlaying = true"
    >
      <img
        v-if="thumbnailUrl"
        :src="thumbnailUrl"
        :alt="title"
        class="yt-poster"
        :loading="eager ? undefined : 'lazy'"
        :fetchpriority="eager ? 'high' : undefined"
      />
      <span class="yt-scrim" aria-hidden="true" />
      <span class="yt-play-badge font-mono">
        <span class="material-symbols-outlined yt-play-icon" aria-hidden="true">play_arrow</span>
        <span>PLAY FIELD FILM</span>
      </span>
    </button>
  </div>
</template>

<style scoped>
.yt-frame-wrapper {
  position: relative;
  width: 100%;
  aspect-ratio: 16 / 9;
  border-radius: 4px;
  overflow: hidden;
  background: #1b2e24;
  border: 1px solid rgba(27, 46, 36, 0.25);
}

.yt-iframe,
.yt-facade {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  border: 0;
  padding: 0;
  cursor: pointer;
}

.yt-poster {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.yt-scrim {
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, rgba(27, 46, 36, 0.15) 0%, rgba(27, 46, 36, 0.55) 100%);
}

.yt-play-badge {
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  padding: 0.6rem 1.1rem;
  border-radius: 3px;
  background: rgba(254, 249, 237, 0.95);
  color: #1b2e24;
  font-size: 0.78rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.28);
  transition: transform 0.15s ease, background 0.15s ease, color 0.15s ease;
}

.yt-facade:hover .yt-play-badge {
  transform: translate(-50%, -50%) scale(1.04);
  background: #d9531e;
  color: #fef9ed;
}

.yt-play-icon {
  font-size: 20px;
}
</style>
