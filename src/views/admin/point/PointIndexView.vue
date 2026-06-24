<script setup>
import { ref, computed, onMounted } from 'vue'
import { RouterLink } from 'vue-router'
import { pointsHistoryAPI } from '@/api/point/point_history'
import { voucherAPI } from '@/api/point/point_voucher'
import { redemptionOrderAPI } from '@/api/point/point_order'
import EmptyState from '@/components/common/EmptyState.vue'
import Breadcrumb from '@/components/common/Breadcrumb.vue'

// ── 資料 ──
const histories = ref([])
const vouchers = ref([])
const orders = ref([])

// ── 統計計算 ──

// 本月發出點數（pointsChange > 0 的加總）
const monthlyIssued = computed(() => {
    const now = new Date()
    return histories.value
        .filter(h => {
            const d = new Date(h.createTime)
            return d.getFullYear() === now.getFullYear() &&
                d.getMonth() === now.getMonth() &&
                h.pointsChange > 0
        })
        .reduce((sum, h) => sum + h.pointsChange, 0)
})

// 本月消耗點數（REDEMPTION 類型的加總，取絕對值）
const monthlyRedeemed = computed(() => {
    const now = new Date()
    return histories.value
        .filter(h => {
            const d = new Date(h.createTime)
            return d.getFullYear() === now.getFullYear() &&
                d.getMonth() === now.getMonth() &&
                h.changeType === 'REDEMPTION'
        })
        .reduce((sum, h) => sum + Math.abs(h.pointsChange), 0)
})

// 待使用兌換券張數
const unusedVoucherCount = computed(() =>
    vouchers.value.filter(v => v.status === 'UNUSED').length
)

// 本月新增兌換訂單數
const monthlyOrderCount = computed(() => {
    const now = new Date()
    return orders.value.filter(o => {
        const d = new Date(o.createTime)
        return d.getFullYear() === now.getFullYear() &&
            d.getMonth() === now.getMonth()
    }).length
})

// 近期兌換訂單（最新 5 筆）
// 原本的 slice(0, 5) 沒有排序，順序依賴 API 回傳，不保證最新在前
// 改成先按 createTime 降冪排序，再取前 5 筆，確保永遠顯示最新的
const recentOrders = computed(() =>
    [...orders.value]
        // 展開運算子 [...] 是為了不直接修改原始陣列
        // sort() 會就地修改陣列，所以要先複製一份
        // .sort((a, b) => new Date(b.createTime) - new Date(a.createTime))
        .sort((a, b) => new Date(b.createTime || 0) - new Date(a.createTime || 0))

)
// =================近期點數異動=================

// 時間範圍選項，單位是「天」
// 預設值 10 = 近 10 天
const historyDays = ref(10)


// 根據 historyDays 篩選出對應天數內的異動紀錄
// .slice(0, 8) 限制最多顯示 8 筆，其餘引導到查看全部
const recentHistories = computed(() => {
    const cutoff = new Date()
    // setDate(今天 - historyDays) → 算出 N 天前的日期
    cutoff.setDate(cutoff.getDate() - historyDays.value)
    return histories.value
        // .filter(h => new Date(h.createTime) >= cutoff)
        .filter(h => new Date(h.createTime || 0) >= cutoff)
        // 依建立時間降冪排序（最新的在最上面）
        // .sort((a, b) => new Date(b.createTime) - new Date(a.createTime))
        .sort((a, b) => new Date(b.createTime || 0) - new Date(a.createTime || 0))
    //安全防護，避免傳入null的時間
})



// 點數異動類型對照表：英文 enum → 中文標籤
// 和 pointsTypeData 裡的 typeMap 一致，集中定義方便日後維護
const changeTypeMap = {
    'RENTAL': '租車累點',
    'TRANSFER': '專車累點',
    'BIRTHDAY': '生日贈點',
    'WELCOME_BONUS': '新會員贈點',
    'FIRST_RENTAL': '首租獎勵',
    'REDEMPTION': '兌換消耗',
    'EXPIRED': '點數過期'
}


const getChangeTypeBadgeClass = (changeType) => {
    if (changeType === 'RENTAL') return 'badge bg-primary'
    if (changeType === 'TRANSFER') return 'badge bg-info text-dark'
    if (changeType === 'BIRTHDAY') return 'badge bg-success'
    if (changeType === 'WELCOME_BONUS') return 'badge bg-success'
    if (changeType === 'FIRST_RENTAL') return 'badge bg-warning text-dark'
    if (changeType === 'REDEMPTION') return 'badge bg-danger'
    if (changeType === 'EXPIRED') return 'badge bg-secondary'
    return 'badge bg-secondary'
}


