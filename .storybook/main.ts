import type { StorybookConfig } from '@storybook/vue3-vite'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath } from 'node:url'

const rootDir = fileURLToPath(new URL('..', import.meta.url))

const config: StorybookConfig = {
  stories: ['../stories/**/*.stories.@(ts|tsx|mdx)'],
  addons: [],
  framework: {
    name: '@storybook/vue3-vite',
    options: {}
  },
  staticDirs: ['../public'],
  viteFinal: async (viteConfig) => {
    viteConfig.plugins = viteConfig.plugins || []
    const hasVuePlugin = viteConfig.plugins.some(
      (p) => p && typeof p === 'object' && 'name' in p && p.name === 'vite:vue'
    )
    if (!hasVuePlugin) {
      viteConfig.plugins.push(vue())
    }
    viteConfig.resolve = viteConfig.resolve || {}
    viteConfig.resolve.alias = {
      ...(viteConfig.resolve.alias || {}),
      '~': rootDir,
      '@': rootDir
    }
    if (process.env.STORYBOOK_BASE) {
      viteConfig.base = process.env.STORYBOOK_BASE
    }
    return viteConfig
  }
}

export default config
