<template>
  <CheckTaskLineList biz-label="巡检" filter-key="equipment-patrol-task-line-filter-v2" />
</template>

<script>
export default { name: 'EquipmentPatrolTaskView' }
</script>

<script setup>
import CheckTaskLineList from './components/CheckTaskLineList.vue'
</script>
