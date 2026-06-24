<script setup>
import { ref, computed, watch } from 'vue'
import StepProgressBar from '@/components/customer/transfer/StepProgressBar.vue'
import { taiwanDistricts } from '@/utils/taiwanDistricts'
import request from '@/api/index'

const emit = defineEmits(['navigate'])
const props = defineProps({
  bookingData: { type: Object, required: true }
})

// ===== 前往費用明細 =====
const goToStep3 = () => {
  // 基本欄位驗證
  if (!pickupDate.value || !airportName.value || !terminal.value ||
    !pickupCity.value || !pickupDistrict.value || !pickupAddress.value) {
    alert('請填寫所有必填欄位後再繼續。')
    return
  }
  // 確保距離已經計算完成
  if (distanceKm.value === null) {
    alert('正在計算乘車距離中，請稍候再試...')
    return
  }
  // 組合上車/下車地點
  const transferType = props.bookingData.transferType
  let pickupLocation, dropoffLocation
  if (transferType === '送機') {
    pickupLocation = `${pickupCity.value}${pickupDistrict.value}${pickupAddress.value}`
    dropoffLocation = `${airportName.value} ${terminal.value}`
  } else {
    pickupLocation = `${airportName.value} ${terminal.value}`
    dropoffLocation = `${pickupCity.value}${pickupDistrict.value}${pickupAddress.value}`
  }
  // 組合備註
  const noteLines = []
  if (flightCode.value) noteLines.push(`班機代碼: ${flightCode.value}`)
  if (flightHour.value && flightMinute.value) noteLines.push(`班機時間: ${flightHour.value}:${flightMinute.value}`)
  noteLines.push(`車型: ${carType.value}`)
  if (carModel.value && carModel.value !== '預設') noteLines.push(`車款: ${carModel.value}`)
  noteLines.push(`行李數: ${luggageCount.value}`)
  if (babySeat.value > 0) noteLines.push(`嬰兒座椅(0-2歲): ${babySeat.value}`)
  if (childSeat.value > 0) noteLines.push(`幼童座椅(2-4歲): ${childSeat.value}`)
  if (boosterSeat.value > 0) noteLines.push(`兒童增高墊(4-12歲): ${boosterSeat.value}`)
  if (needSign.value === '是' && signName.value) noteLines.push(`舉牌姓名: ${signName.value}`)
  if (props.bookingData.email || props.bookingData.custEmail) {
    noteLines.push(`Email: ${props.bookingData.custEmail || props.bookingData.email}`)
  }
  emit('navigate', 'step3', {
    custId: props.bookingData.custId,
    custPhone: props.bookingData.custPhone,
    transferType: transferType,
    pickupLocation,
    dropoffLocation,
    scheduledPickupTime: `${pickupDate.value}T${pickupHour.value}:${pickupMinute.value}:00`,
    passengerCount: passengerCount.value,
    luggageCount: luggageCount.value,
    carType: carType.value,
    carModel: carModel.value,
    needSign: needSign.value,
    signName: signName.value,
    babySeat: babySeat.value,
    childSeat: childSeat.value,
    boosterSeat: boosterSeat.value,
    note: noteLines.join('\n'),
    distanceKm: distanceKm.value
  })
}

// ===== 預約上車時間 =====
const pickupDate = ref('')
const pickupHour = ref('08')
const pickupMinute = ref('00')

// ===== 機場資訊 =====
const airportName = ref('')
const terminal = ref('')
const flightCode = ref('')
const flightHour = ref('08')
const flightMinute = ref('00')

const airports = [
  { name: '桃園國際機場', terminals: ['第一航廈T1', '第二航廈T2', '第三航廈T3'] },
  { name: '松山機場', terminals: ['國內航廈', '國際航廈'] }
]
const availableTerminals = computed(() => {
  const ap = airports.find(a => a.name === airportName.value)
  return ap ? ap.terminals : []
})

// ===== 上車地點（縣市連動）=====
const cities = Object.keys(taiwanDistricts)
const pickupCity = ref('')
const pickupDistrict = ref('')
const pickupAddress = ref('')
const availableDistricts = computed(() => pickupCity.value ? taiwanDistricts[pickupCity.value] : [])

