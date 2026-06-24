// ============================================================
// Dashboard Pinia Store — 假資料集中管理
// 未來接 API 時，只需修改 actions 裡的 fetch 方法即可
// 目前已改為彙整各模組 API：會員、租車訂單、車輛、點數兌換、賞車預約、專車接送
// ============================================================
import { defineStore } from 'pinia'
import api from '@/api/index'
import { customerAPI } from '@/api/login/customerAPI'
import { rentalOrderAPI } from '@/api/rentalorder/rentalorderAPI'
import { vehicleAPI } from '@/api/vehicle/vehicleApi'
import viewingAppointmentAPI from '@/api/usedcar/viewingappointmentApi'

const pad = (value) => String(value).padStart(2, '0')

const todayValue = () => {
  const date = new Date()
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

const normalizeDateSource = (value) => {
  if (!value) return ''
  return String(value).replace(' ', 'T')
}

const parseDate = (value) => {
  if (!value) return null
  const date = new Date(normalizeDateSource(value))
  return Number.isNaN(date.getTime()) ? null : date
}

const toDateValue = (value) => {
  if (!value) return ''
  return String(value).slice(0, 10)
}

const formatDateTime = (value) => {
  if (!value) return '-'
  return String(value).replace('T', ' ').slice(0, 16)
}

const formatNumber = (value) => Number(value || 0).toLocaleString('zh-TW')

const formatCurrency = (value) => {
  const amount = Number(value || 0)
  return `NT$ ${amount.toLocaleString('zh-TW')}`
}

const extractArray = (response) => {
  const data = response?.data ?? response
  if (Array.isArray(data)) return data
  if (Array.isArray(data?.data)) return data.data
  if (Array.isArray(data?.content)) return data.content
  if (Array.isArray(data?.items)) return data.items
  if (Array.isArray(data?.list)) return data.list
  return []
}

const resultArray = (result) => {
  if (result.status !== 'fulfilled') return []
  return extractArray(result.value)
}

const getVal = (obj) => {
  if (!obj) return ''
  const val = typeof obj === 'object'
    ? obj.dbCode || obj.name || obj.value || obj.description || ''
    : obj
  return String(val).trim()
}

const getStatusText = (obj) => {
  if (!obj) return ''
  if (typeof obj !== 'object') return String(obj).trim()
  return [obj.dbCode, obj.name, obj.value, obj.description].filter(Boolean).join(' ')
}

const getOrderStatus = (statusObj) => {
  const status = getVal(statusObj)
  const map = {
    RESERVED: '已預約',
    PICKED_UP: '已取車',
    RETURNED: '已歸還(待檢查)',
    OVERDUE: '逾期未還',
    CLOSED: '已結案',
    CANCELLED: '已取消',
  }
  return map[status] || status || '未指定'
}

const getOrderStatusClass = (statusObj) => {
  const status = getVal(statusObj)
  if (status === 'RESERVED' || status === '已預約') return 'bg-primary'
  if (status === 'PICKED_UP' || status === '已取車') return 'bg-warning text-dark'
  if (status === 'RETURNED' || status === '待檢查' || status === '已歸還(待檢查)') return 'bg-info text-dark'
  if (status === 'OVERDUE' || status === '逾期未還') return 'bg-danger'
  if (status === 'CLOSED' || status === '已結案') return 'bg-success'
  if (status === 'CANCELLED' || status === '已取消') return 'bg-secondary'
  return 'bg-secondary'
}

const getOrderAmount = (order) => {
  const totalAmount = Number(order.totalAmount || 0)
  if (totalAmount > 0) return totalAmount
  return Number(order.rentalFee || 0) + Number(order.extraFee || 0) + Number(order.deposit || 0)
}

const isSameMonth = (value, targetDate = new Date()) => {
  const date = parseDate(value)
  return Boolean(date && date.getFullYear() === targetDate.getFullYear() && date.getMonth() === targetDate.getMonth())
}

const monthKey = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}`

const getOrderMonthKey = (order) => {
  const date = parseDate(order.orderTime || order.pickupTime)
  return date ? monthKey(date) : ''
}

const recentMonthKeys = (length = 6) => {
  const months = []
  const now = new Date()
  for (let index = length - 1; index >= 0; index -= 1) {
    const date = new Date(now.getFullYear(), now.getMonth() - index, 1)
    months.push({ key: monthKey(date), label: `${date.getMonth() + 1}月` })
  }
  return months
}

const previousMonthDate = () => {
  const now = new Date()
  return new Date(now.getFullYear(), now.getMonth() - 1, 1)
}

const getTrend = (current, previous, suffix = '') => {
  if (!previous && !current) return { trend: '即時更新', trendDir: 'flat' }
  if (!previous) return { trend: `+${formatNumber(current)}${suffix}`, trendDir: current > 0 ? 'up' : 'flat' }

  const diff = current - previous
  const percent = Math.round((diff / Math.abs(previous)) * 1000) / 10
  if (diff > 0) return { trend: `+${percent}%`, trendDir: 'up' }
  if (diff < 0) return { trend: `${percent}%`, trendDir: 'down' }
  return { trend: '持平', trendDir: 'flat' }
}

const isActiveRentalOrder = (order) => {
  return ['RESERVED', 'PICKED_UP', 'RETURNED', 'OVERDUE', '已預約', '已取車', '待檢查', '已歸還(待檢查)', '逾期未還']
    .includes(getVal(order.orderStatus))
}

const isNotCancelled = (order) => !['CANCELLED', '已取消'].includes(getVal(order.orderStatus))

const isAvailableVehicle = (vehicle) => {
  const statusText = getStatusText(vehicle.status)
  return statusText.includes('AVAILABLE') || statusText.includes('可接單') || statusText.includes('可出租')
}

const isPendingRedemption = (order) => {
  const status = getVal(order.orderStatus || order.status)
  return ['ACTIVE', 'PENDING', '待使用', '待處理'].includes(status)
}

const isPendingViewingAppointment = (appointment) => {
  const status = getVal(appointment.status)
  return ['PENDING', '待處理', '待確認'].includes(status)
}

const isPendingTransferOrder = (order) => ['待處理', '已預訂'].includes(getVal(order.status))

export const useDashboardStore = defineStore('dashboard', {
  state: () => ({
    isLoading: false,
    errorMessage: '',
    lastUpdated: '',

    // --- 第一排：6 張統計卡片 ---
    stats: [
      { label: '會員總數', value: '0', icon: 'fa-users', trend: '等待載入', trendDir: 'flat', colorClass: 'primary' },
      { label: '本月租車訂單', value: '0', icon: 'fa-file-invoice', trend: '等待載入', trendDir: 'flat', colorClass: 'info' },
      { label: '進行中租車', value: '0', icon: 'fa-taxi', trend: '等待載入', trendDir: 'flat', colorClass: 'warning' },
      { label: '本月租車營收', value: 'NT$ 0', icon: 'fa-money-bill-wave', trend: '等待載入', trendDir: 'flat', colorClass: 'success' },
      { label: '可用車輛', value: '0', icon: 'fa-car-side', trend: '等待載入', trendDir: 'flat', colorClass: 'primary' },
      { label: '待處理事項', value: '0', icon: 'fa-list-check', trend: '等待載入', trendDir: 'flat', colorClass: 'danger' }
    ],

    // --- 第二排左側：最近訂單 ---
    recentOrders: [],

    // --- 第二排右側：待辦事項 ---
    todos: [],

    // --- 第三排：圖表資料 ---
    monthlyRevenueTrend: [],
    orderStatusDistribution: []
  }),

  getters: {
    maxMonthlyRevenue: (state) => Math.max(...(state.monthlyRevenueTrend || []).map((item) => item.amount), 1),
    orderStatusTotal: (state) => (state.orderStatusDistribution || []).reduce((sum, item) => sum + item.count, 0)
  },

  actions: {
    // 未來接 API 時替換此方法
    async fetchDashboardData() {
      this.isLoading = true
      this.errorMessage = ''

      const results = await Promise.allSettled([
        rentalOrderAPI.getAll(),
        customerAPI.getAll(),
        vehicleAPI.getAll(),
        api.get('/orders'),
        viewingAppointmentAPI.getAll(),
        api.get(`/transferOrder?_t=${Date.now()}`)
      ])

      const [rentalOrdersResult, customersResult, vehiclesResult, redemptionOrdersResult, viewingAppointmentsResult, transferOrdersResult] = results
      const rentalOrders = resultArray(rentalOrdersResult)
      const customers = resultArray(customersResult)
      const vehicles = resultArray(vehiclesResult)
      const redemptionOrders = resultArray(redemptionOrdersResult)
      const viewingAppointments = resultArray(viewingAppointmentsResult)
      const transferOrders = resultArray(transferOrdersResult)

      const failedCount = results.filter((result) => result.status === 'rejected').length
      if (failedCount > 0) {
        console.warn('Dashboard 部分資料載入失敗', results.filter((result) => result.status === 'rejected'))
        this.errorMessage = `Dashboard 已載入可取得的資料，但有 ${failedCount} 個模組暫時無法取得。`
      }

      const now = new Date()
      const lastMonth = previousMonthDate()
      const currentMonthOrders = rentalOrders.filter((order) => isSameMonth(order.orderTime || order.pickupTime, now))
      const previousMonthOrders = rentalOrders.filter((order) => isSameMonth(order.orderTime || order.pickupTime, lastMonth))
      const currentMonthRevenue = currentMonthOrders.filter(isNotCancelled).reduce((sum, order) => sum + getOrderAmount(order), 0)
      const previousMonthRevenue = previousMonthOrders.filter(isNotCancelled).reduce((sum, order) => sum + getOrderAmount(order), 0)
      const activeRentalOrders = rentalOrders.filter(isActiveRentalOrder)
      const availableVehicles = vehicles.filter(isAvailableVehicle)
      const pendingRedemptions = redemptionOrders.filter(isPendingRedemption)
      const pendingViewingAppointments = viewingAppointments.filter(isPendingViewingAppointment)
      const pendingTransferOrders = transferOrders.filter(isPendingTransferOrder)
      const pendingTotal = pendingRedemptions.length + pendingViewingAppointments.length + pendingTransferOrders.length
      const orderTrend = getTrend(currentMonthOrders.length, previousMonthOrders.length)
      const revenueTrend = getTrend(currentMonthRevenue, previousMonthRevenue)

      this.stats = [
        {
          label: '會員總數',
          value: formatNumber(customers.length),
          icon: 'fa-users',
          trend: 'API 即時',
          trendDir: 'flat',       // up / down / flat
          colorClass: 'primary'
        },
        {
          label: '本月租車訂單',
          value: formatNumber(currentMonthOrders.length),
          icon: 'fa-file-invoice',
          trend: orderTrend.trend,
          trendDir: orderTrend.trendDir,
          colorClass: 'info'
        },
        {
          label: '進行中租車',
          value: formatNumber(activeRentalOrders.length),
          icon: 'fa-taxi',
          trend: '待處理流程',
          trendDir: activeRentalOrders.length > 0 ? 'up' : 'flat',
          colorClass: 'warning'
        },
        {
          label: '本月租車營收',
          value: formatCurrency(currentMonthRevenue),
          icon: 'fa-money-bill-wave',
          trend: revenueTrend.trend,
          trendDir: revenueTrend.trendDir,
          colorClass: 'success'
        },
        {
          label: '可用車輛',
          value: formatNumber(availableVehicles.length),
          icon: 'fa-car-side',
          trend: `共 ${formatNumber(vehicles.length)} 台`,
          trendDir: 'flat',
          colorClass: 'primary'
        },
        {
          label: '待處理事項',
          value: formatNumber(pendingTotal),
          icon: 'fa-list-check',
          trend: pendingTotal > 0 ? '需關注' : '已清空',
          trendDir: pendingTotal > 0 ? 'up' : 'flat',
          colorClass: 'danger'
        }
      ]

      this.recentOrders = [...rentalOrders]
        .sort((a, b) => String(b.orderTime || b.pickupTime || '').localeCompare(String(a.orderTime || a.pickupTime || '')))
        .slice(0, 6)
        .map((order) => ({
          id: `#${order.orderId}`,
          name: order.customer?.custName || order.customerName || '-',
          plate: order.vehicle?.plateNo || order.plateNo || '-',
          pickupTime: formatDateTime(order.pickupTime),
          status: getOrderStatus(order.orderStatus),
          statusClass: getOrderStatusClass(order.orderStatus)
        }))

      const today = todayValue()
      const todayPickupCount = rentalOrders.filter((order) => {
        return ['RESERVED', '已預約'].includes(getVal(order.orderStatus)) && toDateValue(order.pickupTime) === today
      }).length
      const todayReturnCount = rentalOrders.filter((order) => {
        return ['PICKED_UP', '已取車'].includes(getVal(order.orderStatus)) && toDateValue(order.returnTime) === today
      }).length
      const returnedPendingCloseCount = rentalOrders.filter((order) => {
        return ['RETURNED', '待檢查', '已歸還(待檢查)'].includes(getVal(order.orderStatus))
      }).length

      this.todos = [
        { text: `${todayPickupCount} 筆租車訂單今日待取車`, priority: todayPickupCount > 0 ? 'warning' : 'muted', label: '租訂系統', done: todayPickupCount === 0 },
        { text: `${todayReturnCount} 筆租車訂單今日待還車`, priority: todayReturnCount > 0 ? 'warning' : 'muted', label: '租訂系統', done: todayReturnCount === 0 },
        { text: `${returnedPendingCloseCount} 筆已歸還待檢查`, priority: returnedPendingCloseCount > 0 ? 'danger' : 'muted', label: '租訂系統', done: returnedPendingCloseCount === 0 },
        { text: `${pendingViewingAppointments.length} 筆賞車預約待處理`, priority: pendingViewingAppointments.length > 0 ? 'warning' : 'muted', label: '中古車', done: pendingViewingAppointments.length === 0 },
        { text: `${pendingTransferOrders.length} 筆接送訂單待開始`, priority: pendingTransferOrders.length > 0 ? 'warning' : 'muted', label: '專車接送', done: pendingTransferOrders.length === 0 },
        { text: `${pendingRedemptions.length} 筆點數兌換待使用`, priority: pendingRedemptions.length > 0 ? 'warning' : 'muted', label: '點數系統', done: pendingRedemptions.length === 0 }
      ]

      this.monthlyRevenueTrend = recentMonthKeys(6).map((month) => {
        const amount = rentalOrders
          .filter((order) => getOrderMonthKey(order) === month.key)
          .filter(isNotCancelled)
          .reduce((sum, order) => sum + getOrderAmount(order), 0)
        return { ...month, amount, value: formatCurrency(amount) }
      })

      const statusItems = [
        { key: 'RESERVED', label: '已預約', className: 'bg-primary' },
        { key: 'PICKED_UP', label: '已取車', className: 'bg-warning' },
        { key: 'RETURNED', label: '已歸還(待檢查)', className: 'bg-info' },
        { key: 'OVERDUE', label: '逾期未還', className: 'bg-danger' },
        { key: 'CLOSED', label: '已結案', className: 'bg-success' },
        { key: 'CANCELLED', label: '已取消', className: 'bg-secondary' }
      ]

      this.orderStatusDistribution = statusItems.map((item) => ({
        ...item,
        count: rentalOrders.filter((order) => getOrderStatus(order.orderStatus) === item.label || getVal(order.orderStatus) === item.key).length
      }))

      this.lastUpdated = new Date().toLocaleString('zh-TW', { hour12: false })
      this.isLoading = false
    }
  }
})




