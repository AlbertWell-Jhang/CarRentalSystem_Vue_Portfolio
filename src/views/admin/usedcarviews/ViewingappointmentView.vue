<script setup>
import { ref, onMounted, computed, watch } from 'vue';
import axios from 'axios';

import viewingappointmentApi from '@/api/usedcar/viewingappointmentApi';
import usedCarApi from '@/api/usedcar/usedCarApi';
import { customerAPI } from '@/api/login/customerAPI';
// 請確保此路徑正確指向你的 Google Calendar Composable
import { useGoogleCalendar } from '@/components/admin/usedcar/googleCalendar.js';

// 共用元件
import AddModal from './ViewingappointmentAddView.vue';
import EditModal from './ViewingappointmentEditView.vue';
import DetailModal from './ViewingappointmentDetailView.vue';
import LoadingSpinner from '@/components/common/LoadingSpinner.vue';
import AlertToast from '@/components/common/AlertToast.vue';
import SearchBar from '@/components/common/SearchBar.vue';
import StatusBadge from '@/components/common/StatusBadge.vue';
import Breadcrumb from '@/components/common/Breadcrumb.vue';


// 狀態管理
const apptList = ref([]);
const carList = ref([]);
const loading = ref(false);
const searchQuery = ref('');
const searchTemp = ref('');
const searchType = ref('all');
const toast = ref(null);

const addModal = ref(false);
const editModal = ref(false);
const detailModal = ref(false);
const selectedAppt = ref(null);
const todayStr = ref(new Date().toISOString().slice(0, 19));
const customerList = ref([]); // 建立狀態儲存客戶資料

// 🌟 麵包屑資料配置 (符合說明書第 13 項：最後一項不加 to)
const breadcrumbItems = [
    { label: '首頁', to: '/employee' },
    { label: '二手車管理', to: '/usedcar' },
    { label: '預約表管理' }
];

// Google Calendar 整合 - 使用官方 Composable
const calendarLoading = ref(false);



//搜尋功能：當搜尋類型改變時，清空搜尋內容
// 按下按鈕時執行的函式
const performSearch = () => {
    searchQuery.value = searchTemp.value;
};

// 額外建議：如果想按 Enter 也觸發搜尋，可以加上這個
const handleEnter = (e) => {
    if (e.key === 'Enter') performSearch();
};

const loadData = async () => {
    loading.value = true;
    try {
        const [apptRes, carRes, custRes] = await Promise.all([
            viewingappointmentApi.getAll(),
            usedCarApi.getAllDetails(),
            customerAPI.getAll() // 假設這是你的客戶 API
        ]);
        apptList.value = apptRes.data.data || apptRes.data;
        carList.value = carRes.data.data || carRes.data;
        customerList.value = custRes.data.data || custRes.data;
    } catch (error) {
        toast.value?.show('資料讀取失敗', 'danger');
    } finally {
        loading.value = false;
    }
};

// 2. 建立計算屬性，方便對應客戶名稱
const getCustomerName = (custId) => {
    const cust = customerList.value.find(c => c.custId === custId);
    return cust ? cust.name : '未知客戶'; // 假設客戶物件有 name 屬性
};

const openDetail = async (id) => {
    try {
        loading.value = true;
        const res = await viewingappointmentApi.getById(id);
        selectedAppt.value = res.data.data || res.data;
        detailModal.value = true;
    } catch (error) {
        toast.value?.show('無法取得預約資料', 'warning');
    } finally {
        loading.value = false;
    }
};

const handleEdit = async (id) => {
    try {
        loading.value = true;
        const res = await viewingappointmentApi.getById(id);
        selectedAppt.value = res.data.data || res.data;
        editModal.value = true;
    } catch (error) {
        toast.value?.show('取得資料失敗', 'danger');
    } finally {
        loading.value = false;
    }
};



const syncToGoogleCalendar = async (appt) => {
    // 確保使用正確的變數名稱 .value
    const targetAppt = apptList.value.find(a => a.apptId === appt.apptId) || appt;

    // console.log("偵錯：我們實際拿到的預約資料是:", targetAppt);
    const fullCar = carList.value.find(c => String(c.usedCarId) === String(targetAppt.usedCarId));
    const fullCust = customerList.value.find(c => String(c.custId) === String(targetAppt.custId));

    pendingSyncData = {
        ...appt,
        carDetails: fullCar,
        custDetails: fullCust
    };

    openGoogleAuthPopup();
};

