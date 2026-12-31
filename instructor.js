import {lookup,inventory,successor,ruleFor,snapshot,shipped} from './library.js'
import {availableSlots,effectiveSlot} from './availability.js'
// Instruction rules have no network or UI dependencies. Calls into the engine here
// happen only after both modules have loaded. Slot overlays preserve the base plan.
import {catalog,findDrill,skills,places} from './drills.js'
import {record,shift,monday,ensureWeek,eligible,linked,day,validDate,sum} from './engine.js'

export const tiers=['Required','Recommended','Optional']
export const life=['Active','Paused','Completed','Archived']
export const visits=['Any','Development','Performance','Home','Outdoor']
export const drillFor=lookup
export const drillList=s=>inventory(s)
export const coachFor=(s,id)=>s.priorities.find(p=>p.id===id)
export const referenceOK=v=>{
 if(!v)return true
 try{let url=new URL(v);return url.protocol==='https:'&&!url.username&&!url.password}catch{return false}
}
export function revision(item,patch,reason){
 const {history,...before}=item
 item.history=[...(history||[]),{at:new Date().toISOString(),reason,before:structuredClone(before)}]
 Object.assign(item,patch,{rev:item.rev+1})
}
export const visitType=x=>x.category||(x.place==='TrackMan'?(x.blocks.some(b=>b.drill==='virtual'&&b.min>=x.planned/2)?'Performance':'Development'):x.place==='Home'?'Home':x.place==='Desk'?'Desk':'Outdoor')
export function coachState(p,date){
 if(p.state!=='Active')return p.state
 if(p.start>date)return 'Upcoming'
 if(p.until&&p.until<date)return 'Extension due'
 if(p.follow&&p.follow<=date)return 'Review due'
 return 'Active'
}
export function protectedNow(s,date){
 return s.priorities.filter(p=>p.state==='Active'&&p.start<=date).sort((a,b)=>tiers.indexOf(a.tier)-tiers.indexOf(b.tier)||a.start.localeCompare(b.start))
}
export function scoped(p,x){
 return (!p.slot||x.id===p.slot)&&(p.visit==='Any'||visitType(x)===p.visit)&&(!p.club||!x.club||p.club===x.club)
}
export function clubReady(s,id){return !id||s.clubs.some(c=>c.id===id&&c.active)}
export function customReady(s,d){
 if(!d||d.archived||!clubReady(s,d.club))return false
 if(d.club)return true
 return s.clubs.some(c=>c.active&&(d.skill==='Strategy'||(d.skill==='Putting'?c.type==='Putter':c.type!=='Putter')))
}
function canUseClub(s,d,id){
 if(!id)return true
 if(d.custom&&!d.club)return true
 if(d.club)return d.club===id
 const type=s.clubs.find(c=>c.id===id)?.type
 if(d.skill==='Putting')return type==='Putter'
 if(d.skill==='Tee')return ['Wood','Iron'].includes(type)
 if(d.skill==='Short game')return ['Iron','Wedge'].includes(type)
 if(d.skill==='Approach')return ['Iron','Wedge','Wood'].includes(type)
 return false
}
// When the slot club is unknown, protect the applicable skill. Explicitly selecting
// another club narrows the rule. Performance play is kept unless expressly restricted.
const protectedTime=['warm','virtual','review','choice','pre','post']
export function conflictFor(s,x,d){
 if(!d)return null
 const context={...x,club:d.club||x.club}
 return protectedNow(s,x.date).find(p=>{
  if(!scoped(p,context)||p.drillId===d.id)return false
  if(p.restrict&&(d.id==='virtual'||!['Putting','Strategy'].includes(d.skill)))return true
  if(p.blocked?.length)return [d.id,d.origin,d.derived,successor(d.id),shipped(d.derived)?.origin].some(id=>id&&p.blocked.includes(id))
  if(protectedTime.includes(d.id))return false
  return d.skill===p.skill&&canUseClub(s,d,p.club)
 })
}
export function assignmentFits(s,p,x,d){
 if(!p||p.state!=='Active'||x.date<p.start||p.until&&x.date>p.until||!scoped(p,x))return false
 if(!clubReady(s,p.club)||!canUseClub(s,d,p.club))return false
 if(!['Putting','Strategy'].includes(d.skill)&&protectedNow(s,x.date).some(q=>q.id!==p.id&&q.restrict&&scoped(q,{...x,club:p.club||x.club})))return false
 return d.id===p.drillId&&d.places.includes(x.place)&&customReady(s,d)&&(!x.club||!d.club||x.club===d.club)
}
export function assignedTo(s,x,d){
 return protectedNow(s,x.date).find(p=>assignmentFits(s,p,x,d))
}
export function allowedAt(s,x,d){
 if(!d||!eligible(s,d)||!d.places.includes(x.place))return false
 if(x.club&&!clubReady(s,x.club))return false
 if(x.club&&d.skill!=='Strategy'&&!canUseClub(s,d,x.club))return false
 if(x.club&&d.club&&x.club!==d.club)return false
 if(assignedTo(s,x,d))return !s.library||!conflictFor(s,x,d)
 if(s.priorities.some(p=>p.drillId===d.id))return false
 return !conflictFor(s,x,d)
}
function lessonBlock(s,d,p,minutes,reason){
 const club=s.clubs.find(c=>c.id===(p?.club||d.club))
 const lines=[p?.thought,...(p?.cue||'').split('\n'),...d.steps].map(v=>v?.trim()).filter(Boolean)
 const detail=[d.kit,club?.name,d.reps?d.reps+' reps':'',d.notes].filter(Boolean).join(' · ')
 return {...d,history:undefined,drill:d.id,steps:[...new Set(lines),...(detail?[detail]:[])],
   priorityId:p?.id,lessonId:p?.lessonId,priorityRev:p?.rev,drillRev:d.rev,
   min:minutes,hits:0,tries:0,setup:club?.name||'',reason,
   why:[reason,d.why].filter(Boolean).join(' · '),score:d.mode==='notes'?'':p?.criteria||d.score||'Successful repetitions',
   harder:p?'Keep the assigned technique until instructor review.':d.harder||'Tighten one target and test again at a new level.'}
}
function replacement(s,x,d,min,extra=''){
 const p=conflictFor(s,x,d)
 const cause=extra||(p?'Instructor override · '+p.title+' protects '+p.skill+'.':'Check the assignment, facility or active equipment.')
 const reason=(d?.name||'Block')+' held. '+cause
 const alt=findDrill('choice')
 return {...alt,drill:alt.id,held:true,reason,min,setup:'',hits:0,tries:0,why:reason+' '+alt.why}
}
function candidate(s,x,a){
 const d=drillFor(s,a.drill),p=coachFor(s,a.priority)
 if(!d?.custom||d.rev!==a.rev||!d.auto||!customReady(s,d)||!d.places.includes(x.place))return null
 if(s.library&&conflictFor(s,x,d))return null
 if(a.priority?(!p||p.rev!==a.priorityRev||!assignmentFits(s,p,x,d)):!allowedAt(s,x,d))return null
 return {d,p}
}
// Budget only from the appropriate area. Never consume virtual play, warm-up,
// reflection, manually scheduled drills, putting or short game for a swing task.
function donor(s,d,block){
 const base=drillFor(s,block.drill)
 if(block.reserve||block.pick?.coach||!base||base.custom||protectedTime.includes(base.id))return false
 if(base.skill===d.skill)return true
 return ['Approach','Tee'].includes(base.skill)&&['Approach','Tee'].includes(d.skill)
}
// A skipped or untouched block has no practice to count. Join new segments
// for the same block, retaining the original test for all legacy records.
function countsForFrequency(r,b){
 return b.blockState?['done','partial'].includes(b.blockState):!!(b.tries||b.aTries||b.bTries||b.elapsed>0||(!('elapsed' in b)&&r.complete))
}
// Weekly limits are for automated suggestions only. Manual work still counts.
function frequencyFull(s,x,d){
 if(!s.library||!x.id||x.manual||x.optional||!d?.frequency)return false
 if(!d.custom&&d.frequency===shipped(d.id)?.frequency&&!s.library.rules.some(e=>e.target===d.id&&!e.paused))return false
 let week=monday(x.date)
 const actual=s.sessions.filter(r=>!r.void&&monday(r.date)===week&&r.results.some(b=>b.drill===d.id&&(!b.blockState||countsForFrequency(r,b))))
 const visits=new Set(actual.map(a=>a.slot&&a.results.some(b=>b.blockState)?a.slot:a.id)).size
 if(actual.some(r=>r.slot===x.id))return false
 if(visits>=d.frequency)return true
 const earlier=availableSlots(s,s.slots.filter(y=>y.date<x.date&&monday(y.date)===week)).filter(y=>y.status==='planned'&&!linked(s,y.id).length&&
  (y.alloc?.some(a=>a.drill===d.id)||y.blocks.some(b=>(ruleFor(s,y,b.drill)?.target||successor(b.drill))===d.id&&d.places.includes(y.place))))
 return visits+earlier.length>=d.frequency
}
export function resolveBlocks(s,x,alloc=x.alloc||[]){
 const remaining=x.blocks.map(b=>b.min),insertions=x.blocks.map(()=>[]),warnings=[...(x.selection?.warnings||[])]
 for(const a of alloc){
  const pick=candidate(s,x,a)
  if(!pick){warnings.push('Assignment changed or unavailable. Review the plan again.');continue}
  const {d,p}=pick
  const indices=x.blocks.map((_,i)=>i).filter(i=>remaining[i]&&donor(s,d,x.blocks[i]))
  const priority=i=>{const base=drillFor(s,x.blocks[i].drill);return conflictFor(s,x,base)?0:base.skill===d.skill?1:2}
  indices.sort((i,j)=>priority(i)-priority(j))
  if(sum(indices.map(i=>remaining[i]))<a.minutes){warnings.push(d.name+' no longer fits. Review practice time.');continue}
  let left=a.minutes
  const removed=[]
  for(const i of indices){
   const amount=Math.min(left,remaining[i])
   if(!amount)break
   removed.push(amount+' min of '+drillFor(s,x.blocks[i].drill).name)
   remaining[i]-=amount;left-=amount
  }
  let reason=(p?p.tier+' · '+p.title:'Custom practice')+' replaces '+removed.join(' and ')+'.'
  insertions[indices[0]].push(lessonBlock(s,d,p,a.minutes,reason))
 }
 const blocks=x.blocks.flatMap((b,i)=>{
  const items=insertions[i],min=remaining[i]
  let d=drillFor(s,b.drill),reason=b.pick?.reason||''
  if(b.reserve)return [...items,{...replacement(s,x,d,min),reason:b.reason||'Unassigned time.'}]
  if(b.pick&&min){
   const owner=assignedTo(s,x,d)
   if(snapshot(d).protocol!==b.pick.protocol||b.pick.coach!==owner?.id||owner&&b.pick.rev!==owner.rev||s.library?.planner?.prefs.some(v=>v.id===b.drill&&!v.equipped))
    return [...items,replacement(s,x,d,min,'Saved drill, equipment or assignment changed. Review the visit.')]
  }
  if(s.library&&min){
   const rule=ruleFor(s,x,b.drill),target=rule&&drillFor(s,rule.target)
   if(successor(b.drill)!==b.drill&&!x.manual&&!x.optional&&x.status==='planned'&&x.date>=s.library.since&&s.draft?.slot!==x.id&&!linked(s,x.id).length){
    const next=drillFor(s,successor(b.drill))
    reason='Updated protocol · '+next.name+' in place of '+d.name+'.'
    d=next
   }
   if(target){
    if(!s.library.planner?.prefs.some(p=>p.id===target.id&&(!p.equipped||p.mode==='Manual only'))&&!frequencyFull(s,x,target)&&allowedAt(s,x,target)&&!conflictFor(s,x,d)&&!assignedTo(s,x,d)&&!assignedTo(s,x,target)&&d.skill===target.skill&&(target.content||String(target.rev))===rule.content&&!x.blocks.some(z=>successor(z.drill)===target.id)&&!alloc.some(a=>a.drill===target.id)&&target.min<=min){
     reason='Approved swap · '+target.name+' replaces '+d.name+' within '+min+' min.'
     d=target
    }else warnings.push('Swap unavailable or edited · '+target.name+'. Review this visit.')
   }
  }
  if(!min)return items
  if(!b.pick&&frequencyFull(s,x,d))return [...items,replacement(s,x,d,min,'Weekly limit reached.')]
  if(!allowedAt(s,x,d))return [...items,replacement(s,x,d,min)]
  if(d.custom)return [...items,lessonBlock(s,d,assignedTo(s,x,d),min,reason||'Selected practice')]
  return [...items,{...d,...(reason?{reason}:{}),drill:d.id,min,hits:0,tries:0,setup:''}]
 })
 // Combine adjacent identical fallback exercises without losing their explanations.
 const grouped=[]
 for(const b of blocks){
  const prev=grouped.at(-1)
  if(b.held&&prev?.held){
   prev.min+=b.min
   prev.reason+=' '+b.reason
   prev.why=prev.reason+' '+findDrill('choice').why
  }else grouped.push(b)
 }
 if(!s.library)return {blocks:grouped,warnings,remaining}
 const bounded=[]
 let free=grouped.some(b=>!b.held&&b.drill==='choice')?0:10,unresolved=0
 for(let block of grouped){
  if(block.held){
   warnings.push(block.reason)
   const choice=drillFor(s,'choice')
   const min=!x.selection&&allowedAt(s,x,choice)?Math.min(choice.min,free,block.min):0
   unresolved+=block.min-min
   if(!min)continue
   free-=min
   block={...block,...choice,min,reason:block.reason+' Optional decision review.'}
  }
  const fields=snapshot(block)
  if(block.derived&&block.derived==='flight')warnings.push('An instructor must authorize this variation before use.')
  if(block.priorityId)fields.clubId=coachFor(s,block.priorityId)?.club||fields.clubId
  if(x.club&&!fields.clubId&&block.skill!=='Strategy')fields.clubId=x.club
  bounded.push({...block,...fields})
 }
 if(unresolved)warnings.push(unresolved+' min on hold. Review a compatible swap, approve a shorter visit or excuse it.')
 return {blocks:bounded,warnings,remaining,unresolved}
}
export function draftConflict(s,d,date){
 const slot=s.slots.find(x=>x.id===d.slot)||{place:d.place,blocks:d.results,planned:d.planned}
 const x={...slot,date}
 return d.results.some(r=>{
  if(r.drill==='lesson')return !protectedNow(s,date).some(p=>p.lessonId===r.lessonId&&(!p.until||p.until>=date))
  const drill=drillFor(s,r.drill)
  if(!allowedAt(s,x,drill))return true
  let p=assignedTo(s,x,drill)
  if(s.library&&r.content&&snapshot(drill).content!==r.content)return true
  return drill.custom&&(drill.rev!==r.drillRev||p?.id!==r.priorityId||p?.rev!==r.priorityRev)
 })
}
export function prescription(s,d,p){
 return {drill:d.id,rev:d.rev,priority:p?.id||'',priorityRev:p?.rev||0,minutes:d.min}
}
function schedulable(s,x,from){
 return x.date>=from&&!x.blocks.some(b=>b.pick?.coach)&&!x.manual&&!x.optional&&x.status==='planned'&&s.draft?.slot!==x.id&&!linked(s,x.id).length
}
export function propose(s,from,share=s.profile.share,includeOptional=false){
 // A preview materializes future weeks in a detached calendar only.
 const calendar={...s,slots:[...s.slots],weeks:[...s.weeks]}
 const end=shift(from,13)
 for(let dt=from;dt<=end;dt=shift(dt,7))ensureWeek(calendar,dt)
 ensureWeek(calendar,end)
 const projected=availableSlots(calendar)
 const slots=projected.filter(x=>schedulable(s,x,from)&&x.date<=end).sort((a,b)=>a.date.localeCompare(b.date))
 let pool=s.custom.filter(d=>d.auto&&!d.archived&&!s.library?.planner?.prefs.some(v=>v.id===d.id&&(!v.equipped||v.mode==='Manual only'))).flatMap(d=>{
  const owners=s.priorities.filter(p=>p.drillId===d.id)
  return owners.length?owners.filter(p=>p.state==='Active').map(p=>({p,d})):[{d}]
 }).sort((a,b)=>tiers.indexOf(a.p?.tier||a.d.tier)-tiers.indexOf(b.p?.tier||b.d.tier))
 const used=new Map()
 const count=(d,date)=>used.get(d.id+monday(date))||0
 const add=(d,date)=>used.set(d.id+monday(date),count(d,date)+1)
 const counted=new Set()
 for(const r of s.sessions.filter(x=>!x.void))for(const b of r.results)if(countsForFrequency(r,b)){
  const k=[r.slot,r.date,b.drill,b.blockIndex].join('|')
  if(b.blockState&&r.slot){if(counted.has(k))continue;counted.add(k)}
  add({id:b.drill},r.date)
 }
 for(const x of projected.filter(x=>x.date>=from&&x.status==='planned'&&!linked(s,x.id).length&&!slots.includes(x))){
  for(const b of resolveBlocks(s,x).blocks)if(b.custom)add(b,x.date)
 }
 for(const x of slots)for(const b of x.blocks)if(b.pick&&drillFor(s,b.drill)?.custom)add({id:b.drill},x.date)
 const changes=[],fit=new Set()
 for(const x of slots){
  const alloc=[],limit=Math.floor(x.planned*share/100)
  const options=pool.slice().sort((a,b)=>tiers.indexOf(a.p?.tier||a.d.tier)-tiers.indexOf(b.p?.tier||b.d.tier)||count(a.d,x.date)-count(b.d,x.date))
  for(const {p,d} of options){
   if((p?.tier||d.tier)==='Optional'&&!includeOptional)continue
   if(x.blocks.some(b=>b.pick&&b.drill===d.id)||count(d,x.date)>=(p?d.frequency:Math.min(d.frequency,s.library?.planner?.prefs.find(v=>v.id===d.id)?.frequency||d.frequency))||alloc.some(a=>a.drill===d.id)||sum(alloc.map(a=>a.minutes))+d.min>limit)continue
   const trial=[...alloc,prescription(s,d,p)]
   if(resolveBlocks(s,x,trial).warnings.some(t=>/Assignment changed|no longer fits/.test(t)))continue
   alloc.push(trial.at(-1));add(d,x.date);fit.add(p?.id||d.id)
  }
  if(JSON.stringify(x.alloc||[])!==JSON.stringify(alloc)){
   const before=resolveBlocks(s,x).blocks,after=resolveBlocks(s,x,alloc).blocks
   changes.push({x,before,after,alloc})
  }
 }
 const gaps=pool.filter(({p,d})=>(p?.tier||d.tier)==='Required'&&!fit.has(p?.id||d.id)&&(!p||p.start<=end)).map(({d})=>d.name)
 if(s.library)for(const p of protectedNow(s,end)){
  const d=drillFor(s,p.drillId)
  if(p.tier==='Required'&&(!d.auto||d.archived||!clubReady(s,p.club))&&!gaps.includes(d.name))gaps.push(d.name+' · review availability or reactivate')
 }
 return {changes,calendar,share,includeOptional,from,end,gaps}
}
export function applyProposal(s,proposal,selected){
 s.profile.share=proposal.share
 const chosen=proposal.changes.filter(c=>selected.includes(c.x.id))
 for(const {x,alloc} of chosen){
  const w=monday(x.date)
  if(!s.weeks.includes(w)){
   s.weeks.push(w)
   s.slots.push(...proposal.calendar.slots.filter(z=>monday(z.date)===w).map(z=>structuredClone(z)))
  }
  const slot=s.slots.find(y=>y.id===x.id),current=effectiveSlot(s,slot)
  if(!slot||!schedulable(s,current,proposal.from)||slot.date!==x.date||current.planned!==x.planned||resolveBlocks(s,current,alloc).warnings.some(t=>/Assignment changed|no longer fits/.test(t)))throw Error('Plan changed. Preview again.')
  s.events.push(record({kind:'allocation',date:proposal.from,slot:slot.id,reason:slot.date+' · '+sum(alloc.map(a=>a.minutes))+' assigned min',before:slot.alloc||[],after:alloc}))
  slot.alloc=structuredClone(alloc)
 }
}