// ===== 車型 =====
const carType = ref('小型轎車')
const carModel = ref('')  // 新增：記錄選擇的車款
const distanceKm = ref(null) // 里程數（km）

const carTypes = [
  {
    value: '小型轎車',
    models: [{ name: '預設', maxPassenger: 4, maxLuggage: 2 }]
  },
  {
    value: '中型轎車',
    models: [{ name: '預設', maxPassenger: 4, maxLuggage: 3 }]
  },
  {
    value: '休旅車',
    models: [
      { name: 'HONDA CR-V', maxPassenger: 4, maxLuggage: 3 },
      { name: 'TOYOTA Sienta', maxPassenger: 6, maxLuggage: 2 }
    ]
  },
  {
    value: '廂型車',
    models: [{ name: '預設', maxPassenger: 7, maxLuggage: 8 }]
  },
  {
    value: '電動車',
    models: [{ name: '預設', maxPassenger: 4, maxLuggage: 3 }]
  }
]

// 目前車型底下的款式列表
const availableModels = computed(() => {
  const found = carTypes.find(t => t.value === carType.value)
  return found ? found.models : []
})

// 目前選擇的車款規格（驅動乘客數/行李數上限）
const selectedCarInfo = computed(() => {
  if (availableModels.value.length === 1) {
    return availableModels.value[0]  // 只有一款就直接用
  }
  return availableModels.value.find(m => m.name === carModel.value) || null
})

const passengerCount = ref(1)
const luggageCount = ref(1)

// ===== 安全座椅 =====
const babySeat = ref(0)
const childSeat = ref(0)
const boosterSeat = ref(0)

// ===== 舉牌 =====
const needSign = ref('否')
const signName = ref('')

// ===== 距離計算 =====
const fetchDistance = async () => {
  const transferType = props.bookingData.transferType
  const cityAddr = `${pickupCity.value}${pickupDistrict.value}${pickupAddress.value}`
  const airportAddr = `${airportName.value} ${terminal.value}`

  if (!pickupCity.value || !pickupDistrict.value || !pickupAddress.value || !airportName.value || !terminal.value) return

  const origins = transferType === '送機' ? cityAddr : airportAddr
  const destinations = transferType === '送機' ? airportAddr : cityAddr

  try {
    // 使用 request（帶 JWT Token）而非裸 axios，避免被 Spring Security 擋掉
    const response = await request.get('/distance', {
      params: { origins, destinations }
    })
    const meters = response.data.rows[0].elements[0].distance.value
    distanceKm.value = Math.round(meters / 100) / 10
  } catch (error) {
    console.error('距離計算失敗:', error)
    distanceKm.value = null
  }
}

// 當地址欄位都填完時自動觸發
watch([pickupCity, pickupDistrict, pickupAddress, airportName, terminal], () => {
  fetchDistance()
})

// ===== 提交 =====
const isSubmitting = ref(false)

const submitBooking = async () => {
  // 組合預約時間
  const scheduledPickupTime = `${pickupDate.value}T${pickupHour.value}:${pickupMinute.value}:00`

  // 組合上車/下車地點
  let pickupLocation = ''
  let dropoffLocation = ''
  const transferType = props.bookingData.transferType

  if (transferType === '送機') {
    // 送機：上車=市區地址，下車=機場
    pickupLocation = `${pickupCity.value}${pickupDistrict.value}${pickupAddress.value}`
    dropoffLocation = `${airportName.value}${terminal.value}`
  } else {
    // 接機：上車=機場，下車=市區地址
    pickupLocation = `${airportName.value}${terminal.value}`
    dropoffLocation = `${pickupCity.value}${pickupDistrict.value}${pickupAddress.value}`
  }

  // 組合備註
  const noteLines = []
  if (flightCode.value) noteLines.push(`班機代碼: ${flightCode.value}`)
  if (flightHour.value && flightMinute.value) noteLines.push(`班機時間: ${flightHour.value}:${flightMinute.value}`)
  noteLines.push(`車型: ${carType.value}`)
  noteLines.push(`行李數: ${luggageCount.value}`)
  if (babySeat.value > 0) noteLines.push(`嬰兒座椅(0-2歲): ${babySeat.value}`)
  if (childSeat.value > 0) noteLines.push(`幼童座椅(2-4歲): ${childSeat.value}`)
  if (boosterSeat.value > 0) noteLines.push(`兒童增高墊(4-12歲): ${boosterSeat.value}`)
  if (needSign.value === '是' && signName.value) noteLines.push(`舉牌姓名: ${signName.value}`)
  if (props.bookingData.email) noteLines.push(`Email: ${props.bookingData.email}`)

  const orderData = {
    custId: props.bookingData.custId,
    custPhone: props.bookingData.custPhone,
    transferType: transferType,
    pickupLocation: pickupLocation,
    dropoffLocation: dropoffLocation,
    scheduledPickupTime: scheduledPickupTime,
    passengerCount: passengerCount.value,
    status: '待處理',
    note: noteLines.join('\n')
  }

  isSubmitting.value = true
  try {
    await request.post('/transferOrder', orderData)
    alert('預約成功！我們將盡快聯繫您確認訂單。')
    emit('navigate', 'landing')
  } catch (error) {
    console.error('預約失敗:', error)
    alert('預約失敗，請稍後再試或聯繫客服。')
  } finally {
    isSubmitting.value = false
  }
}

