<template>
  <FormComponent page-mode :list-path="listPath" />
</template>

<script setup>
import FormComponent from './components/EquipmentPatrolRouteFormModal.vue'

defineOptions({ name: 'EquipmentPatrolRouteCreateView' })

const listPath = '/equipment/patrol-routes'
</script>
