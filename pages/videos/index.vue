<script setup lang="ts">
const { videos, fetchVideos } = useNitfCms()

await useAsyncData('nitf-videos-index', () => fetchVideos())

useHead({
  title: 'Field Films & Video Dossiers — Nerd in the Forest',
  meta: [
    {
      name: 'description',
      content: 'YouTube field films paired with GPX trails, surveyed locations, and tested backcountry gear.'
    }
  ]
})
</script>

<template>
  <main class="videos-page">
    <header class="videos-header">
      <div class="videos-kicker font-mono">FIELD FILMS // VIDEO DOSSIERS</div>
      <h1 class="videos-title font-serif">Expedition Films &amp; Trail Logs</h1>
      <p class="videos-subtitle">
        Every film pairs field footage with its GPS track, surveyed locations, and carried kit.
      </p>
    </header>

    <section v-if="videos.length === 0" class="videos-empty font-mono">
      No published video dossiers yet. Publish a video in Basecamp CMS to display it here.
    </section>

    <section v-else class="videos-grid">
      <NuxtLink
        v-for="video in videos"
        :key="video.id"
        :to="`/videos/${video.slug}`"
        class="video-card"
      >
        <div class="video-thumb-wrap">
          <img
            v-if="video.heroImage || video.youtubeId"
            :src="typeof video.heroImage === 'string' ? video.heroImage : (video.heroImage?.url || `https://i.ytimg.com/vi/${video.youtubeId}/hqdefault.jpg`)"
            :alt="video.title"
            class="video-thumb"
            loading="lazy"
          />
          <span class="video-badge font-mono">VIDEO DOSSIER</span>
        </div>

        <div class="video-card-body">
          <h2 class="video-card-title font-serif">{{ video.title }}</h2>
          <p class="video-card-summary">{{ video.summary }}</p>

          <div class="video-card-meta font-mono">
            <span v-if="video.distanceKm != null">{{ video.distanceKm }} KM</span>
            <span v-if="video.elevationGainM != null">+{{ video.elevationGainM }} M</span>
            <span v-if="video.locations?.length">{{ video.locations.length }} LOCATIONS</span>
          </div>
        </div>
      </NuxtLink>
    </section>
  </main>
</template>

<style scoped>
.videos-page {
  max-width: 1120px;
  margin: 0 auto;
  padding: 4.5rem 1.25rem 5rem;
}

.videos-header {
  margin-bottom: 2rem;
  border-bottom: 1px dashed rgba(27, 46, 36, 0.25);
  padding-bottom: 1.25rem;
}

.videos-kicker {
  font-size: 0.72rem;
  letter-spacing: 0.08em;
  color: var(--color-secondary);
  margin-bottom: 0.35rem;
}

.videos-title {
  font-size: clamp(1.8rem, 3vw, 2.5rem);
  color: var(--color-primary);
  margin: 0 0 0.4rem;
}

.videos-subtitle {
  color: var(--color-outline);
  margin: 0;
}

.videos-empty {
  padding: 2rem;
  border: 1px dashed rgba(27, 46, 36, 0.25);
  border-radius: 4px;
  color: var(--color-outline);
  font-size: 0.85rem;
}

.videos-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 1.25rem;
}

.video-card {
  display: flex;
  flex-direction: column;
  border: 1px solid rgba(27, 46, 36, 0.18);
  border-radius: 4px;
  overflow: hidden;
  background: rgba(254, 249, 237, 0.75);
  text-decoration: none;
  color: inherit;
  transition: transform 0.15s ease, border-color 0.15s ease;
}

.video-card:hover {
  transform: translateY(-2px);
  border-color: var(--color-secondary);
}

.video-thumb-wrap {
  position: relative;
  aspect-ratio: 16 / 9;
  background: #1b2e24;
}

.video-thumb {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.video-badge {
  position: absolute;
  top: 0.6rem;
  left: 0.6rem;
  padding: 0.2rem 0.5rem;
  font-size: 0.65rem;
  font-weight: 700;
  background: rgba(27, 46, 36, 0.9);
  color: #fef9ed;
  border-radius: 2px;
}

.video-card-body {
  padding: 1rem;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.video-card-title {
  margin: 0;
  font-size: 1.2rem;
  color: var(--color-primary);
}

.video-card-summary {
  margin: 0;
  font-size: 0.9rem;
  color: var(--color-outline);
}

.video-card-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 0.65rem;
  font-size: 0.7rem;
  color: var(--color-secondary);
  margin-top: 0.25rem;
}
</style>
