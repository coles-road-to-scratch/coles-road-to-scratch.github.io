// All dates are local civil days. Match calendar weeks, not elapsed milliseconds
// between local midnights. From the user's point of view DST never shifts a visit.
import {places} from './drills.js'
import {allocate,baseWeek,day,ensureWeek,inWeek,monday,phase,record,shift,sum,validDate,weekdays} from './engine.js'
import {allowedAt,drillFor} from './instructor.js'

export const reasons=['Travel','Vacation','Work','Facility closure','Illness','Injury','Family','Other']
export const modes=[['off','Completely unavailable'],['limit','Limited time'],['home','Home only'],['closed','Facility closures']]
export const weekdayNumber=d=>(new Date(d+'T12:00:00').getDay()+6)%7
const weekIndex=d=>Math.floor(Date.parse(monday(d)+'T00:00:00Z')/604800000)
const demand=(ok,message)=>{if(!ok)throw Error(message)}
export function checkException(r){
 demand(r&&typeof r.end==='string'&&typeof r.stop==='string'&&validDate(r.start)&&(!r.end||validDate(r.end)&&r.end>=r.start),'Check the start and end dates.')
 demand(reasons.includes(r.reason)&&modes.some(([key])=>key===r.mode)&&typeof r.note==='string','Check availability type and reason.')
 demand(Number.isInteger(r.every)&&r.every>=0&&r.every<=12,'Repeat every 1 to 12 weeks.')
 demand(Array.isArray(r.days)&&r.days.every(n=>Number.isInteger(n)&&n>=0&&n<=6)&&new Set(r.days).size===r.days.length,'Invalid weekday selection.')
 demand(r.every?r.days.length:r.end&&!r.days.length,'Select a weekday for recurring changes or an end date for a one-time block.')
 demand(r.cap===null||Number.isInteger(r.cap)&&r.cap>=1&&r.cap<=600,'A daily limit must be 1–600 whole minutes.')
 demand(r.mode!=='limit'||r.cap!==null,'Enter the minutes you have available per day.')
 demand(Array.isArray(r.closed)&&r.closed.every(v=>places.includes(v))&&new Set(r.closed).size===r.closed.length,'Unknown facility.')
 demand(r.mode!=='closed'||r.closed.length,'Choose at least one closed facility.')
 demand(['closed','limit'].includes(r.mode)||!r.closed.length,'Select closures only for limited time or facility closures.')
 demand(r.mode!=='off'||r.cap===null,'A full absence cannot have a time limit.')
 demand(Array.isArray(r.skip)&&r.skip.every(validDate)&&new Set(r.skip).size===r.skip.length&&(!r.stop||validDate(r.stop)),'Invalid skipped date or retirement.')
 if(r.every&&r.end)demand(Array.from({length:r.every*7},(_,i)=>shift(r.start,i)).some(d=>occurs({...r,skip:[],stop:''},d)),'This date range contains no selected weekdays.')
}
export function validateAvailability(s){
 for(const r of s.exceptions){
  checkException(r)
  demand(Array.isArray(r.history)&&r.history.every((v,i)=>{
   checkException(v.before)
   return validDate(v.effective)&&v.before.id===r.id&&(!i||v.effective>=r.history[i-1].effective)
  }),'Invalid exception history.')
 }
 for(const ses of s.sessions)if(ses.commitment!=null)demand(Number.isInteger(ses.commitment)&&ses.commitment>=0&&ses.commitment<=1440,'Invalid credited duration.')
}
export function migrateAvailability(s){
 if(s.schema!==2)return s
 demand(!('exceptions' in s),'Unexpected exception records in an older file.')
 return {...s,schema:3,exceptions:[]}
}
export function reviseException(s,id,patch,today=day()){
 const row=s.exceptions.find(r=>r.id===id)
 demand(row,'Exception no longer exists.')
 const {history,...before}=row
 // A later change cannot turn last week's excused practice into a missed one.
 const current={...before,...patch,id,history:[...history,{effective:today,before:structuredClone(before)}]}
 checkException(current)
 Object.assign(row,current)
}
export function occurs(row,d){
 const r=row.history?.find(v=>d<v.effective)?.before||row
 if(d<r.start||r.end&&d>r.end||r.stop&&d>=r.stop||r.skip.includes(d))return false
 return !r.every||r.days.includes(weekdayNumber(d))&&(weekIndex(d)-weekIndex(r.start))%r.every===0
}
export function availabilityOn(s,d){
 const rules=(s.exceptions||[]).filter(r=>occurs(r,d)).map(r=>r.history?.find(v=>d<v.effective)?.before||r)
 const closed=new Set()
 let cap=null
 for(const r of rules){
  if(r.mode==='off')places.forEach(v=>closed.add(v))
  if(r.mode==='home')places.filter(v=>v!=='Home').forEach(v=>closed.add(v))
  for(const v of r.closed)closed.add(v)
  if(r.cap!=null)cap=Math.min(cap??Infinity,r.cap)
 }
 const off=closed.size===places.length,home=!off&&closed.size===places.length-1&&!closed.has('Home')
 const parts=[off?'Unavailable':home?'Home only':closed.size?'Closed · '+[...closed].join(', '):'',!off&&cap!==null?cap+' min maximum':''].filter(Boolean)
 return {rules,off,home,closed,cap:off?0:cap,label:parts.join(' · '),reason:[...new Set(rules.map(r=>r.reason))].join(' / ')}
}
export function exceptionDates(r){
 const names=r.days.map(n=>weekdays[n].slice(0,3)).join(', ')
 const dates=r.start+(r.end===r.start?'':r.end?' – '+r.end:' onward')
 return dates+(r.every?' · '+(r.every===1?'Weekly':'Every '+r.every+' weeks')+' · '+names:'')
}
function resize(x,n){
 if(x.planned===n)return x
 if(x.selection){
  // Do not scale a prescription or convert a cap into extra drill time.
  let left=n
  const blocks=[]
  for(const b of x.blocks){
   if(b.reserve||!left)continue
   if(b.min<=left){blocks.push(b);left-=b.min}
   else if(b.drill==='virtual'){blocks.push({...b,min:left});left=0}
  }
  if(left)blocks.push({drill:'choice',reserve:true,min:left,reason:'No full block fits the changed availability.'})
  return {...x,baseMinutes:x.planned,planned:n,blocks}
 }
 const times=allocate(n,x.blocks.map(b=>b.min))
 return {...x,baseMinutes:x.planned,planned:n,blocks:x.blocks.map((b,i)=>({...b,min:times[i]})).filter(b=>b.min)}
}
// Store original slots for instructor links and audit. Only the projection is
// shortened or excused. Changing a date never redistributes the unused minutes.
export function availableSlots(s,raw=s.slots){
 const output=new Map(),days=new Map()
 for(const x of raw){
  if(x.baseMinutes!==undefined){output.set(x.id,x);continue}
  if(!days.has(x.date))days.set(x.date,[])
  days.get(x.date).push(x)
 }
 const outcomes=new Map()
 for(const sess of s.sessions)if(sess.slot&&!sess.void&&sess.complete)outcomes.set(sess.slot,sess)
 for(const [d,list] of days){
  const a=availabilityOn(s,d)
  let left=a.cap??Infinity
  const order=x=>outcomes.has(x.id)?0:s.draft?.slot===x.id?1:x.optional?4:x.manual?2:3
  for(const x of list.sort((x,y)=>order(x)-order(y))){
   const result=outcomes.get(x.id)?.date===x.date?outcomes.get(x.id):null
   if(result){
    const n=result.commitment??x.planned
    output.set(x.id,n?resize(x,n):{...resize(x,0),status:'excused',reason:'Recorded during excused time'});left=Math.max(0,left-n);continue
   }
   if(x.status==='excused'){output.set(x.id,x);continue}
   if(x.substituteFor&&list.some(y=>y.id===x.substituteFor&&y.status!=='excused'&&!a.closed.has(y.place))){
    output.set(x.id,{...x,status:'excused',reason:'Original visit available again',inactiveAlternative:true});continue
   }
   const closed=a.closed.has(x.place)
   const n=closed?0:Math.min(left,x.planned)
   left-=n
   if(n===x.planned){output.set(x.id,x);continue}
   const reason=closed?a.label:'Daily limit · '+a.cap+' min'
   let projected={...resize(x,n),exceptionIds:a.rules.map(r=>r.id),constraint:reason}
   if(!n)projected.status='excused'
   if(n&&x.alloc?.length){
    // The cap is shared by all approved assignments. Never split a prescription.
    let budget=Math.floor(n*s.profile.share/100)
    projected.alloc=x.alloc.filter(v=>{
     if(v.minutes>budget)return false
     budget-=v.minutes;return true
    })
    projected.heldAllocation=projected.alloc.length!==x.alloc.length
   }
   output.set(x.id,projected)
  }
 }
 return raw.map(x=>{
  const y=output.get(x.id)
  if(x.selection&&y.status==='planned'&&y.planned&&y.blocks.every(b=>b.reserve)&&!s.sessions.some(a=>!a.void&&a.slot===x.id)&&s.draft?.slot!==x.id)
   return {...y,status:'excused',reason:'No compatible full drill. Review the plan or keep this time excused.'}
  return !y.optional&&x.blocks?.length&&x.blocks.every(b=>['pre','post'].includes(b.drill))?{...y,optional:true}:y
 })
}
export function effectiveSlot(s,x){
 if(!x||x.baseMinutes!==undefined)return x
 const same=s.slots.filter(y=>y.date===x.date)
 if(!same.some(y=>y.id===x.id))same.push(x)
 return availableSlots(s,same).find(y=>y.id===x.id)
}
export function weekBase(s,d){
 const w=monday(d)
 return s.weeks.includes(w)?s.slots.filter(x=>inWeek(x.date,w)):baseWeek(s,w).filter(x=>x.date>=s.profile.started)
}
export function previewImpact(s,next,r,today){
 const from=r.previewFrom|| (r.start>today?r.start:today)
 const until=shift(from,Math.max(41,r.every*7-1))
 const rows=[]
 for(let dt=monday(from);dt<=until;dt=shift(dt,7)){
  const raw=weekBase(s,dt)
  const before=availableSlots(s,raw),after=availableSlots(next,raw)
  for(let i=0;i<raw.length;i++){
   const a=before[i],b=after[i]
   if(a.date<from||a.date>until||a.planned===b.planned&&a.status===b.status)continue
   rows.push({a,b})
  }
 }
 return {from,until,rows}
}
export function practiceWindow(s,d,place,ignore=''){
 const a=availabilityOn(s,d)
 const other=weekBase(s,d).filter(x=>x.date===d&&x.id!==ignore)
 const occupied=availableSlots(s,other).filter(x=>x.status!=='excused')
 const total=sum(occupied.map(x=>x.planned))
 const logged=sum(s.sessions.filter(x=>!x.void&&x.date===d&&(!x.slot||!other.some(z=>z.id===x.slot))&&(!ignore||x.slot!==ignore)).map(x=>x.minutes))
 return {a,occupied,room:a.closed.has(place)?0:Math.max(0,(a.cap??Infinity)-total-logged)}
}
export function checkBooking(s,d,place,mins,id=''){
 const {a,room}=practiceWindow(s,d,place,id)
 demand(!a.closed.has(place),'This location is unavailable. '+a.label+'.')
 demand(mins<=room,'Only '+room+' minutes remain within this day’s limit. Shorten the plan or choose another day.')
}
function weekCapacity(s,d){
 return sum(baseWeek(s,monday(d)).map(x=>x.planned))
}
export function moveIssue(s,x,d,today=day(),suggest=false){
 if(!validDate(d)||d<today||x.date===d)return 'Choose a different day from today onward.'
 if(x.substituteFor||x.recoveredBy||s.slots.some(y=>y.substituteFor===x.id&&!effectiveSlot(s,y).inactiveAlternative))return 'An alternative has already been approved.'
 if(s.draft?.slot===x.id||s.sessions.some(y=>!y.void&&y.slot===x.id))return 'Recorded or in-progress work stays on its original date.'
 const {a,occupied,room}=practiceWindow(s,d,x.place,x.id)
 if(a.closed.has(x.place))return 'Unavailable · '+a.label
 if(occupied.length||s.sessions.some(y=>!y.void&&y.date===d)||s.draft?.date===d)return 'Another practice already occupies that day. No stacking.'
 if(room<x.planned)return 'Only '+room+' minutes are available.'
 const projected=availableSlots(s,weekBase(s,d)).filter(y=>y.status!=='excused'&&y.id!==x.id)
 if(sum(projected.map(y=>y.planned))+x.planned>weekCapacity(s,d))return 'This would exceed the normal weekly practice budget.'
 if(suggest){
  const winter=phase(s.profile,d)==='Winter',i=weekdayNumber(d)
  if(phase(s.profile,x.date)!==phase(s.profile,d))return 'Different season.'
  if(winter&&x.place==='TrackMan'&&(![1,3].includes(i)||s.profile.winter[i]<x.planned))return 'Check simulator access.'
  if(winter&&x.place==='Home'&&(!s.profile.winter[i]||x.planned>Math.min(60,s.profile.winter[i])))return 'Outside normal home time.'
  if(!winter&&(i===6||!s.profile.summer[i]||x.planned>60))return 'Unavailable or league day.'
  if(weekBase(s,d).some(y=>y.date===d&&y.id!==x.id))return 'Existing exception or prior booking.'
 }
 return ''
}
export function suggestMove(s,x,today=day()){
 const start=x.date>today?x.date:today
 for(let i=1;i<=14;i++){
  const d=shift(start,i)
  if(!moveIssue(s,x,d,today,true))return d
 }
 return ''
}
export function approveMove(s,id,d,today){
 const x=s.slots.find(v=>v.id===id)
 const issue=moveIssue(s,x,d,today)
 demand(!issue,issue)
 const source=effectiveSlot(s,x)
 ensureWeek(s,d)
 s.events.push(record({kind:'move',slot:id,date:d,from:x.date,place:x.place,reason:source.constraint||'Approved move'}))
 if(source.exceptionIds){
  s.slots.push(record({...structuredClone(x),id:crypto.randomUUID(),status:'excused',manual:true,reason:'Replanned by approval',recoveredBy:id}))
 }
 Object.assign(x,{date:d,manual:true,status:'planned'})
}
export function homeOption(s,x,today){
 if(!x?.exceptionIds||x.place==='Home'||x.date<today||x.optional||x.status!=='excused'||s.slots.some(y=>y.substituteFor===x.id))return null
 const {a,room,occupied}=practiceWindow(s,x.date,'Home')
 if(a.off||x.baseMinutes<5||room<5||occupied.length||s.draft?.date===x.date||s.sessions.some(y=>!y.void&&y.date===x.date))return null
 const planned=Math.min(20,x.baseMinutes,room)
 const slot={date:x.date,title:'Optional home practice',place:'Home',planned,status:'planned',optional:true,manual:true,substituteFor:x.id,blocks:[]}
 const drill=['line','cup','setup','pressure','choice'].find(id=>allowedAt(s,slot,drillFor(s,id)))
 if(!drill)return null
 slot.blocks=[{drill,min:planned}]
 return slot
}
// A closed facility can be replaced with a same-day, optional outdoor visit.
// Only offer an exact drill match. Never transplant a prescription or invent a new venue.
export function outdoorOption(s,x,today){
 if(!x?.exceptionIds||x.date<today||x.optional||x.recoveredBy||!['Short area','Green','Range'].includes(x.place)||phase(s.profile,x.date)==='Winter')return null
 const raw=s.slots.find(v=>v.id===x.id)
 if(!raw||raw.alloc?.length||!availabilityOn(s,x.date).closed.has(x.place)||s.slots.some(y=>y.substituteFor===x.id)||s.draft?.date===x.date||s.sessions.some(y=>!y.void&&y.date===x.date))return null
 for(const place of ['Green','Range','Short area']){
  const {room,occupied}=practiceWindow(s,x.date,place)
  if(occupied.length||room<raw.planned)continue
  const optional={date:x.date,title:'Optional · '+raw.title,club:raw.club,place,planned:raw.planned,status:'planned',optional:true,manual:true,substituteFor:x.id,blocks:structuredClone(raw.blocks)}
  if(raw.blocks.every(b=>{
   const drill=drillFor(s,b.drill)
   return drill&&!drill.custom&&allowedAt(s,raw,drill)&&allowedAt(s,optional,drill)
  }))return optional
 }
 return null
}
export function approveOutdoor(s,id,today,place){
 const option=outdoorOption(s,effectiveSlot(s,s.slots.find(v=>v.id===id)),today)
 demand(option&&option.place===place,'Venue changed. Review the exception again.')
 s.slots.push(record(option))
 s.events.push(record({date:today,kind:'outdoor alternative',slot:id,reason:place+' · optional on '+option.date}))
}
export function approveHome(s,id,today){
 const option=homeOption(s,effectiveSlot(s,s.slots.find(x=>x.id===id)),today)
 demand(option,'The home option is no longer available.')
 s.slots.push(record(option))
 s.events.push(record({date:today,kind:'home alternative',slot:id,reason:'Optional · '+option.planned+' min on '+option.date}))
}

