<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, watch, nextTick } from 'vue'
import type { FilterState } from '~/components/organisms/FilterModal.vue'
import { calculateMapFocusPadding, measureDrawerTop } from '~/utils/mapViewport'
import { splitRouteWithRemainder } from '~/utils/geo'
import { buildInspectedRoute, collectInspectedRouteFocusPoints } from '~/utils/dispatchInspection'
import { filterFieldNotes } from '~/utils/fieldNoteFilters'
import { useFieldPass } from '~/composables/useFieldPass'
import { useNitfCms, captureSsrCookieHeader } from '~/composables/useNitfCms'
import LoadingSpinner from '~/components/atoms/LoadingSpinner.vue'

useHead({
  title: 'Nerd in the Forest — Nordic Cartography & Adventure Atlas',
  meta: [
    {
      name: 'description',
      content: 'Interactive cartographic expedition atlas, topographic field notes, and backcountry waypoints from the Nordic wilderness.'
    },
    { property: 'og:title', content: 'Nerd in the Forest — Nordic Adventure Atlas' },
    { property: 'og:description', content: 'Explore surveyed Nordic wilderness waypoints, gapahuk shelters, and hearths.' }
  ]
})

const mapRef = ref<any>(null)
const selectedNoteId = ref('')
const isDossierOpen = ref(false)
const isReaderOpen = ref(false)
const router = useRouter()
const route = useRoute()
const activeDispatchInspection = useState<any>('activeDispatchInspection', () => null)
const selectedLegIndex = ref<number | null>(null)
const hoveredNoteId = ref<string | null>(null)
const hoveredLegIndex = ref<number | null>(null)
const isFilterOpen = ref(false)
const searchQuery = ref('')
const activeCategory = ref('ALL')
const activeLayer = ref<'topo' | 'satellite'>('topo')
const userLocation = ref<[number, number] | null>(null)
const isLocating = ref(false)
const notificationMessage = ref<string | null>(null)

const filters = ref<FilterState>({
  category: 'ALL',
  area: 'ALL',
  visitStatus: 'ALL',
  maxDistanceKm: 0,
  amenities: [],
  tentSpotsOnly: false,
  hammockApprovedOnly: false,
  quietOnly: false
})

// Capture SSR cookie header synchronously before any await (Nuxt 3 loses instance context after await).
// Kept strictly in closure memory — never stored in useState.
const ssrCookieHeader = typeof window === 'undefined' ? (captureSsrCookieHeader() ?? '') : undefined

const { fieldNotes, mapWaypoints, locations, dispatches, lockedLocationTeasers, isLoading: isCmsLoading, error: cmsError, fetchAreas, fetchPosts, fetchWaypoints, fetchLockedLocationTeasers, fetchDispatchBySlug, fetchLocationBySlug } = useNitfCms()
const { hasFieldPass, openAuthModal, mapQuietOnly, setMapQuietOnly } = useFieldPass()

watch(mapQuietOnly, (quietOnly) => {
  const normalized = hasFieldPass.value ? Boolean(quietOnly) : false
  if (Boolean(filters.value.quietOnly) !== normalized) {
    filters.value.quietOnly = normalized
    showNotification(
      normalized
        ? `Showing ${filteredFieldNotes.value.length} quiet ${filteredFieldNotes.value.length === 1 ? 'spot' : 'spots'}`
        : 'Showing all locations'
    )
  }
})

const lockedDeepLink = ref<{ type: 'dispatch' | 'location'; slug: string } | null>(null)
const isDeepLinkLoading = ref(false)

async function checkGateStatus(
  type: 'dispatch' | 'location',
  targetSlug: string,
  cookieHeader: string | undefined = ssrCookieHeader
): Promise<{ exists: boolean; locked: boolean }> {
  if (!targetSlug) return { exists: false, locked: false }
  try {
    const url = `/api/field-pass/gate-status?type=${type}&slug=${encodeURIComponent(targetSlug)}`
    const headers: Record<string, string> = {}
    if (typeof window === 'undefined') {
      const cookie = cookieHeader !== undefined ? cookieHeader : captureSsrCookieHeader()
      if (cookie) headers.cookie = cookie
    }
    if (typeof $fetch !== 'undefined') {
      return await $fetch<{ exists: boolean; locked: boolean }>(url, {
        headers: Object.keys(headers).length > 0 ? headers : undefined
      })
    }
    const res = await fetch(url, { headers })
    if (!res.ok) return { exists: false, locked: false }
    return await res.json()
  } catch {
    return { exists: false, locked: false }
  }
}

const { pending: isAtlasPending } = await useAsyncData('nitf-atlas-cms', async () => {
  await Promise.all([
    fetchAreas(),
    fetchWaypoints(),
    fetchPosts(),
    fetchLockedLocationTeasers()
  ])
  return true
})

const isAtlasLoading = computed(() => Boolean(isAtlasPending?.value || isCmsLoading.value))

const activeDispatchSlug = computed(() => {
  return (route.query.dispatch as string) || (route.query.story as string) || ''
})

const asyncFetchedDispatch = ref<any>(null)
let focusRequestId = 0

