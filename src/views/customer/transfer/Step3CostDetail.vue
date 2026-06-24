<script setup>
import { ref, computed, onMounted } from 'vue'
import StepProgressBar from '@/components/customer/transfer/StepProgressBar.vue'
import request from '@/api/index'

const emit = defineEmits(['navigate'])
const props = defineProps({
  bookingData: { type: Object, required: true },
  step2Data: { type: Object, required: true }
})

// ===== 發票 =====
const invoiceType = ref('個人發票-會員截具')
const invoiceCarrierId = ref('')
const invoiceTaxId = ref('')
// 載具格式驗證：第1碼固定「/」，第2~8碼由 0-9、A-Z、. - + 組成，總長8碼
const carrierIdDirty = computed(() => invoiceCarrierId.value.length > 0)
const carrierIdValid = computed(() => {
  if (invoiceType.value !== '個人發票-個人截具') return true
  return /^\/[A-Z0-9.\-+]{7}$/.test(invoiceCarrierId.value.toUpperCase())
})

// 統一編號驗證：8位數字
const taxIdDirty = computed(() => invoiceTaxId.value.length > 0)
const taxIdValid = computed(() => {
  if (invoiceType.value !== '公司發票-索取電子檔') return true
  return /^\d{8}$/.test(invoiceTaxId.value)
})

// ===== 費率資料（從後端撈取） =====
const rateInfo = ref(null)
const rateLoading = ref(true)
const rateError = ref(false)

onMounted(async () => {
  try {
    const res = await request.get('/transferRate')
    // 撈取符合車型的費率（isActive = true）
    const allRates = Array.isArray(res.data) ? res.data : []
    const matched = allRates.find(
      r => r.isActive && r.vehicleType === props.step2Data.carType
    )
    // 若無精確匹配則取第一筆有效費率作為預設
    rateInfo.value = matched || allRates.find(r => r.isActive) || null
  } catch (e) {
    console.error('費率取得失敗', e)
    rateError.value = true
  } finally {
    rateLoading.value = false
  }
})

// ===== 費用計算 =====
// 里程費（perKmFee × 里程數）
const kmFee = computed(() => {
  if (!rateInfo.value) return 0
  const perKm = Number(rateInfo.value.perKmFee) || 0
  const km = Number(props.step2Data.distanceKm) || 0
  return Math.round(perKm * km)
})

// 基本接送費（baseFee + 里程費）
const baseFee = computed(() => {
  if (!rateInfo.value) return 0
  return (Number(rateInfo.value.baseFee) || 0) + kmFee.value
})

// 舉牌加價（每次固定 200 元）
const signFee = computed(() => {
  return props.step2Data.needSign === '是' ? 200 : 0
})

// 安全座椅加價（每個 150 元）
const seatFee = computed(() => {
  const total =
    (Number(props.step2Data.babySeat) || 0) +
    (Number(props.step2Data.childSeat) || 0) +
    (Number(props.step2Data.boosterSeat) || 0)
  return total * 150
})

// 調度費（目前預設 0）
const dispatchFee = computed(() => 0)

// 其他費用（目前預設 0）
const otherFee = computed(() => 0)

// 總金額
const totalAmount = computed(() => {
  return (
    baseFee.value +
    signFee.value +
    seatFee.value +
    dispatchFee.value +
    otherFee.value
  )
})

// ===== 同意條款 =====
const agreed = ref(false)

// ===== 下一步 =====
const goNext = () => {
  if (invoiceType.value === '個人發票-個人截具' && !invoiceCarrierId.value.trim()) {
    alert('請輸入手機條碼載具')
    return
  }
  if (invoiceType.value === '公司發票-索取電子檔' && !invoiceTaxId.value.trim()) {
    alert('請輸入公司統一編號')
    return
  }
  if (!agreed.value) {
    alert('請先勾選同意條款後再繼續。')
    return
  }
  if (!carrierIdValid.value) {
    alert('載具格式錯誤，總長度須為 8 碼：第 1 碼為「/」，第 2~8 碼為數字、大寫英文或 . - +（例如 /ABC+012）')
    return
  }
  if (!taxIdValid.value) {
    alert('統一編號格式錯誤，請輸入 8 位數字')
    return
  }
  // 將費用明細與 rateId 一起傳回給父層
  emit('navigate', 'step4', {
    rateId: rateInfo.value?.rateId || null,
    totalAmount: totalAmount.value,
    invoiceType: invoiceType.value,
    invoiceCarrierId: invoiceCarrierId.value,
    invoiceTaxId: invoiceTaxId.value
  })
}
</script>