//==============即將到期點數紀錄=====================
// 即將到期點數警示（30 天內，依客戶分組）
const expiringCustomers = computed(() => {
    // 取得今天和 30 天後的日期，用來篩選即將到期的點數
    const now = new Date()
    const thirtyDaysLater = new Date()
    thirtyDaysLater.setDate(now.getDate() + 30)

    // grouped 是一個物件，key 是 custId，value 是該客戶的到期點數摘要
    const grouped = {}

    histories.value
        // 篩選條件：availablePoints > 0（還有可用點數）且 expireTime 在 30 天內
        .filter(h => {
            if (!h.availablePoints || h.availablePoints <= 0) return false
            const expiry = new Date(h.expireTime)
            return expiry >= now && expiry <= thirtyDaysLater
        })
        // 依 custId 分組，同一個客戶的即將到期點數加總
        .forEach(h => {
            if (!grouped[h.custId]) {
                // 第一次遇到這個客戶，建立新的群組
                grouped[h.custId] = {
                    custId: h.custId,
                    custName: h.custName,
                    totalExpiring: 0,           // 該客戶即將到期的點數加總
                    nearestExpiry: h.expireTime?.slice(0, 10)  // 最近的到期日
                }
            }
            // 把這筆的 availablePoints 加進該客戶的加總
            grouped[h.custId].totalExpiring += h.availablePoints
        })

    // Object.values() 把物件轉成陣列，再按最近到期日升冪排序（最快到期的排最上面）
    return Object.values(grouped).sort((a, b) =>
        // new Date(a.nearestExpiry) - new Date(b.nearestExpiry)
        //安全防護，防止傳入null的日期
        new Date(a.nearestExpiry || 0) - new Date(b.nearestExpiry || 0)
    )

})
/*
1. grouped[h.custId]
用 custId 當 key，把同一個客戶的資料放在同一個格子裡，這就是「分組」。
2. Object.values(grouped)
grouped 是物件，不是陣列，v -for 不能直接用。
Object.values() 把物件的所有值取出來變成陣列。
3..sort((a, b) => new Date(a) - new Date(b))
日期字串相減會自動轉成毫秒數，結果是正數代表 a 在 b 後面，負數代表 a 在 b 前面，升冪排序。
*/

// 導覽卡片
const navCards = [
    // 現在所在位置（點數兌換管理首頁），用 active 標記區別其他連結
    { label: '點數兌換管理首頁', icon: 'fa-house', to: '/point' },
    { label: '會員點數查詢', icon: 'fa-users', desc: '查詢所有會員的點數餘額與異動', to: '/point/customer-points' },
    { label: '兌換券核銷', icon: 'fa-stamp', desc: '核銷兌換券', to: '/point/verify' },
    { label: '兌換訂單', icon: 'fa-file-invoice', desc: '查看所有會員的兌換訂單', to: '/point/orders' },
    { label: '兌換券管理', icon: 'fa-ticket', desc: '查看與管理所有兌換券狀態', to: '/point/vouchers' },
    { label: '商品管理', icon: 'fa-gift', desc: '管理可兌換的點數商品與庫存', to: '/point/products' },
    { label: '點數變動紀錄', icon: 'fa-clock-rotate-left', desc: '查看所有點數異動的流水帳紀錄', to: '/point/histories' },
    { label: '點數規則管理', icon: 'fa-sliders', desc: '設定各種點數獲得與扣除規則', to: '/point/rules' },
]

const loadChartJs = () => {
    return new Promise((resolve) => {
        if (typeof Chart !== 'undefined') return resolve()
        const script = document.createElement('script')
        script.src = 'https://cdnjs.cloudflare.com/ajax/libs/Chart.js/4.4.1/chart.umd.min.js'
        script.onload = resolve
        document.head.appendChild(script)
    })
}

onMounted(async () => {
    // 同時打三支 API
    const [historyRes, voucherRes, orderRes] = await Promise.all([
        pointsHistoryAPI.getAll(),
        voucherAPI.getAll(),
        redemptionOrderAPI.getAll()
    ])
    histories.value = historyRes.data.data
    vouchers.value = voucherRes.data.data
    orders.value = orderRes.data.data

    // 資料載入完才畫圖
    await loadChartJs()
    await initCharts()
})

// 時間格式調整
const formatDateTime = (timeStr) => {
    if (!timeStr) return '-'
    return timeStr.slice(0, 19).replace('T', ' ')
}


//圖表相關script

import { nextTick } from 'vue'

// 圖表用
const orderChartRef = ref(null)
const pointsChartRef = ref(null)

// 近 6 個月訂單趨勢資料
const orderChartData = computed(() => {
    const months = []
    const now = new Date()
    for (let i = 5; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
        months.push({
            label: `${d.getMonth() + 1}月`,
            year: d.getFullYear(),
            month: d.getMonth()
        })
    }
    return months.map(m => ({
        label: m.label,
        count: orders.value.filter(o => {
            const d = new Date(o.createTime)
            return d.getFullYear() === m.year && d.getMonth() === m.month
        }).length
    }))
})