watch(activeDispatchSlug, async (slug, oldSlug) => {
  if (slug !== oldSlug) {
    selectedLegIndex.value = null
    selectedNoteId.value = ''
    hoveredNoteId.value = null
    hoveredLegIndex.value = null
  }
  if (!slug) {
    asyncFetchedDispatch.value = null
    if (!route.query.location) {
      lockedDeepLink.value = null
    }
    return
  }

  // 1. Direct match in local dispatches
  const found = dispatches.value.find(d => d.slug === slug || d.id === slug)
  if (found) {
    asyncFetchedDispatch.value = found
    lockedDeepLink.value = null
    return
  }

  // 2. Fetch directly from CMS
  isDeepLinkLoading.value = true
  try {
    const fetched = await fetchDispatchBySlug(slug)
    if (fetched) {
      asyncFetchedDispatch.value = fetched
      lockedDeepLink.value = null
      return
    }
  } catch {
    // Ignore fetch error
  } finally {
    isDeepLinkLoading.value = false
  }

  // 3. Fallback: check if slug matches a field note that has linked dispatches
  const matchingNote = fieldNotes.value.find(n => n.slug === slug || n.id === slug)
  if (matchingNote && matchingNote.dispatches && matchingNote.dispatches.length > 0) {
    const d = matchingNote.dispatches[0]
    const foundInList = dispatches.value.find(item => item.slug === d.slug || item.id === d.id)
    if (foundInList) {
      asyncFetchedDispatch.value = foundInList
      lockedDeepLink.value = null
      return
    }
    asyncFetchedDispatch.value = {
      id: d.id,
      slug: d.slug,
      title: d.title,
      publishedAt: d.date || new Date().toISOString(),
      status: 'published',
      locations: [matchingNote.id],
      excerpt: d.excerpt || '',
      weather: d.weather || '4°C • MIST',
      heroImage: d.heroImage,
      content: d.content || []
    }
    lockedDeepLink.value = null
    return
  }

  // 4. Not accessible -> check whether gated by Field Pass
  const gate = await checkGateStatus('dispatch', slug)
  if (gate.locked) {
    lockedDeepLink.value = { type: 'dispatch', slug }
    showNotification('Field Pass required for this quiet dispatch')
  }
}, { immediate: true })

const activeInspectedDispatch = computed(() => {
  const query = activeDispatchSlug.value
  if (!query) return null
  // Prefer the canonical dispatch from CMS dispatches store when available (includes trailGeometry)
  const fromStore = dispatches.value.find(d => d.slug === query || d.id === query)
  if (fromStore) return fromStore
  if (asyncFetchedDispatch.value) return asyncFetchedDispatch.value
  return null
})

const inspectedWaypoints = computed(() => {
  if (!activeInspectedDispatch.value) return []
  const d = activeInspectedDispatch.value
  if (!d.locations || !Array.isArray(d.locations)) return []

  const list: any[] = []
  d.locations.forEach((locRef: any, idx: number) => {
    const locId = typeof locRef === 'object' && locRef !== null ? String(locRef.id || locRef.slug || '') : String(locRef)
    const locSlug = typeof locRef === 'object' && locRef !== null ? String(locRef.slug || locRef.id || '') : String(locRef)

    // 1. Try matching in fieldNotes
    const matchedNote = fieldNotes.value.find(n =>
      String(n.id) === locId ||
      String(n.slug) === locSlug ||
      String(n.id) === locSlug ||
      String(n.slug) === locId
    )

    // 2. Try matching in locations
    const matchedLoc = locations.value.find(l =>
      String(l.id) === locId ||
      String(l.slug) === locSlug ||
      String(l.id) === locSlug ||
      String(l.slug) === locId
    )

    if (matchedNote) {
      list.push({
        id: matchedNote.id,
        slug: matchedNote.slug || matchedNote.id,
        title: matchedNote.title,
        elevation: matchedNote.elevation,
        elevationGain: matchedNote.elevationGain ?? matchedNote.trailhead?.elevationGain,
        elevationLoss: matchedNote.elevationLoss ?? matchedNote.trailhead?.elevationLoss,
        category: matchedNote.category,
        latitude: matchedNote.latitude,
        longitude: matchedNote.longitude,
        summary: matchedNote.description,
        order: idx + 1
      })
    } else if (matchedLoc) {
      list.push({
        id: matchedLoc.id,
        slug: matchedLoc.slug || matchedLoc.id,
        title: matchedLoc.name,
        elevation: matchedLoc.elevation,
        elevationGain: matchedLoc.elevationGain,
        elevationLoss: matchedLoc.elevationLoss,
        category: matchedLoc.category,
        latitude: matchedLoc.latitude,
        longitude: matchedLoc.longitude,
        summary: matchedLoc.summary,
        order: idx + 1
      })
    } else if (typeof locRef === 'object' && locRef !== null) {
      list.push({
        id: String(locRef.id || `loc-${idx}`),
        slug: String(locRef.slug || locRef.id || `loc-${idx}`),
        title: locRef.name || locRef.title || 'Surveyed Waypoint',
        elevation: locRef.elevation,
        elevationGain: locRef.elevation_gain ?? locRef.elevationGain,
        elevationLoss: locRef.elevation_loss ?? locRef.elevationLoss,
        category: locRef.category,
        latitude: locRef.latitude,
        longitude: locRef.longitude,
        summary: locRef.summary || '',
        order: idx + 1
      })
    }
  })
  return list
})

