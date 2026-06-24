<script setup>
import { ref, onMounted } from 'vue'
import usedCarApi from '@/api/usedcar/usedCarApi'
import request from '@/api/index'

const salesList = ref([])
const isLoading = ref(false)

// 取得成交紀錄
const fetchSalesRecords = async () => {
    const customerStr = localStorage.getItem('customer')

    if (!customerStr) {
        alert('請先登入')
        return
    }

    try {
        isLoading.value = true

        const custId = JSON.parse(customerStr).custId

        // 👉 1. 先拿成交紀錄
        const res = await request.get(`/salesrecord/customer/${custId}`)

        if (!res.data || res.status === 204) {
            salesList.value = []
            return
        }

        const sales = res.data

        // 👉 2. 用 carId 去抓每台車詳細資料
        const result = await Promise.all(
            sales.map(async (sale) => {
                try {
                    const carRes = await usedCarApi.getOneDetail(sale.usedCarId)

                    return {
                        ...sale,
                        carInfo: carRes.data   // 🔥 合併進來
                    }
                } catch (e) {
                    console.warn('車輛資料抓不到:', sale.carId)
                    return {
                        ...sale,
                        carInfo: null
                    }
                }
            })
        )

        salesList.value = result

    } catch (error) {
        console.error('取得成交紀錄失敗:', error)
    } finally {
        isLoading.value = false
    }
}

onMounted(fetchSalesRecords)
</script>

<template>
    <div class="container py-4">

        <!-- 🔥 標題 -->
        <div class="card shadow-sm border-0 rounded-3 mb-4">
            <div class="card-body d-flex align-items-center p-4">
                <i class="fa-solid fa-file-invoice-dollar text-success fs-2 me-3"></i>
                <div>
                    <h4 class="fw-bold mb-1">成交紀錄</h4>
                    <p class="text-muted mb-0">查看您的車輛交易紀錄</p>
                </div>
            </div>
        </div>

        <!-- 🔄 Loading -->
        <div v-if="isLoading" class="text-center py-5 text-muted">
            <i class="fa-solid fa-spinner fa-spin fa-2x mb-3"></i>
            <p>載入中...</p>
        </div>

        <!-- ❌ 空資料 -->
        <div v-else-if="!salesList || salesList.length === 0" class="card shadow-sm border-0 rounded-3">
            <div class="card-body p-5 text-center text-muted">
                <i class="fa-solid fa-folder-open fa-3x mb-3 opacity-50"></i>
                <h5>目前沒有成交紀錄</h5>
                <p class="mb-4">您尚未有任何交易紀錄</p>
            </div>
        </div>

        <!-- ✅ 成交紀錄 -->
        <div v-else class="row g-4">
            <div v-for="sale in salesList" :key="sale.saleId" class="col-12">

                <div class="card car-order-card border-0 shadow-sm position-relative">

                    <!-- 左側狀態條 -->
                    <div class="car-status-bar bg-success"></div>

                    <div class="card-body ms-2">

                        <div class="row align-items-center">

                            <!-- 🚗 圖片 -->
                            <div class="col-md-2 col-4">
                                <div class="ratio ratio-4x3 bg-light rounded overflow-hidden shadow-sm">
                                    <img :src="sale.carInfo?.vehicleImgUrl || '/no-image.png'"
                                        class="img-fluid object-fit-cover" alt="car-image">
                                </div>
                            </div>

                            <!-- 📄 資訊 -->
                            <div class="col-md-7 col-8">

                                <h5 class="fw-bold mb-2">
                                    {{ sale.carInfo?.brand || '' }}
                                    {{ sale.carInfo?.modelName || '' }}
                                </h5>

                                <div class="text-muted small mb-1">
                                    單號：#{{ sale.saleId }}
                                </div>

                                <div class="text-muted small mb-1">
                                    成交日期：{{ sale.saleDate || '未提供' }}
                                </div>

                                <span class="badge" :class="{
                                    'bg-success': sale.payStatus?.description === '待付款',
                                    'bg-primary': sale.payStatus?.description === '已付款',
                                    'bg-danger': sale.payStatus?.description === '已取消'
                                }">
                                    {{ sale.payStatus?.description || '已完成' }}
                                </span>

                            </div>

                            <!-- 💰 金額 -->
                            <div class="col-md-3 text-md-end mt-3 mt-md-0">

                                <div class="text-muted small mb-1">
                                    成交金額
                                </div>

                                <div class="car-price text-danger fw-bold fs-3">
                                    $ {{ sale.finalPrice?.toLocaleString() || 0 }}
                                </div>

                            </div>

                        </div>

                    </div>
                </div>

            </div>
        </div>

    </div>
</template>

<style scoped>
/* 卡片 */
.car-order-card {
    border-radius: 12px;
    transition: all 0.2s ease;
}

.car-order-card:hover {
    transform: translateY(-4px);
    box-shadow: 0 12px 30px rgba(0, 0, 0, 0.08);
}

/* 左側狀態條 */
.car-status-bar {
    position: absolute;
    left: 0;
    top: 0;
    bottom: 0;
    width: 5px;
    border-radius: 12px 0 0 12px;
}
</style>