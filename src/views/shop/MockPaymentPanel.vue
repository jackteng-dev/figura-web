<script setup lang="ts">
import { toDisplayString } from 'vue'
import { tr } from '@/i18n'
import { onMounted,ref,watch } from 'vue'
import { orderTime,type OrderView } from '@/api/orders'
import { CustomerApiError } from '@/api/customer'
import { money } from '@/api/catalog'
import { getPayments,startPayment,simulatePayment,startEcpayPayment,submitEcpay,paymentStatus,ecpayStatus,type PaymentOptions,type PaymentStart,type PaymentSimulation,type MockPayment } from '@/api/payments'
const props=defineProps<{order:OrderView}>(),emit=defineEmits<{changed:[order:OrderView]}>()
const options=ref<PaymentOptions>(),busy=ref(false),error=ref(''),notice=ref(''),needsReload=ref(false)
const pendingStart=ref<PaymentStart>(),pendingSimulation=ref<{id:string;body:PaymentSimulation}>(),pendingEcpay=ref<PaymentStart>()
async function load(){if(busy.value)return;busy.value=true;error.value='';try{options.value=await getPayments(props.order.id);needsReload.value=false}catch(e){error.value=e instanceof Error?e.message:tr('無法核對付款')}finally{busy.value=false}}
function failed(e:unknown){error.value=e instanceof Error?e.message:tr('操作失敗');const known=e instanceof CustomerApiError&&[400,404,409].includes(e.status);if(known){pendingStart.value=undefined;pendingSimulation.value=undefined;pendingEcpay.value=undefined;needsReload.value=true}else{error.value=tr('付款回應未確認，請用同一操作重試或核對訂單；不要建立另一筆。')}return known}
const pending=()=>!!(pendingStart.value||pendingSimulation.value||pendingEcpay.value)
async function start(){
 if(busy.value||needsReload.value||pendingSimulation.value||pendingEcpay.value)return
 if(!pendingStart.value){if(!options.value?.canStart)return;if(!window.confirm(tr('建立模擬付款？不會實際收款。')))return;pendingStart.value={requestId:crypto.randomUUID(),expectedOrderVersion:props.order.version}}
 busy.value=true;error.value='';notice.value=''
 try{await startPayment(props.order.id,pendingStart.value);options.value=await getPayments(props.order.id);pendingStart.value=undefined;notice.value=tr('模擬付款已建立，請選擇測試結果。')}catch(e){failed(e)}finally{busy.value=false}
}
async function ecpay(){
 if(busy.value||needsReload.value||pendingStart.value||pendingSimulation.value)return
 if(!pendingEcpay.value){if(!options.value?.ecpayCanStart)return;if(!window.confirm(tr('前往綠界測試付款頁（{value}）？\n這是綠界測試環境，請使用測試信用卡，不會實際扣款。', { value: String((money(props.order.totalTwd)) ?? '') })))return;pendingEcpay.value={requestId:crypto.randomUUID(),expectedOrderVersion:props.order.version}}
 busy.value=true;error.value='';notice.value=''
 try{
  const result=await startEcpayPayment(props.order.id,pendingEcpay.value);pendingEcpay.value=undefined
  if(!result.checkout){options.value=await getPayments(props.order.id);notice.value=tr('這筆綠界付款已結束，請重新核對付款狀態。');return}
  notice.value=tr('正在前往綠界測試付款頁…');submitEcpay(result.checkout)
 }catch(e){failed(e)}finally{busy.value=false}
}
async function simulate(payment?:MockPayment,outcome?:PaymentSimulation['outcome']){
 if(busy.value||needsReload.value||pendingStart.value||pendingEcpay.value)return
 if(!pendingSimulation.value){if(!payment||!outcome)return;if(!window.confirm(tr('模擬付款{value}（{value2}）？不會實際收款。', { value: String((outcome==='SUCCESS'?tr('成功'):tr('失敗')) ?? ''), value2: String((money(payment.amountTwd)) ?? '') })))return;pendingSimulation.value={id:payment.id,body:{eventId:crypto.randomUUID(),outcome}}}
 busy.value=true;error.value='';notice.value=''
 try{const result=await simulatePayment(pendingSimulation.value.id,pendingSimulation.value.body);emit('changed',result.order);options.value=await getPayments(props.order.id);pendingSimulation.value=undefined;notice.value=result.disposition==='REVIEW_REQUIRED'?tr('通知已記錄為待人工核對，沒有恢復訂單或扣庫。'):result.payment.status==='SUCCEEDED'?tr('模擬付款成功，實體庫存已扣減；沒有實際收款。'):tr('模擬付款失敗，可在訂單期限內建立新的模擬付款。')}catch(e){failed(e)}finally{busy.value=false}
}
const label=(p:MockPayment)=>p.refund?tr('已模擬退款'):p.provider==='ECPAY'?ecpayStatus(p.status):paymentStatus(p.status)
watch(()=>props.order.version,()=>load());onMounted(load)
defineExpose({load})
</script>
<template><section class="mock-payment-panel" :data-testid="'payment-panel-'+order.id"><h3>{{ tr('付款') }}</h3>
<p v-if="error" role="alert" class="shop-error">{{ error }}</p><p v-if="notice" role="status" class="shop-success">{{ notice }}</p>
<p v-if="options&&!options.enabled&&!options.ecpayCanStart&&!options.items.length&&order.status==='PENDING_PAYMENT'">{{ tr('此環境未啟用付款。') }}</p>
<template v-if="options&&(options.enabled||options.ecpayCanStart||options.items.length)">
<div v-if="order.status==='PENDING_PAYMENT'&&(options.ecpayCanStart||pendingEcpay)" class="pay-method" data-testid="ecpay-method"><strong>{{ tr('信用卡（綠界測試環境）') }}</strong><p>{{ tr('前往綠界付款頁輸入測試信用卡；付款結果以綠界伺服器通知為準，完成後回到這裡核對。') }}</p>
<button class="shop-button" :disabled="busy||needsReload||!!pendingStart||!!pendingSimulation" data-testid="ecpay-pay" @click="ecpay">{{ pendingEcpay?tr('重試同一筆綠界付款'):tr('前往綠界付款') }}</button></div>
<div v-if="options.enabled" class="pay-method"><strong>{{ tr('付款模擬') }}</strong><p>{{ tr('測試成功與失敗通知，不會實際收款。金額由訂單快照提供。') }}</p>
<button v-if="pendingStart||options.canStart" class="shop-button" :disabled="busy||needsReload||!!pendingSimulation||!!pendingEcpay" @click="start">{{ pendingStart?tr('重試同一筆付款建立'):tr('建立模擬付款') }}</button>
<button v-if="pendingSimulation" class="shop-button" :disabled="busy||needsReload" @click="simulate()">{{ tr('重試同一付款通知') }}</button></div>
<button class="shop-button secondary" :disabled="busy" @click="load">{{ tr('核對付款狀態') }}</button>
<ul><li v-for="payment in options.items" :key="payment.id" :data-testid="'payment-'+payment.id"><strong>{{ label(payment) }}</strong> · {{ money(payment.amountTwd) }}<small>{{ tr('{value}付款 {id}', { value: toDisplayString(payment.provider==='ECPAY'?tr('綠界'):tr('模擬')), id: toDisplayString(payment.id) }) }}</small><small v-if="payment.refund">{{ tr('模擬退款 {amountTwd} · {refundedAt}；不會實際轉帳。', { amountTwd: toDisplayString(money(payment.refund.amountTwd)), refundedAt: toDisplayString(orderTime(payment.refund.refundedAt)) }) }}</small>
<div v-if="payment.provider!=='ECPAY'&&options.enabled&&payment.status==='INITIATED'&&!pending()&&order.status==='PENDING_PAYMENT'"><button class="shop-button" :disabled="busy||needsReload" @click="simulate(payment,'SUCCESS')">{{ tr('模擬付款成功') }}</button><button class="shop-button secondary" :disabled="busy||needsReload" @click="simulate(payment,'FAILURE')">{{ tr('模擬付款失敗') }}</button></div></li></ul>
<p v-if="options.items.some(p=>p.status==='REVIEW_REQUIRED'&&!p.refund)" class="shop-error">{{ tr('有異常通知待核對，暫停新的付款。請由店長查看原通知並處理核對退款。') }}</p></template></section></template>
<style scoped>.mock-payment-panel{margin-top:24px;padding-top:20px;border-top:1px solid #e3e5ec}.mock-payment-panel h3{font-size:19px}.mock-payment-panel button{margin:6px 12px 6px 0}.mock-payment-panel li{color:#15161a;margin:16px 0;overflow-wrap:anywhere}.mock-payment-panel small{display:block;font-size:12px;margin:6px 0}.pay-method{margin:14px 0;padding:14px 16px;border:1px solid #e3e5ec;border-radius:8px}.pay-method strong{display:block;color:#15161a;font-size:16px}.pay-method p{margin:6px 0;font-size:14px;color:#4b5060}.secondary{background:#4b5060}</style>
