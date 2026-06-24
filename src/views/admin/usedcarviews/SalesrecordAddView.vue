<script setup>
import { ref, onMounted, computed } from 'vue';
import salesrecordApi from '@/api/usedcar/salesrecordApi';
import usedCarApi from '@/api/usedcar/usedCarApi';
import { customerAPI } from '@/api/login/customerAPI';
import { employeeAPI } from '@/api/login/employeeAPI';
import BaseModal from '@/components/common/BaseModal.vue';
import LoadingSpinner from '@/components/common/LoadingSpinner.vue';
import AlertToast from '@/components/common/AlertToast.vue';

const props = defineProps({
    isVisible: Boolean,
    todayStr: String
});

const emit = defineEmits(['close', 'refresh']);
const loading = ref(false);
const toast = ref(null);
// 完整的客戶與員工清單（包含停權者）用於下拉選單顯示
const fullCustomerList = ref([]);
const fullEmployeeList = ref([]);
// 計算屬性：只顯示「未停權」且符合搜尋條件的資料
const filteredCustomers = computed(() => {
    return fullCustomerList.value.filter(c =>
        c.custStatus !== '停權' && // 過濾掉停權
        (c.custName.toLowerCase().includes(custSearchQuery.value.toLowerCase()) ||
            String(c.custId).includes(custSearchQuery.value))
    );
});
const selectCustomer = (cust) => {
    addForm.value.custId = cust.custId;
    custSearchText.value = `cust-${cust.custId} : ${cust.custName}`;
    showCustDropdown.value = false;
};

const filteredEmployees = computed(() => {
    return fullEmployeeList.value.filter(e =>
        e.status !== '停權' && // 假設員工狀態欄位為 status
        (e.empName.toLowerCase().includes(empSearchQuery.value.toLowerCase()) ||
            String(e.empId).includes(empSearchQuery.value))
    );
});


// 定義正規表達式
const phoneRegex = /^09\d{8}$/;
const idnoRegex = /^[A-Z][12]\d{8}$/;

// 初始表單資料
const getInitialAddForm = () => ({
    usedCarId: '',
    custId: '',
    empId: '',
    buyerName: '',
    buyerPhone: '',
    buyerIdno: '',
    finalPrice: null,
    paymentMethod: '',
    payStatus: '',
    saleDate: props.todayStr || new Date().toISOString().split('T')[0],
    notes: ''
});

const addForm = ref(getInitialAddForm());

// 計算屬性：校驗邏輯
const isPhoneValid = computed(() => phoneRegex.test(addForm.value.buyerPhone));
const isIdnoValid = computed(() => idnoRegex.test(addForm.value.buyerIdno));

// 手機自動格式化邏輯
const displayPhone = computed({
    get: () => {
        let val = addForm.value.buyerPhone || '';
        if (val.length <= 4) return val;
        if (val.length <= 7) return val.slice(0, 4) + '-' + val.slice(4);
        return val.slice(0, 4) + '-' + val.slice(4, 7) + '-' + val.slice(7);
    },
    set: (val) => {
        addForm.value.buyerPhone = val.replace(/\D/g, '');
    }
});
//身分證自動邏輯
const displayIdno = computed({
    get: () => addForm.value.buyerIdno || '',
    set: (val) => {
        addForm.value.buyerIdno = val.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
    }
});

// 下拉選單資料
const carOptions = ref([]);
const customerOptions = ref([]);
const empOptions = ref([]);

const fillDemoData = () => {
    if (carOptions.value.length > 0) addForm.value.usedCarId = carOptions.value[0].usedCarId;
    if (customerOptions.value.length > 0) addForm.value.custId = customerOptions.value[0].custId;
    if (empOptions.value.length > 0) addForm.value.empId = empOptions.value[0].empId;

    addForm.value.buyerName = '李小龍';
    addForm.value.buyerPhone = '0912345678';
    addForm.value.buyerIdno = 'A123456789';
    addForm.value.finalPrice = 500000;
    addForm.value.paymentMethod = 'CASH';
    addForm.value.payStatus = 'PENDING';
    addForm.value.notes = '已付訂金未付全款';
};