const inspectedRoute = computed(() => {
  return buildInspectedRoute(activeInspectedDispatch.value, inspectedWaypoints.value)
})

async function focusInspectedRoute() {
  if (!activeInspectedDispatch.value || !inspectedRoute.value) return

  const reqId = ++focusRequestId

  await nextTick()
  if (typeof window !== 'undefined') {
    await new Promise(resolve => requestAnimationFrame(resolve))
  }

  if (reqId !== focusRequestId) return
  if (!activeInspectedDispatch.value || !inspectedRoute.value) return
  if (selectedLegIndex.value !== null || selectedNoteId.value) return

  const points = collectInspectedRouteFocusPoints(inspectedRoute.value)

  if (points.length > 0) {
    if (!mapRef.value) {
      setTimeout(() => {
        if (reqId === focusRequestId && selectedLegIndex.value === null && !selectedNoteId.value) {
          const latestPoints = collectInspectedRouteFocusPoints(inspectedRoute.value)
          if (latestPoints.length > 0) {
            mapRef.value?.focusOn(latestPoints, getMapFocusPadding())
          }
        }
      }, 120)
      return
    }
    mapRef.value?.focusOn(points, getMapFocusPadding())
  }
}

async function focusLeg(index: number) {
  if (!activeInspectedDispatch.value || inspectedWaypoints.value.length < 1) return
  if (index < -1 || index > inspectedWaypoints.value.length - 1) return

  selectedLegIndex.value = index
  selectedNoteId.value = ''
  const reqId = ++focusRequestId

  await nextTick()
  if (typeof window !== 'undefined') {
    await new Promise(resolve => requestAnimationFrame(resolve))
  }

  if (reqId !== focusRequestId || selectedLegIndex.value !== index) return

  const points: Array<[number, number]> = []
  const { legs: legGeoms, prefix, suffix } = splitRouteWithRemainder(
    inspectedRoute.value?.geometry,
    inspectedRoute.value?.waypoints || []
  )

  if (index === -1) {
    if (prefix && prefix.length >= 2) {
      points.push(...prefix)
    }
    const firstWp = inspectedWaypoints.value[0]
    if (firstWp?.longitude != null && firstWp?.latitude != null) {
      points.push([firstWp.longitude, firstWp.latitude])
    }
  } else if (index === inspectedWaypoints.value.length - 1) {
    const lastWp = inspectedWaypoints.value[index]
    if (lastWp?.longitude != null && lastWp?.latitude != null) {
      points.push([lastWp.longitude, lastWp.latitude])
    }
    if (suffix && suffix.length >= 2) {
      points.push(...suffix)
    }
  } else {
    const from = inspectedWaypoints.value[index]
    const to = inspectedWaypoints.value[index + 1]
    if (from?.longitude != null && from?.latitude != null) {
      points.push([from.longitude, from.latitude])
    }
    if (to?.longitude != null && to?.latitude != null) {
      points.push([to.longitude, to.latitude])
    }
    if (legGeoms[index]?.length) {
      points.push(...legGeoms[index])
    }
  }

  if (points.length >= 2) {
    if (!mapRef.value) {
      setTimeout(() => {
        if (reqId === focusRequestId && selectedLegIndex.value === index) {
          mapRef.value?.focusOn(points, getMapFocusPadding())
        }
      }, 120)
      return
    }
    mapRef.value?.focusOn(points, getMapFocusPadding())
  }
}

function handleClearLeg() {
  selectedLegIndex.value = null
  focusInspectedRoute()
}

function handleSelectLeg(index: number) {
  if (selectedLegIndex.value === index) {
    handleClearLeg()
  } else {
    focusLeg(index)
  }
}

function handleMapClick() {
  if (selectedLegIndex.value !== null) {
    handleClearLeg()
  } else if (activeInspectedDispatch.value && selectedNoteId.value) {
    selectedNoteId.value = ''
  }
}

function handleMapReady() {
  if (activeInspectedDispatch.value && inspectedRoute.value) {
    if (selectedLegIndex.value !== null) {
      focusLeg(selectedLegIndex.value)
    } else if (selectedNoteId.value) {
      focusSelection()
    } else {
      focusInspectedRoute()
    }
  }
}

watch([activeInspectedDispatch, inspectedWaypoints], ([d]) => {
  if (d) {
    activeDispatchInspection.value = {
      dispatchId: d.id,
      slug: d.slug,
      title: d.title,
      locationsCount: d.locations?.length || 0
    }
    if (inspectedRoute.value && !selectedNoteId.value && selectedLegIndex.value === null) {
      focusInspectedRoute()
    }
  } else if (!route.query.dispatch && !route.query.story) {
    activeDispatchInspection.value = null
    selectedLegIndex.value = null
  }
}, { immediate: true, flush: 'post' })

function handleExitInspection() {
  activeDispatchInspection.value = null
  selectedNoteId.value = ''
  selectedLegIndex.value = null
  hoveredNoteId.value = null
  hoveredLegIndex.value = null
  const query = { ...route.query }
  delete query.dispatch
  delete query.story
  router.push({ path: route.path, query })
  nextTick(() => {
    fitAllWaypoints()
  })
}

function handleWindowResize() {
  if (activeInspectedDispatch.value) {
    if (selectedLegIndex.value !== null) {
      focusLeg(selectedLegIndex.value)
    } else if (selectedNoteId.value) {
      focusSelection()
    } else {
      focusInspectedRoute()
    }
  } else if (selectedNoteId.value) {
    focusSelection()
  }
}

