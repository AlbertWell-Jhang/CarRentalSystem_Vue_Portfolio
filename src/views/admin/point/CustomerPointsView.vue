<script setup>
import { voucherAPI } from '@/api/point/point_voucher';
import { customerAPI } from '@/api/login/customerAPI';
import { productAPI } from '@/api/point/point_product';
import { pointsHistoryAPI } from '@/api/point/point_history';
import { pointsRuleAPI } from '@/api/point/point_rule';
import { redemptionOrderAPI } from '@/api/point/point_order';
import Breadcrumb from '@/components/common/Breadcrumb.vue'
import { ref, onMounted, watch, computed } from 'vue';
import { useRoute } from 'vue-router'
import AlertToast from '@/components/common/AlertToast.vue';
import { mailAPI } from '@/api/point/point_mail'
import BaseModal from '@/components/common/BaseModal.vue'

const route = useRoute()
const keyword = ref(''); //搜尋輸入框
const customer = ref(null); //客戶資訊
const histories = ref([]); //點數異動列表
const vouchers = ref([]); //票券列表
const isSearched = ref(false);//是否已經搜尋過（控制顯示搜尋前/後的畫面）
const isSelecting = ref(false)

//頁面載入時呼叫，拿全部異動
const fetchHistories = async () => {
    const response = await pointsHistoryAPI.getAll();
    histories.value = response.data.data
}

// 按查詢時呼叫，同時打三支 API
const handleSearch = async () => {
    const customerResponse = await customerAPI.getById(keyword.value);
    // F1 的 Controller 回傳的是 ResponseEntity < CustomerResponseDTO >
    customer.value = customerResponse.data;
    const vouchersResponse = await voucherAPI.getByCustId(keyword.value);
    vouchers.value = vouchersResponse.data.data;
    const historiesResponse = await pointsHistoryAPI.getByCustId(keyword.value);
    histories.value = historiesResponse.data.data;
    isSearched.value = true;
}

const resetSearch = async () => {
    keyword.value = ''
    customer.value = null
    vouchers.value = []
    histories.value = []
    isSearched.value = false
    await fetchHistories()  // 重設後重新載入全部異動
}

//把點數異動紀錄加上+號
const formatPoints = (points) => {
    if (points > 0) return '+' + points
    return String(points)  // 負數本身就有 - 號
}

//根據正負決定顏色
const getPointsColorClass = (points) => {
    if (points > 0) return 'text-success'
    return 'text-danger'
}

//樣式轉換用
function getStatusLabel(status) {
    if (status === 'UNUSED') return '未使用'
    if (status === 'USED') return '已使用'
    if (status === 'EXPIRED') return '已過期'
    return status
}

const getChangeTypeLabel = (changeType) => {
    const map = {
        'RENTAL': '租車累點',
        'TRANSFER': '專車累點',
        'BIRTHDAY': '生日贈點',
        'EXPIRED': '點數過期',
        'REDEMPTION': '兌換消耗',
        'FIRST_RENTAL': '首租獎勵',
        'WELCOME_BONUS': '新會員贈點',
    }
    return map[changeType] || changeType
}


//changeType增加Badge樣式
const getChangeTypeBadgeClass = (changeType) => {
    if (changeType === 'RENTAL' || changeType === 'TRANSFER') {
        return 'badge bg-success'   // 獲得點數 → 綠色
    }
    if (changeType === 'REDEMPTION') {
        return 'badge bg-warning'   // 兌換消耗 → 黃色
    }
    if (changeType === 'EXPIRED') {
        return 'badge bg-danger' // 點數過期 → 灰色
    }
    if (changeType === 'BIRTHDAY') {
        return 'badge bg-orange' // 生日贈點 → 灰色
    }
    return 'badge bg-secondary'
}

// 輸入時動態跳出選項（autocomplete typehead 效果）
const searchResults = ref([])  // 存搜尋結果列表
const showDropdown = ref(false)  // 控制下拉選單顯示

// 監聽 keyword 變化，自動搜尋
watch(keyword, async (newVal) => {
    if (isSelecting.value) return  // 如果正在選擇中，跳過
    if (newVal.trim() === '') {
        searchResults.value = []
        showDropdown.value = false
        return
    }
    const response = await customerAPI.search(newVal)
    searchResults.value = response.data  // 確認 F1 回傳格式
    showDropdown.value = searchResults.value.length > 0
})

