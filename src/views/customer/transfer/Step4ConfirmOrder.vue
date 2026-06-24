<script setup>
import { ref } from 'vue'
import StepProgressBar from '@/components/customer/transfer/StepProgressBar.vue'
import request from '@/api/index'

const emit = defineEmits(['navigate'])
const props = defineProps({
  bookingData: { type: Object, required: true },
  step2Data: { type: Object, required: true },
  step3Data: { type: Object, required: true }
})

// ===== 提交狀態 =====
const isSubmitting = ref(false)
const submitted = ref(false)

// ===== 格式化日期時間 =====
const formatDateTime = (isoStr) => {
  if (!isoStr) return '–'
  try {
    const d = new Date(isoStr)
    const y = d.getFullYear()
    const m = String(d.getMonth() + 1).padStart(2, '0')
    const day = String(d.getDate()).padStart(2, '0')
    const h = String(d.getHours()).padStart(2, '0')
    const min = String(d.getMinutes()).padStart(2, '0')
    return `${y}/${m}/${day} ${h}:${min}`
  } catch {
    return isoStr
  }
}

// ===== 安全座椅文字 =====
const seatSummary = (() => {
  const parts = []
  if (Number(props.step2Data.babySeat) > 0) parts.push(`嬰兒座椅 ${props.step2Data.babySeat} 件`)
  if (Number(props.step2Data.childSeat) > 0) parts.push(`幼童座椅 ${props.step2Data.childSeat} 件`)
  if (Number(props.step2Data.boosterSeat) > 0) parts.push(`增高墊 ${props.step2Data.boosterSeat} 件`)
  return parts.length > 0 ? parts.join('、') : '無'
})()

// ===== 發票顯示 =====
const invoiceDisplay = (() => {
  const type = props.step3Data.invoiceType
  if (type === '個人發票-個人截具' && props.step3Data.invoiceCarrierId) {
    return `${type}（${props.step3Data.invoiceCarrierId}）`
  }
  if (type === '公司發票-索取電子檔' && props.step3Data.invoiceTaxId) {
    return `${type}（統編：${props.step3Data.invoiceTaxId}）`
  }
  return type
})()

// ===== 確認送出 =====
const confirmSubmit = async () => {
  if (isSubmitting.value) return

  const ok = confirm('確認送出預約？送出後將無法自行修改，如需變更請聯繫客服。')
  if (!ok) return

  isSubmitting.value = true

  try {
    // 組合送給後端的 TransferOrder JSON
    const orderData = {
      custId: props.step2Data.custId || props.bookingData.custId,
      custPhone: props.step2Data.custPhone || props.bookingData.custPhone,
      rateId: props.step3Data.rateId,
      transferType: props.step2Data.transferType,
      pickupLocation: props.step2Data.pickupLocation,
      dropoffLocation: props.step2Data.dropoffLocation,
      scheduledPickupTime: props.step2Data.scheduledPickupTime,
      passengerCount: props.step2Data.passengerCount,
      luggageCount: props.step2Data.luggageCount,
      carType: props.step2Data.carType,
      totalAmount: props.step3Data.totalAmount,
      status: '待處理',
      note: buildNote()
    }

    await request.post('/transferOrder', orderData)
    submitted.value = true
  } catch (error) {
    console.error('預約失敗:', error)
    alert('預約失敗，請稍後再試或聯繫客服。')
  } finally {
    isSubmitting.value = false
  }
}

// ===== 建立備註內容 =====
const buildNote = () => {
  const lines = []
  if (props.step2Data.note) {
    lines.push(props.step2Data.note)
  }
  lines.push(`發票：${invoiceDisplay}`)
  return lines.join('\n')
}
</script>

