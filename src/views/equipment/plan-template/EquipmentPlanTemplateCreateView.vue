<template>
  <FormComponent page-mode :list-path="listPath" />
</template>

<script setup>
import FormComponent from './components/EquipmentPlanTemplateFormModal.vue'

defineOptions({ name: 'EquipmentPlanTemplateCreateView' })

const listPath = '/equipment/plan-templates'
</script>
