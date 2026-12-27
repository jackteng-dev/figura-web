import {test} from 'node:test'
import assert from 'node:assert/strict'
import {project,unproject,groupPins,storeLabel,locationLabel,distance,matchesStore,pickupReceipt,serializeCheckout,validContact,mapTiles} from '../src/utils/pickup.ts'

const store={brand:'SEVEN',brandName:'7-ELEVEN',storeNumber:'121792',osmId:'N123',storeName:'信義',storeId:'TEST-711-001',city:'台北市',district:'信義區',address:'台北市信義區測試路 1 號',lat:25.033,lng:121.5654}
test('map tiles and store pins use the same coordinate system',()=>{
 const a=project(store,13),b=project({...store,lat:25.043,lng:121.575},13)
 assert.ok(a.x<b.x && a.y>b.y)
 assert.equal(distance(store,store),0)
 assert.ok(Math.abs(distance(store,{...store,lat:25.043})-1.112)<0.01)
 const tiles=mapTiles(a.x-160,a.y-100,320,200,13)
 assert.ok(tiles.some(t=>t.left<=160 && t.top<=100 && t.left+256>160 && t.top+256>100))
 assert.ok(tiles.every(t=>t.left<320 && t.top<200 && t.left>-256 && t.top>-256))
})
test('store filters match name, address, brand and normalized id',()=>{
 for(const q of ['臺北','信義','7eleven','121792','測試路1']) assert.ok(matchesStore(store,q))
 assert.equal(matchesStore(store,'全家'),false)
})
test('pickup contact is validated and only a receipt is persisted',()=>{
 const data={recipientName:'測試顧客',phone:'0900000000'}
 assert.ok(validContact(data))
 for(const bad of [{recipientName:'..'},{recipientName:' '},{phone:'0800000000'},{phone:'123'}]) assert.ok(!validContact({...data,...bad}))
 const order={requestId:'id',expectedTotalTwd:100,pickupContact:data,pickupStoreId:'TEST-711-001'}
 assert.deepEqual(pickupReceipt(order),{kind:'cart',lookupOnly:true,body:{requestId:'id',expectedTotalTwd:100}})
})

test('overlapping stores cluster across grid boundaries, excluding off-screen locations',()=>{
 const second={...store,storeId:'b'}
 const pins=groupPins([{store,x:45,y:50},{store:second,x:48,y:46},{store,x:100,y:48},{store,x:-1,y:50}],{x:0,y:0,width:180,height:120,zoom:12})
 assert.deepEqual(pins.map(p=>p.rows.length),[2,1])
 assert.equal(pins[0].rows[1],second)
 const {x,y}=project(store,15)
 assert.ok(distance(store,unproject(x,y,15))<1e-6)
 assert.ok(locationLabel({...store,address:store.city+store.district}).includes('25.03300'))
 assert.equal(storeLabel({...store,storeName:''}),'店號 121792')
 assert.match(storeLabel({...store,storeName:'',storeNumber:''}),/店名未提供/)
 assert.ok(!matchesStore(store,'TEST711001'))
})

test('invoice checkout persists only the customer-bound lookup receipt, including home delivery',()=>{
 const profile={type:'COMPANY' as const,expectedVersion:1,carrierType:'NONE' as const,carrierId:'/ZZZZZZZ',
   taxId:'24536806',companyName:'billing only',donationCode:'02719'}
 const home={requestId:'attempt',addressId:'address',expectedTotalTwd:100}
 for(const saveDefault of [true,false]){
   const submitted={...home,invoice:{profile,saveDefault}}
   const value=serializeCheckout('customer',submitted)
   assert.deepEqual(JSON.parse(value),{customerId:'customer',kind:'cart',lookupOnly:true,body:{requestId:'attempt',expectedTotalTwd:100}})
   for(const key of ['invoice','carrierId','companyName','taxId','donationCode','billing only','24536806','/ZZZZZZZ','02719']) assert.ok(!value.includes(key))
 }
 assert.deepEqual(JSON.parse(serializeCheckout('customer',home)),{customerId:'customer',kind:'cart',body:home})
})