function focusStoryLocations(storySlugOrId: string): boolean {
  if (!storySlugOrId) return false

  // 1. Find matching dispatch
  const dispatch = dispatches.value.find(d => d.slug === storySlugOrId || d.id === storySlugOrId)

  let targetNotes: any[] = []
  if (dispatch && Array.isArray(dispatch.locations) && dispatch.locations.length > 0) {
    targetNotes = fieldNotes.value.filter(n => {
      return dispatch.locations.some(l => {
        const id = typeof l === 'object' && l !== null ? (l.id || l.slug) : String(l)
        return id === n.id || id === n.slug
      })
    })
  }

  // Fallback: look for matching field note directly
  if (targetNotes.length === 0) {
    const single = fieldNotes.value.find(n => n.slug === storySlugOrId || n.id === storySlugOrId)
    if (single) targetNotes.push(single)
  }

  // Also check if any field note has a dispatch with this slug
  if (targetNotes.length === 0) {
    const matchingNote = fieldNotes.value.find(n => n.dispatches?.some(d => d.slug === storySlugOrId || d.id === storySlugOrId))
    if (matchingNote) targetNotes.push(matchingNote)
  }

  if (targetNotes.length === 0) return false

  // Set selected note to the first location in the route
  selectedNoteId.value = targetNotes[0].id

  // Collect coordinates of all locations in the story (plus trailheads)
  const points: Array<[number, number]> = []
  for (const note of targetNotes) {
    if (note.longitude != null && note.latitude != null) {
      points.push([note.longitude, note.latitude])
    }
    if (note.trailhead?.longitude != null && note.trailhead?.latitude != null) {
      points.push([note.trailhead.longitude, note.trailhead.latitude])
    }
  }

  if (points.length > 0) {
    nextTick(() => {
      mapRef.value?.focusOn(points, getMapFocusPadding())
    })
  }

  return true
}

function fitAllWaypoints() {
  nextTick(() => {
    const list = filteredWaypoints.value.length > 0 ? filteredWaypoints.value : mapWaypoints.value
    if (list.length > 0) {
      const points: Array<[number, number]> = list.map(wp => [wp.lng, wp.lat])
      mapRef.value?.focusOn(points, getMapFocusPadding())
    }
  })
}

async function initDefaultPosition() {
  // Check URL query param or active dispatch inspection state for direct story or location link sharing
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search)
    const storyParam = params.get('story') || params.get('dispatch') || activeDispatchSlug.value
    if (storyParam) {
      isReaderOpen.value = false
      if (activeInspectedDispatch.value) {
        showNotification('Dispatch route inspection active')
        if (selectedLegIndex.value !== null) {
          focusLeg(selectedLegIndex.value)
        } else {
          focusInspectedRoute()
        }
      } else if (!lockedDeepLink.value) {
        const gate = await checkGateStatus('dispatch', storyParam)
        if (gate.locked) {
          lockedDeepLink.value = { type: 'dispatch', slug: storyParam }
          showNotification('Field Pass required for this quiet dispatch')
        }
      }
      return
    }

    const locationParam = params.get('location')
    if (locationParam) {
      const match = fieldNotes.value.find(n => n.slug === locationParam || n.id === locationParam)
      if (match) {
        selectedNoteId.value = match.id
        nextTick(() => focusSelection())
        return
      }
      const gate = await checkGateStatus('location', locationParam)
      if (gate.locked) {
        lockedDeepLink.value = { type: 'location', slug: locationParam }
        showNotification('Field Pass required for this quiet location')
        fitAllWaypoints()
        return
      }
    }
  }

  // 1. Check if camera was remembered from previous session / refresh
  const hasSavedCamera = mapRef.value?.hasSavedCamera?.()
  if (hasSavedCamera) {
    // Camera is already positioned at saved coordinates by MapCanvas.
    // Silently obtain user coordinates in background to display the blue marker if available
    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          userLocation.value = [pos.coords.longitude, pos.coords.latitude]
        },
        () => {},
        { enableHighAccuracy: true, timeout: 8000 }
      )
    }
    return
  }

  // 2. No saved camera -> App default location:
  // "The apps default location should be the users location. If that isn't available then show all the points currently on the map."
  if (typeof navigator !== 'undefined' && navigator.geolocation) {
    // Show all waypoints immediately while waiting for GPS / permission prompt
    fitAllWaypoints()

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lng = position.coords.longitude
        const lat = position.coords.latitude
        userLocation.value = [lng, lat]
        mapRef.value?.flyToCoordinates(lng, lat, 13)
        showNotification(`Position acquired [${lat.toFixed(3)}°N • ${lng.toFixed(3)}°E]`)
      },
      (_err) => {
        // Geolocation denied, unavailable, or timed out -> frame all points currently on the map
        fitAllWaypoints()
      },
      { enableHighAccuracy: true, timeout: 6000 }
    )
  } else {
    // Geolocation not supported by device
    fitAllWaypoints()
  }
}

onMounted(async () => {
  try {
    await fetchPosts()
    await fetchWaypoints()
    await fetchLockedLocationTeasers()
  } catch (e) {
    // Graceful fallback to default fieldNotes/mapWaypoints
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('resize', handleWindowResize)
  }

  initDefaultPosition()
})

