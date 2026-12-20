import { reactive, ref, type Ref } from 'vue'

const stateStore = new Map<string, Ref<unknown>>()

const currentRoute = reactive<{
  path: string
  fullPath: string
  query: Record<string, string | string[]>
  params: Record<string, string>
  name: string
}>({
  path: '/',
  fullPath: '/',
  query: {},
  params: {},
  name: 'index'
})

export function setNuxtState<T>(key: string, value: T): Ref<T> {
  if (stateStore.has(key)) {
    const existing = stateStore.get(key) as Ref<T>
    existing.value = value
    return existing
  }
  const created = ref<T>(value) as Ref<T>
  stateStore.set(key, created)
  return created
}

export function resetNuxtState(): void {
  stateStore.clear()
  currentRoute.path = '/'
  currentRoute.fullPath = '/'
  currentRoute.query = {}
  currentRoute.params = {}
  currentRoute.name = 'index'
}

export function setStoryRoute(route: Partial<typeof currentRoute>): void {
  if (route.path !== undefined) currentRoute.path = route.path
  if (route.fullPath !== undefined) currentRoute.fullPath = route.fullPath
  else if (route.path !== undefined) currentRoute.fullPath = route.path
  if (route.query !== undefined) currentRoute.query = route.query
  if (route.params !== undefined) currentRoute.params = route.params
  if (route.name !== undefined) currentRoute.name = route.name
}

const g = globalThis as Record<string, unknown>

g.useState = function useState<T>(key: string, init?: () => T): Ref<T> {
  if (!stateStore.has(key)) {
    stateStore.set(key, ref<T>((init ? init() : undefined) as T))
  }
  return stateStore.get(key) as Ref<T>
}

g.useRoute = function useRoute() {
  return currentRoute
}

g.useRouter = function useRouter() {
  return {
    push: (to: string | { path?: string }) => {
      const next = typeof to === 'string' ? to : (to?.path ?? '/')
      currentRoute.path = next
      currentRoute.fullPath = next
      return Promise.resolve()
    },
    replace: (to: string | { path?: string }) => {
      const next = typeof to === 'string' ? to : (to?.path ?? '/')
      currentRoute.path = next
      currentRoute.fullPath = next
      return Promise.resolve()
    },
    back: () => {},
    currentRoute: ref(currentRoute)
  }
}

g.useRuntimeConfig = function useRuntimeConfig() {
  return {
    cmsApiInternal: 'http://localhost:3000/api',
    public: {
      cmsApiBase: '/api/cms',
      siteUrl: 'https://nerdintheforest.com'
    }
  }
}

g.useCookie = function useCookie<T>(_name: string, opts?: { default?: () => T }): Ref<T | null> {
  return ref<T | null>(opts?.default ? opts.default() : null) as Ref<T | null>
}

g.navigateTo = function navigateTo(to: string) {
  currentRoute.path = to
  currentRoute.fullPath = to
  return Promise.resolve()
}
