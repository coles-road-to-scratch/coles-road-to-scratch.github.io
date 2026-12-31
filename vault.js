// Full changes replace the base snapshot atomically. Draft edits only write the head,
// so a score tap never needs to serialize the golfer's entire shot history.
let db,version=0
export function openVault(privateBuild){
 return new Promise((resolve,reject)=>{
  const r=indexedDB.open(privateBuild?'rts-private-25':'rts-web-25',1)
  r.onupgradeneeded=()=>r.result.createObjectStore('vault')
  r.onerror=()=>reject(r.error)
  r.onblocked=()=>reject(Error('Close the other practice tabs, then reopen.'))
  r.onsuccess=()=>{
   db=r.result;db.onversionchange=()=>db.close()
   readVault().then(v=>{version=v?.version||0;resolve(v?.state)},reject)
  }
 })
}
function merged(base,head){
 if(!head)return base
 if(!base)throw Error('Incomplete storage. Restore an independent backup.')
 return {version:head.version,state:{...base.state,draft:head.draft}}
}
export function readVault(key='current'){
 return new Promise((resolve,reject)=>{
  const tx=db.transaction('vault'),tree=tx.objectStore('vault')
  const r=tree.get(key),h=key==='current'?tree.get('head'):null
  tx.oncomplete=()=>{try{resolve(merged(r.result,h?.result))}catch(err){reject(err)}}
  tx.onabort=()=>reject(tx.error||Error('Could not read local data.'))
 })
}
// A tab can outlive a restore, disconnect or edit in another tab.
// Check the lightweight head immediately before a remote write as well as at local commit.
export async function vaultCurrent(){
 const head=await readVault('head')
 const latest=head??await readVault()
 if((latest?.version??0)!==version)throw Error('A different tab saved first. Close this copy and reopen the app before syncing.')
 return true
}
export function writeVault(state,checkpoint=false,draftOnly=false,syncUpdate=undefined){
 return new Promise((resolve,reject)=>{
  const tx=db.transaction('vault','readwrite'),tree=tx.objectStore('vault')
  let conflict=false,writeFailed=false,h=tree.get('head')
  function update(current){
   try{stage(current)}catch{
    // A synchronous storage error can leave earlier puts queued. Abort the
    // entire transaction; never commit only the golf state or only its link.
    writeFailed=true
    try{tx.abort()}catch{} // It may already have been aborted.
   }
  }
  function stage(current){
   if((h.result?.version??current?.version??0)!==version){conflict=true;tx.abort();return}
   if(current?.state?.schema===3&&state.schema===4)tree.put(merged(current,h.result),'before27')
   if(current?.state?.schema<5&&state.schema===5)tree.put(merged(current,h.result),'before28')
   if(checkpoint&&current)tree.put(merged(current,h.result),'previous')
   if(!draftOnly)tree.put({version:version+1,state},'current')
   tree.put({version:version+1,draft:state.draft},'head')
   if(syncUpdate===null){
    tree.delete('link');tree.delete('ancestor');tree.delete('restoreReview');tree.delete('dirty')
   }else if(syncUpdate?.link){
    tree.put(syncUpdate.link,'link')
    tree.put(syncUpdate.base,'ancestor')
    tree.delete('restoreReview')
    tree.put(!!syncUpdate.pending,'dirty')
   }else{
    tree.put(true,'dirty')
    if(syncUpdate?.review)tree.put(true,'restoreReview')
   }
  }
  h.onsuccess=()=>{
   if(checkpoint||!h.result||state.schema>=4&&!draftOnly){
    let r=tree.get('current')
    r.onsuccess=()=>update(r.result)
   }else update(null)
  }
  tx.oncomplete=()=>{version++;resolve()}
  tx.onabort=()=>reject(conflict?Error('A different tab saved first. Reopen before continuing.'):(!writeFailed&&tx.error)||Error('Storage is full or unavailable.'))
 })
}
