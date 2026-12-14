<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'
import type { LoadoutKit, GearInsight } from '~/data/mockGearData'
import CategorySortDropdown from '~/components/gear/CategorySortDropdown.vue'
import {
  getCategoryUnderlyingItemCount,
  formatCategoryHeaderTitle,
  sortCategoryItems,
  type CategorySortOption,
  getGearItemSubtitle,
  getCompactSetSubtitle,
  getGearItemProductPath,
  getSetSectionLabel,
  formatMemberSeasonLabel,
  formatLoadoutManifestMarkdown
} from '~/utils/gearLedger'

const props = withDefaults(defineProps<{
  loadout: LoadoutKit
  gearInsights?: GearInsight[]
}>(), {
  gearInsights: () => []
})

const emit = defineEmits<{
  (e: 'open-insight', insight: GearInsight): void
}>()

const expandedItemLoadouts = ref<Record<string, boolean>>({})
const categorySortOrders = ref<Record<string, CategorySortOption>>({})
const openSortMenuKey = ref<string | null>(null)
const copyNotification = ref(false)

function toggleItemLoadouts(itemId: string | number) {
  const key = String(itemId)
  expandedItemLoadouts.value[key] = !expandedItemLoadouts.value[key]
}

function isItemLoadoutsExpanded(itemId: string | number): boolean {
  return Boolean(expandedItemLoadouts.value[String(itemId)])
}

function getCategorySort(categoryKey: string): CategorySortOption {
  return categorySortOrders.value[categoryKey] || 'weight-asc'
}

function toggleSortMenu(categoryKey: string) {
  openSortMenuKey.value = openSortMenuKey.value === categoryKey ? null : categoryKey
}

function selectCategorySort(categoryKey: string, value: CategorySortOption) {
  categorySortOrders.value[categoryKey] = value
  openSortMenuKey.value = null
}

function closeSortMenus(event: MouseEvent) {
  const target = event.target as HTMLElement | null
  if (!target?.closest('.category-sort-dropdown')) {
    openSortMenuKey.value = null
  }
}

function handleSortMenuKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    openSortMenuKey.value = null
  }
}

onMounted(() => {
  if (typeof document !== 'undefined') {
    document.addEventListener('click', closeSortMenus)
    document.addEventListener('keydown', handleSortMenuKeydown)
  }
})

onUnmounted(() => {
  if (typeof document !== 'undefined') {
    document.removeEventListener('click', closeSortMenus)
    document.removeEventListener('keydown', handleSortMenuKeydown)
  }
})

function getCategoryWeightFormatted(items: { weightGrams: number }[]): string {
  const totalGrams = items.reduce((sum, item) => sum + item.weightGrams, 0)
  return totalGrams >= 1000 ? `${(totalGrams / 1000).toFixed(2)} KG` : `${totalGrams} G`
}

function getKitItemsCount(kit: LoadoutKit): number {
  if (kit.totalItemsCount != null) return kit.totalItemsCount
  let count = 0
  kit.categories.forEach(c => {
    count += c.items.length
  })
  return count
}

const totalPackedItems = computed(() => getKitItemsCount(props.loadout))

function getInsightsForItem(item: any): GearInsight[] {
  if (!item || item.isSet) return []
  const itemIdStr = String(item.id)
  const byId = props.gearInsights.filter(i => {
    if (i.gearItemId && String(i.gearItemId) === itemIdStr) return true
    if (Array.isArray(item.insightIds) && item.insightIds.includes(i.id)) return true
    if (item.insightId && i.id === item.insightId) return true
    return false
  })
  if (byId.length > 0) return byId

  const lowerName = (item.name || '').toLowerCase()
  return props.gearInsights.filter(i => {
    const equip = (i.equipmentTested || '').toLowerCase()
    return (
      (lowerName.includes('akto') && equip.includes('akto')) ||
      (lowerName.includes('trangia') && equip.includes('trangia')) ||
      (lowerName.includes('xtherm') && equip.includes('xtherm')) ||
      (lowerName.includes('garberg') && equip.includes('garberg')) ||
      (lowerName.includes('vandra') && equip.includes('vandra')) ||
      (lowerName.includes('repair') && equip.includes('repair'))
    )
  })
}

