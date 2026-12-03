<template>
  <a-layout-sider
    class="app-sidebar"
    :width="160"
    :collapsed-width="0"
    breakpoint="lg"
    collapsible
    v-model:collapsed="collapsed"
  >
    <a-menu
      v-model:selectedKeys="selectedKeys"
      v-model:openKeys="openKeys"
      mode="inline"
      :items="menuItems"
      @click="onMenuClick"
    />
  </a-layout-sider>
</template>

<script setup>
import { computed, h, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Badge } from 'ant-design-vue'
import { sideMenus, resolveModuleKey, findSideMenuItemByPath } from '@/config/menus'
import { useTabs } from '@/composables/useTabs'
import { useWorkOrderMenuBadges } from '@/composables/useWorkOrderMenuBadges'

const route = useRoute()
const router = useRouter()
const { openTab, getTabNavigateTo } = useTabs()
const collapsed = ref(false)
const { badges } = useWorkOrderMenuBadges()
const openKeys = ref([])

const moduleKey = computed(() => resolveModuleKey(route.path))

function renderLabel(item) {
  const count = badges.value[item.path] || 0
  if (count > 0) {
    return h('span', { class: 'menu-label-with-badge' }, [
      item.label,
      h(Badge, {
        count,
        size: 'small',
        overflowCount: 99,
        class: 'menu-badge',
      }),
    ])
  }
  return item.label
}

function mapMenuItem(item) {
  if (item.children?.length) {
    return {
      key: item.key,
      label: item.label,
      children: item.children.map(mapMenuItem),
    }
  }
  return {
    key: item.path,
    label: renderLabel(item),
  }
}

const menuItems = computed(() => (sideMenus[moduleKey.value] || []).map(mapMenuItem))

function flattenMenuPaths(menus) {
  const paths = []
  for (const m of menus) {
    if (m.path) paths.push(m.path)
    if (m.children?.length) paths.push(...flattenMenuPaths(m.children))
  }
  return paths
}

function resolveParentOpenKey(path) {
  const menus = sideMenus[moduleKey.value] || []
  for (const m of menus) {
    if (m.children?.some((c) => path === c.path || path.startsWith(`${c.path}/`))) {
      return m.key
    }
  }
  return null
}

function resolveActiveMenuPath(path) {
  const menus = sideMenus[moduleKey.value] || []
  const allPaths = flattenMenuPaths(menus)
  if (allPaths.includes(path)) return path
  const matched = allPaths.find((p) => path.startsWith(`${p}/`))
  return matched || path
}

const selectedKeys = computed({
  get: () => [resolveActiveMenuPath(route.path)],
  set: () => {},
})

watch(
  () => route.path,
  (path) => {
    const parentKey = resolveParentOpenKey(path)
    if (parentKey && !openKeys.value.includes(parentKey)) {
      openKeys.value = [...openKeys.value, parentKey]
    }
  },
  { immediate: true },
)

function onMenuClick({ key }) {
  if (!key.startsWith('/')) return
  const menuItem = findSideMenuItemByPath(key)
  if (menuItem?.openInBrowserTab) {
    const tabPath = menuItem.browserTabPath || menuItem.path
    window.open(router.resolve(tabPath).href, '_blank')
    return
  }
  openTab(key)
  // 若该 path 曾以带 query 的新建页打开过，切回时走 fullPath
  router.push(getTabNavigateTo(key))
}
</script>

<style lang="less" scoped>
.app-sidebar {
  background: #fff;
  border-right: 1px solid #f0f0f0;
  overflow: auto;

  :deep(.ant-layout-sider-children) {
    display: flex;
    flex-direction: column;
  }

  :deep(.ant-menu) {
    border-inline-end: none;
    flex: 1;
    font-size: var(--fs-nav, 14px);
  }

  :deep(.ant-menu-item),
  :deep(.ant-menu-submenu-title),
  :deep(.ant-menu-title-content) {
    font-size: var(--fs-nav, 14px);
  }

  :deep(.ant-menu-item-selected),
  :deep(.ant-menu-submenu-selected > .ant-menu-submenu-title) {
    background: #e7f3f1 !important;
    color: #307068;
  }

  :deep(.ant-menu-item:not(.ant-menu-item-selected):hover) {
    background: #f2f7f6 !important;
  }

  :deep(.menu-label-with-badge) {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    width: 100%;
    justify-content: space-between;
    padding-right: 4px;
  }

  :deep(.menu-badge) {
    .ant-badge-count {
      min-width: 16px;
      height: 16px;
      line-height: 16px;
      font-size: var(--fs-tag, 11px);
      padding: 0 4px;
      box-shadow: none;
    }
  }
}
</style>