// 點數類型分布資料
const pointsTypeData = computed(() => {
    const typeMap = {
        'RENTAL': '租車累點',
        'TRANSFER': '專車累點',
        'BIRTHDAY': '生日贈點',
        'WELCOME_BONUS': '新會員贈點',
        'FIRST_RENTAL': '首租獎勵',
        'REDEMPTION': '兌換消耗',
        'EXPIRED': '點數過期'
    }
    const counts = {}
    histories.value.forEach(h => {
        const label = typeMap[h.changeType] || h.changeType
        counts[label] = (counts[label] || 0) + 1
    })
    return {
        labels: Object.keys(counts),
        data: Object.values(counts)
    }
})

// 串chart.js api畫圖
const initCharts = async () => {
    await nextTick()
    if (typeof Chart === 'undefined') return

    // 折線圖
    if (orderChartRef.value) {
        new Chart(orderChartRef.value, {
            type: 'line',
            data: {
                labels: orderChartData.value.map(d => d.label),
                datasets: [{
                    label: '兌換訂單數',
                    data: orderChartData.value.map(d => d.count),
                    borderColor: '#0150AD',           // primary
                    backgroundColor: 'rgba(1,80,173,0.07)',
                    borderWidth: 2.5,
                    pointRadius: 5,
                    pointBackgroundColor: '#fff',
                    pointBorderColor: '#0150AD',
                    pointBorderWidth: 2,
                    pointHoverRadius: 7,
                    pointHoverBackgroundColor: '#0150AD',
                    fill: true,
                    tension: 0.4
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        backgroundColor: '#0B1A30',
                        titleColor: '#BFDBFE',
                        bodyColor: '#fff',
                        padding: 10,
                        cornerRadius: 8
                    }
                },
                scales: {
                    x: {
                        grid: { color: 'rgba(1,80,173,0.06)' },
                        ticks: { color: '#6B7280', font: { size: 12 } }
                    },
                    y: {
                        beginAtZero: true,
                        ticks: { stepSize: 1, color: '#6B7280', font: { size: 12 } },
                        grid: { color: 'rgba(1,80,173,0.06)' }
                    }
                }
            }
        })
    }

    // 圓餅圖
    if (pointsChartRef.value) {
        new Chart(pointsChartRef.value, {
            type: 'doughnut',
            data: {
                labels: pointsTypeData.value.labels,
                datasets: [{
                    data: pointsTypeData.value.data,
                    backgroundColor: [
                        '#DAEBFC',  // 藍 100（系統藍延伸）
                        '#93C5FD',  // 藍 300
                        '#DCFCE7',  // 綠 100
                        '#BBF7D0',  // 綠 200
                        '#FEF9C3',  // 黃 100
                        '#FCE7D5',  // 沙 100（系統 Sandy Clay 延伸）
                        '#F1EFE8',  // 灰 100
                    ],
                    borderColor: [
                        '#002a5c',  // 藍 800
                        '#003d80',  // 藍 700
                        '#107b37',  // 綠 700
                        '#15803D',  // 綠 700
                        '#A16207',  // 黃 700
                        '#A06B38',  // 沙 800
                        '#444441',  // 灰 800
                    ],
                    borderWidth: 1,  // 線條也加粗一點，對比更明顯
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        position: 'right',
                        labels: {
                            font: { size: 11 },
                            padding: 10,
                            /*
                                boxWidth：legend 左邊的色塊寬度，預設是 40px 非常大
                                改成 12px 讓色塊變成小方點，文字才有足夠空間顯示
                            */
                            boxWidth: 12,
                            /*
                                boxHeight：色塊高度，同步縮小和 boxWidth 一致
                                讓色塊變成正方形小點而非長方形
                            */
                            boxHeight: 12,
                            /*
                                usePointStyle：改用圓形圖示取代長方形
                                搭配小 boxWidth 視覺上更精緻
                            */
                            usePointStyle: true,
                        }
                    }
                }
            }
        })
    }
}
</script>

<template>

    <!-- 返回INDEX麵包屑 -->
    <div class="mb-3">
        <Breadcrumb :items="[
            { label: '首頁', to: '/employee' },
            { label: '點數兌換管理系統', to: '/point' },
        ]" />
    </div>


    <div>
        <!-- ── 標題 ── -->
        <div class="mb-4">
            <h2 class="fw-bold mb-1">點數兌換管理系統</h2>
            <p class="text-secondary mb-0" style="font-size: var(--text-sm);">
                管理會員點數、商品兌換與票券核銷
            </p>
        </div>




        <!-- ── KPI 統計卡片 ── -->
        <!--
    改成橫向緊湊版：
    左邊是標籤 + 數值（上下），右邊是圖示色塊
    去掉副標題第三行，整體高度大幅降低
    p-2：內距也縮小，讓卡片更薄