onMounted(async () => {
    try {
        const [cars, customers, emps] = await Promise.all([
            usedCarApi.getAllDetails(),
            customerAPI.getAll(),
            employeeAPI.getAll()
        ]);
        carOptions.value = (cars.data || []).filter(c => c.usedCarStatus?.dbCode === 'ACTIVE');
        customerOptions.value = customers.data || [];
        empOptions.value = emps.data || [];
    } catch (error) {
        console.error("選單資料載入失敗", error);
    }
});

const submitAdd = async () => {
    // 驗證檢查
    if (!addForm.value.usedCarId || !addForm.value.custId || !addForm.value.empId) {
        toast.value.show("請選擇待售車輛、客戶與經手員工！", "warning");
        return;
    }
    if (!addForm.value.buyerName) {
        toast.value.show("請輸入買受人姓名！", "warning");
        return;
    }
    if (!isPhoneValid.value || !isIdnoValid.value) {
        toast.value.show("手機或身分證格式錯誤，請修正後再送出！", "warning");
        return;
    }
    if (!addForm.value.finalPrice || addForm.value.finalPrice <= 0) {
        toast.value.show("請輸入正確的成交價格！", "warning");
        return;
    }
    if (!addForm.value.saleDate) {
        toast.value.show("請選擇成交日期！", "warning");
        return;
    }
    if (!addForm.value.paymentMethod) {
        toast.value.show("請選擇付款方式！", "warning");
        return;
    }
    if (!addForm.value.payStatus) {
        toast.value.show("請選擇付款狀態！", "warning");
        return;
    }

    try {
        loading.value = true;
        await salesrecordApi.insert({
            ...addForm.value,
            usedCarId: Number(addForm.value.usedCarId),
            custId: Number(addForm.value.custId),
            empId: Number(addForm.value.empId),
            finalPrice: Number(addForm.value.finalPrice)
        });

        // 成功提示
        toast.value.show('資料新增成功！', 'success');

        // 延遲關閉，讓使用者看到提示
        setTimeout(() => {
            emit('refresh');
            closeModal();
        }, 1500);

    } catch (error) {
        // 失敗提示
        const errMsg = error.response?.data?.message || '新增失敗，請檢查輸入內容';
        toast.value.show(errMsg, 'danger');
    } finally {
        loading.value = false;
    }
};

const closeModal = () => {
    addForm.value = getInitialAddForm();
    emit('close');
};
</script>

