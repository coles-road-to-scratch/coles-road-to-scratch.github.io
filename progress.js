// Today is a projection. Never persist a second copy of a score, minute or completion.
import {linked,status,sum,planBlocks} from './engine.js'
export const hasAttempts=r=>!!(r.tries||r.aTries||r.bTries)
export const blockLabel=r=>({open:'Remaining',done:'Done',partial:'Partial',skipped:'Skipped'})[r.blockState]||'Logged'
export const unfinished=r=>r.blockState==='open'||r.blockState==='partial'
export function reviewOutcome(r,current,last){
 if(r.blockState==='done'||r.blockState==='skipped')return r.blockState
 if(current&&last)return 'done'
 if(hasAttempts(r)||r.elapsed||current||r.blockState==='partial')return 'partial'
 return 'open'
}
// A continuation gets fresh counters. Previously logged attempts stay with the first record.
export function freshBlock(r,card,min){
 const restored={}
 for(const k of ['refs','references','mistake','interpret','course','family','dose','kit','alt','log','layout','diagram','success','failure','optional'])
  if(card?.[k]!==undefined)restored[k]=card[k]
 return {...r,...restored,min,blockState:'open',elapsed:0,hits:0,tries:0,undo:[],notes:'',
  ...(r.protocol?{role:'practice',severe:null,conditions:''}:{}),
  ...(r.mode==='paired'?{aHits:0,aTries:0,bHits:0,bTries:0}:{})}
}
export function pendingPart(history){
 const a=history.at(-1)
 if(!a||a.complete||!a.results.length||!a.results.every(r=>r.blockState&&Number.isInteger(r.blockIndex)))return null
 const pendingBlocks=a.results.filter(unfinished)
 return {a,pendingBlocks,skipped:a.results.filter(r=>r.blockState==='skipped')}
}
function grouped(parts,draft){
 const blocks=[]
 for(const a of [...parts,...(draft?[draft]:[])]){
  a.results.forEach((r,i)=>{
   const item=a.continuationOf&&blocks.find(b=>b.index===r.blockIndex&&b.last===a.continuationOf)
   const entry={r,draft:a===draft,current:a===draft&&i===a.step}
   if(item){item.last=a.id;item.entries.push(entry)}
   else blocks.push({last:a.id,index:r.blockIndex,entries:[entry]})
  })
 }
 return blocks
}
export function todayModel(s,date,slots){
 const current=slots.filter(x=>x.date===date&&!x.inactiveAlternative)
 const required=current.filter(x=>!x.optional&&x.status!=='excused'&&x.planned>0)
 const draft=s.draft?.date===date?s.draft:null
 const sessions=s.sessions.filter(a=>a.date===date&&!a.void)
 const ids=new Set(required.map(x=>x.id))
 const visits=required.map(x=>{
  const parts=linked(s,x.id),active=draft?.slot===x.id?draft:null
  const blocks=grouped(parts,active)
  const done=status(s,x,date)==='done'
  if(done)for(const b of blocks)b.entries.at(-1).closed=true
  if(!done&&!parts.length&&!active)for(const b of planBlocks(s,x))blocks.push({entries:[{r:{...b,blockState:'open'},planned:true}]})
  const known=blocks.length>0&&blocks.every(b=>b.entries.at(-1).r.blockState)&&parts.every(a=>a.results.length)
  return {x,parts,active,blocks,done,known,minutes:sum(parts.map(a=>a.minutes))}
 })
 const extra=sessions.filter(a=>!ids.has(a.slot))
 const otherDraft=draft&&!ids.has(draft.slot)?draft:null
 const complete=visits.filter(v=>v.done).length
 const planned=sum(visits.map(v=>v.x.planned)),minutes=sum(visits.map(v=>v.minutes))
 const recorded=visits.some(v=>v.parts.length||v.active)
 const excused=current.filter(x=>!x.optional&&x.status==='excused')
 const label=!required.length?(excused.length?'Excused':'No required practice'):complete===required.length?'Practice complete':recorded?'In progress':'Not started'
 const rows=visits.flatMap(v=>v.blocks),done=rows.filter(b=>b.entries.at(-1).r.blockState==='done').length
 return {visits,complete,planned,minutes,label,extra,otherDraft,excused,done,total:rows.length,known:visits.every(v=>v.known)}
}
