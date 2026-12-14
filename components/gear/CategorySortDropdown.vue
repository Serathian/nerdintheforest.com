<script setup lang="ts">
import {
  CATEGORY_SORT_OPTIONS,
  getCategorySortLabel,
  type CategorySortOption
} from '~/utils/gearLedger'

defineProps<{
  modelValue: CategorySortOption
  isOpen: boolean
  ariaLabel: string
  menuAriaLabel: string
}>()

const emit = defineEmits<{
  toggle: []
  select: [value: CategorySortOption]
}>()
</script>

<template>
  <div class="category-sort-control" @click.stop>
    <button
      type="button"
      :class="['category-sort-btn font-mono', { open: isOpen }]"
      aria-haspopup="listbox"
      :aria-expanded="isOpen"
      :aria-label="ariaLabel"
      @click="emit('toggle')"
    >
      <span class="material-symbols-outlined category-sort-icon" aria-hidden="true">swap_vert</span>
      <span class="category-sort-label">{{ getCategorySortLabel(modelValue) }}</span>
      <span :class="['material-symbols-outlined category-sort-chevron', { rotated: isOpen }]" aria-hidden="true">expand_more</span>
    </button>

    <Transition name="sort-menu">
      <div
        v-if="isOpen"
        class="category-sort-menu font-mono"
        role="listbox"
        :aria-label="menuAriaLabel"
      >
        <button
          v-for="opt in CATEGORY_SORT_OPTIONS"
          :key="opt.id"
          type="button"
          role="option"
          :aria-selected="modelValue === opt.id"
          :class="['category-sort-option', { active: modelValue === opt.id }]"
          @click="emit('select', opt.id)"
        >
          <span>{{ opt.label }}</span>
          <span v-if="modelValue === opt.id" class="material-symbols-outlined category-sort-check" aria-hidden="true">check</span>
        </button>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.category-sort-control {
  position: relative;
  display: inline-flex;
  align-items: center;
}

.category-sort-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 26px;
  padding: 0 7px 0 8px;
  border-radius: 5px;
  background-color: rgba(255, 255, 255, 0.1);
  border: 1px solid rgba(255, 255, 255, 0.22);
  color: #ffffff;
  cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease;
}

.category-sort-btn:hover {
  background-color: rgba(255, 255, 255, 0.16);
  border-color: rgba(255, 255, 255, 0.4);
}

.category-sort-btn.open {
  background-color: rgba(255, 255, 255, 0.18);
  border-color: #ff8552;
}

.category-sort-icon {
  font-size: 13px;
  line-height: 1;
  color: #ff8552;
  flex-shrink: 0;
}

.category-sort-label {
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.03em;
  line-height: 1;
  color: #ffffff;
  white-space: nowrap;
}

.category-sort-chevron {
  font-size: 14px;
  line-height: 1;
  color: #c6d1c9;
  flex-shrink: 0;
  transition: transform 0.15s ease;
}

.category-sort-chevron.rotated {
  transform: rotate(180deg);
}

.category-sort-menu {
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  z-index: 40;
  min-width: 116px;
  padding: 4px;
  border-radius: 7px;
  background-color: #26392f;
  border: 1px solid rgba(255, 255, 255, 0.22);
  box-shadow: 0 10px 24px rgba(10, 20, 15, 0.35);
  transform-origin: top right;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.category-sort-option {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  padding: 7px 9px;
  border: none;
  border-radius: 5px;
  background: transparent;
  color: #dde6df;
  font-size: 10.5px;
  font-weight: 600;
  letter-spacing: 0.02em;
  text-align: left;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color 0.12s ease, color 0.12s ease;
}

.category-sort-option:hover {
  background-color: rgba(255, 255, 255, 0.1);
  color: #ffffff;
}

.category-sort-option.active {
  background-color: rgba(255, 255, 255, 0.16);
  color: #ffffff;
  font-weight: 700;
}

.category-sort-check {
  font-size: 14px;
  line-height: 1;
  color: #ff8552;
  flex-shrink: 0;
}

.sort-menu-enter-active,
.sort-menu-leave-active {
  transition: opacity 0.14s ease, transform 0.16s cubic-bezier(0.16, 1, 0.3, 1);
}

.sort-menu-enter-from,
.sort-menu-leave-to {
  opacity: 0;
  transform: translateY(-4px) scale(0.98);
}

@media (prefers-reduced-motion: reduce) {
  .sort-menu-enter-active,
  .sort-menu-leave-active {
    transition: none;
  }
}
</style>
