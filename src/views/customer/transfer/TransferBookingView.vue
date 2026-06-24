<script setup>
import { ref, reactive, watch } from 'vue'
import { useRouter } from 'vue-router'
import TermsPage from './TermsPage.vue'
import Step1BaseInfo from './Step1BaseInfo.vue'
import Step2BookingInfo from './Step2BookingInfo.vue'
import Step3CostDetail from './Step3CostDetail.vue'
import Step4ConfirmOrder from './Step4ConfirmOrder.vue'
import CharterRequestView from './CharterRequestView.vue'

const router = useRouter()

const props = defineProps({
  defaultPage: {
    type: String,
    default: 'terms'
  }
})

// 狀態機：控制目前顯示的頁面
const currentPage = ref(props.defaultPage)

// 共享的預約資料（Step1 填入的基本資料）
const bookingData = reactive({
  custId: null,
  custName: '',
  email: '',
  custPhone: '',
  phone2: '',
  otherPhone: '',
  transferType: '' // 送機 / 接機
})

// Step2 傳過來的預約詳細資料（帶入 Step3 計算費用用）
const step2Data = ref(null)

// Step3 傳過來的費用明細（帶入 Step4 確認用）
const step3Data = ref(null)

watch(() => props.defaultPage, (newVal) => {
  currentPage.value = newVal
})

const navigate = (page, payload) => {
  if (page === 'landing') {
    router.push('/transfer')
    return
  }
  // Step2 → Step3：接收 payload 存入 step2Data
  if (page === 'step3' && payload) {
    step2Data.value = payload
  }
  // Step3 → Step4：接收 payload 存入 step3Data
  if (page === 'step4' && payload) {
    step3Data.value = payload
  }
  currentPage.value = page
  // 切換頁面時捲動到最上方
  window.scrollTo({ top: 0, behavior: 'smooth' })
}
</script>

<template>
  <div class="container py-4">
    <template v-if="currentPage !== 'charterRequest'">
      <!-- 麵包屑 -->
      <nav aria-label="breadcrumb" class="mb-4">
        <ol class="breadcrumb">
          <li class="breadcrumb-item"><a href="#" @click.prevent="navigate('landing')" class="text-decoration-none">首頁</a></li>
          <li class="breadcrumb-item"><a href="#" @click.prevent="navigate('landing')" class="text-decoration-none">專車接送</a></li>
          <li class="breadcrumb-item active" aria-current="page">機場接送預約</li>
        </ol>
      </nav>

      <!-- 標題與說明 -->
      <div class="text-center mb-5">
        <h2 class="fw-bold text-dark mb-3">機場接送線上預約</h2>
        <p class="text-muted">提供桃園機場、松山機場專車接送服務，24小時全天候為您安排舒適旅程。</p>
      </div>
    </template>

    <TermsPage v-if="currentPage === 'terms'" :bookingData="bookingData" @navigate="navigate" />
    <Step1BaseInfo v-else-if="currentPage === 'step1'" :bookingData="bookingData" @navigate="navigate" />
    <Step2BookingInfo v-else-if="currentPage === 'step2'" :bookingData="bookingData" @navigate="navigate" />
    <Step3CostDetail
      v-else-if="currentPage === 'step3'"
      :bookingData="bookingData"
      :step2Data="step2Data"
      @navigate="navigate"
    />
    <Step4ConfirmOrder
      v-else-if="currentPage === 'step4'"
      :bookingData="bookingData"
      :step2Data="step2Data"
      :step3Data="step3Data"
      @navigate="navigate"
    />
    <CharterRequestView v-else-if="currentPage === 'charterRequest'" @navigate="navigate" />
  </div>
</template>

<style scoped>
</style>
