<script setup>
import { ref, computed, watch } from 'vue';
import viewingappointmentApi from '@/api/usedcar/viewingappointmentApi';
import BaseModal from '@/components/common/BaseModal.vue';
import LoadingSpinner from '@/components/common/LoadingSpinner.vue';
import AlertToast from '@/components/common/AlertToast.vue';

const props = defineProps({
    isVisible: Boolean,
    carList: Array,
    todayStr: String,
    customerList: Array
});

const emit = defineEmits(['close', 'refresh', 'sync']);

const loading = ref(false);
const toast = ref(null);

const getInitialAddForm = () => ({
    usedCarId: '',
    custId: '',
    apptTime: '',
    status: 'PENDING',
    locationId: '',
    message: '',
    notes: ''
});

const addForm = ref(getInitialAddForm());

const availableCars = computed(() => {
    return (props.carList || []).filter(car => {
        // 請根據你剛剛除錯出的真實路徑調整，例如: car.usedCarStatus?.dbCode
        return car.usedCarStatus?.dbCode === 'ACTIVE';
    });
});

const availableCustomers = computed(() => {
    // 這裡過濾掉狀態為 "停權" 的客戶
    return (props.customerList || []).filter(c => c.custStatus !== '停權');
});

const fillTestData = () => {
    if (availableCars.value.length === 0) {
        toast.value.show('目前無可選車輛', 'warning');
        return;
    }

    const targetCar = availableCars.value[0];

    // 設定日期時間 (明天)
    const now = new Date();
    now.setDate(now.getDate() + 1);
    const tzOffset = now.getTimezoneOffset() * 60000;
    const apptTime = new Date(now - tzOffset).toISOString().slice(0, 19);

    // 直接更新 addForm，custId 的變動會自動觸發 watch
    addForm.value = {
        ...getInitialAddForm(),
        usedCarId: targetCar.usedCarId,
        custId: availableCustomers.value.length > 0 ? availableCustomers.value[0].custId : '',
        apptTime: apptTime,
        status: 'PENDING',
        locationId: targetCar.locationId,
        message: '測試預約：確認車況',
        notes: '一鍵填入測試資料'
    };

    toast.value.show(`已自動帶入車輛: ${targetCar.usedCarId}`, 'info');
};
// 客戶搜尋相關狀態
const custSearchText = ref('');
const showDropdown = ref(false);

// 延遲關閉，讓 mousedown 事件有時間觸發
const handleBlur = () => {
    setTimeout(() => {
        showDropdown.value = false;
    }, 200);
};

const filteredCustomers = computed(() => {
    return availableCustomers.value.filter(c =>
        c.custName.includes(custSearchText.value) ||
        String(c.custId).includes(custSearchText.value)
    );
});

const selectCustomer = (cust) => {
    addForm.value.custId = cust.custId;
    // 顯示在輸入框的值
    custSearchText.value = `${cust.custId} | ${cust.custName}`;
    showDropdown.value = false;
};
// 額外：如果使用者清空搜尋框，重置 custId
watch(custSearchText, (newVal) => {
    if (!newVal) {
        addForm.value.custId = '';
    }
});

// 監聽 custId 變化，確保輸入框文字永遠與 ID 同步
watch(() => addForm.value.custId, (newId) => {
    if (!newId) {
        custSearchText.value = '';
        return;
    }
    // 從客戶列表中找出對應的客戶並更新搜尋框顯示
    const cust = availableCustomers.value.find(c => c.custId === newId);
    if (cust) {
        custSearchText.value = `${cust.custId} | ${cust.custName}`;
    }
});


// 監聽車輛選擇，自動更新 locationId (資料層)
watch(() => addForm.value.usedCarId, (newId) => {
    if (!newId) {
        addForm.value.locationId = '';
        return;
    }
    const car = props.carList.find(c => c.usedCarId === newId);
    if (car) {
        addForm.value.locationId = car.locationId;
    }
});
// 監聽 Modal 顯示狀態，當 Modal 關閉時重置表單 (UI 層)
watch(() => props.isVisible, (newVal) => {
    // 當 Modal 變成不顯示時，重置表單
    if (!newVal) {
        addForm.value = getInitialAddForm();
        custSearchText.value = '';
    }
});

// 計算屬性：負責顯示地點名稱 (UI 層)
const selectedLocationName = computed(() => {
    if (!addForm.value.usedCarId) return '請選擇車輛即自動顯示地點...';
    const car = props.carList.find(c => c.usedCarId === addForm.value.usedCarId);
    return car ? car.locationName : '無此車輛地點資訊';
});


const submitAdd = async () => {
    // 1. 基本欄位判斷
    if (!addForm.value.usedCarId) {
        toast.value.show('請選擇要預約的車輛', 'warning');
        return;
    }

    // 2. 客戶 ID 檢查 (確保已經透過搜尋選取)
    if (!addForm.value.custId) {
        toast.value.show('請搜尋並選擇一位有效的客戶', 'warning');
        return;
    }

    // 3. 日期檢查
    if (!addForm.value.apptTime) {
        toast.value.show('請選擇預約的日期時間', 'warning');
        return;
    }

    // 4. 地點檢查
    if (!addForm.value.locationId) {
        toast.value.show('請選擇看車地點', 'warning');
        return;
    }

    // 5. 狀態檢查
    if (!addForm.value.status) {
        toast.value.show('請選擇預約狀態', 'warning');
        return;
    }

    // 6. 日期邏輯判斷 (確保預約時間不早於今天)
    // 這裡將字串轉為 Date 物件比較
    if (new Date(addForm.value.apptTime) < new Date(props.todayStr)) {
        toast.value.show('預約日期不能早於今天', 'warning');
        return;
    }
    try {
        loading.value = true;

        // 簡化版 Payload：直接傳送，只需確保 ID 是數字
        const payload = {
            ...addForm.value,
            usedCarId: Number(addForm.value.usedCarId),
            custId: Number(addForm.value.custId),
            locationId: Number(addForm.value.locationId)
        };

        await viewingappointmentApi.insert(payload);

        toast.value.show('預約建立成功！', 'success');
        setTimeout(() => {
            emit('refresh');
            emit('close');
            addForm.value = getInitialAddForm(); // 重置表單
            custSearchText.value = '';           // 重置客戶搜尋框
        }, 1000);

    } catch (error) {
        const msg = error.response?.data?.message || '新增失敗';
        toast.value.show(msg, 'danger');
    } finally {
        loading.value = false;
    }
};
</script>

