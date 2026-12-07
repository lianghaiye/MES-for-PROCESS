<template>
  <div class="list-page line-board-page">
    <div class="filter-card">
      <div class="board-switch">
        <span class="switch-label">产线</span>
        <a-radio-group v-if="lines.length" v-model:value="lineId" size="small" button-style="solid">
          <a-radio-button v-for="line in lines" :key="line.id" :value="line.id">
            {{ line.name }}
          </a-radio-button>
        </a-radio-group>
        <span v-else class="switch-empty">没有使用中的产线</span>
      </div>
      <div v-if="currentLine" class="board-caption">
        {{ caption }}
      </div>
    </div>

    <a-alert v-if="hint" type="info" show-icon class="summary-bar" :message="hint" />

    <div v-if="currentLine" class="board-card">
      <div class="lane-block">
        <div class="lane-title">主线</div>
        <div class="lane">
          <template v-for="(col, index) in board.main" :key="col.id">
            <span v-if="index" class="lane-arrow">→</span>
            <article class="station-card" :class="{ busy: col.occupants.length }">
              <StationCard :column="col" @open="openOrder" />
            </article>
          </template>
          <div v-if="!board.main.length" class="lane-empty">这条产线还没有主线工段</div>
        </div>
      </div>

      <div v-if="board.branches.length" class="lane-block">
        <div class="lane-title">支线</div>
        <div class="lane">
          <article
            v-for="col in board.branches"
            :key="col.id"
            class="station-card"
            :class="{ busy: col.occupants.length }"
          >
            <StationCard :column="col" @open="openOrder" />
          </article>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useTabs } from '@/composables/useTabs'
import { batchInstructionState } from '@/store/batchInstructionStore'
import { formatProductionLineTopology, listProductionLines } from '@/store/productionLineStore'
import { buildLineBoard } from '@/utils/lineBoard'
import StationCard from '@/views/production/components/LineBoardStationCard.vue'

const route = useRoute()
const router = useRouter()
const { openTab } = useTabs()
const now = ref(Date.now())
const lineId = ref('')
let timer

const lines = computed(() => listProductionLines({ status: '使用中' }))
const currentLine = computed(() => lines.value.find((line) => line.id === lineId.value) || null)
const caption = computed(() => {
  const line = currentLine.value
  if (!line) return ''
  const topology = formatProductionLineTopology(line)
  return [line.workshop, topology].filter(Boolean).join(' · ')
})

const board = computed(() =>
  buildLineBoard(currentLine.value, batchInstructionState.orders, now.value),
)

const hint = computed(() => {
  const parts = []
  if (board.value.unboundCount > 0) {
    parts.push(`有 ${board.value.unboundCount} 张执行中指令未挂产线，不在看板上`)
  }
  if (board.value.unplaced.length) {
    const names = board.value.unplaced.map((row) => row.batchNo).join('、')
    parts.push(`${names} 已挂本产线，但当前步骤没有落到工段设备上`)
  }
  if (board.value.pendingComplete.length) {
    const names = board.value.pendingComplete.map((row) => row.batchNo).join('、')
    parts.push(`${names} 步骤已全部确认，待完工`)
  }
  return parts.join('。')
})

function syncLine(preferred) {
  const id = String(preferred || '').trim()
  if (id && lines.value.some((line) => line.id === id)) {
    lineId.value = id
    return
  }
  if (!lines.value.some((line) => line.id === lineId.value)) {
    lineId.value = lines.value[0]?.id || ''
  }
}

watch(
  () => [route.query.lineId, lines.value.map((line) => line.id).join('|')],
  () => syncLine(route.query.lineId),
  { immediate: true },
)

function openOrder(row) {
  if (!row?.orderId) return
  const path = `/production/work-orders/${row.orderId}`
  openTab(path, row.batchNo || '批次指令')
  router.push(path)
}

onMounted(() => {
  timer = setInterval(() => {
    now.value = Date.now()
  }, 30000)
})

onBeforeUnmount(() => {
  if (timer) clearInterval(timer)
})
</script>

<style scoped>
.board-switch {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.switch-label {
  color: #4e5969;
  font-size: var(--fs-body);
  line-height: var(--lh-body);
}

.switch-empty,
.board-caption,
.lane-empty {
  color: #86909c;
  font-size: var(--fs-aux);
  line-height: var(--lh-aux);
}

.board-caption {
  margin-top: 8px;
}

.board-card {
  padding: 12px 16px;
  background: #fff;
  border: 1px solid var(--divider, #e5e6eb);
  border-radius: 8px;
}

.lane-block + .lane-block {
  margin-top: 16px;
}

.lane-title {
  margin-bottom: 8px;
  color: #1f2329;
  font-size: var(--fs-section);
  font-weight: 600;
  line-height: var(--lh-section);
}

.lane {
  display: flex;
  align-items: stretch;
  gap: 8px;
  overflow-x: auto;
  padding-bottom: 4px;
}

.lane-arrow {
  align-self: center;
  flex: none;
  color: #86909c;
  font-size: var(--fs-body);
  line-height: var(--lh-body);
}

.station-card {
  flex: none;
  width: 240px;
  padding: 12px 16px;
  background: #fff;
  border: 1px solid var(--divider, #e5e6eb);
  border-radius: 8px;
}

.station-card.busy {
  background: #f3f8f7;
  border-color: #b7d4cf;
}

.lane-empty {
  padding: 12px 0;
}
</style>