watch(hasFieldPass, async (unlocked, prev) => {
  if (unlocked === prev) return
  if (unlocked) {
    lockedDeepLink.value = null
    await Promise.all([fetchAreas(), fetchWaypoints(), fetchPosts(), fetchLockedLocationTeasers()])
    if (activeDispatchSlug.value) {
      const fetched = await fetchDispatchBySlug(activeDispatchSlug.value)
      if (fetched) {
        asyncFetchedDispatch.value = fetched
        nextTick(() => focusInspectedRoute())
      }
    } else if (route.query.location) {
      const locParam = String(route.query.location)
      const match = fieldNotes.value.find(n => n.slug === locParam || n.id === locParam)
      if (match) {
        selectedNoteId.value = match.id
        nextTick(() => focusSelection())
      }
    }
  } else {
    // Immediately purge any private state from memory & UI on logout
    asyncFetchedDispatch.value = null
    selectedNoteId.value = ''
    activeDispatchInspection.value = null
    selectedLegIndex.value = null
    isDossierOpen.value = false
    isReaderOpen.value = false
    filters.value.quietOnly = false
    setMapQuietOnly(false)
    await Promise.all([fetchAreas(), fetchWaypoints(), fetchPosts(), fetchLockedLocationTeasers()])
    if (activeDispatchSlug.value) {
      const stillFound = dispatches.value.find(
        d => d.slug === activeDispatchSlug.value || d.id === activeDispatchSlug.value
      )
      if (!stillFound) {
        const gate = await checkGateStatus('dispatch', activeDispatchSlug.value)
        if (gate.locked) {
          lockedDeepLink.value = { type: 'dispatch', slug: activeDispatchSlug.value }
        }
      }
    } else if (route.query.location) {
      const locParam = String(route.query.location)
      const stillFound = fieldNotes.value.find(n => n.slug === locParam || n.id === locParam)
      if (!stillFound) {
        const gate = await checkGateStatus('location', locParam)
        if (gate.locked) {
          lockedDeepLink.value = { type: 'location', slug: locParam }
        }
      }
    }
  }
})

function dismissLockedDeepLink() {
  lockedDeepLink.value = null
  const query = { ...route.query }
  delete query.dispatch
  delete query.story
  delete query.location
  router.replace({ path: route.path, query })
}

onUnmounted(() => {
  activeDispatchInspection.value = null
  if (typeof window !== 'undefined') {
    window.removeEventListener('resize', handleWindowResize)
  }
})

// Active Filter Count Badge
const activeFilterCount = computed(() => {
  let count = 0
  if (filters.value.category !== 'ALL' || activeCategory.value !== 'ALL') count++
  if (filters.value.area !== 'ALL') count++
  if (filters.value.visitStatus !== 'ALL') count++
  if (filters.value.maxDistanceKm > 0) count++
  if (filters.value.amenities.length > 0) count += filters.value.amenities.length
  if (filters.value.tentSpotsOnly) count++
  if (filters.value.hammockApprovedOnly) count++
  if (filters.value.quietOnly) count++
  return count
})

// Filtered Field Notes
const filteredFieldNotes = computed(() => {
  const effectiveCategory = filters.value.category !== 'ALL' ? filters.value.category : activeCategory.value
  return filterFieldNotes(fieldNotes.value, {
    searchQuery: searchQuery.value,
    area: filters.value.area,
    category: effectiveCategory,
    visitStatus: filters.value.visitStatus,
    maxDistanceKm: filters.value.maxDistanceKm,
    amenities: filters.value.amenities,
    tentSpotsOnly: filters.value.tentSpotsOnly,
    hammockApprovedOnly: filters.value.hammockApprovedOnly,
    quietOnly: filters.value.quietOnly,
    hasFieldPass: hasFieldPass.value
  })
})

// Filtered Waypoints matching filtered notes (never render standalone trailheads as map waypoints)
const filteredWaypoints = computed(() => {
  const matchingIds = new Set(filteredFieldNotes.value.map(n => n.id))
  return mapWaypoints.value.filter(
    wp => matchingIds.has(wp.id) && (wp.type || '').toLowerCase() !== 'trailhead'
  )
})

const quietWaypointsCount = computed(() => {
  if (!hasFieldPass.value) return 0
  return filteredWaypoints.value.filter(wp => wp.isFieldPass).length
})

const visibleLockedLocationTeasers = computed(() => {
  if (hasFieldPass.value) return []
  if (searchQuery.value.trim()) return []
  if (filters.value.category !== 'ALL') return []
  if (filters.value.visitStatus !== 'ALL') return []
  if (filters.value.maxDistanceKm > 0) return []
  if (filters.value.amenities.length > 0) return []
  if (filters.value.tentSpotsOnly || filters.value.hammockApprovedOnly) return []
  if (filters.value.area !== 'ALL') {
    const target = filters.value.area.toLowerCase()
    return lockedLocationTeasers.value.filter(
      t => (t.areaSlug || '').toLowerCase() === target || (t.areaName || '').toLowerCase() === target
    )
  }
  return lockedLocationTeasers.value
})