let pendingSyncData = null; // 🔥 記住剛剛要同步的資料

const openGoogleAuthPopup = () => {
    const url = "http://localhost:8081/oauth2/authorization/google";
    const authWindow = openCenteredWindow(url, "GoogleAuth", 300, 200);

    // 改用監聽視窗關閉事件
    const checkInterval = setInterval(async () => {
        if (authWindow && authWindow.closed) {
            clearInterval(checkInterval);
            console.log("授權視窗已關閉，開始執行同步...");

            // 直接執行同步邏輯
            await executeCalendarSync();
        }
    }, 500);
};

//將跳出驗證的畫面置中
const openCenteredWindow = (url, name, w, h) => {
    // 1. 取得螢幕的寬高
    const dualScreenLeft = window.screenLeft !== undefined ? window.screenLeft : window.screenX;
    const dualScreenTop = window.screenTop !== undefined ? window.screenTop : window.screenY;

    const width = window.innerWidth ? window.innerWidth : document.documentElement.clientWidth ? document.documentElement.clientWidth : screen.width;
    const height = window.innerHeight ? window.innerHeight : document.documentElement.clientHeight ? document.documentElement.clientHeight : screen.height;

    // 2. 計算中間位置 (系統螢幕中心點 - 視窗寬高的一半)
    const left = ((width / 2) - (w / 2)) + dualScreenLeft;
    const top = ((height / 2) - (h / 2)) + dualScreenTop;

    // 3. 設定 window.open 的參數字串
    const features = `width=${w},height=${h},top=${top},left=${left},scrollbars=yes,resizable=yes`;

    return window.open(url, name, features);
};


// 將同步 API 封裝出來
const executeCalendarSync = async () => {
    if (!pendingSyncData) return;

    try {
        loading.value = true;

        const startDate = new Date(pendingSyncData.apptTime);
        const endDate = new Date(startDate.getTime() + 60 * 60 * 1000);

        const car = pendingSyncData.carDetails;
        const cust = pendingSyncData.custDetails;

        // 【修正點】改用正確的欄位名稱：
        // 1. 車輛建議用 car?.usedCarId 或是你確認有的屬性
        // 2. 客戶用 cust?.custName 和 cust?.custPhone
        const payload = {
            title: `二手車看車預約：${car?.brand || '未知品牌'}/${car?.modelName || '未知型號'}`,
            startTime: startDate.toISOString().slice(0, 19),
            endTime: endDate.toISOString().slice(0, 19),
            description: `客戶名稱: ${cust?.custName || '未知'}, 電話: ${cust?.custPhone || '無'}`
        };

        // console.log("最終發送的 payload:", payload);

        await axios.post("http://localhost:8081/api/calendar/create", payload, {
            withCredentials: true
        });

        toast.value?.show('已成功同步至 Google 行事曆！', 'success');
    } catch (err) {
        console.error("同步失敗", err);
        toast.value?.show('同步失敗，請檢查伺服器連線', 'danger');
    } finally {
        loading.value = false;
        pendingSyncData = null;
    }
};

const filteredAppts = computed(() => {
    // 如果沒有輸入，直接回傳
    if (!searchQuery.value) return apptList.value;

    const query = searchQuery.value.toLowerCase().trim();

    return apptList.value.filter(item => {
        // 1. 建立一個包含所有可搜尋屬性的陣列，把它們全部變成小寫字串
        const searchableValues = [
            String(item.apptId || ''),
            String(item.custId || ''),
            String(item.usedCarId || ''),
            String(item.status?.dbCode || ''),
            String(item.locationName || ''),
            String(item.status?.description || '')
        ].map(val => val.toLowerCase());

        // 2. 如果選「全部」
        if (searchType.value === 'all') {
            return searchableValues.some(val => val.includes(query));
        }

        // 3. 如果是特定欄位搜尋
        // 這裡我們要確保 searchType 對應的是正確的屬性名稱
        if (searchType.value === 'status') {
            return String(item.status?.dbCode || '').toLowerCase().includes(query) ||
                String(item.status?.description || '').toLowerCase().includes(query);
        }

        // 針對 apptId, custId, usedCarId 的直接映射
        const directValue = String(item[searchType.value] || '').toLowerCase();
        return directValue.includes(query);
    });
});

// 監控 searchTemp，當它變為空字串時，自動執行搜尋
watch(searchTemp, (newVal) => {
    if (newVal === '') {
        performSearch(); // 直接呼叫現有的搜尋函式，讓 searchQuery 也變空，資料自然就會顯示全部
    }
});