// If there is no spare day, a compatible, different default may be replaced.
// Never borrow minutes from instructor work, protected play, league or manual plans.
export function replacementVisit(s,x,today=day()){
 if(!x||x.optional||x.recoveredBy||s.slots.some(y=>y.substituteFor===x.id&&!effectiveSlot(s,y).inactiveAlternative)||s.draft?.slot===x.id||s.sessions.some(r=>r.slot===x.id&&!r.void))return null
 const first=today>x.date?today:x.date
 for(let i=1;i<=14;i++){
  let d=shift(first,i)
  if(phase(s.profile,d)!==phase(s.profile,x.date)||weekdayNumber(d)===6||s.draft?.date===d||s.sessions.some(r=>r.date===d&&!r.void))continue
  const slots=availableSlots(s,weekBase(s,d)).filter(y=>y.date===d&&y.status!=='excused')
  if(slots.length!==1)continue
  const target=slots[0]
  if(target.manual||target.optional||target.alloc?.length||target.place!==x.place||target.title===x.title||target.planned<x.planned||target.baseMinutes)continue
  if(target.blocks.some(b=>b.drill==='virtual'&&b.min>=target.planned/2)||s.priorities.some(p=>p.slot===target.id&&p.state==='Active'))continue
  if(x.blocks.some(b=>!allowedAt(s,{...x,date:d},drillFor(s,b.drill))))continue
  if(x.alloc?.length||s.priorities.some(p=>p.slot===x.id&&p.state==='Active'))continue
  return target
 }
 return null
}
export function approveReplacement(s,id,d,today){
 const x=s.slots.find(y=>y.id===id)
 ensureWeek(s,d)
 const target=replacementVisit(s,x,today)
 demand(target?.date===d,'Plans changed. Review the replacement again.')
 const other=s.slots.find(y=>y.id===target.id)
 Object.assign(other,{status:'excused',manual:true,reason:'Replaced by approval',recoveredBy:id})
 approveMove(s,id,d,today)
}