// 點擊某個客戶選項
const selectCustomer = async (selectedCust) => {
    isSelecting.value = true  // 設定 flag
    keyword.value = selectedCust.custName
    showDropdown.value = false
    // 直接用選到的 custId 查詢
    // 依序執行（慢）
    // const vouchersResponse = await voucherAPI.getByCustId(selectedCust.custId)
    // const historiesResponse = await pointsHistoryAPI.getByCustId(selectedCust.custId)
    // const customerResponse = await customerAPI.getById(selectedCust.custId)

    // 同時發出（快）
    const [vouchersResponse, historiesResponse, customerResponse] = await Promise.all([
        voucherAPI.getByCustId(selectedCust.custId),
        pointsHistoryAPI.getByCustId(selectedCust.custId),
        customerAPI.getById(selectedCust.custId)
    ])
    vouchers.value = vouchersResponse.data.data
    histories.value = historiesResponse.data.data
    customer.value = selectedCust
    isSearched.value = true
    isSelecting.value = false  // 重設 flag
    // 再打一支 API 拿完整的客戶資料：
    customer.value = customerResponse.data
}


// 表頭欄位排序功能
// 排序狀態
const sortKey = ref('')      // 目前排序的欄位名稱
const sortOrder = ref('asc') // 'asc' 升冪 / 'desc' 降冪

// 點擊表頭時切換排序
const toggleSort = (key) => {
    if (sortKey.value === key) {
        // 同一欄位再點一次，切換升降冪
        sortOrder.value = sortOrder.value === 'asc' ? 'desc' : 'asc'
    } else {
        // 切換到新欄位，預設升冪
        sortKey.value = key
        sortOrder.value = 'asc'
    }
}

// 類別篩選
const changeTypeFilter = ref('')

// 篩選 + 排序後的 histories
const sortedHistories = computed(() => {
    let list = histories.value

    // 先做類別篩選
    if (changeTypeFilter.value !== '') {
        list = list.filter(h => h.changeType === changeTypeFilter.value)
    }

    // 再做排序
    if (!sortKey.value) return list
    return [...list].sort((a, b) => {
        const valA = a[sortKey.value]
        const valB = b[sortKey.value]
        if (valA === null || valA === undefined) return 1
        if (valB === null || valB === undefined) return -1
        if (typeof valA === 'string') {
            return sortOrder.value === 'asc'
                ? valA.localeCompare(valB)
                : valB.localeCompare(valA)
        }
        return sortOrder.value === 'asc' ? valA - valB : valB - valA
    })
})


// 轉換時間格式
const formatDateTime = (timeStr) => {
    if (!timeStr) return '-'
    return timeStr.slice(0, 19).replace('T', ' ')
}


//===================所有點數效期紀錄=========================
// 點數效期：依 expireTime 分組，同一天到期的點數合併加總
const expiryRecords = computed(() => {
    const grouped = {}

    // 只取 availablePoints > 0 的紀錄（有效點數）
    histories.value
        .filter(h => h.availablePoints > 0)
        .forEach(h => {
            // 取到期日的前 10 個字元（2027-01-01）當作 key
            const dateKey = h.expireTime?.slice(0, 10)
            if (!dateKey) return

            // 如果這個日期還沒有，建立一個新的群組
            if (!grouped[dateKey]) {
                grouped[dateKey] = { expireTime: dateKey, totalPoints: 0 }
            }
            // 把這筆的 availablePoints 加進對應日期的 totalPoints
            grouped[dateKey].totalPoints += h.availablePoints
        })

    // 轉成陣列，按到期日從近到遠排序
    return Object.values(grouped).sort((a, b) =>
        new Date(a.expireTime) - new Date(b.expireTime)
    )
})
// 搜尋客戶 → histories 更新 → expiryRecords 自動重新計算 → 依到期日分組合併 → template 顯示


// 票券狀態 badge 顏色
function getStatusBadgeClass(status) {
    if (status === 'UNUSED') return 'badge bg-primary'
    if (status === 'USED') return 'badge bg-success'
    if (status === 'EXPIRED') return 'badge bg-gray'
    return 'badge bg-secondary'
}


// ── 票券 Tab 篩選 ──
const voucherTab = ref('ALL') // ALL / UNUSED / USED / EXPIRED

// const filteredVouchers = computed(() => {
//     if (voucherTab.value === 'ALL') return vouchers.value
//     return vouchers.value.filter(v => v.status === voucherTab.value)
// })

//用 redemptionOrder.createTime 降冪排序，最新兌換的排最前面。
const filteredVouchers = computed(() => {
    let list = voucherTab.value === 'ALL'
        ? vouchers.value
        : vouchers.value.filter(v => v.status === voucherTab.value)

    return [...list].sort((a, b) =>
        // new Date(b.redemptionOrder?.createTime) - new Date(a.redemptionOrder?.createTime)
        new Date(b.redemptionOrder?.createTime || 0) - new Date(a.redemptionOrder?.createTime || 0)
        //| 0 代表如果前端沒有取得對應的訂單時間（為 null 或 undefined），會自動以 0（即 Unix 紀元時間：1970-01-01）作為備用時間進行相減排序，這可有效防止 Invalid Date - Invalid Date = NaN 導致排序功能壞掉。
    )
})

