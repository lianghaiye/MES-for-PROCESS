<template>
  <FormComponent page-mode :list-path="listPath" />
</template>

<script setup>
import FormComponent from './components/EquipmentSparePartFormModal.vue'

defineOptions({ name: 'EquipmentSparePartCreateView' })

const listPath = '/equipment/spare-parts'
</script>
