import type { PickupStore } from '../api/shipping.ts'

export type Point = {lat:number; lng:number}
export const brandLabel = (s:PickupStore) => s.brandName.replace(/（測試）$/, '')
export const storeLabel = (s:PickupStore) => s.storeName.replace(/^測試門市・/, '')
export function matchesStore(s:PickupStore, query:string) {
  const normalize = (v:string) => v.toLowerCase().replace(/臺/g,'台').replace(/[\s-]/g,'')
  return normalize([s.brandName,s.storeName,s.address,s.storeId].join(' ')).includes(normalize(query))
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
export async function contactProof(requestId:string, contact:Contact) {
  const bytes=new TextEncoder().encode(JSON.stringify([requestId,contact.recipientName,contact.phone]))
  const digest=await crypto.subtle.digest('SHA-256',bytes)
  return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('')
}