// ── CSV 匯出通用函式 ──
const exportCSV = (filename, headers, rows) => {
    const BOM = '\uFEFF' // 讓 Excel 正確顯示中文
    const headerRow = headers.join(',')
    const dataRows = rows.map(r => r.map(cell => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(','))
    const csv = BOM + [headerRow, ...dataRows].join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    a.click()
    URL.revokeObjectURL(url)
}

// 匯出票券列表
const exportVouchers = () => {
    exportCSV(
        `兌換券列表_${customer.value?.custName}.csv`,
        ['兌換券號碼', '商品名稱', '狀態', '花費點數', '到期日'],
        filteredVouchers.value.map(v => [
            v.voucherCode,
            v.redemptionOrder?.product?.productName,
            getStatusLabel(v.status),
            v.redemptionOrder?.pointsSpent / v.redemptionOrder?.productQuantity,
            v.expiryDate?.slice(0, 10)
        ])
    )
}

// 匯出點數效期
const exportExpiry = () => {
    exportCSV(
        `點數效期_${customer.value?.custName}.csv`,
        ['到期日', '剩餘可用點數'],
        expiryRecords.value.map(r => [r.expireTime, r.totalPoints])
    )
}

// 匯出點數異動紀錄
const exportHistories = () => {
    exportCSV(
        `點數異動紀錄_${customer.value?.custName}.csv`,
        ['時間', '類型', '異動點數', '餘額', '備註'],
        histories.value.map(h => [
            formatDateTime(h.createTime),
            getChangeTypeLabel(h.changeType),
            formatPoints(h.pointsChange),
            h.remainPoints,
            h.notes
        ])
    )
}


// 點數異動紀錄：篩選與排序（搜尋後畫面專用）
const historyFilter = ref('')       // 類別篩選
const historySortOrder = ref('desc') // 時間排序：desc = 最新在前

const filteredHistories = computed(() => {
    let list = histories.value
    if (historyFilter.value !== '') {
        list = list.filter(h => h.changeType === historyFilter.value)
    }
    return [...list].sort((a, b) => {
        const diff = new Date(b.createTime) - new Date(a.createTime)
        return historySortOrder.value === 'desc' ? diff : -diff
    })
})

// 點數效期最大值（用來算 progress bar 百分比）
const maxExpiryPoints = computed(() =>
    Math.max(...expiryRecords.value.map(r => r.totalPoints), 1)
)

// 點數效期顯示模式，
const expiryViewMode = ref('table') // 'progress' / 'table'


// ── 寄送對帳單 Modal ──
const showMailModal = ref(false)
const mailDays = ref(30)
const isSending = ref(false)
const toast = ref(null)

const sendStatement = async () => {
    isSending.value = true
    try {
        await mailAPI.sendPointsStatement(customer.value.custId, mailDays.value)
        showMailModal.value = false
        toast.value?.show(`對帳單已寄送至 ${customer.value.custEmail}`, 'success', 4000)
    } catch (error) {
        toast.value?.show('寄送失敗，請稍後再試', 'danger', 3000)
    } finally {
        isSending.value = false
    }
}


onMounted(async () => {
    // 如果網址有帶 custId（例如從兌換訂單頁點過來），直接查詢該客戶
    if (route.query.custId) {
        await selectCustomer({ custId: Number(route.query.custId) })
    } else {
        await fetchHistories();
    }
})

</script>

<template>
    <div>
        <!-- 返回INDEX麵包屑 -->
        <div class="mb-3">
            <Breadcrumb :items="[
                { label: '首頁', to: '/employee' },
                { label: '點數系統', to: '/point' },
                { label: '會員點數查詢' }
            ]" />
        </div>

        <!-- 標題 -->
        <div class="d-flex justify-content-between align-items-center mb-4">
            <h3 class="mb-0 fw-bold">會員點數查詢</h3>
        </div>

        <!-- 搜尋列 -->
        <div class="d-flex gap-2 mb-3 position-relative">
            <div class="position-relative flex-grow-1">
                <input type="text" class="form-control" placeholder="輸入會員 ID 或姓名" v-model="keyword" />
                <!-- 下拉選單 -->
                <div v-if="showDropdown" class="position-absolute w-100 bg-white border rounded-3 shadow-sm"
                    style="top: 100%; left: 0; z-index: var(--z-index-dropdown); margin-top: 4px;">
                    <div v-for="cust in searchResults" :key="cust.custId"
                        class="px-3 py-2 d-flex justify-content-between align-items-center"
                        style="cursor: pointer; font-size: var(--text-sm);" @click="selectCustomer(cust)"
                        @mouseover="$event.currentTarget.style.backgroundColor = 'var(--color-primary-light)'"
                        @mouseleave="$event.currentTarget.style.backgroundColor = ''">
                        <span class="fw-bold">{{ cust.custName }}</span>
                        <code>ID: {{ cust.custId }}</code>
                    </div>
                </div>
            </div>
            <button class="btn btn-outline-secondary text-nowrap" @click="resetSearch">重設</button>
        </div>

        <!-- 搜尋前：顯示最近點數異動（全部會員） -->
        <div v-if="!isSearched">
            <div class="d-flex align-items-center justify-content-between mb-2">
                <div class="customer-section-label">
                    <span class="text-caption">最近點數異動</span>
                </div>
                <!-- 類別篩選下拉 -->
                <select class="form-select w-auto" style="font-size: var(--text-sm);" v-model="changeTypeFilter">
                    <option value="">所有類型</option>
                    <option value="RENTAL">租車累點</option>
                    <option value="TRANSFER">專車累點</option>
                    <option value="BIRTHDAY">生日贈送</option>
                    <option value="EXPIRED">點數過期</option>
                    <option value="REDEMPTION">兌換消耗</option>
                    <option value="FIRST_RENTAL">首租獎勵</option>
                    <option value="WELCOME_BONUS">新會員贈點</option>
                </select>
            </div>

            <div class="bg-white border rounded-4 shadow-sm overflow-hidden mb-4">
                <div class="scroll-table-container" style="max-height: 400px; overflow-y: auto;">
                    <table class="table table-hover align-middle text-nowrap mb-0">
                        <thead class="sticky-thead">
                            <tr>
                                <th @click="toggleSort('recordId')" class="sort-th">
                                    <div class="d-flex align-items-center gap-1">
                                        紀錄編號
                                        <span class="sort-icon" :class="{ active: sortKey === 'recordId' }">
                                            <span class="sort-asc"
                                                :class="{ on: sortKey === 'recordId' && sortOrder === 'asc' }">▲</span>
                                            <span class="sort-desc"
                                                :class="{ on: sortKey === 'recordId' && sortOrder === 'desc' }">▼</span>
                                        </span>
                                    </div>
                                </th>
                                <th @click="toggleSort('custId')" class="sort-th">
                                    <div class="d-flex align-items-center gap-1">
                                        客戶編號
                                        <span class="sort-icon" :class="{ active: sortKey === 'custId' }">
                                            <span class="sort-asc"
                                                :class="{ on: sortKey === 'custId' && sortOrder === 'asc' }">▲</span>
                                            <span class="sort-desc"
                                                :class="{ on: sortKey === 'custId' && sortOrder === 'desc' }">▼</span>
                                        </span>
                                    </div>
                                </th>
                                <th @click="toggleSort('custName')" class="sort-th">
                                    <div class="d-flex align-items-center gap-1">
                                        客戶姓名
                                        <span class="sort-icon" :class="{ active: sortKey === 'custName' }">
                                            <span class="sort-asc"
                                                :class="{ on: sortKey === 'custName' && sortOrder === 'asc' }">▲</span>
                                            <span class="sort-desc"
                                                :class="{ on: sortKey === 'custName' && sortOrder === 'desc' }">▼</span>
                                        </span>
                                    </div>
                                </th>
                                <th>異動類型</th>
                                <th @click="toggleSort('pointsChange')" class="sort-th text-end">
                                    <div class="d-flex align-items-center justify-content-end gap-1">
                                        異動點數
                                        <span class="sort-icon" :class="{ active: sortKey === 'pointsChange' }">
                                            <span class="sort-asc"
                                                :class="{ on: sortKey === 'pointsChange' && sortOrder === 'asc' }">▲</span>
                                            <span class="sort-desc"
                                                :class="{ on: sortKey === 'pointsChange' && sortOrder === 'desc' }">▼</span>
                                        </span>
                                    </div>
                                </th>
                                <th @click="toggleSort('remainPoints')" class="sort-th text-end">
                                    <div class="d-flex align-items-center justify-content-end gap-1">
                                        剩餘點數
                                        <span class="sort-icon" :class="{ active: sortKey === 'remainPoints' }">
                                            <span class="sort-asc"
                                                :class="{ on: sortKey === 'remainPoints' && sortOrder === 'asc' }">▲</span>
                                            <span class="sort-desc"
                                                :class="{ on: sortKey === 'remainPoints' && sortOrder === 'desc' }">▼</span>
                                        </span>
                                    </div>
                                </th>
                                <th class="ps-5">備註</th>
                                <th @click="toggleSort('createTime')" class="sort-th">
                                    <div class="d-flex align-items-center gap-1">
                                        建立時間
                                        <!-- 排序 -->
                                        <span class="sort-icon" :class="{ active: sortKey === 'createTime' }">
                                            <span class="sort-asc"
                                                :class="{ on: sortKey === 'createTime' && sortOrder === 'asc' }">▲</span>
                                            <span class="sort-desc"
                                                :class="{ on: sortKey === 'createTime' && sortOrder === 'desc' }">▼</span>
                                        </span>
                                    </div>
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr v-for="history in sortedHistories" :key="history.recordId">
                                <td><code>{{ history.recordId }}</code></td>
                                <td class="fw-bold text-primary">{{ history.custId }}</td>
                                <td class="fw-bold text-primary" style="cursor: pointer;"
                                    @click="selectCustomer({ custId: history.custId, custName: history.custName })">
                                    {{ history.custName }}
                                </td>
                                <td><span :class="getChangeTypeBadgeClass(history.changeType)">{{
                                    getChangeTypeLabel(history.changeType) }}</span></td>
                                <td class="text-end fw-bold" :class="getPointsColorClass(history.pointsChange)">
                                    {{ formatPoints(history.pointsChange) }}
                                </td>
                                <td class="fw-bold text-end text-primary">{{ history.remainPoints }}</td>
                                <td class="ps-5 text-primary" style="font-size: var(--text-sm);">{{ history.notes }}
                                </td>
                                <td style="font-size: var(--text-sm); ">{{
                                    formatDateTime(history.createTime) }}</td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            </div>
        </div>

        <!-- 搜尋後：顯示以下內容 -->
        <div v-if="isSearched">

            <!-- ── 會員名片卡片 ── -->
            <div class="bg-white border rounded-4 shadow-sm p-4 mb-4 position-relative">
                <div class="d-flex align-items-center gap-4 position-relative">

                    <!-- 左側：頭像 + 詳細資訊 -->
                    <div class="d-flex align-items-center gap-3 flex-grow-1">
                        <!-- 頭像圓圈：取姓名第一個字 -->
                        <div class="rounded-circle d-flex align-items-center justify-content-center flex-shrink-0"
                            style="width: 64px; height: 64px; background: var(--color-primary); color: white; font-size: var(--text-2xl); font-weight: var(--font-bold);">
                            {{ customer.custName?.charAt(0) }}
                        </div>
                        <!-- 文字資訊：兩欄排列 -->
                        <div class="flex-grow-1">
                            <div class="d-flex align-items-center justify-content-between mb-2">
                                <p class="fw-bold mb-0" style="font-size: var(--text-xl);">{{ customer.custName }}</p>
                                <button class="btn btn-outline-primary btn-sm" @click="showMailModal = true">
                                    <i class="fa-solid fa-envelope me-1"></i>寄送點數對帳單
                                </button>
                            </div>
                            <div class="row g-1" style="font-size: var(--text-sm); color: var(--color-text-secondary);">
                                <div class="col-6">
                                    <i class="fa-solid fa-phone me-1"></i>{{ customer.custPhone }}
                                </div>
                                <div class="col-6">
                                    <i class="fa-solid fa-envelope me-1"></i>{{ customer.custEmail }}
                                </div>
                                <div class="col-6">
                                    <i class="fa-solid fa-location-dot me-1"></i>{{ customer.custAddress }}
                                </div>
                                <div class="col-6">
                                    <i class="fa-solid fa-id-card me-1"></i>駕照：{{ customer.custLicense }}（效期 {{
                                        customer.custLicenseExpiry?.slice(0, 10) }}）
                                </div>
                                <div class="col-6">
                                    <i class="fa-solid fa-circle-check me-1"></i>狀態：{{ customer.custStatus }}
                                </div>
                                <div class="col-6">
                                    <code>ID: {{ customer.custId }}</code>
                                </div>
                            </div>

                        </div>

                    </div>


                    <!-- 垂直分隔線 -->
                    <div style="width: 1px; align-self: stretch; background: var(--color-border);"></div>

                    <!-- 右側：點數區塊 -->
                    <div class="d-flex gap-3 flex-shrink-0">
                        <!-- 目前點數 -->
                        <div class="rounded-3 p-3 text-center"
                            style="background-color: var(--color-primary-light); border: 1px solid var(--color-primary-border-light); min-width: 130px;">
                            <p class="text-caption mb-1">目前點數</p>
                            <p class="mb-0"
                                style="font-size: var(--text-3xl); color: var(--color-primary); font-weight: var(--font-bold);">
                                {{ customer.currentPoints?.toLocaleString() }}
                            </p>
                            <p class="text-caption mb-0" style="color: var(--color-primary);">pt</p>
                        </div>
                        <!-- 累積總點數 -->
                        <div class="rounded-3 p-3 text-center"
                            style="background-color: var(--color-bg-sunken); border: 1px solid var(--color-border); min-width: 130px;">
                            <p class="text-caption mb-1">累積總點數</p>
                            <p class="mb-0"
                                style="font-size: var(--text-3xl); color: var(--color-text-primary); font-weight: var(--font-bold);">
                                {{ customer.totalAccumulated?.toLocaleString() }}
                            </p>
                            <p class="text-caption mb-0">pt</p>
                        </div>
                    </div>


                </div>

            </div>

            <!-- ── 上段：票券列表 + 點數效期 並排 ── -->
            <div class="row g-3 mb-4" style="height: 420px;">

                <!-- 票券列表（左，佔 7 欄） -->
                <div class="col-md-7">
                    <div class="bg-white border rounded-4 p-4 h-100 d-flex flex-column">
                        <div class="d-flex justify-content-between align-items-center mb-3">
                            <h6 class="fw-semibold mb-0">兌換券列表</h6>
                            <span class="badge bg-primary me-auto ms-2">{{ filteredVouchers.length }} 張</span>
                            <div class="d-flex align-items-center gap-2">
                                <button class="btn btn-outline-primary btn-sm" @click="exportVouchers">
                                    <i class="fa-solid fa-file-csv me-1"></i>匯出
                                </button>
                            </div>
                        </div>
                        <!-- Tab 篩選 -->
                        <div class="voucher-tabs mb-3">
                            <button class="voucher-tab" :class="{ active: voucherTab === 'ALL' }"
                                @click="voucherTab = 'ALL'">
                                全部 <span class="voucher-tab-count">({{ vouchers.length }})</span>
                            </button>
                            <button class="voucher-tab" :class="{ active: voucherTab === 'UNUSED' }"
                                @click="voucherTab = 'UNUSED'">
                                未使用 <span class="voucher-tab-count">({{vouchers.filter(v => v.status ===
                                    'UNUSED').length}})</span>
                            </button>
                            <button class="voucher-tab" :class="{ active: voucherTab === 'USED' }"
                                @click="voucherTab = 'USED'">
                                已使用 <span class="voucher-tab-count">({{vouchers.filter(v => v.status === 'USED').length
                                    }})</span>
                            </button>
                            <button class="voucher-tab" :class="{ active: voucherTab === 'EXPIRED' }"
                                @click="voucherTab = 'EXPIRED'">
                                已過期 <span class="voucher-tab-count">({{vouchers.filter(v => v.status ===
                                    'EXPIRED').length}})</span>
                            </button>
                        </div>
                        <div class="scroll-table-container" style="flex: 1; min-height: 0;">
                            <table class="table table-hover align-middle text-nowrap mb-0 compact-table">
                                <thead class="sticky-thead">
                                    <tr>
                                        <th>票券號碼</th>
                                        <th>商品名稱</th>
                                        <th>狀態</th>
                                        <th class="text-end">花費點數</th>
                                        <th>到期日</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    <tr v-for="voucher in filteredVouchers" :key="voucher.voucherId"
                                        style="cursor: pointer;" @click="voucher.status === 'UNUSED'
                                            ? $router.push(`/point/verify?voucherCode=${voucher.voucherCode}`)
                                            : $router.push(`/point/vouchers?voucherCode=${voucher.voucherCode}`)">
                                        <td><code>{{ voucher.voucherCode }}</code></td>
                                        <td class="fw-bold">{{ voucher.redemptionOrder?.product?.productName }}</td>
                                        <td>
                                            <span :class="getStatusBadgeClass(voucher.status)">
                                                {{ getStatusLabel(voucher.status) }}
                                            </span>
                                        </td>
                                        <td class="text-end fw-bold">
                                            {{ voucher.redemptionOrder?.pointsSpent /
                                                voucher.redemptionOrder?.productQuantity }} pt
                                        </td>
                                        <td style="color: var(--color-text-secondary); font-size: var(--text-sm);">
                                            {{ voucher.expiryDate?.slice(0, 10) }}
                                        </td>
                                    </tr>
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>

                <!-- 點數效期（右，佔 5 欄） -->
                <div class="col-md-5">
                    <div class="bg-white border rounded-4 p-4 h-100 d-flex flex-column">
                        <div class="d-flex justify-content-between align-items-center mb-3">
                            <h6 class="fw-semibold mb-0">即將到期點數</h6>
                            <span class="badge bg-primary me-auto ms-2">{{ expiryRecords.length }} 筆</span>
                            <div class="d-flex align-items-center gap-2">
                                <!-- 切換顯示模式 -->
                                <div class="btn-group ">
                                    <button @click="expiryViewMode = 'table'"
                                        :class="expiryViewMode === 'table' ? 'btn btn-primary btn-sm' : 'btn btn-outline-primary btn-sm'">
                                        <i class="fa-solid fa-table-list"></i>
                                    </button>
                                    <button @click="expiryViewMode = 'progress'"
                                        :class="expiryViewMode === 'progress' ? 'btn btn-primary btn-sm' : 'btn btn-outline-primary btn-sm'">
                                        <i class="fa-solid fa-chart-bar"></i>
                                    </button>
                                </div>
                                <button class="btn btn-outline-primary btn-sm" @click="exportExpiry">
                                    <i class="fa-solid fa-file-csv me-1"></i>匯出
                                </button>
                            </div>
                        </div>
                        <div class="scroll-table-container" style="flex: 1; min-height: 0;">
                            <!-- Progress Bar 模式 -->
                            <div v-if="expiryViewMode === 'progress'">
                                <div v-for="record in expiryRecords" :key="record.expireTime" class="mb-3 px-1"
                                    style="cursor: pointer;"
                                    @click="$router.push(`/point/histories?expireDate=${record.expireTime}&custId=${customer.custId}`)">
                                    <div class="d-flex justify-content-between mb-1" style="font-size: var(--text-sm);">
                                        <span style="color: var(--color-text-secondary);">{{ record.expireTime }}</span>
                                        <span class="fw-bold" style="color: var(--color-primary);">
                                            {{ record.totalPoints.toLocaleString() }} 點
                                        </span>
                                    </div>
                                    <div class="progress" style="height: 8px; border-radius: var(--radius-full);">
                                        <div class="progress-bar" role="progressbar"
                                            :style="`width: ${Math.round(record.totalPoints / maxExpiryPoints * 100)}%; background-color: var(--color-primary);`">
                                        </div>
                                    </div>
                                </div>
                            </div>
                            <!-- 表格模式 -->
                            <table v-else class="table table-hover align-middle mb-0 compact-table">
                                <thead class="sticky-thead">
                                    <tr>
                                        <th>到期日</th>
                                        <th class="text-end">剩餘可用點數</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    <tr v-for="record in expiryRecords" :key="record.expireTime"
                                        style="cursor: pointer;"
                                        @click="$router.push(`/point/histories?expireDate=${record.expireTime}&custId=${customer.custId}`)">
                                        <td>{{ record.expireTime }}</td>
                                        <td class="text-end fw-bold" style="color: var(--color-primary);">
                                            {{ record.totalPoints.toLocaleString() }} 點
                                        </td>
                                    </tr>
                                </tbody>
                            </table>
                            <div v-if="expiryRecords.length === 0" class="text-center py-3 text-secondary">
                                目前沒有有效點數
                            </div>
                        </div>
                    </div>
                </div>

            </div>

            <!-- ── 下段：點數異動紀錄（全寬） ── -->
            <div class="bg-white border rounded-4 p-4 mb-4">
                <div class="d-flex justify-content-between align-items-center mb-3">
                    <h6 class="fw-semibold mb-0">點數異動紀錄</h6>
                    <span class="badge bg-primary me-auto ms-2">{{ filteredHistories.length }} 筆</span>
                    <div class="d-flex align-items-center gap-2">
                        <!-- 類別篩選 -->
                        <select class="form-select form-select-sm w-auto" v-model="historyFilter">
                            <option value="">所有類型</option>
                            <option value="RENTAL">租車累點</option>
                            <option value="TRANSFER">專車累點</option>
                            <option value="BIRTHDAY">生日贈點</option>
                            <option value="EXPIRED">點數過期</option>
                            <option value="REDEMPTION">兌換消耗</option>
                            <option value="FIRST_RENTAL">首租獎勵</option>
                            <option value="WELCOME_BONUS">新會員贈點</option>
                        </select>
                        <!-- 時間排序 -->
                        <select class="form-select form-select-sm w-auto" v-model="historySortOrder">
                            <option value="desc">最新在前</option>
                            <option value="asc">最舊在前</option>
                        </select>
                        <!-- 有篩選才顯示重設按鈕 -->
                        <button v-if="historyFilter" class="btn btn-outline-secondary btn-sm"
                            @click="historyFilter = ''">
                            重設篩選
                        </button>
                        <button class="btn btn-outline-primary btn-sm" @click="exportHistories">
                            <i class="fa-solid fa-file-csv me-1"></i>匯出
                        </button>

                    </div>
                </div>
                <div class="scroll-table-container" style="flex: 1; min-height: 320px; max-height: 320px;">
                    <table class="table table-hover align-middle mb-0 compact-table">
                        <thead class="sticky-thead">
                            <tr>
                                <th>時間</th>
                                <th>類型</th>
                                <th class="text-end">異動點數</th>
                                <th class="text-end">餘額</th>
                                <th class="ps-5">備註</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr v-for="history in filteredHistories" :key="history.recordId" style="cursor: pointer;"
                                @click="historyFilter = history.changeType">
                                <td style="color: var(--color-text-secondary); font-size: var(--text-sm);">
                                    {{ formatDateTime(history.createTime) }}
                                </td>
                                <td>
                                    <span :class="getChangeTypeBadgeClass(history.changeType)">
                                        {{ getChangeTypeLabel(history.changeType) }}
                                    </span>
                                </td>
                                <td class="text-end fw-bold" :class="getPointsColorClass(history.pointsChange)">
                                    {{ formatPoints(history.pointsChange) }}
                                </td>
                                <td class="text-end" style="color: var(--color-text-secondary);">
                                    {{ history.remainPoints }} pt
                                </td>
                                <td class="ps-5" style="font-size: var(--text-sm); color: var(--color-text-secondary);">
                                    {{ history.notes }}
                                </td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            </div>

        </div>

    </div>

    <!-- 寄送對帳單 Modal -->
    <BaseModal :isVisible="showMailModal" title="寄送點數對帳單" size="sm" @close="showMailModal = false">
        <template #body>
            <div class="py-2">
                <p class="text-secondary mb-3" style="font-size: var(--text-sm);">
                    將寄送點數異動明細至 <strong>{{ customer?.custEmail }}</strong>
                </p>
                <div class="mb-3">
                    <label class="form-label fw-semibold" style="font-size: var(--text-sm);">查詢區間</label>
                    <select class="form-select" v-model="mailDays">
                        <option :value="7">近 7 天</option>
                        <option :value="30">近 30 天</option>
                        <option :value="90">近 90 天</option>
                    </select>
                </div>
            </div>
        </template>
        <template #footer>
            <button class="btn btn-outline-secondary" @click="showMailModal = false">取消</button>
            <button class="btn btn-primary" :disabled="isSending" @click="sendStatement">
                <span v-if="isSending">寄送中...</span>
                <span v-else><i class="fa-solid fa-paper-plane me-1"></i>確認寄送</span>
            </button>
        </template>
    </BaseModal>

    <AlertToast ref="toast" />
