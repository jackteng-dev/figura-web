<script setup lang="ts">
import { tr } from '@/i18n'
import { ref, onMounted } from 'vue'
import type { UserInfo } from '@/types/user'
import { useUserInfoStore } from '@/stores/userInfo'
import { getBackendUser } from '@/api/user.ts'
import { ElMessageBox, ElMessage } from "element-plus";
import { userInfoUpdateService } from '@/api/user.ts'
import cloneDeep from 'lodash/cloneDeep'
import UserAvatar from '@/views/user/UserAvatar.vue'

const userInfo = useUserInfoStore()
const userInfoData = ref<UserInfo>({} as UserInfo)
const originalData = ref<UserInfo>({} as UserInfo)

const loadUser = async () => {
    const response = await getBackendUser(userInfo.info!.username)
    console.log(response.data)
    userInfoData.value = response.data
    originalData.value = cloneDeep(response.data)
}

onMounted(loadUser)

const update = async () => {
    //提示用戶 確認框
    ElMessageBox.confirm(tr('你確認要修改嗎?'), tr('溫馨提示'), {
        confirmButtonText: tr("確定"),
        cancelButtonText: tr("取消"),
        type: "warning",
    }).then(async () => {
        await userInfoUpdateService(userInfoData.value);
        userInfo.setInfo(cloneDeep(userInfoData.value));
        loadUser()
        ElMessage({
            type: "success",
            message: tr("修改成功"),
        });
    });
}

const resetForm = () => {
    userInfoData.value = cloneDeep(originalData.value)
}
</script>

<template>
    <!-- page-header -->
    <div class="page-header">
        <div class="page-block">
            <ul class="breadcrumb">
                <li class="breadcrumb-item"><router-link to="/home">{{ tr('首頁') }}</router-link></li>
                <li class="breadcrumb-item" aria-current="page">{{ tr('個人中心') }}</li>
                <li class="breadcrumb-item"><router-link to="/admin/user/info">{{ tr('基本資料') }}</router-link></li>
            </ul>
            <h4 class="pb-2 border-bottom mb-3"><i class="bi bi-feather me-2"></i>{{ tr('基本資料') }}</h4>
        </div>
    </div>
    <!-- page-header-end -->
     <UserAvatar />
    <!-- main -->
    <form @submit.prevent="update">
        <div class="row g-2 g-md-3 bg-white border rounded mt-3 mx-sm-1 px-3">
            <div class="col-md-6">
                <label for="username" class="form-label text-muted">{{ tr('帳號') }}</label>
                <p>{{ userInfoData.username }}</p>
                <!-- <input id="username" type='text' class="form-control"  v-model="userInfoData.username"> -->
            </div>
            <div class="col-md-6">
                <label for="username" class="form-label text-muted">{{ tr('角色') }}</label>
                <p v-for="list1 in userInfoData.role" :key="list1.id">{{ list1.name }}</p>
                <!-- <input id="username" type='text' class="form-control"  v-model="userInfoData.username"> -->
            </div>
            <div class="col-md-6">
                <label for="firstName" class="form-label text-muted">{{ tr('姓氏') }}</label>
                <input id="firstName" type='text' class="form-control" v-model="userInfoData.firstName">
            </div>
            <div class="col-md-6">
                <label for="lastName" class="form-label text-muted">{{ tr('名字') }}</label>
                <input id="lastName" type='text' class="form-control" v-model="userInfoData.lastName">
            </div>
            <div class="col-md-6">
                <label for="email" class="form-label text-muted">{{ tr('電子信箱') }}</label>
                <input id="email" type='text' class="form-control" v-model="userInfoData.email">
            </div>
            <div class="col-md-6">
                <label for="telephone" class="form-label text-muted">{{ tr('電話號碼') }}</label>
                <input id="telephone" type='text' class="form-control" v-model="userInfoData.telephone">
            </div>
            <div class="col-md-12">
                <label for="username" class="form-label text-muted">{{ tr('使用狀態') }}</label>
                <p>{{ userInfoData.isStop == 'F' ? tr('啟用') : tr('停用') }}</p>
                <!-- <input id="username" type='text' class="form-control"  v-model="userInfoData.username"> -->
            </div>
            <!--button-->
            <div class="col-12 my-3">
                <div class="row">
                    <div class="col-md-6 d-grid mb-2"><button class="btn btn-secondary" type="button"
                            @click="resetForm">{{ tr('清除重填') }}</button></div>
                    <div class="col-md-6 d-grid mb-2"><button class="btn btn-dark" type="submit">{{ tr('修改') }}</button></div>
                </div>
            </div>
        </div>
    </form>
    <!-- main -->
</template>