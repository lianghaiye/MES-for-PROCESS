<template>
  <FormComponent page-mode :list-path="listPath" />
</template>

<script setup>
import FormComponent from './components/EquipmentMetricLibraryFormModal.vue'

defineOptions({ name: 'EquipmentMetricLibraryCreateView' })

const listPath = '/equipment/metric-library'
</script>
