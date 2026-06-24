<script setup>
import { ref, onMounted, computed } from 'vue'
import { pointsHistoryAPI } from '@/api/point/point_history'
import { RouterLink } from 'vue-router'
import Breadcrumb from '@/components/common/Breadcrumb.vue'
import { useRoute } from 'vue-router'  // 新增：用來讀取從首頁帶過來的 query 參數

const route = useRoute()

// 存點數異動紀錄表
const pointsHistories = ref([])
// 存關鍵字
const keyword = ref('')

// ── 新增：篩選狀態 ──

// 異動類別篩選，預設顯示全部
const changeTypeFilter = ref('')

// 時間區間篩選（建立時間），預設顯示全部
const dateRangeFilter = ref('')

// 到期時間篩選（expireTime），從首頁即將到期區塊帶 query 進來時自動套用
const expireWithinFilter = ref('')

// 異動類別選項（和 getChangeTypeLabel 的 map 保持一致）
const changeTypeOptions = [
   { label: '所有類別', value: '' },
   { label: '租車累點', value: 'RENTAL' },
   { label: '專車累點', value: 'TRANSFER' },
   { label: '生日贈點', value: 'BIRTHDAY' },
   { label: '新會員贈點', value: 'WELCOME_BONUS' },
   { label: '首租獎勵', value: 'FIRST_RENTAL' },
   { label: '兌換消耗', value: 'REDEMPTION' },
   { label: '點數過期', value: 'EXPIRED' },
]

// 建立時間篩選選項
const dateRangeOptions = [
   { label: '所有時間', value: '' },
   { label: '近 7 天', value: '7' },
   { label: '近 30 天', value: '30' },
   { label: '近 90 天', value: '90' },
   { label: '近 180 天', value: '180' },
]

// 到期時間篩選選項
const expireWithinOptions = [
   { label: '所有到期時間', value: '' },
   { label: '30 天內到期', value: '30' },
   { label: '60 天內到期', value: '60' },
   { label: '90 天內到期', value: '90' },
]

// ── 新增：filteredHistories computed ──
// 把原本直接 v-for pointsHistories 改成 v-for filteredHistories，
// 這樣三個篩選條件都能即時生效，不需要另外打 API
const filteredHistories = computed(() => {
   let list = pointsHistories.value

   // 異動類別篩選
   if (changeTypeFilter.value !== '') {
      list = list.filter(h => h.changeType === changeTypeFilter.value)
   }

   // 建立時間篩選：篩選 createTime 在 N 天內的紀錄
   if (dateRangeFilter.value !== '') {
      const days = parseInt(dateRangeFilter.value)
      const cutoff = new Date()
      cutoff.setDate(cutoff.getDate() - days)
      list = list.filter(h => new Date(h.createTime) >= cutoff)
   }

   // 到期時間篩選：篩選 expireTime 在未來 N 天內即將到期的紀錄
   // 從首頁帶 query 過來時（/point/histories?expireWithin=30）會自動套用
   if (expireWithinFilter.value !== '') {
      const days = parseInt(expireWithinFilter.value)
      const now = new Date()
      const future = new Date()
      future.setDate(now.getDate() + days)
      list = list.filter(h => {
         if (!h.expireTime) return false
         const expiry = new Date(h.expireTime)
         // expiry >= now：排除已過期的；expiry <= future：只留 N 天內到期的
         return expiry >= now && expiry <= future
      })
   }

   // 關鍵字搜尋（客戶姓名或備註）
   // 保留原有搜尋邏輯，但改成即時篩選（不需要按搜尋按鈕）
   if (keyword.value !== '') {
      list = list.filter(h =>
         h.custName?.includes(keyword.value) ||
         h.notes?.includes(keyword.value)
      )
   }

   // 精確到期日篩選
   if (expireDateFilter.value !== '') {
      list = list.filter(h => h.expireTime?.slice(0, 10) === expireDateFilter.value)
   }

   if (custIdFilter.value !== '') {
      list = list.filter(h => h.custId == custIdFilter.value)
   }

   return list
})


