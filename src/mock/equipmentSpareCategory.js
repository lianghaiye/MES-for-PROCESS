/**
 * 备件分类种子（最多两级，逻辑对齐设备分类，数据独立）
 */
import dayjs from 'dayjs'

export function createEquipmentSpareCategorySeed() {
  const t = dayjs().format('YYYY-MM-DD HH:mm:ss')
  return [
    {
      id: 'eq-spc-root-mech',
      code: 'SC01',
      name: '机械备件',
      parentId: null,
      level: 1,
      remark: '',
      creator: '系统管理员',
      createdAt: t,
      updatedAt: t,
    },
    {
      id: 'eq-spc-root-elec',
      code: 'SC02',
      name: '电气备件',
      parentId: null,
      level: 1,
      remark: '',
      creator: '系统管理员',
      createdAt: t,
      updatedAt: t,
    },
    {
      id: 'eq-spc-bearing',
      code: 'SC0101',
      name: '轴承类',
      parentId: 'eq-spc-root-mech',
      level: 2,
      remark: '',
      creator: '系统管理员',
      createdAt: t,
      updatedAt: t,
    },
    {
      id: 'eq-spc-seal',
      code: 'SC0102',
      name: '密封润滑',
      parentId: 'eq-spc-root-mech',
      level: 2,
      remark: '',
      creator: '系统管理员',
      createdAt: t,
      updatedAt: t,
    },
    {
      id: 'eq-spc-wire',
      code: 'SC0201',
      name: '焊接耗材',
      parentId: 'eq-spc-root-elec',
      level: 2,
      remark: '',
      creator: '系统管理员',
      createdAt: t,
      updatedAt: t,
    },
  ]
}
