import {
  ensureStorageHeadroom,
  installQuotaSafeSetItem,
  installStorageDebugHelpers,
} from '@/utils/safeStorage'

// 必须作为 main 的首个依赖：先兜住配额抛错，再腾空间，避免 store 启动写盘把整页打断
installQuotaSafeSetItem()
ensureStorageHeadroom(512 * 1024)
installStorageDebugHelpers()
