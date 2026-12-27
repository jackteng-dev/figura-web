import { tr } from '../i18n/text.ts'
import type { PickupStore } from '../api/shipping.ts'

export type Point = {lat:number; lng:number}
export const brandLabel = (s:PickupStore) => s.brandName
export const storeLabel = (s:PickupStore) => s.storeName || (s.storeNumber ? tr('店號')+' '+s.storeNumber : tr('{district}（店名未提供）',{district:s.district}))
export const locationLabel = (s:PickupStore) => s.address === s.city+s.district
  ? s.address+' · '+s.lat.toFixed(5)+', '+s.lng.toFixed(5) : s.address
export const normalize = (v:string) => v.toLowerCase().replace(/臺/g,'台').replace(/[\s-]/g,'')
const synonyms:Record<string,string>={SEVEN:'711 7eleven 統一超商',FAMILY:'familymart 全家便利商店',HILIFE:'hilife 萊爾富',OK:'okmart OK超商'}
export function searchIndex(s:PickupStore) {
  return normalize([s.brandName,s.storeName,s.address,s.storeNumber,synonyms[s.brand]].join(' '))
}
export function matchesStore(s:PickupStore, query:string) {
  return searchIndex(s).includes(normalize(query))
}
export function unproject(x:number,y:number,z:number) {
  const n = 2**z*256
  return {lng:360*(x/n-.5),lat:Math.atan(Math.sinh(Math.PI*(1-2*y/n)))*180/Math.PI}
}
export type Marker = { x:number; y:number; rows:PickupStore[] }
export type Frame = {x:number;y:number;width:number;height:number;zoom:number}
// Project once per zoom level. Work on visible points only. Adjacent grid cells
// share a marker when the hit areas would overlap.
export function groupPins(points:{x:number;y:number;store:PickupStore}[],f:Frame) {
  const cells=new Map<string,Marker[]>(), pins:Marker[]=[]
  const size=46
  for(const p of points) {
    const x=p.x-f.x,y=p.y-f.y
    if(x<0 || x>=f.width || y<0 || y>=f.height)continue
    const col=Math.floor(x/size),row=Math.floor(y/size)
    let marker:Marker|undefined
    for(let i=col-1;i<=col+1 && !marker;i++){
      for(let j=row-1;j<=row+1 && !marker;j++){
        marker=cells.get(i+','+j)?.find(m=>Math.abs(m.x-x)<size && Math.abs(m.y-y)<size)
      }
    }
    if(marker)marker.rows.push(p.store)
    else {
      const key=col+','+row
      const pin={x,y,rows:[p.store]}
      pins.push(pin)
      cells.set(key,[pin])
    }
  }
  return pins
}
const rad = Math.PI / 180
export function distance(a:Point, b:Point) {
  const h = Math.sin((b.lat-a.lat)*rad/2)**2 + Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin((b.lng-a.lng)*rad/2)**2
  return 12742*Math.asin(Math.sqrt(Math.min(h,1)))
}
// Web Mercator world coordinates, in 256px tiles.
export function project(p:Point,z:number) {
  const n = 2**z * 256
  return {x:n*(.5+p.lng/360), y:n*(1-Math.asinh(Math.tan(p.lat*rad))/Math.PI)/2}
}
export function mapTiles(x:number,y:number,width:number,height:number,z:number) {
  const tiles = []
  for(let i=Math.floor(x/256); i*256<x+width; i++){
    for(let j=Math.floor(y/256); j*256<y+height; j++){
      tiles.push({url:'https://tile.openstreetmap.org/'+z+'/'+i+'/'+j+'.png',left:i*256-x,top:j*256-y})
    }
  }
  return tiles
}

type Contact={recipientName:string; phone:string}
export const validName=(v:string)=>v.trim().length<=80 && /\p{L}/u.test(v) && /^[\p{L}\p{M} .·・'’-]+$/u.test(v.trim())
export const validPhone=(v:string)=>/^09[0-9]{8}$/.test(v.trim())
export const validContact=(c:Contact)=>validName(c.recipientName) && validPhone(c.phone)
export function pickupReceipt({requestId,expectedTotalTwd}:{requestId:string;expectedTotalTwd:number}) {
  return {kind:'cart' as const,lookupOnly:true,body:{requestId,expectedTotalTwd}}
}

// Only retain the lookup receipt when a submitted checkout includes private inputs.
// The original command stays in memory for same-page retry.
export function serializeCheckout(customerId:string, body:import('../api/orders.ts').CheckoutPlace) {
  const pending = body.invoice || body.pickupContact ? pickupReceipt(body) : {kind:'cart',body}
  return JSON.stringify({customerId,...pending})
}