const mapQuietPinsCount = useState<number>('nitf-map-quiet-pins-count', () => 0)
watch(
  [hasFieldPass, quietWaypointsCount, inspectedRoute],
  ([active, count, route]) => {
    mapQuietPinsCount.value = active && !route ? count : 0
  },
  { immediate: true }
)

onUnmounted(() => {
  mapQuietPinsCount.value = 0
  setMapQuietOnly(false)
})

// Selected Note Details
const selectedNote = computed(() => {
  return fieldNotes.value.find(n => n.id === selectedNoteId.value || n.slug === selectedNoteId.value) || fieldNotes.value[0] || null
})

// Trailhead (parking) for the explicitly selected location — only when it is a separate point from the location
const selectedTrailhead = computed(() => {
  const note = fieldNotes.value.find(n => n.id === selectedNoteId.value || n.slug === selectedNoteId.value)
  if (!note?.trailhead) return null
  if (
    note.latitude != null &&
    note.longitude != null &&
    Math.abs(note.trailhead.latitude - note.latitude) < 1e-5 &&
    Math.abs(note.trailhead.longitude - note.longitude) < 1e-5
  ) {
    return null
  }
  return {
    name: note.trailhead.name,
    lat: note.trailhead.latitude,
    lng: note.trailhead.longitude,
    trailGeometry: (note.trailhead as any).trailGeometry || null
  }
})

const viewportRef = ref<HTMLElement | null>(null)
const drawerRef = ref<any>(null)

/**
 * Space (px) the camera keeps clear: top overlays (brand notch, toast, map controls)
 * and whatever part of the map the mobileDrawer currently covers at the bottom.
 * By setting pad.bottom = drawerCoveredHeight + topClearance, the target elements
 * (whether a single location point or location + trailhead bounds) are centered
 * in the visible viewport above the mobile drawer.
 */
function getMapFocusPadding() {
  const isInspecting = !!activeInspectedDispatch.value
  const leftPadding = isInspecting ? 56 : 48
  const rightPadding = isInspecting ? 56 : 72
  const defaultPadding = { top: 76, bottom: 48, left: leftPadding, right: rightPadding }
  const viewport = viewportRef.value
  if (!viewport || typeof window === 'undefined') return defaultPadding

  const viewportBottom = viewport.getBoundingClientRect().bottom
  const drawerTop = measureDrawerTop(drawerRef.value?.$el)

  return calculateMapFocusPadding({
    windowHeight: window.innerHeight,
    viewportBottom,
    drawerTop,
    topClearance: 76,
    leftPadding,
    rightPadding
  })
}

async function focusSelection() {
  let note: any = fieldNotes.value.find(n => n.id === selectedNoteId.value || n.slug === selectedNoteId.value)
  if (!note && activeInspectedDispatch.value) {
    const wp = inspectedWaypoints.value.find(w => w.id === selectedNoteId.value || w.slug === selectedNoteId.value)
    if (wp) {
      note = {
        id: wp.id,
        latitude: wp.latitude,
        longitude: wp.longitude,
        trailhead: (wp as any).trailhead
      }
    }
  }
  if (!note || note.longitude == null || note.latitude == null) return

  const reqId = ++focusRequestId

  // Await Vue DOM patch and requestAnimationFrame layout resolution
  // so the newly rendered peek card and drawer height are accurately measured
  await nextTick()
  if (typeof window !== 'undefined') {
    await new Promise(resolve => requestAnimationFrame(resolve))
  }

  if (reqId !== focusRequestId) return

  const points: Array<[number, number]> = [[note.longitude, note.latitude]]
  const th = note.trailhead
  if (th && th.latitude != null && th.longitude != null) {
    points.push([th.longitude, th.latitude])
    const geom = (th as any).trailGeometry
    if (Array.isArray(geom) && geom.length > 0) {
      points.push(...geom)
    }
  }
  mapRef.value?.focusOn(points, getMapFocusPadding())
}

// Frame the selection after the DOM updates so the peek card is rendered and measurable
watch(selectedNoteId, (id) => {
  if (id) {
    focusSelection()
  } else if (activeInspectedDispatch.value && selectedLegIndex.value === null) {
    focusInspectedRoute()
  }
}, { flush: 'post' })

function handleSelectNote(id: string) {
  selectedLegIndex.value = null
  if (selectedNoteId.value === id) {
    if (activeInspectedDispatch.value) {
      selectedNoteId.value = ''
      return
    }
    // Same location re-tapped: the watcher won't fire, so re-frame explicitly
    focusSelection()
    return
  }
  selectedNoteId.value = id
}

function handleSelectCluster(points: Array<[number, number]>) {
  if (!points || points.length === 0) return
  mapRef.value?.focusOn(points, getMapFocusPadding())
}

function handleSelectCategory(cat: string) {
  activeCategory.value = cat
  filters.value.category = cat
}

function handleOpenFilters() {
  isFilterOpen.value = true
}

function handleApplyFilters(newFilters: FilterState) {
  const previousArea = filters.value.area
  filters.value = { ...newFilters }
  setMapQuietOnly(Boolean(newFilters.quietOnly))
  activeCategory.value = newFilters.category
  showNotification(`Filters applied: ${filteredFieldNotes.value.length} discoveries found`)

  if (newFilters.area !== previousArea) {
    nextTick(() => {
      const targetNotes = filteredFieldNotes.value
      if (targetNotes.length > 0) {
        const points = targetNotes
          .filter(n => n.longitude != null && n.latitude != null)
          .map(n => [n.longitude!, n.latitude!] as [number, number])
        if (points.length > 0) {
          mapRef.value?.focusOn(points, getMapFocusPadding())
        }
      }
    })
  }
}

