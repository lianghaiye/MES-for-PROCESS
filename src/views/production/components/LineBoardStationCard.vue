<template>
  <div class="station">
    <div class="station-name">{{ column.name }}</div>
    <div v-if="column.branchName" class="station-sub">{{ column.branchName }}</div>
    <div class="station-sub">{{ column.equipmentText || '—' }}</div>

    <div v-if="!column.occupants.length" class="idle-row">
      <a-tag>空闲</a-tag>
    </div>
    <div v-for="row in column.occupants" :key="row.orderId" class="occupant">
      <div class="occupant-head">
        <a class="batch-link" @click="$emit('open', row)">{{ row.batchNo }}</a>
        <a-tag v-if="row.gateTag" color="error">{{ row.gateTag }}</a-tag>
      </div>
      <div class="occupant-meta">{{ row.stepName }} · {{ row.elapsedText }}</div>
      <div v-if="showEquipment(row)" class="occupant-meta">{{ row.equipmentName }}</div>
    </div>
    <div v-if="column.occupants.length && column.idleEquipment.length" class="idle-names">
      {{ column.idleEquipment.join('、') }} 空闲
    </div>

    <div class="neighbor">
      <span class="neighbor-label">上一道</span>
      <span class="neighbor-text">{{ column.prev.text }}</span>
      <a-tag v-if="column.prev.tag" :color="tagColor(column.prev.tag)">{{ column.prev.tag }}</a-tag>
    </div>
    <div class="neighbor">
      <span class="neighbor-label">下一道</span>
      <span class="neighbor-text">{{ column.next.text }}</span>
      <a-tag v-if="column.next.tag" :color="tagColor(column.next.tag)">{{ column.next.tag }}</a-tag>
    </div>
  </div>
</template>

<script setup>
defineProps({
  column: { type: Object, required: true },
})

defineEmits(['open'])

function showEquipment(row) {
  return row.equipmentName && row.equipmentName !== '—'
}

function tagColor(tag) {
  if (tag === '执行中' || tag === '占用') return 'processing'
  if (tag === '待出料' || tag === '等待来料') return 'warning'
  return 'default'
}
</script>

<style scoped>
.station-name {
  color: #1f2329;
  font-size: var(--fs-body);
  font-weight: 600;
  line-height: var(--lh-body);
}

.station-sub,
.occupant-meta,
.idle-names,
.neighbor-label,
.neighbor-text {
  color: #4e5969;
  font-size: var(--fs-aux);
  line-height: var(--lh-aux);
}

.station-sub {
  margin-top: 2px;
}

.idle-row,
.occupant {
  margin-top: 8px;
}

.occupant-head,
.neighbor {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
}

.occupant-meta,
.idle-names {
  margin-top: 2px;
}

.batch-link {
  color: var(--primary, #307068);
  font-size: var(--fs-body);
  line-height: var(--lh-body);
  cursor: pointer;
}

.neighbor {
  margin-top: 8px;
}

.neighbor-label {
  flex: none;
}

.neighbor-label::after {
  content: '：';
}

.neighbor-text {
  color: #1f2329;
}
</style>