-->
        <div class="row g-3 mb-4">

            <!-- 本月發出點數 -->
            <div class="col-6 col-md-3" style="cursor: pointer;" @click="$router.push('/point/histories')">
                <div class="kpi-card kpi-issued p-3 h-100 d-flex align-items-center justify-content-between gap-3">
                    <div>
                        <p class="kpi-label mb-1">本月累計 總發出點數</p>
                        <p class="kpi-value mb-0" style="color: var(--color-success);">
                            {{ monthlyIssued.toLocaleString() }}<span class="kpi-unit"> 點</span>
                        </p>
                    </div>
                    <div class="kpi-icon-box kpi-icon-success flex-shrink-0">
                        <font-awesome-icon icon="arrow-trend-up" />
                    </div>
                </div>
            </div>

            <!-- 本月消耗點數 -->
            <div class="col-6 col-md-3" style="cursor: pointer;"
                @click="$router.push('/point/histories?changeType=REDEMPTION')">
                <div class="kpi-card kpi-redeemed p-3 h-100 d-flex align-items-center justify-content-between gap-3">
                    <div>
                        <p class="kpi-label mb-1">本月 兌換消耗 </p>
                        <p class="kpi-value mb-0" style="color: var(--color-warning);">
                            {{ monthlyRedeemed.toLocaleString() }} <span class="kpi-unit"> 點</span>
                        </p>
                    </div>
                    <div class="kpi-icon-box kpi-icon-warning flex-shrink-0">
                        <font-awesome-icon icon="fire" />
                    </div>
                </div>
            </div>

            <!-- 待使用兌換券 -->
            <div class="col-6 col-md-3" style="cursor: pointer;" @click="$router.push('/point/vouchers')">
                <div class="kpi-card kpi-voucher p-3 h-100 d-flex align-items-center justify-content-between gap-3">
                    <div>
                        <p class="kpi-label mb-1">目前 尚未使用 | 待核銷 兌換券</p>
                        <p class="kpi-value mb-0" style="color: var(--color-primary);">
                            {{ unusedVoucherCount }}<span class="kpi-unit"> 張</span>
                        </p>
                    </div>
                    <div class="kpi-icon-box kpi-icon-primary flex-shrink-0">
                        <font-awesome-icon icon="ticket" />
                    </div>
                </div>
            </div>

            <!-- 本月兌換訂單 -->
            <div class="col-6 col-md-3" style="cursor: pointer;" @click="$router.push('/point/orders')">
                <div class="kpi-card kpi-order p-3 h-100 d-flex align-items-center justify-content-between gap-3">
                    <div>
                        <p class="kpi-label mb-1">本月新增 兌換訂單</p>
                        <p class="kpi-value mb-0" style="color: var(--color-info);">
                            {{ monthlyOrderCount }}<span class="kpi-unit"> 筆</span>
                        </p>
                    </div>
                    <div class="kpi-icon-box kpi-icon-info flex-shrink-0">
                        <font-awesome-icon icon="file-invoice" />
                    </div>
                </div>
            </div>

        </div>


        <!-- ── 導覽捷徑列 ── -->
        <!--
    改成橫向 badge 列，比 grid 格更簡潔，
    視覺高度從兩列格子縮成一列 badge
    flex-wrap：超出寬度時自動換行，不會溢出
-->
        <div class="bg-white border rounded-4 px-4 py-3 mb-4 d-flex flex-wrap gap-2 align-items-center">
            <span class="text-secondary me-1" style="font-size: var(--text-xs); white-space: nowrap;">
                快速前往
            </span>
            <RouterLink v-for="card in navCards" :key="card.to" :to="card.to"
                class="nav-shortcut text-decoration-none d-inline-flex align-items-center gap-2"
                exact-active-class="nav-shortcut-active">
                <font-awesome-icon :icon="card.icon" style="font-size: 0.8rem;" />
                {{ card.label }}
            </RouterLink>
        </div>


        <!-- ── 中段：左邊近期點數異動 / 右邊圖表 ── -->
        <!--
    這個 row 把近期點數異動和圖表放在同一列，
    異動表格 col-7 偏寬因為有較多欄位需要顯示空間，
    圖表 col-5 偏窄因為圖表本身縮放後不需要太多寬度
-->
        <!-- ── 中段：左邊圖表 / 右邊近期點數異動 ── -->
        <!--
    對調後：圖表 col-5 在左，異動表格 col-7 在右
    圓餅圖高度從 130px 提高到 160px，讓圖形本身更大
-->
        <!--
    中段容器：不用 Bootstrap 的 row/col，改用自訂 class
    因為 Bootstrap 的 .row 有 flex-wrap: wrap，會讓固定高度失效
    自訂 .mid-section 用 display: flex + flex-wrap: nowrap 確保不換行