// 篩選後的期間累積點數（正向異動加總）
const statEarn = computed(() =>
   filteredHistories.value
      .filter(h => h.pointsChange > 0)
      .reduce((sum, h) => sum + h.pointsChange, 0)
)

// 篩選後的期間消耗點數（負向異動加總，取絕對值）
const statSpend = computed(() =>
   filteredHistories.value
      .filter(h => h.pointsChange < 0)
      .reduce((sum, h) => sum + Math.abs(h.pointsChange), 0)
)

// 篩選後的異動筆數
const statCount = computed(() => filteredHistories.value.length)

// 重設所有篩選條件
const resetFilters = () => {
   changeTypeFilter.value = ''
   dateRangeFilter.value = ''
   expireWithinFilter.value = ''
   keyword.value = ''
   expireDateFilter.value = ''
   custIdFilter.value = ''
}

const expireDateFilter = ref('') // 精確到期日篩選（從會員點數查詢頁帶入）
const custIdFilter = ref('')


// 查詢全部點數異動（原有，不動）
const fetchPointsHistories = async () => {
   const response = await pointsHistoryAPI.getAll()
   pointsHistories.value = response.data.data
}

// 原有 helper functions（不動）
const getChangeTypeLabel = (changeType) => {
   const map = {
      'RENTAL': '租車累點',
      'TRANSFER': '專車累點',
      'BIRTHDAY': '生日贈點',
      'EXPIRED': '點數過期',
      'REDEMPTION': '兌換消耗',
      'FIRST_RENTAL': '首租獎勵',
      'WELCOME_BONUS': '新會員註冊贈點'
   }
   return map[changeType] || changeType
}

const getChangeTypeBadgeClass = (changeType) => {
   if (changeType === 'RENTAL' || changeType === 'TRANSFER' || changeType === 'BIRTHDAY') {
      return 'badge bg-success'
   }
   if (changeType === 'REDEMPTION') return 'badge bg-warning'
   if (changeType === 'EXPIRED') return 'badge bg-secondary'
   return 'badge bg-secondary'
}

const formatDateTime = (timeStr) => {
   if (!timeStr) return '-'
   return timeStr.slice(0, 19).replace('T', ' ')
}

// 判斷該類型的紀錄是否需要顯示到期時間
// 只有「獲點」類別的點數有有效期，才需要顯示到期時間
// REDEMPTION（已兌換消耗）和 EXPIRED（已過期扣除）本身就是終態，不需要到期時間
const shouldShowExpireTime = (changeType) => {
   const typesWithExpiry = ['RENTAL', 'TRANSFER', 'BIRTHDAY', 'WELCOME_BONUS', 'FIRST_RENTAL']
   return typesWithExpiry.includes(changeType)
}


