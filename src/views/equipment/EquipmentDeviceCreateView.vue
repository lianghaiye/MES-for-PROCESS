<template>
  <FormComponent page-mode :list-path="listPath" />
</template>

<script setup>
import FormComponent from './components/DeviceFormModal.vue'

defineOptions({ name: 'EquipmentDeviceCreateView' })

const listPath = '/equipment/devices'
</script>