async function copyLoadoutManifest() {
  if (typeof window === 'undefined') return
  const markdown = formatLoadoutManifestMarkdown(props.loadout)

  try {
    if (navigator && navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(markdown)
    }
  } catch (_) {
    // Graceful fallback for environments without clipboard permissions
  }

  copyNotification.value = true
  setTimeout(() => {
    copyNotification.value = false
  }, 2400)
}
</script>

<template>
  <div class="loadout-detail-view">
    <nav class="loadout-detail-nav font-mono" aria-label="Loadout navigation">
      <NuxtLink to="/gear?tab=gear&submode=loadouts" class="back-to-loadouts-btn">
        <span class="material-symbols-outlined text-[15px]" aria-hidden="true">arrow_back</span>
        <span>ALL FIELD LOADOUTS</span>
      </NuxtLink>
    </nav>

    <!-- High-Contrast Dark Pine Active Loadout Hero Banner -->
    <div class="manifest-hero-card">
      <div class="manifest-top-meta">
        <div class="manifest-title-block">
          <div class="manifest-kicker font-mono">
            <span class="kicker-season-badge">{{ loadout.season }}</span>
            <span v-if="loadout.tempRange" class="kicker-temp">{{ loadout.tempRange }}</span>
          </div>
          <h1 class="manifest-title font-serif">{{ loadout.title }}</h1>
          <p v-if="loadout.subtitle" class="manifest-subtitle font-serif">{{ loadout.subtitle }}</p>
        </div>
        <button
          class="copy-manifest-btn font-mono"
          type="button"
          title="Copy markdown packing manifest to clipboard"
          @click="copyLoadoutManifest"
        >
          <span class="material-symbols-outlined text-[14px]">content_copy</span>
          <span>{{ copyNotification ? 'COPIED!' : 'EXPORT' }}</span>
        </button>
      </div>

      <div class="manifest-stats-strip font-mono">
        <div class="manifest-stat-item">
          <span class="stat-label">BASE WEIGHT</span>
          <span class="stat-value">{{ loadout.baseWeightKg.toFixed(2) }} <small>KG</small></span>
        </div>
        <div class="manifest-stat-sep" />
        <div class="manifest-stat-item">
          <span class="stat-label">PACKED ITEMS</span>
          <span class="stat-value">{{ totalPackedItems }} <small>PCS</small></span>
        </div>
        <div class="manifest-stat-sep" />
        <div class="manifest-stat-item">
          <span class="stat-label">TEMP RATING</span>
          <span class="stat-value accent">{{ loadout.tempRange }}</span>
        </div>
      </div>

      <!-- Field Dispatches Where This Loadout Was Carried -->
      <div
        v-if="loadout.dispatches && loadout.dispatches.length > 0"
        class="manifest-dispatches-row font-mono"
      >
        <span class="dispatches-row-label">
          <span class="material-symbols-outlined text-[13px]">hiking</span>
          <span>FIELD TESTED ON:</span>
        </span>
        <div class="loadout-dispatches-links">
          <NuxtLink
            v-for="disp in loadout.dispatches"
            :key="disp.slug"
            :to="`/dispatches/${disp.slug}`"
            class="loadout-dispatch-link"
          >
            <span class="font-serif">{{ disp.title }}</span>
            <span class="material-symbols-outlined text-[12px]">arrow_forward</span>
          </NuxtLink>
        </div>
      </div>
    </div>

    <!-- Categorized Equipment Inventory Sections -->
    <div class="kits-list">
      <section
        v-for="cat in loadout.categories"
        :key="cat.name"
        :class="['kit-category-section', { 'sort-menu-open': openSortMenuKey === `loadout-${loadout.id}-${cat.name}` }]"
      >
        <div class="category-header font-mono">
          <div class="category-header-left">
            <h2 class="category-title">{{ formatCategoryHeaderTitle(cat.name) }}</h2>
            <span class="category-header-sep" aria-hidden="true">-</span>
            <span class="category-count">
              {{ getCategoryUnderlyingItemCount(cat.items) }} {{ getCategoryUnderlyingItemCount(cat.items) === 1 ? 'Item' : 'Items' }}
            </span>
          </div>
          <div class="category-header-right">
            <span class="category-weight">{{ getCategoryWeightFormatted(cat.items) }}</span>
            <CategorySortDropdown
              :model-value="getCategorySort(`loadout-${loadout.id}-${cat.name}`)"
              :is-open="openSortMenuKey === `loadout-${loadout.id}-${cat.name}`"
              :category-label="formatCategoryHeaderTitle(cat.name)"
              @toggle="toggleSortMenu(`loadout-${loadout.id}-${cat.name}`)"
              @select="selectCategorySort(`loadout-${loadout.id}-${cat.name}`, $event)"
            />
          </div>
        </div>

        <div class="gear-items-list">
          <div
            v-for="item in sortCategoryItems(cat.items, getCategorySort(`loadout-${loadout.id}-${cat.name}`))"
            :key="item.id"
            :class="[
              'gear-item-row',
              {
                'is-set': item.isSet,
                'is-expanded': isItemLoadoutsExpanded(`kit-${loadout.id}-${item.id}`)
              }
            ]"
          >
            <div class="gear-row-main">
              <button
                :id="`kit-${loadout.id}-trigger-${item.id}`"
                type="button"
                class="gear-row-trigger"
                :aria-expanded="isItemLoadoutsExpanded(`kit-${loadout.id}-${item.id}`)"
                :aria-controls="`kit-${loadout.id}-drawer-${item.id}`"
                @click="toggleItemLoadouts(`kit-${loadout.id}-${item.id}`)"
              >
                <div class="item-main">
                  <div class="item-title-row">
                    <span class="item-name font-serif">{{ item.name }}</span>
                    <span
                      class="row-icon-badge packed"
                      title="Packed in this kit"
                      aria-label="Packed in this kit"
                    >
                      <span class="material-symbols-outlined" aria-hidden="true">backpack</span>
                    </span>
                    <span
                      v-if="!item.isSet && getInsightsForItem(item).length > 0"
                      class="row-icon-badge reviewed"
                      title="Field reviewed"
                      aria-label="Field reviewed"
                    >
                      <span class="material-symbols-outlined" aria-hidden="true">check_circle</span>
                    </span>
                    <span
                      v-if="item.isSet && item.hasMixedStatus"
                      class="status-chip font-mono mixed"
                    >
                      MIXED
                    </span>
                    <span
                      v-else-if="item.status && item.status !== 'PACKED'"
                      :class="['status-chip font-mono', item.status.toLowerCase()]"
                    >
                      {{ item.status }}
                    </span>
                  </div>
                  <div v-if="item.isSet" class="item-subtitle-row">
                    <span class="set-subtitle-badge font-mono">{{ getCompactSetSubtitle(item) }}</span>
                    <span
                      v-if="item.hasSeasonalItems"
                      :class="['seasonal-set-badge font-mono', item.activeSeasonVariant ? `season-${item.activeSeasonVariant}` : '']"
                      :title="item.activeSeasonVariant ? `Packing ${item.activeSeasonVariant} variant of this set` : 'Filtered automatically for loadout season'"
                    >
                      {{ item.activeSeasonVariant ? `${formatMemberSeasonLabel(item.activeSeasonVariant)} VARIANT` : 'SEASONAL' }}
                    </span>
                  </div>
                  <div v-else-if="getGearItemSubtitle(item)" class="item-subtitle font-mono">
                    {{ getGearItemSubtitle(item) }}
                  </div>
                </div>

                <div class="item-side">
                  <div class="item-weight font-mono">
                    {{ item.weight }}
                  </div>

                  <span
                    :class="['material-symbols-outlined row-expand-chevron', { rotated: isItemLoadoutsExpanded(`kit-${loadout.id}-${item.id}`) }]"
                    aria-hidden="true"
                  >
                    expand_more
                  </span>
                </div>
              </button>
            </div>

            <!-- Progressive Disclosure: Note, Set Members, Review Pills, & Product Page -->
            <div
              v-if="isItemLoadoutsExpanded(`kit-${loadout.id}-${item.id}`)"
              :id="`kit-${loadout.id}-drawer-${item.id}`"
              role="region"
              :aria-labelledby="`kit-${loadout.id}-trigger-${item.id}`"
              class="item-expanded-drawer"
            >
              <div v-if="item.isSet && item.members?.length" class="set-drawer-section">
                <p v-if="item.note" class="item-note font-serif">
                  {{ item.note }}
                </p>
                <div class="set-drawer-label font-mono">
                  <span class="material-symbols-outlined icon-xs text-secondary" aria-hidden="true">layers</span>
                  <span>{{ getSetSectionLabel(item) }}</span>
                </div>
                <ul class="set-members-list" role="list">
                  <li
                    v-for="member in item.members"
                    :key="member.id"
                    class="set-member-row"
                  >
                    <div class="set-member-main set-member-main-compact">
                      <div class="set-member-info">
                        <div class="set-member-name-row">
                          <span class="set-member-name font-serif">{{ member.name }}</span>
                          <span
                            v-for="seasonKey in member.seasons || []"
                            :key="seasonKey"
                            :class="['season-member-pill font-mono', `season-${seasonKey}`]"
                          >
                            {{ formatMemberSeasonLabel(seasonKey) }}
                          </span>
                          <span
                            v-if="member.status && (member.status !== 'PACKED' || item.hasMixedStatus)"
                            :class="['status-chip font-mono', member.status.toLowerCase()]"
                          >
                            {{ member.status }}
                          </span>
                        </div>
                        <div v-if="getGearItemSubtitle(member)" class="set-member-subtitle font-mono">
                          {{ getGearItemSubtitle(member) }}
                        </div>
                      </div>

                      <div class="set-member-side">
                        <div class="set-member-weight font-mono">{{ member.weight }}</div>
                        <NuxtLink
                          v-if="!member.isExtraItem"
                          :to="getGearItemProductPath(member)"
                          class="member-product-btn font-mono"
                          :aria-label="`Open product page for ${member.name}`"
                          title="Open product page"
                        >
                          <span>VIEW</span>
                          <span class="material-symbols-outlined" aria-hidden="true">arrow_forward</span>
                        </NuxtLink>
                      </div>
                    </div>
                  </li>
                </ul>
              </div>

              <div v-else :class="['item-drawer-overview', { 'has-media': Boolean(item.image) }]">
                <img
                  v-if="item.image"
                  :src="item.image"
                  :alt="item.name"
                  class="item-drawer-image"
                  width="156"
                  height="156"
                  loading="lazy"
                  decoding="async"
                />
                <div class="item-drawer-details">
                  <div v-if="getInsightsForItem(item).length > 0" class="expanded-actions-row">
                    <button
                      v-for="rev in getInsightsForItem(item)"
                      :key="rev.id"
                      type="button"
                      class="linked-review-pill font-mono"
                      @click="emit('open-insight', rev)"
                    >
                      <span class="material-symbols-outlined icon-xs text-secondary" aria-hidden="true">rate_review</span>
                      <span class="pill-topic">{{ rev.category }}</span>
                      <span class="pill-sep">·</span>
                      <span class="pill-title">{{ rev.title }}</span>
                      <span class="material-symbols-outlined icon-xs" aria-hidden="true">arrow_outward</span>
                    </button>
                  </div>

                  <div class="expanded-product-row">
                    <NuxtLink
                      :to="getGearItemProductPath(item)"
                      class="product-page-btn font-mono"
                    >
                      <span>PRODUCT PAGE</span>
                      <span class="material-symbols-outlined icon-xs" aria-hidden="true">arrow_forward</span>
                    </NuxtLink>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.loadout-detail-view {
  display: flex;
  flex-direction: column;
}