function handleResetFilters() {
  const previousArea = filters.value.area
  filters.value = {
    category: 'ALL',
    area: 'ALL',
    visitStatus: 'ALL',
    maxDistanceKm: 0,
    amenities: [],
    tentSpotsOnly: false,
    hammockApprovedOnly: false,
    quietOnly: false
  }
  activeCategory.value = 'ALL'
  searchQuery.value = ''
  setMapQuietOnly(false)
  showNotification('Filters reset to default')

  if (previousArea !== 'ALL') {
    nextTick(() => {
      const allPoints = fieldNotes.value
        .filter(n => n.longitude != null && n.latitude != null)
        .map(n => [n.longitude!, n.latitude!] as [number, number])
      if (allPoints.length > 0) {
        mapRef.value?.focusOn(allPoints, getMapFocusPadding())
      }
    })
  }
}

function handleToggleLayer() {
  activeLayer.value = activeLayer.value === 'topo' ? 'satellite' : 'topo'
}

function handleZoomIn() {
  mapRef.value?.zoomIn()
}

function handleZoomOut() {
  mapRef.value?.zoomOut()
}

function handleLocate() {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    showNotification('Geolocation not supported by device')
    return
  }
  isLocating.value = true
  navigator.geolocation.getCurrentPosition(
    (position) => {
      isLocating.value = false
      const lng = position.coords.longitude
      const lat = position.coords.latitude
      userLocation.value = [lng, lat]
      mapRef.value?.flyToCoordinates(lng, lat, 14)
      showNotification(`Location acquired [${lat.toFixed(3)}°N • ${lng.toFixed(3)}°E]`)
    },
    (err) => {
      isLocating.value = false
      showNotification('Location access unavailable — showing all waypoints')
      fitAllWaypoints()
    },
    { enableHighAccuracy: true, timeout: 8000 }
  )
}

function handleClearSelected() {
  selectedNoteId.value = ''
}

function handleReadStory(target: any) {
  let storyIdentifier = ''

  if (typeof target === 'string') {
    storyIdentifier = target
  } else if (target && typeof target === 'object') {
    storyIdentifier = target.slug || target.id || ''
  }

  if (storyIdentifier) {
    router.push(`/dispatches/${storyIdentifier}`)
    return
  }

  if (target && typeof target === 'object' && target.id) {
    router.push(`/locations/${target.slug || target.id}`)
  }
}

function handleCloseReader() {
  isReaderOpen.value = false
  selectedNoteId.value = ''
  if (typeof window !== 'undefined') {
    const url = new URL(window.location.href)
    url.searchParams.delete('story')
    window.history.pushState({}, '', url.toString())
  }
}

function showNotification(msg: string) {
  notificationMessage.value = msg
  setTimeout(() => {
    if (notificationMessage.value === msg) {
      notificationMessage.value = null
    }
  }, 2800)
}
</script>