<template>
    <BaseModal :isVisible="isVisible" title="➕ 新增成交紀錄" size="lg" @close="closeModal">
        <template #body>
            <LoadingSpinner :isLoading="loading" overlay />
            <AlertToast ref="toast" />

            <div class="mb-3">
                <button class="btn btn-outline-info" @click="fillDemoData">一鍵填入</button>
            </div>

            <form @submit.prevent="submitAdd">
                <div class="row g-3">
                    <div class="col-md-4">
                        <label class="form-label fw-bold small">待售車輛 <span class="text-danger">*</span></label>
                        <select v-model="addForm.usedCarId" class="form-select" required>
                            <option value="" disabled>請選擇車輛</option>
                            <option v-for="car in carOptions" :key="car.usedCarId" :value="car.usedCarId">
                                {{ car.brand }} {{ car.modelName }} (ID: {{ car.usedCarId }})
                            </option>
                        </select>
                    </div>
                    <div class="col-md-4">
                        <label class="form-label fw-bold small">客戶 <span class="text-danger">*</span></label>
                        <select v-model="addForm.custId" class="form-select" required>
                            <option value="" disabled>請選擇客戶</option>
                            <option v-for="cust in customerOptions" :key="cust.custId" :value="cust.custId"
                                :disabled="cust.status === 'SUSPENDED'"
                                :style="cust.status === 'SUSPENDED' ? 'color: #ccc;' : ''">
                                cust -{{ cust.custId }} : {{ cust.custName }} {{ cust.status === 'SUSPENDED' ? '(已停權)' :
                                    ''
                                }}
                            </option>
                        </select>
                    </div>
                    <div class="col-md-4">
                        <label class="form-label fw-bold small">經手員工 <span class="text-danger">*</span></label>
                        <select v-model="addForm.empId" class="form-select" required>
                            <option value="" disabled>請選擇員工</option>
                            <option v-for="emp in empOptions" :key="emp.empId" :value="emp.empId"
                                :disabled="emp.status === 'SUSPENDED'"
                                :style="emp.status === 'SUSPENDED' ? 'color: #ccc;' : ''">
                                emp -{{ emp.empId }} : {{ emp.empName }} {{ emp.status === 'SUSPENDED' ? '(已停權)' : '' }}
                            </option>
                        </select>
                    </div>

                    <div class="col-md-4">
                        <label class="form-label fw-bold small">買受人姓名 <span class="text-danger">*</span></label>
                        <input v-model="addForm.buyerName" type="text" class="form-control" required />
                    </div>
                    <div class="col-md-4">
                        <label class="form-label fw-bold small">聯繫電話 <span class="text-danger">*</span></label>
                        <input v-model="displayPhone" type="text" class="form-control border-2"
                            :class="{ 'is-invalid': addForm.buyerPhone && !isPhoneValid }" maxlength="12"
                            placeholder="0911-001-001" required />
                        <div class="invalid-feedback">請輸入正確的手機格式 (09xxxxxxxx)</div>
                    </div>
                    <div class="col-md-4">
                        <label class="form-label fw-bold small">身分證字號 <span class="text-danger">*</span></label>
                        <input v-model="displayIdno" type="text" class="form-control"
                            :class="{ 'is-invalid': addForm.buyerIdno && !isIdnoValid }" placeholder="A123456789"
                            maxlength="10" required />
                        <div v-if="addForm.buyerIdno && !isIdnoValid" class="invalid-feedback">
                            請輸入正確的身分證格式 (如 A123456789)
                        </div>
                    </div>

                    <div class="col-md-6">
                        <label class="form-label fw-bold small">成交價格 <span class="text-danger">*</span></label>
                        <input v-model="addForm.finalPrice" type="number" class="form-control" required />
                    </div>
                    <div class="col-md-6">
                        <label class="form-label fw-bold small">成交日期 <span class="text-danger">*</span></label>
                        <input v-model="addForm.saleDate" type="date" class="form-control" required />
                    </div>

                    <div class="col-md-6">
                        <label class="form-label fw-bold small">付款方式 <span class="text-danger">*</span></label>
                        <select v-model="addForm.paymentMethod" class="form-select" required>
                            <option value="" disabled>請選擇</option>
                            <option value="CASH">現金</option>
                            <option value="CREDIT_CARD">信用卡</option>
                            <option value="TRANSFER">轉帳</option>
                        </select>
                    </div>
                    <div class="col-md-6">
                        <label class="form-label fw-bold small">付款狀態 <span class="text-danger">*</span></label>
                        <select v-model="addForm.payStatus" class="form-select" required>
                            <option value="" disabled>請選擇</option>
                            <option value="PENDING">待付款</option>
                            <option value="PAID">已付款</option>
                            <option value="CANCELLED">已取消</option>
                        </select>
                    </div>

                    <div class="col-12">
                        <label class="form-label fw-bold small">成交備註</label>
                        <textarea v-model="addForm.notes" class="form-control" rows="3"></textarea>
                    </div>
                </div>
            </form>
        </template>
        <template #footer>
            <div class="d-flex w-100 justify-content-between align-items-center">
                <span class="text-danger small ">* 為必填欄位</span>
                <div>
                    <button class="btn btn-link text-decoration-none text-secondary me-2"
                        @click="$emit('close')">取消</button>
                    <button class="btn btn-primary px-4 shadow-sm" @click="submitAdd" :disabled="loading">
                        <span v-if="loading" class="spinner-border spinner-border-sm me-2"></span>
                        確認新增入庫
                    </button>
                </div>
            </div>
        </template>
    </BaseModal>
</template>