<template>
  <div class="py-4 mx-auto" style="max-width: 1100px; width: 100%;">

    <!-- 步驟進度條 -->
    <StepProgressBar :currentStep="3" />

    <!-- 費用明細卡片 -->
    <div class="card border-0 shadow-sm rounded-4">
      <div class="card-body p-4">
        <h4 class="fw-bold text-center mb-4">費用明細</h4>
        <hr />

        <!-- 讀取中 -->
        <div v-if="rateLoading" class="text-center py-5">
          <i class="fa-solid fa-spinner fa-spin fa-2x text-primary"></i>
          <p class="mt-2 text-muted">正在計算費用...</p>
        </div>

        <!-- 讀取失敗 -->
        <div v-else-if="rateError" class="alert alert-warning text-center">
          <i class="fa-solid fa-triangle-exclamation me-2"></i>
          費率資料載入失敗，請重新整理頁面或聯繫客服。
        </div>

        <template v-else>
          <!-- 發票開立 -->
          <div class="row mb-4">
            <div class="col-md-3 text-md-end">
              <label class="form-label text-dark fs-5 fw-bold pt-1">發票開立</label>
            </div>
            <div class="col-md-9">
              <div class="form-check mb-2 fs-6">
                <input class="form-check-input" type="radio" id="inv-member" value="個人發票-會員截具" v-model="invoiceType" />
                <label class="form-check-label fw-semibold" for="inv-member">個人發票 - 會員截具</label>
              </div>
              <div class="form-check mb-2 d-flex align-items-center flex-wrap fs-6">
                <div class="d-flex align-items-center">
                  <input class="form-check-input" type="radio" id="inv-personal" value="個人發票-個人截具"
                    v-model="invoiceType" />
                  <label class="form-check-label ms-2 me-3 fw-semibold" for="inv-personal">個人發票 - 個人截具</label>
                </div>
                <div v-if="invoiceType === '個人發票-個人截具'" class="mt-1 mt-sm-0 invoice-input-wrapper">
                  <div class="position-relative">
                    <input type="text"
                      class="form-control"
                      :class="{ 'is-valid': carrierIdDirty && carrierIdValid, 'is-invalid': carrierIdDirty && !carrierIdValid }"
                      placeholder="/ 開頭共8碼（如 /ABC+012）"
                      v-model="invoiceCarrierId" maxlength="8" />
                  </div>
                  <div v-if="carrierIdDirty && !carrierIdValid" class="text-danger small mt-1" style="font-size: 0.85rem;">
                    格式：/ 開頭 + 7碼英數字或 . - +
                  </div>
                </div>
              </div>
              <div class="form-check mb-2 d-flex align-items-center flex-wrap fs-6">
                <div class="d-flex align-items-center">
                  <input class="form-check-input" type="radio" id="inv-company" value="公司發票-索取電子檔"
                    v-model="invoiceType" />
                  <label class="form-check-label ms-2 me-3 fw-semibold" for="inv-company">公司發票 - 索取電子檔</label>
                </div>
                <div v-if="invoiceType === '公司發票-索取電子檔'" class="mt-1 mt-sm-0 invoice-input-wrapper">
                  <div class="position-relative">
                    <input type="text"
                      class="form-control"
                      :class="{ 'is-valid': taxIdDirty && taxIdValid, 'is-invalid': taxIdDirty && !taxIdValid }"
                      placeholder="請輸入8碼統一編號"
                      v-model="invoiceTaxId" maxlength="8" />
                  </div>
                  <div v-if="taxIdDirty && !taxIdValid" class="text-danger small mt-1">
                    統一編號為 8 位數字
                  </div>
                </div>
              </div>
              <small class="text-muted">
                *若發票要向公司請款報帳，請點選"公司發票"輸入統一編號。
              </small>
            </div>
          </div>

          <hr />

          <!-- 費用明細表 -->
          <div class="row mb-3">
            <div class="col-md-3 text-md-end">
              <label class="form-label text-dark fs-5 fw-bold pt-1">機場接送價格計算</label>
            </div>
            <div class="col-md-9">
              <table class="table table-borderless fee-table mb-0">
                <tbody>
                  <tr class="highlight-row">
                    <td class="highlight-fee-text">基本接送費：</td>
                    <td class="text-end highlight-fee-value">{{ Number(rateInfo?.baseFee).toLocaleString() }} 元</td>
                  </tr>
                  <tr class="highlight-row">
                    <td class="highlight-fee-text">
                      <div class="d-flex align-items-center flex-wrap">
                        <span>里程費</span>
                        <small class="text-muted d-block d-sm-inline ms-sm-2" style="font-size: 0.95rem; font-weight: normal;">
                          （{{ Number(rateInfo?.perKmFee).toLocaleString() }} 元/km
                          × <strong class="text-danger fw-bold mx-1" style="font-size: 1.05rem;">{{ props.step2Data.distanceKm ?? '–' }}</strong> km）
                        </small>：
                      </div>
                      <div class="text-muted fw-normal mt-1 d-flex align-items-center" style="font-size: 0.8rem; letter-spacing: 0.5px;">
                        <i class="fa-solid fa-circle-info me-1 text-info"></i>
                        里程費用計算為「每公里費率 × 里程數」後之金額四捨五入。
                      </div>
                    </td>
                    <td class="text-end highlight-fee-value">{{ kmFee.toLocaleString() }} 元</td>
                  </tr>
                  <tr class="border-top">
                    <td class="text-muted ps-0 fw-semibold">基本接送價格小計：</td>
                    <td class="text-end fw-semibold text-primary">{{ baseFee.toLocaleString() }} 元</td>
                  </tr>
                  <tr>
                    <td class="text-muted ps-0">舉牌加價：</td>
                    <td class="text-end fw-semibold">{{ signFee.toLocaleString() }} 元</td>
                  </tr>
                  <tr>
                    <td class="text-muted ps-0">安全座椅加價：</td>
                    <td class="text-end fw-semibold">{{ seatFee.toLocaleString() }} 元</td>
                  </tr>
                  <tr>
                    <td class="text-muted ps-0">調度費：</td>
                    <td class="text-end fw-semibold">{{ dispatchFee.toLocaleString() }} 元</td>
                  </tr>
                  <tr>
                    <td class="text-muted ps-0">其他費用：</td>
                    <td class="text-end fw-semibold">{{ otherFee.toLocaleString() }} 元</td>
                  </tr>
                </tbody>
              </table>

              <!-- 費率來源說明 -->
              <small v-if="rateInfo" class="text-muted d-block mt-1">
                <i class="fa-solid fa-circle-info me-1 text-primary"></i>
                適用費率：{{ rateInfo.rateName }}（車型：{{ rateInfo.vehicleType }}，基本費 {{
                  Number(rateInfo.baseFee).toLocaleString() }} 元）
              </small>
            </div>
          </div>

          <hr />

          <!-- 總金額 -->
          <div class="row align-items-center mb-3">
            <div class="col-md-3 text-md-end">
              <span class="fw-bold fs-5">總金額：</span>
            </div>
            <div class="col-md-9">
              <div class="text-end" style="max-width: 600px;">
                <span class="fw-bold fs-4 text-primary">{{ totalAmount.toLocaleString() }} 元</span>
              </div>
            </div>
          </div>

          <hr />

          <!-- 同意條款 -->
          <div class="d-flex justify-content-center mb-4">
            <div class="form-check">
              <input class="form-check-input" type="checkbox" id="agree-check" v-model="agreed" size="large" style="margin-top: 0.35rem;" />
              <label class="form-check-label text-muted text-center" for="agree-check" style="font-size: 1rem;">
                我已經詳細閱讀以上資訊並充分明白應注意事項，願配合遵守，請打勾
                <br />
                預約資料一經送出即無法更改，如需變更，請撥打客服專線。
              </label>
            </div>
          </div>

          <!-- 動作按鈕 -->
          <div class="d-flex justify-content-center gap-3 pt-3 border-top">
            <button class="btn btn-light px-4" @click="emit('navigate', 'step2')">
              <i class="fa-solid fa-arrow-left me-1"></i>上一步
            </button>
            <button class="btn btn-primary px-5 rounded-pill" :disabled="!agreed" @click="goNext">
              下一步 <i class="fa-solid fa-arrow-right ms-1"></i>
            </button>
          </div>
        </template>
      </div>
    </div>
  </div>