<template>
  <div class="container-fluid py-4">

    <!-- 步驟進度條 -->
    <StepProgressBar :currentStep="4" />

    <!-- ★ 送出成功畫面 ★ -->
    <div v-if="submitted" class="card border-0 shadow-sm rounded-4">
      <div class="card-body p-5 text-center">
        <div class="mb-4">
          <i class="fa-solid fa-circle-check fa-4x text-success"></i>
        </div>
        <h3 class="fw-bold mb-3">預約已成功送出！</h3>
        <p class="text-muted mb-1">感謝您的預約，我們將盡快為您安排專車。</p>
        <p class="text-muted mb-4">確認通知將以信件發送至您的信箱，請留意訊息。</p>

        <div class="card bg-light border-0 rounded-3 mx-auto mb-4" style="max-width: 400px;">
          <div class="card-body py-3">
            <div class="d-flex justify-content-between mb-2">
              <span class="text-muted small">預約人</span>
              <span class="fw-semibold">{{ bookingData.custName }}</span>
            </div>
            <div class="d-flex justify-content-between mb-2">
              <span class="text-muted small">聯絡電話</span>
              <span class="fw-semibold">{{ bookingData.custPhone }}</span>
            </div>
            <div class="d-flex justify-content-between">
              <span class="text-muted small">預估金額</span>
              <span class="fw-bold text-primary">{{ step3Data.totalAmount?.toLocaleString() }} 元</span>
            </div>
          </div>
        </div>

        <div class="d-flex justify-content-center gap-3">
          <button class="btn btn-outline-primary px-4" @click="emit('navigate', 'landing')">
            <i class="fa-solid fa-home me-1"></i>回首頁
          </button>
        </div>
      </div>
    </div>

    <!-- ★ 確認訂單畫面 ★ -->
    <div v-else class="card border-0 shadow-sm rounded-4">
      <div class="card-body p-4">
        <h4 class="fw-bold text-center mb-2">確認訂單</h4>
        <p class="text-muted text-center small mb-4">請確認以下預約資訊無誤後，點擊「確認送出」完成預約。</p>
        <hr />

        <!-- 一、預約人資料 -->
        <div class="mb-4">
          <h6 class="fw-bold border-start border-primary border-4 ps-2 mb-3 text-primary">
            <i class="fa-solid fa-user me-2"></i>預約人資料
          </h6>
          <div class="row g-2 ps-3">
            <div class="col-md-6">
              <div class="d-flex">
                <span class="text-muted small me-2" style="min-width: 80px;">姓　　名：</span>
                <span class="fw-semibold">{{ bookingData.custName }}</span>
              </div>
            </div>
            <div class="col-md-6">
              <div class="d-flex">
                <span class="text-muted small me-2" style="min-width: 80px;">聯絡電話：</span>
                <span class="fw-semibold">{{ bookingData.custPhone }}</span>
              </div>
            </div>
            <div class="col-md-6">
              <div class="d-flex">
                <span class="text-muted small me-2" style="min-width: 80px;">電子信箱：</span>
                <span class="fw-semibold">{{ bookingData.email || '–' }}</span>
              </div>
            </div>
            <div v-if="bookingData.phone2" class="col-md-6">
              <div class="d-flex">
                <span class="text-muted small me-2" style="min-width: 80px;">備用電話：</span>
                <span class="fw-semibold">{{ bookingData.phone2 }}</span>
              </div>
            </div>
          </div>
        </div>

        <hr />

        <!-- 二、預約行程資料 -->
        <div class="mb-4">
          <h6 class="fw-bold border-start border-primary border-4 ps-2 mb-3 text-primary">
            <i class="fa-solid fa-route me-2"></i>預約行程
          </h6>
          <div class="row g-2 ps-3">
            <div class="col-md-6">
              <div class="d-flex">
                <span class="text-muted small me-2" style="min-width: 100px;">接送類別：</span>
                <span class="fw-semibold">{{ step2Data.transferType }}</span>
              </div>
            </div>
            <div class="col-md-6">
              <div class="d-flex">
                <span class="text-muted small me-2" style="min-width: 100px;">預約時間：</span>
                <span class="fw-semibold">{{ formatDateTime(step2Data.scheduledPickupTime) }}</span>
              </div>
            </div>
            <div class="col-12">
              <div class="d-flex">
                <span class="text-muted small me-2" style="min-width: 100px;">上車地點：</span>
                <span class="fw-semibold">{{ step2Data.pickupLocation }}</span>
              </div>
            </div>
            <div class="col-12">
              <div class="d-flex">
                <span class="text-muted small me-2" style="min-width: 100px;">下車地點：</span>
                <span class="fw-semibold">{{ step2Data.dropoffLocation }}</span>
              </div>
            </div>
          </div>
        </div>

        <hr />

        <!-- 三、乘車資訊 -->
        <div class="mb-4">
          <h6 class="fw-bold border-start border-primary border-4 ps-2 mb-3 text-primary">
            <i class="fa-solid fa-car me-2"></i>乘車資訊
          </h6>
          <div class="row g-2 ps-3">
            <div class="col-md-6">
              <div class="d-flex">
                <span class="text-muted small me-2" style="min-width: 100px;">選擇車型：</span>
                <span class="fw-semibold">{{ step2Data.carType }}</span>
              </div>
            </div>
            <div v-if="step2Data.carModel && step2Data.carModel !== '預設'" class="col-md-6">
              <div class="d-flex">
                <span class="text-muted small me-2" style="min-width: 100px;">車　　款：</span>
                <span class="fw-semibold">{{ step2Data.carModel }}</span>
              </div>
            </div>
            <div class="col-md-6">
              <div class="d-flex">
                <span class="text-muted small me-2" style="min-width: 100px;">乘客人數：</span>
                <span class="fw-semibold">{{ step2Data.passengerCount }} 人</span>
              </div>
            </div>
            <div class="col-md-6">
              <div class="d-flex">
                <span class="text-muted small me-2" style="min-width: 100px;">行李件數：</span>
                <span class="fw-semibold">{{ step2Data.luggageCount }} 件</span>
              </div>
            </div>
            <div class="col-md-6">
              <div class="d-flex">
                <span class="text-muted small me-2" style="min-width: 100px;">安全座椅：</span>
                <span class="fw-semibold">{{ seatSummary }}</span>
              </div>
            </div>
            <div class="col-md-6">
              <div class="d-flex">
                <span class="text-muted small me-2" style="min-width: 100px;">舉牌服務：</span>
                <span class="fw-semibold">
                  {{ step2Data.needSign === '是' ? `是（${step2Data.signName}）` : '否' }}
                </span>
              </div>
            </div>
          </div>
        </div>

        <hr />

        <!-- 四、費用與發票 -->
        <div class="mb-4">
          <h6 class="fw-bold border-start border-primary border-4 ps-2 mb-3 text-primary">
            <i class="fa-solid fa-receipt me-2"></i>費用與發票
          </h6>
          <div class="row g-2 ps-3">
            <div class="col-md-6">
              <div class="d-flex">
                <span class="text-muted small me-2" style="min-width: 100px;">發票類型：</span>
                <span class="fw-semibold">{{ invoiceDisplay }}</span>
              </div>
            </div>
          </div>
          <div class="row align-items-center mt-3 ps-3">
            <div class="col-md-4">
              <span class="fw-bold fs-5">預估總金額：</span>
            </div>
            <div class="col-md-8 text-md-end">
              <span class="fw-bold fs-3 text-primary">
                {{ step3Data.totalAmount?.toLocaleString() }} 元
              </span>
            </div>
          </div>
        </div>

        <hr />

        <!-- 注意事項 -->
        <div class="alert alert-light border rounded-3 mb-4">
          <h6 class="fw-bold mb-2"><i class="fa-solid fa-circle-info me-1 text-primary"></i>注意事項</h6>
          <ul class="small text-muted mb-0 ps-3">
            <li>預約資料一經送出即無法自行修改，如需變更請撥打客服專線。</li>
            <li>實際費用以司機到達後確認之路線計算為準。</li>
            <li>若航班延誤，本公司提供免費等候 60 分鐘。</li>
            <li>取消政策：搭車前 12 小時以上取消全額退費，6-12 小時取消收取 50% 費用。</li>
          </ul>
        </div>

        <!-- 動作按鈕 -->
        <div class="d-flex justify-content-center gap-3 pt-3 border-top">
          <button class="btn btn-light px-4" @click="emit('navigate', 'step3')" :disabled="isSubmitting">
            <i class="fa-solid fa-arrow-left me-1"></i>上一步
          </button>
          <button class="btn btn-success px-5 rounded-pill fw-bold" :disabled="isSubmitting" @click="confirmSubmit">
            <template v-if="isSubmitting">
              <i class="fa-solid fa-spinner fa-spin me-1"></i>送出中...
            </template>
            <template v-else>
              <i class="fa-solid fa-paper-plane me-1"></i>確認送出
            </template>
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped></style>