// ===== Demo 一鍵代入 =====
const fillDemo = () => {
  pickupDate.value = '2026-06-01'
  pickupHour.value = '05'
  pickupMinute.value = '30'

  airportName.value = '桃園國際機場'
  terminal.value = '第一航廈T1'
  flightCode.value = 'JX233'
  flightHour.value = '08'
  flightMinute.value = '30'

  pickupCity.value = '台北市'
  pickupDistrict.value = '北投區'
  pickupAddress.value = '永欣里天母西路115號'

  carType.value = '休旅車'
  carModel.value = 'HONDA CR-V'
  passengerCount.value = 2
  luggageCount.value = 2

  babySeat.value = 0
  childSeat.value = 0
  boosterSeat.value = 0

  needSign.value = '否'
  signName.value = ''
}
</script>

<template>
  <div class="container-fluid py-4">

    <!-- 步驟進度條 -->
    <StepProgressBar :currentStep="2" />

    <!-- 表單卡片 -->
    <div class="card border-0 shadow-sm rounded-4">
      <div class="card-body p-4">
        <h4 class="fw-bold text-center mb-4">預約資訊</h4>

        <div class="row g-3">

          <!-- 預約上車時間 -->
          <div class="col-12">
            <div class="row align-items-start">
              <div class="col-md-3">
                <label class="form-label text-muted small fw-bold mb-1">預約上車時間 <span
                    class="text-danger">*</span></label>
              </div>
              <div class="col-md-9">
                <div class="d-flex gap-2 flex-wrap">
                  <input v-model="pickupDate" type="date" class="form-control" style="max-width: 180px;" required />
                  <select v-model="pickupHour" class="form-select" style="max-width: 90px;">
                    <option v-for="h in 24" :key="h - 1" :value="String(h - 1).padStart(2, '0')">{{ String(h -
                      1).padStart(2,
                        '0') }} 時</option>
                  </select>
                  <select v-model="pickupMinute" class="form-select" style="max-width: 90px;">
                    <option v-for="m in 60" :key="m - 1" :value="String(m - 1).padStart(2, '0')">{{ String(m -
                      1).padStart(2,
                        '0') }} 分</option>
                  </select>
                </div>
                <small class="text-primary d-block mt-1"><i class="fa-solid fa-circle-info me-1"></i>請至少提前 24
                  小時預約</small>
              </div>
            </div>
          </div>

          <!-- 機場 -->
          <div class="col-12">
            <div class="row align-items-start">
              <div class="col-md-3">
                <label class="form-label text-muted small fw-bold mb-1">機場 <span class="text-danger">*</span></label>
              </div>
              <div class="col-md-9">
                <div class="d-flex gap-2 flex-wrap">
                  <select v-model="airportName" class="form-select" style="max-width: 200px;" required>
                    <option value="" disabled>選擇機場</option>
                    <option v-for="ap in airports" :key="ap.name" :value="ap.name">{{ ap.name }}</option>
                  </select>
                  <select v-model="terminal" class="form-select" style="max-width: 160px;" :disabled="!airportName"
                    required>
                    <option value="" disabled>選擇航廈</option>
                    <option v-for="t in availableTerminals" :key="t" :value="t">{{ t }}</option>
                  </select>
                  <input v-model="flightCode" type="text" class="form-control" placeholder="班次代碼"
                    style="max-width: 140px;" />
                </div>
              </div>
            </div>
          </div>

          <!-- 班機起飛時間 -->
          <div class="col-12">
            <div class="row align-items-center">
              <div class="col-md-3">
                <label class="form-label text-muted small fw-bold mb-1">班機起飛時間</label>
              </div>
              <div class="col-md-9">
                <div class="d-flex gap-2">
                  <select v-model="flightHour" class="form-select" style="max-width: 90px;">
                    <option v-for="h in 24" :key="h - 1" :value="String(h - 1).padStart(2, '0')">{{ String(h -
                      1).padStart(2,
                        '0') }} 時</option>
                  </select>
                  <select v-model="flightMinute" class="form-select" style="max-width: 90px;">
                    <option v-for="m in 60" :key="m - 1" :value="String(m - 1).padStart(2, '00')">{{ String(m -
                      1).padStart(2,
                        '00') }} 分</option>
                  </select>
                </div>
              </div>
            </div>
          </div>

          <!-- 上車/下車地點（市區端） -->
          <div class="col-12">
            <div class="row align-items-start">
              <div class="col-md-3">
                <label class="form-label text-muted small fw-bold mb-1">
                  {{ bookingData.transferType === '送機' ? '上車地點' : '下車地點' }}
                  <span class="text-danger">*</span>
                </label>
              </div>
              <div class="col-md-9">
                <div class="d-flex gap-2 flex-wrap">
                  <select v-model="pickupCity" class="form-select" style="max-width: 120px;" required>
                    <option value="" disabled>縣市</option>
                    <option v-for="city in cities" :key="city" :value="city">{{ city }}</option>
                  </select>
                  <select v-model="pickupDistrict" class="form-select" style="max-width: 120px;" :disabled="!pickupCity"
                    required>
                    <option value="" disabled>區域</option>
                    <option v-for="dist in availableDistricts" :key="dist" :value="dist">{{ dist }}</option>
                  </select>
                  <input v-model="pickupAddress" type="text" class="form-control" placeholder="詳細地址（路/街/巷/弄/號）"
                    required />
                </div>
              </div>
            </div>
          </div>

          <hr />

          <!-- 選擇車型 -->
          <div class="col-12">
            <div class="row align-items-start">
              <div class="col-md-3">
                <label class="form-label text-muted small fw-bold mb-1">選擇車型 <span class="text-danger">*</span></label>
              </div>
              <div class="col-md-9">
                <div class="d-flex gap-3 flex-wrap mb-3">
                  <div v-for="ct in carTypes" :key="ct.value" class="form-check">
                    <input class="form-check-input" type="radio" :id="'car-' + ct.value" :value="ct.value"
                      v-model="carType" @change="carModel = ''" />
                    <label class="form-check-label" :for="'car-' + ct.value">{{ ct.value }}</label>
                  </div>
                </div>

                <!-- 車款細選（只有多款式才顯示，例如休旅車） -->
                <div v-if="availableModels.length > 1" class="mb-3">
                  <label class="form-label text-muted small mb-1">選擇車款 <span class="text-danger">*</span></label>
                  <div class="d-flex gap-3 flex-wrap">
                    <div v-for="model in availableModels" :key="model.name" class="form-check">
                      <input class="form-check-input" type="radio" :id="'model-' + model.name" :value="model.name"
                        v-model="carModel" />
                      <label class="form-check-label" :for="'model-' + model.name">
                        {{ model.name }}
                        <small class="text-muted">（最多 {{ model.maxPassenger }} 人 / {{ model.maxLuggage }} 件）</small>
                      </label>
                    </div>
                  </div>
                </div>
                <div class="d-flex gap-3 flex-wrap mb-2">
                  <div>
                    <label class="form-label text-muted small mb-1">乘客人數</label>
                    <select v-model.number="passengerCount" class="form-select" style="max-width: 100px;">
                      <option v-for="n in (selectedCarInfo?.maxPassenger || 3)" :key="n" :value="n">{{ n }} 人</option>
                    </select>
                  </div>
                  <div>
                    <label class="form-label text-muted small mb-1">行李數</label>
                    <select v-model.number="luggageCount" class="form-select" style="max-width: 100px;">
                      <option v-for="n in (selectedCarInfo?.maxLuggage || 2)" :key="n" :value="n">{{ n }} 件</option>
                    </select>
                  </div>
                </div>
                <small class="text-danger fw-bold d-block"><i
                    class="fa-solid fa-triangle-exclamation me-1"></i>行李數如超出標準數量，可能需要加訂車輛，客服人員將與您確認。</small>
              </div>
            </div>
          </div>

          <hr />

          <!-- 安全座椅 -->
          <div class="col-12">
            <div class="row align-items-start">
              <div class="col-md-3">
                <label class="form-label text-muted small fw-bold mb-1">安全座椅</label>
              </div>
              <div class="col-md-9">
                <div class="d-flex gap-3 flex-wrap">
                  <div>
                    <label class="form-label text-muted small mb-1">嬰兒型 (0-2歲)</label>
                    <select v-model.number="babySeat" class="form-select" style="max-width: 80px;">
                      <option v-for="n in 4" :key="n - 1" :value="n - 1">{{ n - 1 }}</option>
                    </select>
                  </div>
                  <div>
                    <label class="form-label text-muted small mb-1">幼童型 (2-4歲)</label>
                    <select v-model.number="childSeat" class="form-select" style="max-width: 80px;">
                      <option v-for="n in 4" :key="n - 1" :value="n - 1">{{ n - 1 }}</option>
                    </select>
                  </div>
                  <div>
                    <label class="form-label text-muted small mb-1">兒童增高墊 (4-12歲)</label>
                    <select v-model.number="boosterSeat" class="form-select" style="max-width: 80px;">
                      <option v-for="n in 4" :key="n - 1" :value="n - 1">{{ n - 1 }}</option>
                    </select>
                  </div>
                </div>
                <small class="text-info d-block mt-2">
                  <i class="fa-solid fa-circle-info me-1"></i>安全座椅每件加收 150 元。
                </small>
              </div>
            </div>
          </div>

          <!-- 舉牌 -->
          <div class="col-12">
            <div class="row align-items-start">
              <div class="col-md-3">
                <label class="form-label text-muted small fw-bold mb-1">是否需舉牌</label>
              </div>
              <div class="col-md-9">
                <div class="d-flex gap-3 mb-2">
                  <div class="form-check">
                    <input class="form-check-input" type="radio" id="sign-no" value="否" v-model="needSign" />
                    <label class="form-check-label" for="sign-no">否</label>
                  </div>
                  <div class="form-check">
                    <input class="form-check-input" type="radio" id="sign-yes" value="是" v-model="needSign" />
                    <label class="form-check-label" for="sign-yes">是</label>
                  </div>
                </div>
                <input v-if="needSign === '是'" v-model="signName" type="text" class="form-control" placeholder="請輸入舉牌姓名"
                  style="max-width: 300px;" />
                <small class="text-info d-block mt-2">
                  <i class="fa-solid fa-circle-info me-1"></i>舉牌服務加收 200 元。
                </small>
              </div>
            </div>
          </div>

        </div>

        <!-- 動作按鈕 -->
        <div class="d-flex justify-content-center gap-3 mt-4 pt-3 border-top">
          <button class="btn btn-light px-4" @click="emit('navigate', 'step1')">
            <i class="fa-solid fa-arrow-left me-1"></i>上一步
          </button>
          <button class="btn btn-primary px-5 rounded-pill" @click="goToStep3">
            下一步 <i class="fa-solid fa-arrow-right ms-1"></i>
          </button>
          <button class="btn btn-outline-warning px-4 rounded-pill" @click="fillDemo" title="一鍵填入Demo資料">
            <i class="fa-solid fa-wand-magic-sparkles me-1"></i>Demo 代入
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
@media (max-width: 768px) {

  .row.align-items-center .col-md-3,
  .row.align-items-start .col-md-3 {
    margin-bottom: 0.25rem;
  }
}
</style>