<template>
  <div class="atlas-page">
    <!-- Main Map View Area -->
    <main ref="viewportRef" class="main-viewport">
      <!-- Topographic Map Canvas -->
      <ClientOnly>
        <MapCanvas ref="mapRef" :waypoints="filteredWaypoints" :selected-id="selectedNoteId"
          :trailhead="selectedTrailhead" :active-layer="activeLayer" :user-location="userLocation"
          :inspected-route="inspectedRoute" :selected-leg-index="selectedLegIndex"
          :hovered-waypoint-id="hoveredNoteId" :hovered-leg-index="hoveredLegIndex"
          @select-waypoint="handleSelectNote" @select-cluster="handleSelectCluster"
          @select-leg="handleSelectLeg" @map-click="handleMapClick"
          @ready="handleMapReady" />
        <template #fallback>
          <div class="map-loading-fallback">
            <LoadingSpinner size="lg" tone="pine" label="LOADING TOPOGRAPHIC MAP..." />
          </div>
        </template>
      </ClientOnly>

      <!-- Map Controls (Zoom, Current Location, Layer Toggle) -->
      <MapControls :active-layer="activeLayer" :is-locating="isLocating" @zoom-in="handleZoomIn"
        @zoom-out="handleZoomOut" @locate="handleLocate" @toggle-layer="handleToggleLayer" />

      <!-- Deep-link Dispatch Loading Pill -->
      <Transition name="fade">
        <div v-if="isDeepLinkLoading" class="toast-notification font-mono">
          <LoadingSpinner size="xs" tone="inverse" inline label="LOADING DISPATCH..." />
        </div>
      </Transition>

      <!-- Live Toast Notification Banner -->
      <Transition name="fade">
        <div v-if="notificationMessage && !isDeepLinkLoading" class="toast-notification font-mono">
          {{ notificationMessage }}
        </div>
      </Transition>

      <!-- Locked Deep-Link Gate Prompt -->
      <Transition name="fade">
        <div v-if="lockedDeepLink" class="deep-link-gate-prompt" role="region" aria-label="Field Pass Required">
          <div class="gate-prompt-head font-mono">
            <span class="material-symbols-outlined gate-prompt-icon" aria-hidden="true">lock</span>
            <span>
              {{ lockedDeepLink.type === 'dispatch' ? 'Field Pass required for this quiet dispatch' : 'Field Pass required for this quiet location' }}
            </span>
          </div>
          <div class="gate-prompt-actions font-mono">
            <button
              type="button"
              class="gate-prompt-unlock"
              @click="openAuthModal({ reason: lockedDeepLink.type === 'dispatch' ? 'quiet_dispatch' : 'quiet_location', returnTo: route.fullPath })"
            >
              UNLOCK WITH FIELD PASS
            </button>
            <button type="button" class="gate-prompt-dismiss" @click="dismissLockedDeepLink">
              DISMISS
            </button>
          </div>
        </div>
      </Transition>
    </main>

    <!-- TWO-ZONE BOTTOM DRAWER (docked fixed at bottom: 64px) -->
    <MobileDrawer ref="drawerRef" :field-notes="filteredFieldNotes" :locked-teasers="visibleLockedLocationTeasers" :has-any-locations="fieldNotes.length > 0 || lockedLocationTeasers.length > 0" :cms-error="cmsError" :is-loading="isAtlasLoading" :selected-id="selectedNoteId"
      :search-query="searchQuery" :active-category="activeCategory" :selected-area="filters.area" :active-filter-count="activeFilterCount"
      :active-dispatch="activeInspectedDispatch" :inspected-waypoints="inspectedWaypoints"
      :selected-leg-index="selectedLegIndex"
      @select-note="handleSelectNote" @select-leg="handleSelectLeg" @clear-leg="handleClearLeg"
      @hover-note="(id) => hoveredNoteId = id" @hover-leg="(idx) => hoveredLegIndex = idx"
      @clear-selected="handleClearSelected" @read-story="handleReadStory" @navigate="(p) => {
        selectedNoteId = p.id
        focusSelection()
      }" @open-filters="handleOpenFilters" @update:search-query="(q) => searchQuery = q"
      @select-category="handleSelectCategory" @exit-inspection="handleExitInspection" />

    <!-- STANDARDIZED DOSSIER SHEET MODAL -->
    <DossierSheet :note="selectedNote" :is-open="isDossierOpen" @close="isDossierOpen = false"
      @read-story="handleReadStory" />

    <!-- DEDICATED EDITORIAL DISPATCH READER VIEW -->
    <DispatchReader :note="selectedNote" :is-open="isReaderOpen" @close="handleCloseReader"
      @back-to-map="handleCloseReader" />

    <!-- ACTIVE FILTER SHEET MODAL -->
    <FilterModal :is-open="isFilterOpen" :active-filters="filters" :matching-count="filteredFieldNotes.length"
      :search-query="searchQuery"
      @close="isFilterOpen = false" @apply="handleApplyFilters" @reset="handleResetFilters" />
  </div>
</template>

<style scoped>
.atlas-page {
  position: fixed;
  inset: 0;
  overflow: hidden;
  user-select: none;
}

.main-viewport {
  position: fixed;
  top: 0;
  bottom: 0;
  left: 0;
  right: 0;
  overflow: hidden;
  background-color: #e8e2d4;
}

.map-loading-fallback {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: var(--color-surface, #f4ecda);
  padding-bottom: 180px;
}

/* TOAST NOTIFICATION */
.toast-notification {
  position: absolute;
  top: 76px;
  left: 16px;
  right: 16px;
  margin: 0 auto;
  max-width: 360px;
  z-index: 40;
  background-color: rgba(27, 46, 36, 0.95);
  color: var(--color-surface);
  text-align: center;
  padding: 6px 12px;
  border-radius: 4px;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.2);
  border: 1px solid rgba(217, 83, 30, 0.4);
  font-size: 11px;
  font-weight: 500;
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.25s ease, transform 0.25s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
  transform: translateY(-8px);
}

.deep-link-gate-prompt {
  position: absolute;
  top: 118px;
  left: 16px;
  right: 16px;
  margin: 0 auto;
  max-width: 390px;
  z-index: 42;
  background-color: var(--color-floating-bg, #faf4e8);
  border: 1.5px solid rgba(217, 83, 30, 0.55);
  border-radius: 10px;
  padding: 12px 14px;
  box-shadow: 0 10px 28px rgba(27, 46, 36, 0.22);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.gate-prompt-head {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 11px;
  font-weight: 700;
  color: var(--color-primary, #1b2e24);
}

.gate-prompt-icon {
  font-size: 16px;
  color: var(--color-secondary, #d9531e);
  flex-shrink: 0;
}

.gate-prompt-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.gate-prompt-unlock {
  flex: 1;
  padding: 7px 10px;
  border-radius: 6px;
  border: 1px solid var(--color-primary, #1b2e24);
  background-color: var(--color-primary, #1b2e24);
  color: #faf4e8;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.05em;
  cursor: pointer;
}

.gate-prompt-unlock:hover {
  background-color: var(--color-secondary, #d9531e);
  border-color: var(--color-secondary, #d9531e);
}

.gate-prompt-dismiss {
  padding: 7px 10px;
  border-radius: 6px;
  border: 1px solid rgba(115, 120, 116, 0.35);
  background-color: transparent;
  color: var(--color-lichen-slate, #526056);
  font-size: 10px;
  font-weight: 600;
  cursor: pointer;
}
</style>