onMounted(loadData);
</script>

<template>
    <div class="container py-4">
        <LoadingSpinner :isLoading="loading || calendarLoading" overlay />
        <AlertToast ref="toast" />
        <Breadcrumb :items="breadcrumbItems" class="mb-4" />

        <div class="d-flex justify-content-between align-items-center mb-4">
            <div>
                <h2 class="mb-1 fw-bold">看車預約管理</h2>
                <small class="text-secondary">追蹤客戶看車預約狀態與時間安排</small>
            </div>
            <button @click="addModal = true" class="btn btn-primary px-4 shadow-sm">
                <font-awesome-icon icon="calendar-plus" class="me-2" />新增預約
            </button>
        </div>

        <div class="card shadow-sm mb-4">
            <div class="card-body p-3">
                <div class="row align-items-center g-3">
                    <div class="col-md-8">
                        <div class="row g-2">
                            <div class="col-md-3">
                                <select v-model="searchType" class="form-select">
                                    <option value="all">🔍全部欄位</option>
                                    <option value="apptId">預約編號</option>
                                    <option value="custId">客戶編號</option>
                                    <option value="usedCarId">二手車編號</option>
                                    <option value="locationName">預約地點</option>
                                    <option value="status">處理狀態</option>
                                </select>
                            </div>
                            <div class="col-md-9">
                                <div class="input-group">
                                    <input type="text" v-model="searchTemp" @keydown.enter="performSearch"
                                        class="form-control" placeholder="輸入關鍵字...">

                                    <button v-if="searchTemp !== ''" @click="searchTemp = ''; performSearch();"
                                        class="btn btn-outline-secondary">
                                        <font-awesome-icon icon="times" />
                                    </button>
                                    <button @click="performSearch" class="btn btn-primary">
                                        <font-awesome-icon icon="search" /> 搜尋
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div class="col-md-4 text-md-end">
                        <a href="https://calendar.google.com/" target="_blank"
                            class="btn btn-outline-secondary px-4 shadow-sm">
                            <font-awesome-icon icon="calendar-days" class="me-2" />前往行事曆
                        </a>
                    </div>
                </div>
            </div>
        </div>

        <div class="card border-0 shadow-sm overflow-hidden">
            <div class="table-responsive">
                <table class="table table-hover align-middle mb-0">
                    <thead class="table-light">
                        <tr>
                            <th class="ps-4">預約 ID</th>
                            <th>預約時間</th>
                            <th>車輛編號</th>
                            <th>客戶編號</th>
                            <th>預約地點</th>
                            <th>狀態</th>
                            <th class="text-center pe-4">操作</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr v-for="appt in filteredAppts" :key="appt.apptId" @click="openDetail(appt.apptId)"
                            role="button">
                            <td class="ps-4 fw-bold">#{{ appt.apptId }}</td>
                            <td>
                                <font-awesome-icon icon="clock" class="me-2 text-primary" />
                                {{ appt.apptTime }}
                            </td>
                            <td><span class="badge bg-light text-dark border">CAR-{{ appt.usedCarId }}</span></td>
                            <td class="text-muted">CUST-{{ appt.custId }}</td>
                            <td>{{ appt.locationName || '未設定' }}</td>
                            <td>
                                <StatusBadge :status="appt.status?.dbCode || appt.status" :map="{
                                    PENDING: { label: '待處理', variant: 'warning' },
                                    CONFIRMED: { label: '已確認預約', variant: 'success' },
                                    COMPLETED: { label: '已完成看車', variant: 'primary' },
                                    CANCELLED: { label: '已取消', variant: 'danger' }
                                }" />
                            </td>
                            <td @click.stop class="text-center pe-4">
                                <button @click="handleEdit(appt.apptId)" class="btn btn-sm btn-outline-primary">
                                    <font-awesome-icon icon="edit" class="me-2" />編輯
                                </button>
                            </td>
                        </tr>
                    </tbody>
                </table>
            </div>
        </div>

        <AddModal :isVisible="addModal" :carList="carList" :customerList="customerList" @close="addModal = false"
            @refresh="loadData" />
        <EditModal :isVisible="editModal" :editData="selectedAppt" @close="editModal = false" @refresh="loadData"
            @sync="syncToGoogleCalendar" />
        <DetailModal :isVisible="detailModal" :selectedAppt="selectedAppt" @close="detailModal = false"
            @sync="syncToGoogleCalendar" />
    </div>
</template>