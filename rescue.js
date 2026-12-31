import {validateState,pack,unpack,stores} from './data.js'
import {sealBackup,openBackup} from './transfer.js'
import {table,sub} from './view.js'
const form=document.querySelector('#rescue'),status=document.querySelector('#status'),comparison=document.querySelector('#comparison')
const copies=new Map()
const label=s=>s.sessions.length+' sessions · '+s.sessions.reduce((n,x)=>n+(x.void?0:x.minutes),0)+' minutes · format '+s.schema+(s.draft?' · draft':'')
const open=indexedDB.open('rts-web-25')
open.onupgradeneeded=()=>open.transaction.abort()
open.onerror=()=>status.textContent='No accessible vault in this profile. Keep the original browser and website address.'
open.onsuccess=()=>{
 const db=open.result,tx=db.transaction('vault','readonly'),store=tx.objectStore('vault')
 const requests=['current','head','previous','before27','ancestor','before28'].map(k=>store.get(k))
 tx.oncomplete=()=>{
  db.close()
  const [base,head,prior,old,linked,before28]=requests.map(r=>r.result)
  const invalid=[]
  for(const [name,s] of [['Current',head&&base?{...base.state,draft:head.draft}:base?.state],['Previous checkpoint',prior?.state],['Before first activation',old?.state],['Last synced copy on file',linked],['Before adaptive selection',before28?.state]]){
   if(!s)continue
   try{validateState(s)}catch{invalid.push(name);continue}
   copies.set(name,s)
   form.elements.copy.add(new Option(name+' · '+label(s),name))
  }
  form.hidden=!copies.size
  status.textContent=copies.size+' verified copies available here.'+(invalid.length?' Could not verify '+invalid.join(', ')+'. Keep this browser intact.':'')
 }
 tx.onabort=()=>status.textContent='Storage unavailable. Leave the original files intact.'
}
form.onsubmit=async e=>{
 e.preventDefault()
 try{
  const f=new FormData(form),item=copies.get(f.get('copy'))
  if(f.get('phrase')!==f.get('repeat'))throw Error('Passphrases differ.')
  const contents=await sealBackup(JSON.stringify(await pack(item)),f.get('phrase'))
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([contents],{type:'application/json'}))
  a.download='Scratch-Recovery-'+Date.now()+'.json'
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
  status.textContent='Check Downloads and verify the file below.'
 }catch(err){status.textContent=err.message}
}
document.querySelector('#verify').onsubmit=async e=>{
 e.preventDefault()
 try{
  const f=new FormData(e.target),other=await unpack(await openBackup(await f.get('file').text(),f.get('pass')))
  const current=copies.get('Current'),diff=[]
  comparison.innerHTML=sub('File verified · '+label(other))
  if(!current)return
  for(const k of stores){
   const a=new Map(current[k].map(x=>[x.id,x])),b=new Map(other[k].map(x=>[x.id,x]))
   for(const id of new Set([...a.keys(),...b.keys()]))if(JSON.stringify(a.get(id))!==JSON.stringify(b.get(id)))diff.push([k,id,!a.has(id)?'File only':!b.has(id)?'Device only':'Changed'])
  }
  comparison.innerHTML+=diff.length?sub(diff.length+' differing records')+table(['Collection','ID','Difference'],diff):sub('All collection records match by ID and contents.')
  for(const k of ['schema','library','draft','profile','weeks','focus'])if(JSON.stringify(current[k])!==JSON.stringify(other[k]))comparison.innerHTML+=sub(k+' differs')
 }catch(err){comparison.textContent=err.message}
}