.loadout-detail-nav {
  margin-bottom: 14px;
}

.back-to-loadouts-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.06em;
  color: #1b2e24;
  text-decoration: none;
  padding: 6px 0;
  transition: color 0.15s ease;
}

.back-to-loadouts-btn:hover {
  color: #d9531e;
}

.back-to-loadouts-btn:focus-visible {
  outline: 2px solid #d9531e;
  outline-offset: 2px;
}

/* HIGH-CONTRAST DARK PINE ACTIVE LOADOUT HERO BANNER */
.manifest-hero-card {
  background: linear-gradient(145deg, #1b2e24 0%, #13221a 100%);
  color: #ffffff;
  border: 1.5px solid #0f1c15;
  border-radius: 8px;
  padding: 16px 18px;
  margin-bottom: 18px;
  box-shadow: 0 6px 18px rgba(19, 34, 26, 0.18);
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.manifest-top-meta {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.manifest-title-block {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.manifest-kicker {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 9.5px;
  color: #c6d1c9;
  letter-spacing: 0.05em;
}

.kicker-season-badge {
  background-color: #d9531e;
  color: #ffffff;
  padding: 2px 6px;
  border-radius: 3px;
  font-weight: 700;
  letter-spacing: 0.08em;
}

.kicker-temp {
  color: #c6d1c9;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.manifest-title {
  font-size: 22px;
  font-weight: 600;
  color: #ffffff;
  line-height: 1.2;
  margin: 0;
}

.manifest-subtitle {
  font-size: 13px;
  line-height: 1.45;
  color: #d6dfd8;
  margin: 2px 0 0;
}

.copy-manifest-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 30px;
  padding: 0 11px;
  border-radius: 5px;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.06em;
  background-color: rgba(255, 255, 255, 0.12);
  border: 1px solid rgba(255, 255, 255, 0.28);
  color: #ffffff;
  cursor: pointer;
  transition: all 0.15s ease;
  flex-shrink: 0;
}

.copy-manifest-btn:hover {
  background-color: #d9531e;
  border-color: #d9531e;
  color: #ffffff;
}

.manifest-stats-strip {
  display: flex;
  align-items: center;
  justify-content: space-around;
  background-color: rgba(0, 0, 0, 0.24);
  border: 1px solid rgba(255, 255, 255, 0.14);
  border-radius: 6px;
  padding: 10px 8px;
}

.manifest-stat-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
}

.manifest-stat-item .stat-label {
  font-size: 8.5px;
  color: #b4c2b8;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.manifest-stat-item .stat-value {
  font-size: 14px;
  font-weight: 700;
  color: #ffffff;
  font-variant-numeric: tabular-nums;
}

.manifest-stat-item .stat-value small {
  font-size: 9px;
  color: #ff8552;
  margin-left: 2px;
}

.manifest-stat-item .stat-value.accent {
  color: #ff8552;
}

.manifest-stat-sep {
  width: 1px;
  height: 24px;
  background-color: rgba(255, 255, 255, 0.16);
}

.manifest-dispatches-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  padding-top: 10px;
  border-top: 1px solid rgba(255, 255, 255, 0.14);
}

.dispatches-row-label {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 0.06em;
  color: #c6d1c9;
}

.loadout-dispatches-links {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.loadout-dispatch-link {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 9px;
  border-radius: 4px;
  background-color: rgba(255, 255, 255, 0.12);
  border: 1px solid rgba(255, 255, 255, 0.25);
  color: #ffffff;
  font-size: 11.5px;
  font-weight: 500;
  text-decoration: none;
  transition: all 0.15s ease;
}

.loadout-dispatch-link:hover {
  background-color: #d9531e;
  border-color: #d9531e;
  color: #ffffff;
}

/* CATEGORY SECTIONS & SCANNABLE GEAR ITEM ROWS */
.kits-list {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.kit-category-section {
  background-color: #ffffff;
  border: 1.5px solid rgba(27, 46, 36, 0.24);
  border-radius: 8px;
  overflow: visible;
  box-shadow: 0 3px 12px rgba(27, 46, 36, 0.07);
}

.kit-category-section.sort-menu-open {
  position: relative;
  z-index: 25;
}

.category-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 11px 16px;
  background-color: #f3ede0;
  border-bottom: 1.5px solid rgba(27, 46, 36, 0.2);
  border-top-left-radius: 7px;
  border-top-right-radius: 7px;
  font-size: 10px;
}

.category-header-left {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
  flex-wrap: wrap;
}

.category-title {
  margin: 0;
  font-size: 11px;
  font-weight: 700;
  color: #111f18;
  letter-spacing: 0.08em;
}

.category-header-sep {
  color: rgba(27, 46, 36, 0.4);
  font-weight: 600;
}

.category-count {
  color: #46544b;
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.02em;
}

.category-header-right {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
}

.category-weight {
  color: #111f18;
  font-size: 11px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.gear-items-list {
  display: flex;
  flex-direction: column;
}

.gear-item-row {
  display: flex;
  flex-direction: column;
  gap: 0;
  padding: 0;
  border-bottom: 1px solid rgba(27, 46, 36, 0.14);
  transition: background-color 0.15s ease;
}

.gear-item-row:last-child {
  border-bottom: none;
}

.gear-item-row:hover {
  background-color: #faf7f0;
}

.gear-item-row.is-set {
  background-color: #fdfbf7;
}

.gear-item-row.is-expanded {
  background-color: #faf7ef;
}

.gear-row-main {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.gear-row-trigger {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 13px 16px;
  background: transparent;
  border: none;
  text-align: left;
  cursor: pointer;
  color: inherit;
}

.gear-row-trigger:focus-visible {
  outline: 2px solid #d9531e;
  outline-offset: -2px;
}

.item-main {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
  flex: 1;
}

.item-title-row {
  display: flex;
  align-items: center;
  gap: 7px;
  flex-wrap: wrap;
}

.item-name {
  font-size: 15.5px;
  font-weight: 600;
  color: #111f18;
  line-height: 1.25;
}

.row-icon-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  border-radius: 9999px;
  flex-shrink: 0;
}

.row-icon-badge .material-symbols-outlined {
  font-size: 14px;
  line-height: 1;
}

.row-icon-badge.packed {
  background-color: #e6f0e9;
  color: #1b2e24;
  border: 1px solid rgba(27, 46, 36, 0.18);
}

.row-icon-badge.reviewed {
  background-color: #fdece3;
  color: #b54012;
  border: 1px solid rgba(217, 83, 30, 0.25);
}

.item-subtitle-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 2px;
}

.set-subtitle-badge {
  display: inline-flex;
  align-items: center;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.04em;
  color: #3f4d44;
  background-color: rgba(27, 46, 36, 0.07);
  border: 1px solid rgba(27, 46, 36, 0.15);
  border-radius: 3px;
  padding: 1px 6px;
}

.seasonal-set-badge {
  display: inline-flex;
  align-items: center;
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 0.05em;
  color: #1b2e24;
  background-color: rgba(27, 46, 36, 0.08);
  border: 1px solid rgba(27, 46, 36, 0.22);
  border-radius: 3px;
  padding: 1px 6px;
}

.seasonal-set-badge.season-spring {
  color: #14532d;
  background-color: #dcfce7;
  border-color: rgba(20, 83, 45, 0.25);
}

.seasonal-set-badge.season-summer {
  color: #92400e;
  background-color: #fef3c7;
  border-color: rgba(146, 64, 14, 0.28);
}

.seasonal-set-badge.season-autumn {
  color: #9a3412;
  background-color: #ffedd5;
  border-color: rgba(154, 52, 18, 0.28);
}

.seasonal-set-badge.season-winter {
  color: #1e3a8a;
  background-color: #dbeafe;
  border-color: rgba(30, 58, 138, 0.25);
}

.item-subtitle {
  font-size: 11px;
  font-weight: 500;
  color: #46544b;
  letter-spacing: 0.01em;
}

.item-side {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.item-weight {
  font-size: 12px;
  font-weight: 700;
  color: #111f18;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.row-expand-chevron {
  font-size: 18px;
  color: #46544b;
  transition: transform 0.16s ease, color 0.15s ease;
}

.row-expand-chevron.rotated {
  transform: rotate(180deg);
  color: #d9531e;
}

.gear-item-row:hover .row-expand-chevron {
  color: #111f18;
}

.status-chip {
  font-size: 8.5px;
  font-weight: 700;
  letter-spacing: 0.06em;
  padding: 2px 6px;
  border-radius: 3px;
  text-transform: uppercase;
}

.status-chip.essential {
  background-color: #fdece3;
  color: #b54012;
  border: 1px solid rgba(217, 83, 30, 0.35);
}

.status-chip.worn,
.status-chip.ready {
  background-color: #eef2ee;
  color: #2f3e35;
  border: 1px solid rgba(27, 46, 36, 0.22);
}

.status-chip.consumable,
.status-chip.mixed {
  background-color: #f4f1ea;
  color: #544637;
  border: 1px solid rgba(84, 70, 55, 0.25);
}

/* EXPANDED DRAWER */
.item-expanded-drawer {
  padding: 12px 16px 14px;
  border-top: 1px dashed rgba(27, 46, 36, 0.16);
  background-color: #f7f3ea;
}

.item-drawer-overview {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.item-drawer-overview.has-media {
  flex-direction: row;
  align-items: flex-start;
  gap: 16px;
}

.item-drawer-image {
  width: 124px;
  height: 124px;
  object-fit: cover;
  border-radius: 8px;
  border: 1px solid rgba(27, 46, 36, 0.18);
  background-color: #ffffff;
  flex-shrink: 0;
}

.item-drawer-details {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
  flex: 1;
}

.expanded-actions-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.expanded-product-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.product-page-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 12px;
  border-radius: 5px;
  background-color: #1b2e24;
  border: 1px solid #1b2e24;
  color: #ffffff;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-decoration: none;
  transition: all 0.15s ease;
}

.product-page-btn:hover {
  background-color: #d9531e;
  border-color: #d9531e;
}

.product-page-btn:focus-visible,
.linked-review-pill:focus-visible,
.member-product-btn:focus-visible {
  outline: 2px solid #d9531e;
  outline-offset: 2px;
}

.linked-review-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  max-width: 100%;
  padding: 5px 10px;
  border-radius: 9999px;
  background-color: #ffffff;
  border: 1px solid rgba(27, 46, 36, 0.2);
  color: #111f18;
  font-size: 10px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.15s ease;
}

.linked-review-pill:hover {
  background-color: #fff6f1;
  border-color: #d9531e;
  color: #b54012;
}

.pill-topic {
  font-weight: 700;
  color: #d9531e;
  text-transform: uppercase;
}

.pill-sep {
  color: rgba(27, 46, 36, 0.35);
}

.pill-title {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.icon-xs {
  font-size: 13px;
}

/* SET DRAWER */
.set-drawer-section {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.item-note {
  margin: 0;
  font-size: 13px;
  line-height: 1.45;
  color: #2f3e35;
}

.set-drawer-label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 9.5px;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: #2f3e35;
}

.set-members-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.set-member-row {
  background-color: #ffffff;
  border: 1px solid rgba(27, 46, 36, 0.14);
  border-radius: 6px;
  padding: 9px 12px;
}

.set-member-main {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.set-member-info {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  flex: 1;
}

.set-member-name-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.set-member-name {
  font-size: 14px;
  font-weight: 600;
  color: #111f18;
}

.season-member-pill {
  font-size: 8.5px;
  font-weight: 700;
  letter-spacing: 0.06em;
  padding: 1px 5px;
  border-radius: 3px;
}

.season-member-pill.season-spring {
  background-color: #dcfce7;
  color: #14532d;
}

.season-member-pill.season-summer {
  background-color: #fef3c7;
  color: #92400e;
}

.season-member-pill.season-autumn {
  background-color: #ffedd5;
  color: #9a3412;
}

.season-member-pill.season-winter {
  background-color: #dbeafe;
  color: #1e3a8a;
}

.set-member-subtitle {
  font-size: 10.5px;
  color: #46544b;
}

.set-member-side {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
}

.set-member-weight {
  font-size: 11px;
  font-weight: 700;
  color: #111f18;
  font-variant-numeric: tabular-nums;
}

.member-product-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 9px;
  border-radius: 4px;
  background-color: #f3ede0;
  border: 1px solid rgba(27, 46, 36, 0.22);
  color: #1b2e24;
  font-size: 9.5px;
  font-weight: 700;
  letter-spacing: 0.05em;
  text-decoration: none;
  transition: all 0.15s ease;
}

.member-product-btn .material-symbols-outlined {
  font-size: 12px;
}

.member-product-btn:hover {
  background-color: #d9531e;
  border-color: #d9531e;
  color: #ffffff;
}
</style>