-->
        <div class="mid-section mb-4">

            <!-- 左：兩個圖表上下疊放 -->
            <div class="mid-left">
                <!-- 折線圖 -->
                <div class="bg-white border rounded-4 p-4 mid-chart-card">
                    <h6 class="fw-semibold mb-3">近 6 個月兌換訂單趨勢</h6>
                    <div style="height: 130px;">
                        <canvas ref="orderChartRef"></canvas>
                    </div>
                </div>
                <!-- 圓餅圖 -->
                <div class="bg-white border rounded-4 p-4 mid-chart-card">
                    <h6 class="fw-semibold mb-3">點數類型分布</h6>
                    <div style="height: 150px;">
                        <canvas ref="pointsChartRef"></canvas>
                    </div>
                </div>
            </div>

            <!-- 右：近期點數異動 -->
            <div class="mid-right">
                <div class="bg-white border rounded-4 p-4 d-flex flex-column" style="height: 100%;">
                    <div class="d-flex justify-content-between align-items-center mb-3">
                        <div>
                            <h6 class="fw-semibold mb-0">近期點數異動</h6>
                            <p class="mb-0" style="font-size: var(--text-xs); color: var(--color-text-muted);">
                                近 {{ historyDays }} 天，顯示最新 10 筆
                            </p>
                        </div>
                        <div class="d-flex align-items-center gap-3">
                            <select v-model.number="historyDays" class="form-select form-select-sm w-auto">
                                <option :value="3">近 3 天</option>
                                <option :value="7">近 7 天</option>
                                <option :value="10">近 10 天</option>
                                <option :value="30">近 30 天</option>
                            </select>
                            <RouterLink to="/point/histories"
                                style="font-size: var(--text-sm); color: var(--color-primary); text-decoration: none; white-space: nowrap;">
                                查看全部 →
                            </RouterLink>
                        </div>
                    </div>

                    <div class="history-scroll-container">
                        <table class="table table-hover align-middle mb-0 compact-table">
                            <thead class="sticky-thead text-nowrap">
                                <tr>
                                    <th style="width: 22%;">日期</th>
                                    <th style="width: 15%;">會員</th>
                                    <th style="width: 18%;">類型</th>
                                    <th>說明</th>
                                    <th class="text-end" style="width: 13%;">點數異動</th>
                                </tr>
                            </thead>
                            <tbody>
                                <tr v-for="h in recentHistories" :key="h.historyId">
                                    <td
                                        style="color: var(--color-text-muted); white-space: nowrap; font-size: var(--text-xs);">
                                        {{ formatDateTime(h.createTime) }}
                                    </td>
                                    <td>
                                        <span class="fw-semibold history-name-link"
                                            style="cursor: pointer; color: var(--color-primary);"
                                            @click="$router.push(`/point/customer-points?custId=${h.custId}`)">
                                            {{ h.custName }}
                                        </span>
                                    </td>
                                    <td>
                                        <span :class="getChangeTypeBadgeClass(h.changeType)">
                                            {{ changeTypeMap[h.changeType] || h.changeType }}
                                        </span>
                                    </td>
                                    <td style="color: var(--color-text-secondary);">
                                        {{ h.notes || h.referenceId || '—' }}
                                    </td>
                                    <td class="text-end fw-bold">
                                        <span :style="h.pointsChange > 0
                                            ? 'color: var(--color-success)'
                                            : 'color: var(--color-warning)'">
                                            {{ h.pointsChange > 0 ? '+' : '' }}{{ h.pointsChange.toLocaleString() }}
                                        </span>
                                    </td>
                                </tr>
                                <tr v-if="recentHistories.length === 0">
                                    <td colspan="5" class="text-center py-4" style="color: var(--color-text-muted);">
                                        近 {{ historyDays }} 天內沒有點數異動紀錄
                                    </td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>

        </div>


        <!-- ── 下半部左右分欄 ── -->
        <div class="row g-3 mb-3">

            <!-- 左：即將到期警示，縮小為 col-md-5 讓右側訂單表格有更多空間 -->
            <div class="col-md-5">
                <div class="bg-white border rounded-4 p-4 h-100">
                    <div class="d-flex justify-content-between align-items-center mb-3">
                        <h6 class="fw-semibold mb-0" style="color: var(--color-warning);">
                            <font-awesome-icon icon="triangle-exclamation" class="me-2" />
                            30 天內即將到期點數
                            <span v-if="expiringCustomers.length > 0" class="fw-normal"
                                style="font-size: var(--text-xs);">
                                （{{ expiringCustomers.length }} 位會員）
                            </span>
                        </h6>
                        <RouterLink to="/point/histories?expireWithin=30"
                            style="font-size: var(--text-sm); color: var(--color-primary); text-decoration: none;">
                            查看全部 →
                        </RouterLink>
                    </div>

                    <!--
    把 v-if 移到容器層級：
    有資料時顯示滾動容器+表格，沒資料時顯示 EmptyState
    兩者不會同時出現，也不會互相影響高度