// Version 1 lessons contained one assignment in the lesson itself. Retain the
// original lesson, IDs, progress, previous results and source text unchanged.
export function migrateCoach(old){
 if(old.schema!==1)return old
 if(old.custom||old.priorities)throw Error('Unexpected instruction records in older backup. Keep a copy for review.')
 const s=structuredClone(old)
 s.schema=2;s.profile.share=40;s.custom=[];s.priorities=[]
 for(const l of s.lessons){
  const d=record({custom:true,name:l.title,why:l.objective||l.title,steps:[l.instructions],skill:l.skill,
   places:[l.place],min:15,level:1,kit:'As instructed',reps:10,frequency:2,score:l.objective||'Successful repetitions',
   notes:'Imported from 2.0. Confirm repetitions, minutes and frequency.',auto:true,archived:false,rev:1,history:[],
   tier:'Required',club:'',source:'Instructor'})
  const p=record({title:l.title,lessonId:l.id,drillId:d.id,skill:l.skill,thought:'',cue:l.instructions,
    criteria:l.objective||'',tier:'Required',start:l.date,follow:l.follow||'',until:l.until||'',visit:'Any',slot:'',
    restrict:!!l.restrict,club:'',state:l.active&&!l.void?'Active':'Paused',history:[],rev:1,legacy:true})
  s.custom.push(d);s.priorities.push(p)
 }
 return s
}
export function checkCoach(s){
 function guard(test,reason){if(!test)throw Error('Instruction data · '+reason)}
 const whole=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max
 const named=v=>typeof v==='string'&&v.trim()
 const known=id=>!id||s.clubs.some(c=>c.id===id)
 const history=v=>whole(v.rev,1,1000000)&&Array.isArray(v.history)&&v.history.length===v.rev-1&&v.history.every((h,i)=>h.before?.id===v.id&&h.before.rev===i+1&&named(h.at)&&named(h.reason))
 guard(whole(s.profile.share,0,100),'invalid time allocation')
 for(const d of s.custom){
  guard(d.custom===true&&!findDrill(d.id)&&d.id!=='lesson'&&named(d.name)&&named(d.why)&&Array.isArray(d.steps)&&d.steps.length&&d.steps.every(named)&&skills.includes(d.skill),'invalid custom drill')
  guard(Array.isArray(d.places)&&d.places.length&&d.places.every(v=>places.includes(v))&&known(d.club)&&['Personal','Instructor'].includes(d.source)&&tiers.includes(d.tier),'invalid requirements')
  guard(whole(d.min,1,300)&&whole(d.reps,d.mode==='notes'?0:1,9999)&&whole(d.frequency,1,14)&&whole(d.level,1,5)&&history(d)&&typeof d.auto==='boolean'&&typeof d.archived==='boolean'&&(named(d.score)||d.mode==='notes'&&d.score===''),'invalid drill targets or revision')
 }
 for(const l of s.lessons)guard(referenceOK(l.video)&&Array.isArray(l.links||[])&&(l.links||[]).every(referenceOK)&&l.progress.every(v=>validDate(v.date)&&typeof v.text==='string'),'invalid video or progress entry')
 for(const p of s.priorities){
  const lesson=s.lessons.find(v=>v.id===p.lessonId)
  guard(lesson&&s.custom.some(d=>d.id===p.drillId)&&life.includes(p.state)&&tiers.includes(p.tier)&&named(p.title)&&skills.includes(p.skill)&&history(p),'missing lesson, drill or status')
  guard(validDate(p.start)&&p.start>=lesson.date&&(!p.until||validDate(p.until)&&p.until>=p.start)&&(!p.follow||validDate(p.follow)),'check start, end and follow-up')
  guard(Array.isArray(p.blocked||[])&&(p.blocked||[]).every(id=>drillFor(s,id)),'invalid drill exclusions')
  guard(known(p.club)&&visits.includes(p.visit)&&typeof p.restrict==='boolean'&&(!p.slot||s.slots.some(x=>x.id===p.slot)||p.boundDate&&validDate(p.boundDate)),'invalid scope')
 }
 for(const x of s.slots){
  guard(known(x.club)&&Array.isArray(x.alloc||[]),'invalid session scope')
  for(const a of x.alloc||[]){
   let d=s.custom.find(z=>z.id===a.drill),p=coachFor(s,a.priority)
   guard(d&&whole(a.rev,1,d.rev)&&whole(a.minutes,1,300)&&(!a.priority||p&&whole(a.priorityRev,1,p.rev)),'invalid approved drill')
  }
 }
 for(const x of [...s.sessions,...(s.draft?[s.draft]:[])]){
  for(const r of x.results){
   const d=drillFor(s,r.drill),p=coachFor(s,r.priorityId)
   guard(r.drill==='lesson'||d&&(!d.custom||whole(r.drillRev,1,d.rev)),'missing historical drill')
   guard(!r.priorityId||p&&p.lessonId===r.lessonId&&whole(r.priorityRev,1,p.rev),'missing historical priority')
  }
 }
}
