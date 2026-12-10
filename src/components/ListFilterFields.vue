<template>
  <!-- display:contents：子项直接参与 ListFilterBar 的 grid，避免整组挤进一格互相遮挡 -->
  <div class="list-filter-fields-inner">
    <template v-for="key in keys" :key="key">
      <slot :name="key" />
    </template>
  </div>
</template>

<script>
export default { name: 'ListFilterFields' }
</script>

<script setup>
/**
 * 按 visibleFilterKeys 顺序渲染各条件插槽。
 * 用法：每个条件一个 #key 插槽，内放单个 a-form-item。
 */
defineProps({
  /** 当前可见且已排序的字段 key 列表 */
  keys: { type: Array, default: () => [] },
})
</script>

<style scoped>
.list-filter-fields-inner {
  display: contents;
}
</style>