-->
                    <div v-if="expiringCustomers.length > 0" class="scroll-table-container">
                        <table class="table table-hover align-middle mb-0 compact-table">
                            <colgroup>
                                <col style="width: 22%;">
                                <col style="width: 25%;">
                                <col style="width: 28%;">
                                <col style="width: 25%;">
                            </colgroup>
                            <thead class="sticky-thead text-nowrap">
                                <tr>
                                    <th>客戶編號</th>
                                    <th>客戶姓名</th>
                                    <th>最近到期日</th>
                                    <th class="text-end">即期點數</th>
                                </tr>
                            </thead>
                            <tbody>
                                <tr v-for="c in expiringCustomers" :key="c.custId">
                                    <td><code>{{ c.custId }}</code></td>
                                    <td>
                                        <span class="fw-semibold history-name-link"
                                            style="cursor: pointer; color: var(--color-primary);"
                                            @click="$router.push(`/point/customer-points?custId=${c.custId}`)">
                                            {{ c.custName }}
                                        </span>
                                    </td>
                                    <td style="color: var(--color-warning);">{{ c.nearestExpiry }}</td>
                                    <td class="text-end fw-bold" style="color: var(--color-warning);">
                                        {{ c.totalExpiring.toLocaleString() }} 點
                                    </td>
                                </tr>
                            </tbody>
                        </table>
                    </div>

                    <EmptyState v-else icon="circle-check" message="目前沒有即將到期的點數" subMessage="所有會員的點數效期都還充裕" />

                </div>
            </div>

            <!-- 右：近期兌換訂單 -->
            <div class="col-md-7">
                <div class="bg-white border rounded-4 p-4 h-100">
                    <div class="d-flex justify-content-between align-items-center mb-3">
                        <h6 class="fw-semibold mb-0">近期建立兌換訂單</h6>
                        <RouterLink to="/point/orders"
                            style="font-size: var(--text-sm); color: var(--color-primary); text-decoration: none;">
                            查看全部 →
                        </RouterLink>
                    </div>

                    <div class="scroll-table-container">
                        <table class="table align-middle mb-0 compact-table">
                            <colgroup>
                                <!-- 建立時間欄位最寬，因為包含日期+時間字串 -->
                                <col style="width: 12%;"> <!-- 訂單編號 -->
                                <col style="width: 18%;"> <!-- 客戶姓名 -->
                                <col style="width: 35%;"> <!-- 商品（名稱通常最長） -->
                                <col style="width: 8%;"> <!-- 數量 -->
                                <col style="width: 27%;"> <!-- 建立時間 -->
                            </colgroup>
                            <!--
            sticky-thead：讓表頭在容器內捲動時固定在頂部
            和近期點數異動表格的處理方式一致
        -->
                            <thead class="sticky-thead text-nowrap">
                                <tr>
                                    <th>訂單編號</th>
                                    <th>客戶姓名</th>
                                    <th>商品</th>
                                    <th>數量</th>
                                    <th>建立時間</th>
                                </tr>
                            </thead>
                            <tbody>
                                <!--
                        整列點擊跳轉到訂單管理並篩選該筆：
                        order-row class 用來套 hover 樣式
                    -->
                                <tr v-for="order in recentOrders" :key="order.redemptionId" class="order-row"
                                    style="cursor: pointer;"
                                    @click="$router.push(`/point/orders?redemptionId=${order.redemptionId}`)">
                                    <td><code>{{ order.redemptionId }}</code></td>
                                    <td class="fw-semibold">{{ order.customerBean?.custName ?? order.custName }}</td>
                                    <!--
                            商品名稱可能很長，用 text-truncate 截斷並加 title 顯示完整名稱
                            max-width 限制欄位寬度讓 truncate 生效
                        -->
                                    <td>
                                        <span class="d-block text-truncate" style="max-width: 160px;"
                                            :title="order.product?.productName ?? order.productName">
                                            {{ order.product?.productName ?? order.productName }}
                                        </span>
                                    </td>
                                    <td>{{ order.productQuantity }}</td>
                                    <td
                                        style="color: var(--color-text-muted); font-size: var(--text-xs); white-space: nowrap;">
                                        {{ formatDateTime(order.createTime) }}
                                    </td>
                                </tr>
                            </tbody>
                        </table>
                    </div>

                    <!--
    空狀態放在容器外面：
    如果放在容器裡面，容器有 max-height 限制，
    EmptyState 的圖示可能被截斷
-->
                    <div v-if="recentOrders.length === 0" class="text-center py-3 text-secondary">
                        目前沒有兌換訂單
                    </div>
                </div>
            </div>

        </div>

        <!-- 測試元件連結 -->
        <div class="mt-3">
            <RouterLink to="/point/components" class="text-danger" style="font-size: var(--text-sm);">
                <font-awesome-icon icon="flask" class="me-1" />測試元件展示
            </RouterLink>
        </div>
    </div>