</template>

<style scoped>
.fee-table {
  font-size: 1.0rem; /* Standard table items: 1.0rem (approx 16px) */
  border-collapse: separate;
  border-spacing: 0 6px;
  max-width: 600px; /* Bring the amounts closer to the labels */
}
.fee-table td {
  padding: 0.5rem 0.5rem;
}
.highlight-row td {
  background-color: rgba(13, 110, 253, 0.06); /* Soft light-blue background */
  vertical-align: middle;
}
.highlight-row td:first-child {
  border-top-left-radius: 8px;
  border-bottom-left-radius: 8px;
  padding-left: 0.75rem;
}
.highlight-row td:last-child {
  border-top-right-radius: 8px;
  border-bottom-right-radius: 8px;
  padding-right: 0.75rem;
}
.highlight-fee-text {
  font-size: 1.1rem; /* Prominent rows: 1.1rem (approx 17.6px) */
  font-weight: 700;
  color: #1e293b;
}
.highlight-fee-value {
  font-size: 1.1rem; /* Prominent rows: 1.1rem (approx 17.6px) */
  font-weight: 700;
  color: #0d6efd;
}
.invoice-input-wrapper {
  min-width: 220px;
}
.invoice-input-wrapper .form-control.is-valid {
  border-color: #198754;
  padding-right: 2.25rem;
  background-image: url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 8 8'%3e%3cpath fill='%23198754' d='M2.3 6.73.6 4.53c-.4-1.04.46-1.4 1.1-.8l1.1 1.4 3.4-3.8c.6-.63 1.6-.27 1.2.7l-4 4.6c-.43.5-.8.4-1.1.1z'/%3e%3c/svg%3e");
  background-repeat: no-repeat;
  background-position: right 0.5rem center;
  background-size: 1rem 1rem;
}
.invoice-input-wrapper .form-control.is-invalid {
  border-color: #dc3545;
  box-shadow: 0 0 0 0.15rem rgba(220, 53, 69, 0.15);
}
</style>
