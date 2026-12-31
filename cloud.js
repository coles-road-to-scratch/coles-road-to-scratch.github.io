// One private workbook, one append-only revision log. No Google credentials here.
import {ensureWeek} from './engine.js'
import {validateState,digest,identity,stores} from './data.js'
import {backupKey,encodeBytes,readBytes} from './transfer.js'
const tabName='RTS_Sync_v1',stamp='RTS1',columns=42,limit=20000
const verifySync=(ok,msg)=>{if(!ok)throw Error(msg)}
const mismatch='Sheet history changed or was damaged. Sync stopped. Keep an independent backup and review the sync tab.'
const shaPattern=/^[0-9a-f]{64}$/
const cleanJSON=obj=>JSON.parse(JSON.stringify(obj))
const sameValue=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
export function portable(state){
 const clean=cleanJSON(state)
 delete clean.backup
 if(clean.draft)clean.draft.started=null
 return validateState(clean)
}
export async function workbookKind(id){
 verifySync(/^[\w-]{20,100}$/.test(id),'Use the full Google Sheets link.')
 const h=await digest(id)
 verifySync(h!=='acbda67290d78065bad82d26ce7a7cd467d1464c4d7c8bf6361a4f2e785494bc','The original golf workbook is protected. Choose a different file.')
 return h==='122dff14b432b00b7b4ad76b965066909c5155de5aba0f5178836979b0cb988f'?'Your designated Road to Scratch workbook':'Separate trial workbook'
}
export const cloudHash=state=>digest(JSON.stringify(portable(state)))
export const newSalt=()=>encodeBytes(crypto.getRandomValues(new Uint8Array(16)))
export async function cloudKey(phrase,salt){
 verifySync(phrase.trim().length>=12,'Use at least 12 characters for the sync passphrase.')
 return backupKey(phrase,readBytes(salt))
}
async function zipSync(bytes,operation){
 const stream=new Blob([bytes]).stream().pipeThrough(operation)
 return new Uint8Array(await new Response(stream).arrayBuffer())
}
function contextBytes(book,salt,seq,prev){
 return new TextEncoder().encode(JSON.stringify([stamp,book,salt,seq,prev]))
}
export async function encodeSnapshot(state,key,book,salt,seq,prev){
 const bytes=new TextEncoder().encode(JSON.stringify(portable(state)))
 const plain=await zipSync(bytes,new CompressionStream('gzip'))
 const iv=crypto.getRandomValues(new Uint8Array(12))
 const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:contextBytes(book,salt,seq,prev)},key,plain)
 const raw=encodeBytes(iv)+encodeBytes(encrypted)
 verifySync(raw.length<=1600000,'Sync snapshot exceeds 1.6 MB after compression and encryption. Export a full backup. No history was truncated.')
 return [String(seq),await digest(raw),...raw.match(/.{1,40000}/g)]
}
export async function decodeSnapshot(row,key,book,salt,seq,prev){
 const raw=row.slice(2).join('')
 verifySync(row[0]===String(seq)&&raw.length<=1600000&&row[1]===await digest(raw),mismatch)
 let data
 try{
  const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:readBytes(raw.slice(0,16)),additionalData:contextBytes(book,salt,seq,prev)},key,readBytes(raw.slice(16)))
  data=JSON.parse(new TextDecoder().decode(await zipSync(plain,new DecompressionStream('gzip'))))
 }catch{throw Error('Cannot unlock this revision. Check your sync passphrase and file. No local records were replaced.')}
 return portable(data)
}
export function checkOwner(file,permissions){
 const p=permissions?.permissions
 verifySync(file?.mimeType==='application/vnd.google-apps.spreadsheet'&&file.ownedByMe===true&&file.capabilities?.canEdit===true&&!file.trashed,'Select a Google Sheet that you own and can edit.')
 verifySync(file.shared!==true&&!permissions.nextPageToken&&p?.length===1&&p[0].type==='user'&&p[0].role==='owner'&&!p[0].deleted&&!p[0].view,'Sync paused. Use a private, unpublished Sheet with only your owner account. Check Share and Publish to web.')
}
export function readIndex(values,known){
 verifySync(Array.isArray(values)&&values.length>=2&&values.length<=limit+1,mismatch)
 const [mark,salt]=values[0]
 verifySync(mark===stamp&&typeof salt==='string'&&/^[a-zA-Z0-9+/]{22}==$/.test(salt),mismatch)
 const seq=values.length-1
 for(let i=1;i<=seq;i++)verifySync(values[i]?.[0]===String(i)&&shaPattern.test(values[i][1]),mismatch)
 if(known)verifySync(known.salt===salt&&known.seq<=seq&&values[known.seq][1]===known.tag,mismatch)
 return {salt,seq,tag:values[seq][1],prev:seq>1?values[seq-1][1]:stamp}
}
export function revisionBatch(sheetId,seq,salt,row){
 verifySync(Number.isInteger(seq)&&seq>=1&&seq<=limit,'Sync history limit reached. Keep an independent backup. No rows were deleted.')
 const entries=seq===1?[[stamp,salt],row]:[row]
 const requests=[]
 if(seq===1)requests.push({addSheet:{properties:{title:tabName,sheetId,gridProperties:{rowCount:2,columnCount:columns}}}})
 // A unique spreadsheet-scoped metadata ID guards each sequence number.
 // All requests must succeed together. Only appendCells can write record data.
 requests.push({createDeveloperMetadata:{developerMetadata:{metadataId:1500000000+seq,metadataKey:'R',visibility:'DOCUMENT',location:{sheetId}}}})
 requests.push({appendCells:{sheetId,fields:'userEnteredValue',rows:entries.map(cells=>({values:cells.map(v=>({userEnteredValue:{stringValue:v}}))}))}})
 return {requests}
}
export class SyncError extends Error{
 constructor(status,message){super(message);this.status=status}
}
export function httpIssue(status){
 return new SyncError(status,({
  400:'Revision refused. Another device may have saved first. Use Sync now to compare again. If repeated, check the sync tab.',
  401:'Google authorization expired. Reconnect to continue. Local changes are safe.',
  403:'Google denied access. Verify the account, app permissions, API setup and quota. Reconnect and select the same Sheet.',
  404:'No access to this file. Use Choose Sheet to grant access, or check the account and link.',
  409:'Another save may be ahead. Sync again to compare.',
  429:'Google request limit reached. Sync will retry after a pause.'
 })[status]||'Google could not confirm the request. Keep this device’s copy. Retry when online.')
}
export function sheetClient(id,token,request=globalThis.fetch){
 const encoded=encodeURIComponent(id)
 const drive='https://www.googleapis.com/drive/v3/files/'+encoded
 const api='https://sheets.googleapis.com/v4/spreadsheets/'+encoded
 async function send(url,body){
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),25000)
  try{
   const auth=token()
   if(!auth)throw httpIssue(401)
   const res=await request(url,{method:body?'POST':'GET',cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:controller.signal,headers:{Authorization:'Bearer '+auth,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})})
   if(!res.ok)throw httpIssue(res.status)
   return await res.json()
  }catch(e){if(e instanceof SyncError)throw e;throw httpIssue(0)}finally{clearTimeout(timer)}
 }
 const values=async range=>(await send(api+'/values/'+encodeURIComponent(tabName+'!'+range)+'?valueRenderOption=FORMULA')).values
 async function access(){
  await workbookKind(id)
  const f=await send(drive+'?fields=id,name,mimeType,ownedByMe,shared,trashed,capabilities(canEdit)')
  verifySync(f.id===id,'Unexpected Google file. Access stopped.')
  const perms=await send(drive+'/permissions?includePermissionsForView=published&fields=nextPageToken,permissions(type,role,deleted,view)')
  checkOwner(f,perms)
  return f.name
 }
 async function head(known){
  const name=await access()
  const meta=await send(api+'?fields=sheets(properties(sheetId,title))')
  verifySync(Array.isArray(meta.sheets)&&meta.sheets.length,'Cannot verify workbook tabs.')
  const tab=meta.sheets.find(s=>s.properties.title===tabName)
  if(!tab){
   verifySync(!meta.sheets.some(s=>s.properties.title.trim().toLowerCase()===tabName.toLowerCase()),mismatch)
   verifySync(!known,mismatch)
   return {name,seq:0,tag:stamp,salt:null}
  }
  const rows=await values('A:B')
  const index=readIndex(rows,known)
  return {name,...index,sheetId:tab.properties.sheetId}
 }
 async function read(index,key){
  const n=index.seq+1,row=(await values('A'+n+':AP'+n))?.[0]
  verifySync(row&&row[1]===index.tag,mismatch)
  return decodeSnapshot(row,key,id,index.salt,index.seq,index.prev)
 }
 async function publish(before,key,state,current=()=>true){
  const seq=before.seq+1,sheetId=before.sheetId??crypto.getRandomValues(new Uint32Array(1))[0]%1000000000+1
  const row=await encodeSnapshot(state,key,id,before.salt,seq,before.tag)
  const latest=await head(before.seq?before:null)
  verifySync(latest.seq===before.seq&&latest.tag===before.tag&&latest.sheetId===before.sheetId,'Another revision arrived. Sync again to compare before saving.')
  verifySync(await current(),'Local changes are waiting. Sync again when ready.')
  const batch=revisionBatch(sheetId,seq,before.salt,row)
  await send(api+':batchUpdate',batch)
  const marker={seq,salt:before.salt,tag:row[1]}
  const verified=await head(marker)
  verifySync(verified.seq===seq,'A newer revision arrived. Sync again to compare both saves.')
  const saved=await read(verified,key)
  verifySync(await cloudHash(saved)===await cloudHash(state),'Save could not be verified. Your device copy is preserved.')
  return verified
 }
 return {head,read,publish}
}
// Three-way merge of independent IDs only. Linked planning data changes together.
export function mergeHistory(original,local,remote){
 const base=portable(original),here=portable(local),there=portable(remote)
 const result=structuredClone(there),conflicts=new Set()
 const unit=['schema',...(here.schema>=4||there.schema>=4?['library']:[]),'profile','clubs','weeks','slots','lessons','priorities','custom','exceptions','reviews','focus']
 const diff=(side,k)=>!sameValue(side[k],base[k])
 const schedule=side=>unit.some(k=>diff(side,k))
 if(schedule(here)&&schedule(there)&&unit.some(k=>!sameValue(here[k],there[k])))conflicts.add('plan or instruction')
 else if(schedule(here))for(const k of unit)result[k]=here[k]
 // Never silently credit a session against a changed visit, lesson or closure.
 if((schedule(here)&&(diff(there,'sessions')||diff(there,'draft')))||(schedule(there)&&(diff(here,'sessions')||diff(here,'draft'))))conflicts.add('practice and plan')
 if(diff(here,'draft')){
  if(diff(there,'draft')&&!sameValue(here.draft,there.draft))conflicts.add('open practice')
  else result.draft=here.draft
 }
 for(const k of stores.filter(k=>!unit.includes(k))){
  const map=a=>new Map(a[k].map(v=>[v.id,v]))
  const old=map(base),a=map(here),b=map(there)
  for(const [id,v] of a){
   if(sameValue(v,old.get(id))||sameValue(v,b.get(id)))continue
   if(!sameValue(old.get(id),b.get(id))){conflicts.add(k);continue}
   b.set(id,v)
  }
  for(const id of old.keys())if(!a.has(id)||!b.has(id))conflicts.add(k+' removal')
  result[k]=Array.from(b.values())
  const unique=new Map()
  for(const r of result[k]){
   if(r.void)continue
   let key
   if(['rounds','shots','snapshots','legacy'].includes(k))key=identity(k,r)
   if(k==='sessions')key=r.slot||JSON.stringify([r.date,r.title,r.place,r.minutes])
   if(k==='events'&&['Bag mapping','Wedge test','Technical practice','carry report'].includes(r.kind))
    key=JSON.stringify([r.kind==='Technical practice'?'practice':'carry',r.date,r.clubId,r.swing?.trim().toLowerCase()])
   if(k==='events'&&r.kind==='readiness')key='reading'+r.date
   if(k==='goals')key=JSON.stringify([r.title,r.due])
   if(r.replaces)key='corrected'+r.replaces
   if(!key)continue
   const prior=unique.get(key)
   if(prior&&(!old.has(r.id)||!old.has(prior))&&!(here[k].some(x=>x.id===prior)&&here[k].some(x=>x.id===r.id))&&!(there[k].some(x=>x.id===prior)&&there[k].some(x=>x.id===r.id)))conflicts.add('possible duplicate '+k)
   unique.set(key,r.id)
  }
 }
 if(result.draft?.slot&&result.sessions.some(x=>!x.void&&x.slot===result.draft.slot&&!base.sessions.some(y=>y.id===x.id)))conflicts.add('practice in progress')
 for(const k of Object.keys(here))if(!stores.includes(k)&&!unit.includes(k)&&!['draft','schema'].includes(k)&&!sameValue(here[k],there[k]))conflicts.add('other settings')
 try{validateState(result)}catch{conflicts.add('linked records')}
 return conflicts.size?{conflicts:[...conflicts]}:{state:result}
}
// Independent Monday opens create random IDs for equivalent slots. Only adopt
// the server's IDs for matching automatic slots when nothing local refers to them.
// Never rename a slot already present in the common ancestor.
function alignGeneratedWeek(base,local,remote){
 if(local.weeks.length<=base.weeks.length||!sameValue(local.weeks,remote.weeks))return local
 const expected=structuredClone(base)
 for(const week of local.weeks)ensureWeek(expected,week)
 if(!sameValue(local.weeks,expected.weeks)||local.slots.length!==expected.slots.length||remote.slots.length!==expected.slots.length)return local
 const content=({id,createdAt,...rest})=>rest
 const newIds=new Set()
 for(let i=base.slots.length;i<expected.slots.length;i++){
  const h=local.slots[i],t=remote.slots[i],e=content(expected.slots[i])
  if(!sameValue(content(h),e)||!sameValue(content(t),e))return local
  if(h.id!==t.id)newIds.add(h.id)
 }
 let referred=false
 JSON.stringify(local,(k,v)=>{
  if(k!=='id'&&typeof v==='string'&&newIds.has(v))referred=true
  return v
 })
 if(referred)return local
 return {...local,slots:[...local.slots.slice(0,base.slots.length),...remote.slots.slice(base.slots.length)]}
}
export function nextSync(base,local,remote,review=false){
 if(!remote)return {action:'create'}
 if(base?.schema>=4&&(local.schema<base.schema||remote.schema<base.schema))return {action:'review',conflicts:['library format changed']}
 if(local.schema!==remote.schema&&base&&!sameValue(portable(local),base)&&!sameValue(remote,base))return {action:'review',conflicts:['practice during upgrade']}
 if(sameValue(portable(local),remote))return {action:'same',state:remote}
 if(!base||review)return {action:'review',conflicts:[review?'local restore':'new device']}
 local=alignGeneratedWeek(base,local,remote)
 if(sameValue(portable(local),remote)||sameValue(portable(local),base))return {action:'receive',state:remote}
 if(sameValue(remote,base))return {action:'send',state:portable(local)}
 const m=mergeHistory(base,local,remote)
 if(!m.conflicts&&sameValue(m.state,remote))return {action:'receive',state:remote}
 return m.conflicts?{action:'review',...m}:{action:'combine',state:m.state}
}