</template>

<style scoped>
.customer-section-label {
    display: flex;
    align-items: center;
    gap: var(--space-2);
}

.customer-section-label::before {
    content: '';
    display: inline-block;
    width: 3px;
    height: 14px;
    background-color: var(--color-primary);
    border-radius: var(--radius-full);
}

/* 排序樣式 */
.sort-th {
    cursor: pointer;
    user-select: none;
}

.sort-th:hover {
    background-color: var(--color-primary-light);
}

.sort-icon {
    display: inline-flex;
    flex-direction: column;
    font-size: 8px;
    line-height: 1;
    gap: 1px;
    color: var(--color-gray-300);
}

.sort-asc,
.sort-desc {
    display: block;
    transition: color var(--transition-fast);
}

.sort-asc.on {
    color: var(--color-primary);
}

.sort-desc.on {
    color: var(--color-primary);
}


/* 從 PointIndexView 借用：固定高度捲動表格 */
.scroll-table-container {
    max-height: 280px;
    overflow-y: auto;
    border-radius: 0 0 var(--radius-lg) var(--radius-lg);
}

.scroll-table-container::-webkit-scrollbar {
    width: 8px;
}

.scroll-table-container::-webkit-scrollbar-track {
    background: transparent;
}

.scroll-table-container::-webkit-scrollbar-thumb {
    background: var(--color-gray-300);
    border-radius: var(--radius-full);
}

.sticky-thead th {
    position: sticky;
    top: 0;
    z-index: 1;
    background-color: var(--color-gray-100) !important;
}

.compact-table td,
.compact-table th {
    padding: 0.5rem 0.75rem;
    font-size: var(--text-sm);
}


/* 票券 Tab */
.voucher-tabs {
    display: flex;
    gap: var(--space-4);
    border-bottom: 1px solid var(--color-border);
}

.voucher-tab {
    background: none;
    border: none;
    padding: var(--space-1) 0;
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
    cursor: pointer;
    border-bottom: 2px solid transparent;
    margin-bottom: -1px;
    transition: all var(--transition-fast);
}

.voucher-tab:hover {
    color: var(--color-primary);
}

.voucher-tab.active {
    color: var(--color-primary);
    font-weight: var(--font-semibold);
    border-bottom-color: var(--color-primary);
}

.voucher-tab-count {
    color: var(--color-text-muted);
    font-size: var(--text-xs);
}
</style>