<template>
    <BaseModal :isVisible="isVisible" title="📅 新增看車預約" size="lg" @close="$emit('close')">
        <template #body>
            <LoadingSpinner :isLoading="loading" overlay />
            <AlertToast ref="toast" />

            <div class="mb-3">
                <button class="btn btn-outline-primary btn-sm shadow-sm" @click.prevent="fillTestData">
                    <i class="bi bi-magic me-1"></i> 一鍵填入
                </button>
            </div>

            <form @submit.prevent>
                <div class="row g-4">
                    <!-- 車輛選擇 -->
                    <div class="col-md-8">
                        <label class="form-label fw-bold small text-uppercase text-secondary">選擇預約車輛<span
                                class="text-danger">*</span></label>
                        <select v-model="addForm.usedCarId" class="form-select form-select-lg border-2">
                            <option value="" disabled>-- 請選擇可預約車輛 --</option>
                            <option v-for="car in availableCars" :key="car.usedCarId" :value="car.usedCarId">
                                {{ car.brand }} {{ car.modelName }} (ID: {{ car.usedCarId }})
                            </option>
                            <option v-if="availableCars.length === 0" disabled>目前無可預約車輛</option>
                        </select>
                    </div>

                    <!-- 客戶 ID -->
                    <div class="col-md-4 position-relative">
                        <label class="form-label fw-bold small text-uppercase text-secondary">搜尋並選擇客戶<span
                                class="text-danger">*</span></label>

                        <input type="text" class="form-control form-select-lg" placeholder="搜尋客戶姓名或ID..."
                            v-model="custSearchText" @focus="showDropdown = true" @blur="handleBlur" />

                        <ul v-if="showDropdown && filteredCustomers.length > 0" class="dropdown-menu show w-100 mt-1"
                            style="max-height: 200px; overflow-y: auto;">
                            <li v-for="cust in filteredCustomers" :key="cust.custId">
                                <a class="dropdown-item" href="#" @mousedown.prevent="selectCustomer(cust)">
                                    cust -{{ cust.custId }} : {{ cust.custName }} {{ cust.status === 'SUSPENDED' ?
                                        '(已停權)'
                                        : ''
                                    }}
                                </a>
                            </li>
                        </ul>
                    </div>

                    <!-- 日期時間 -->
                    <div class="col-md-6">
                        <label class="form-label fw-bold small text-secondary">預約日期時間<span
                                class="text-danger">*</span></label>
                        <input type="datetime-local" v-model="addForm.apptTime" :min="todayStr" step="1"
                            class="form-control" />
                    </div>

                    <!-- 地點 -->
                    <div class="col-md-6">
                        <label class="form-label fw-bold small text-secondary">看車地點</label>
                        <input type="text" class="form-control bg-light" :value="selectedLocationName" readonly
                            placeholder="請選擇車輛以顯示地點..." />
                    </div>

                    <!-- 狀態單選 -->
                    <div class="col-12">
                        <label class="form-label fw-bold small text-secondary">預約狀態<span
                                class="text-danger">*</span></label>
                        <select class="form-select form-select-lg" v-model="addForm.status">
                            <option value="PENDING">🕒 待處理 (Pending)</option>
                            <option value="CONFIRMED">✅ 已確認預約 (Confirmed)</option>
                            <option value="COMPLETED">🟦 已完成看車 (Completed)</option>
                            <option value="CANCELLED">❌ 已取消 (Cancelled)</option>
                        </select>
                    </div>

                    <!-- 訊息 (改用 Bootstrap 內建 border) -->
                    <div class="col-12">
                        <label class="form-label fw-bold small text-secondary">客戶預約訊息</label>
                        <textarea v-model="addForm.message" rows="3" class="form-control border border-secondary-subtle"
                            placeholder="輸入客戶需求..."></textarea>
                    </div>

                    <!-- 備註 -->
                    <div class="col-12">
                        <label class="form-label fw-bold small text-secondary">管理員備註</label>
                        <textarea v-model="addForm.notes" rows="2" class="form-control bg-light"
                            placeholder="僅供內部查看..."></textarea>
                    </div>
                </div>
            </form>
        </template>

        <template #footer>
            <div class="d-flex w-100 justify-content-between align-items-center">
                <span class="text-danger small">* 為必填欄位</span>
                <div>
                    <button class="btn btn-link text-decoration-none text-secondary me-2"
                        @click="$emit('close')">取消</button>
                    <button class="btn btn-primary px-4 shadow-sm" @click="submitAdd" :disabled="loading">
                        <span v-if="loading" class="spinner-border spinner-border-sm me-2"></span>
                        確認建立
                    </button>
                </div>
            </div>
        </template>
    </BaseModal>
</template>