</template>

<style scoped>
/* ── 導覽卡片 hover ── */
.nav-card {
    transition: all var(--transition-fast);
}

.nav-card:hover {
    box-shadow: var(--shadow-md);
    border-color: var(--color-primary) !important;
    transform: translateY(-1px);
}

/* ── KPI 卡片基底 ── */
.kpi-card {
    border-radius: 16px;
    border: 1px solid var(--color-border);
    background: #fff;
    transition: box-shadow var(--transition-fast), transform var(--transition-fast);
}

.kpi-card:hover {
    box-shadow: var(--shadow-md);
    transform: translateY(-2px);
}

/* 各卡片漸層背景：從系統色 -light 到白 */
.kpi-issued {
    background: linear-gradient(135deg, var(--color-success-bg) 0%, #fff 60%);
}

.kpi-redeemed {
    background: linear-gradient(135deg, var(--color-warning-bg) 0%, #fff 60%);
}

.kpi-voucher {
    background: linear-gradient(135deg, var(--color-primary-light) 0%, #fff 60%);
}

.kpi-order {
    background: linear-gradient(135deg, var(--color-info-bg) 0%, #fff 60%);
}

/* 右上角圖示色塊 */
.kpi-icon-box {
    width: 40px;
    height: 40px;
    border-radius: 10px;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 1rem;
    flex-shrink: 0;
}

.kpi-icon-success {
    background: var(--color-success-bg);
    color: var(--color-success);
}

.kpi-icon-warning {
    background: var(--color-warning-bg);
    color: var(--color-warning);
}

.kpi-icon-primary {
    background: var(--color-primary-light);
    color: var(--color-primary);
}

.kpi-icon-info {
    background: var(--color-info-bg);
    color: var(--color-info);
}

/* 標籤、數值、副標題 */
.kpi-label {
    font-size: var(--text-xs);
    color: var(--color-text-secondary);
    font-weight: var(--font-medium);
}

.kpi-value {
    font-size: var(--text-2xl);
    font-weight: var(--font-bold);
    line-height: 1.2;
    margin-bottom: 0;
}

.kpi-unit {
    font-size: var(--text-sm);
    font-weight: var(--font-normal);
}

.kpi-sub {
    font-size: var(--text-xs);
    color: var(--color-text-muted);
}


/* ── 緊湊表格 ── */
.compact-table td,
.compact-table th {
    padding: 0.5rem 0.75rem;
    font-size: var(--text-sm);
}


/*
    order-row hover：整列點擊時的視覺回饋
    table-hover 的 hover 是 Bootstrap 預設的藍底色，
    這裡改成 primary-light 讓整列有淡藍背景，
    並加上 color-primary 讓文字也跟著變色，強化「可點擊」的感知
*/
.order-row:hover td {
    background-color: var(--color-primary-light) !important;
    color: var(--color-primary);
}

/* code 標籤的顏色跟著 row hover 一起變 */
.order-row:hover td code {
    color: var(--color-primary);
    background-color: var(--color-primary-light);
}

/*
    KPI 卡片點擊跳轉的視覺回饋：
    @click 加在外層 col div 上，所以 hover 狀態要對應 .kpi-card 做加強
    讓使用者知道整張卡片都是可點擊區域
*/
[style*="cursor: pointer"] .kpi-card:hover {
    box-shadow: var(--shadow-lg);
    transform: translateY(-3px);
}

/*
    history-name-link：點數異動表格和即將到期表格
    的客戶姓名 hover 底線效果
    使用 text-decoration: underline 而非 border-bottom，
    因為 span 是 inline 元素，border-bottom 會有間距問題
*/
.history-name-link:hover {
    text-decoration: underline;
}

/* ── 導覽捷徑列 badge 樣式 ── */
.nav-shortcut {
    /*
        border + padding 讓每個捷徑看起來像 tag/badge，
        比純文字連結更容易識別為可點擊元素
    */
    border: 1px solid var(--color-border);
    border-radius: var(--radius-full);
    padding: 4px 12px;
    font-size: var(--text-sm);
    color: var(--color-text-secondary);
    background: var(--color-bg-page);
    transition: all var(--transition-fast);
    white-space: nowrap;
}

.nav-shortcut:hover {
    border-color: var(--color-primary);
    color: var(--color-primary);
    background: var(--color-primary-light);
}

/*
    nav-shortcut-active：當目前路由完全符合該捷徑的 to 時套用
    和 hover 樣式視覺一致，但多了 font-weight 強調「你在這裡」
    不用 cursor: default 是因為點擊自己所在頁面通常沒有副作用，保留 pointer 無妨
*/
.nav-shortcut-active {
    border-color: var(--color-primary);
    color: var(--color-primary);
    background: var(--color-primary-light);
    font-weight: var(--font-semibold);
}

/*
    scroll-table-container：固定高度的滾動容器
    讓表格在固定區域內捲動，而不是整個頁面一直往下延伸

    高度設定說明：
    - 近期點數異動（col-7 右側）：設定高度讓它和左側兩個圖表總高度差不多對齊
    - 即將到期 + 近期兌換訂單（下半部）：高度一致讓左右對齊

    max-height 而非 height：
    - 資料少時卡片高度自然縮小，不會留大片空白
    - 資料多時才出現捲軸
*/
.scroll-table-container {
    max-height: 320px;
    overflow-y: auto;
    /*
        border-radius 讓滾動容器的圓角和外層卡片協調，
        避免表格內容在圓角處超出
    */
    border-radius: 0 0 var(--radius-lg) var(--radius-lg);
}

/*
    sticky-thead：固定表頭
    position: sticky + top: 0 讓 thead 在容器滾動時黏在頂部
    z-index: 1 確保表頭在 tbody 內容上方，不被蓋住

    背景色必須明確指定，否則 thead 會透明，
    捲動時 tbody 的資料會透過表頭顯示出來
*/
.sticky-thead th {
    position: sticky;
    top: 0;
    z-index: 1;
    /*
        背景用 color-bg-sunken（系統的淡灰色）
        和 bootstrap-bridge.css 裡 .table thead th 的 background 保持一致
    */
    background-color: var(--color-gray-100) !important;
}

/*
    捲軸樣式（WebKit 瀏覽器：Chrome、Safari、Edge）
    讓捲軸更細緻，不那麼突兀
*/
.scroll-table-container::-webkit-scrollbar {
    width: 6px;
}

.scroll-table-container::-webkit-scrollbar-track {
    background: transparent;
}

.scroll-table-container::-webkit-scrollbar-thumb {
    background: var(--color-gray-300);
    border-radius: var(--radius-full);
}

.scroll-table-container::-webkit-scrollbar-thumb:hover {
    background: var(--color-gray-400);
}

/*
    history-scroll-container：近期點數異動專用的滾動容器
    
    和下半部的 scroll-table-container（max-height: 320px）不同，
    這個容器在 flex 卡片內，需要真正撐滿卡片剩餘高度而不是固定上限。
    
    height: 100% 在 flex 子元素裡有效，
    因為父層的 d-flex flex-column h-100 已確保卡片有明確高度可以參照。
    overflow-y: auto 依然保留，資料多時還是會出現捲軸。
*/
.history-scroll-container {
    flex: 1;
    /* 撐滿父層 flex 容器的剩餘空間 */
    min-height: 0;
    /* flex 子元素必加，讓 overflow 正常運作 */
    overflow-y: auto;
    border-radius: 0 0 var(--radius-lg) var(--radius-lg);
}

/* 捲軸樣式和 scroll-table-container 一致 */
.history-scroll-container::-webkit-scrollbar {
    width: 4px;
}

.history-scroll-container::-webkit-scrollbar-track {
    background: transparent;
}

.history-scroll-container::-webkit-scrollbar-thumb {
    background: var(--color-gray-300);
    border-radius: var(--radius-full);
}

.history-scroll-container::-webkit-scrollbar-thumb:hover {
    background: var(--color-gray-400);
}

/*
    mid-section：中段容器，完全不用 Bootstrap 的 row/col
    
    問題根源：Bootstrap 的 .row 有 flex-wrap: wrap，
    當子元素內容超出固定高度時，col 會「換行」到下方，
    導致 height: 600px 形同虛設。
    
    解法：自己寫 flex 容器，明確設定 flex-wrap: nowrap + overflow: hidden
    這樣容器高度真的是固定的，內容超出就被截斷，不會影響外面的佈局。
*/
.mid-section {
    display: flex;
    gap: 1rem;
    /* 改成 1rem，對應 Bootstrap g-3 的實際間距 */
    height: 500px;
    overflow: hidden;
}

/* 左側圖表欄：約 41.67% 寬度（等同 col-md-5） */
.mid-left {
    width: 41%;
    flex-shrink: 0;
    display: flex;
    flex-direction: column;
    gap: 1rem;
    /* 同步改成 1rem */
    overflow: hidden;
}

/* 右側異動表格欄：剩餘空間（等同 col-md-7） */
.mid-right {
    flex: 1;
    /* 撐滿剩餘寬度 */
    min-width: 0;
    /* 防止 flex 子元素撐破容器 */
    overflow: hidden;
    /* 表格內容超出截斷 */
}

/* 左側每張圖表卡片：撐滿剩餘高度，超出截斷 */
.mid-chart-card {
    flex: 1;
    min-height: 0;
    overflow: hidden;
}
</style>