onMounted(async () => {
   await fetchPointsHistories()

   // 讀取從首頁即將到期區塊帶過來的 query 參數
   // 例如：/point/histories?expireWithin=30 → 自動套用 30 天內到期篩選
   if (route.query.expireWithin) {
      expireWithinFilter.value = route.query.expireWithin
   }

   // 讀取從首頁 KPI 卡片（本月發出點數）帶過來的異動類別 query 參數
   // 例如：/point/histories?changeType=RENTAL → 自動套用租車累點篩選
   if (route.query.changeType) {
      changeTypeFilter.value = route.query.changeType
   }
   //讀取到期日
   if (route.query.expireDate) {
      expireDateFilter.value = route.query.expireDate
   }
   //讀取custId
   if (route.query.custId) {
      custIdFilter.value = route.query.custId
   }
})
</script>
<template>
   <div>
      <!-- 麵包屑 -->
      <div class="mb-3">
         <Breadcrumb :items="[
            { label: '首頁', to: '/employee' },
            { label: '點數系統', to: '/point' },
            { label: '點數異動稽核' }
         ]" />
      </div>

      <!-- 標題列 -->
      <div class="d-flex justify-content-between align-items-center mb-4">
         <h3 class="mb-0 fw-bold">點數異動稽核</h3>
         <span class="ms-auto me-3 text-primary">
            <!--
                    筆數改成顯示 filteredHistories.length，
                    讓使用者知道目前篩選後剩幾筆，而不是總筆數
                -->
            共 {{ filteredHistories.length }} 筆（總計 {{ pointsHistories.length }} 筆）
         </span>
      </div>



      <!-- 統計卡片：根據目前篩選條件即時更新，讓管理員一眼看到篩選範圍內的彙總數據 -->
      <div class="row g-3 mb-3">

         <!-- 期間累積：篩選範圍內所有正向點數加總 -->
         <div class="col-md-4">
            <div class="bg-white border rounded-4 p-3 d-flex align-items-center gap-3">
               <div class="kpi-stat-icon" style="background: var(--color-success-bg); color: var(--color-success);">
                  <font-awesome-icon icon="arrow-trend-up" />
               </div>
               <div>
                  <p class="mb-0" style="font-size: var(--text-xs); color: var(--color-text-muted);">期間累積</p>
                  <p class="mb-0 fw-bold" style="font-size: var(--text-xl); color: var(--color-success);">
                     +{{ statEarn.toLocaleString() }}
                  </p>
               </div>
            </div>
         </div>

         <!-- 期間消耗：篩選範圍內所有負向點數加總（絕對值） -->
         <div class="col-md-4">
            <div class="bg-white border rounded-4 p-3 d-flex align-items-center gap-3">
               <div class="kpi-stat-icon" style="background: var(--color-danger-bg); color: var(--color-danger);">
                  <font-awesome-icon icon="arrow-trend-down" />
               </div>
               <div>
                  <p class="mb-0" style="font-size: var(--text-xs); color: var(--color-text-muted);">期間消耗</p>
                  <p class="mb-0 fw-bold" style="font-size: var(--text-xl); color: var(--color-danger);">
                     -{{ statSpend.toLocaleString() }}
                  </p>
               </div>
            </div>
         </div>

         <!-- 異動筆數：目前篩選結果的總筆數 -->
         <div class="col-md-4">
            <div class="bg-white border rounded-4 p-3 d-flex align-items-center gap-3">
               <div class="kpi-stat-icon" style="background: var(--color-primary-light); color: var(--color-primary);">
                  <font-awesome-icon icon="list" />
               </div>
               <div>
                  <p class="mb-0" style="font-size: var(--text-xs); color: var(--color-text-muted);">異動筆數</p>
                  <p class="mb-0 fw-bold" style="font-size: var(--text-xl); color: var(--color-text-primary);">
                     {{ statCount }} 筆
                  </p>
               </div>
            </div>
         </div>

      </div>




      <!-- 篩選列 -->
      <div class="bg-white border rounded-4 p-3 mb-3 d-flex flex-wrap gap-2 align-items-center">

         <!-- 異動類別篩選 -->
         <!--
                v-model 綁定 changeTypeFilter，
                選單改變 → changeTypeFilter 更新 → filteredHistories computed 自動重算
                不需要手動呼叫任何函式
            -->
         <select class="form-select w-auto" v-model="changeTypeFilter">
            <option v-for="opt in changeTypeOptions" :key="opt.value" :value="opt.value">
               {{ opt.label }}
            </option>
         </select>

         <!-- 建立時間篩選 -->
         <select class="form-select w-auto" v-model="dateRangeFilter">
            <option v-for="opt in dateRangeOptions" :key="opt.value" :value="opt.value">
               {{ opt.label }}
            </option>
         </select>

         <!-- 到期時間篩選 -->
         <!--
                從首頁即將到期區塊點「查看全部」時，
                /point/histories?expireWithin=30 → onMounted 讀取 query 並設定此選單
            -->
         <select class="form-select w-auto" v-model="expireWithinFilter">
            <option v-for="opt in expireWithinOptions" :key="opt.value" :value="opt.value">
               {{ opt.label }}
            </option>
         </select>

         <!-- 關鍵字搜尋（即時篩選，不需要按鈕） -->
         <!--
                原本是按鈕觸發 API，現在改成即時篩選：
                v-model 綁定 keyword → filteredHistories computed 自動重算
            -->
         <input v-model="keyword" class="form-control" style="min-width: 200px; max-width: 280px;" type="text"
            placeholder="搜尋客戶姓名或備註..." />

         <!-- 重設按鈕：清空所有篩選條件 -->
         <!--
                v-if：只有至少一個篩選條件有值時才顯示重設按鈕
                避免什麼都沒篩選時還出現多餘的按鈕
            -->
         <button v-if="changeTypeFilter || dateRangeFilter || expireWithinFilter || keyword || expireDateFilter"
            @click="resetFilters" class="btn btn-outline-secondary btn-sm">
            重設篩選
         </button>
      </div>

      <!-- 點數異動表格 -->
      <div class="bg-white border rounded-4 shadow-sm overflow-hidden">
         <table class="table table-hover align-middle text-nowrap mb-0">
            <thead>
               <tr>
                  <th>紀錄編號</th>
                  <th>客戶編號</th>
                  <th>客戶姓名</th>
                  <th>異動類型</th>
                  <th>異動點數</th>
                  <th>剩餘點數</th>
                  <th>來源單號</th>
                  <th>備註</th>
                  <th>建立時間</th>
                  <th>到期時間</th>
               </tr>
            </thead>
            <tbody>
               <!--
                        原本是 v-for="pointsHistory in pointsHistories"，
                        改成 v-for="pointsHistory in filteredHistories"，
                        這樣篩選條件才會生效
                    -->
               <tr v-for="pointsHistory in filteredHistories" :key="pointsHistory.recordId">
                  <td><code>{{ pointsHistory.recordId }}</code></td>
                  <td class="fw-bold text-primary">{{ pointsHistory.custId }}</td>
                  <td class="fw-bold text-primary" style="cursor: pointer;"
                     @click="$router.push(`/point/customer-points?custId=${pointsHistory.custId}`)">
                     {{ pointsHistory.custName }}
                  </td>
                  <td>
                     <span :class="getChangeTypeBadgeClass(pointsHistory.changeType)">
                        {{ getChangeTypeLabel(pointsHistory.changeType) }}
                     </span>
                  </td>
                  <td class="fw-bold text-primary">{{ pointsHistory.pointsChange }}</td>
                  <td class="fw-bold">{{ pointsHistory.remainPoints }}</td>
                  <td>{{ pointsHistory.referenceId }}</td>
                  <td>{{ pointsHistory.notes }}</td>
                  <td>{{ formatDateTime(pointsHistory.createTime) }}</td>
                  <td>
                     <!--
        到期時間只對「獲點類」紀錄有意義：
        REDEMPTION（兌換消耗）和 EXPIRED（點數過期）本身就代表點數已被用掉或已過期，
        再顯示到期時間對管理員沒有意義，反而容易造成混淆。

        這裡用一個 helper function 判斷是否要顯示到期時間，
        只有獲點類型（RENTAL、TRANSFER、BIRTHDAY、WELCOME_BONUS、FIRST_RENTAL）才顯示，
        其餘類型顯示 — 
    -->
                     {{ shouldShowExpireTime(pointsHistory.changeType)
                        ? formatDateTime(pointsHistory.expireTime)
                        : '—' }}
                  </td>
               </tr>

               <!-- 篩選結果為空時顯示提示 -->
               <tr v-if="filteredHistories.length === 0">
                  <td colspan="10" class="text-center py-4 text-secondary">
                     目前沒有符合條件的異動紀錄
                  </td>
               </tr>
            </tbody>
         </table>
      </div>

      <div class="d-flex mt-3">
         <span class="ms-auto me-3 text-primary">
            共 {{ filteredHistories.length }} 筆（總計 {{ pointsHistories.length }} 筆）
         </span>
      </div>
   </div>
</template>
<style scoped>
/* 統計卡片左側圖示色塊 */
.kpi-stat-icon {
   width: 40px;
   height: 40px;
   border-radius: 10px;
   display: flex;
   align-items: center;
   justify-content: center;
   font-size: 1rem;
   flex-shrink: 0;
}
</style>