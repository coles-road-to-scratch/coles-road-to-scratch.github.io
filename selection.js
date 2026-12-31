// 2.8. All selection runs locally. Only new weeks or explicitly accepted
// previews get new blocks. A selection never writes a score or changes a draft.
import {inventory,lookup,enabled,successor,snapshot,ruleFor,trace} from './library.js'
import {monday,day,shift,sum,focusSkill,assess,rank,linked,validDate,record} from './engine.js'
import {allowedAt,assignedTo,conflictFor,scoped,visitType,resolveBlocks} from './instructor.js'
import {availabilityOn,availableSlots} from './availability.js'

export const planModes=['Eligible','Preferred','Required','Manual only']
export const optOutOnly=d=>['pre','post','flight'].includes(d.id)||['pre','post','flight'].includes(d.derived)
const fixedRole=d=>['warm','virtual','review'].includes(d.id)
const guardPlan=(ok,msg)=>{if(!ok)throw Error(msg)}
export function activatePlanner(s,date){
 if(s.schema===5)return
 guardPlan(s.schema===4&&s.library&&!s.draft&&validDate(date),'Enable the 2.7 library and finish your saved practice first.')
 s.schema=5
 s.library.planner={since:date,enabled:true,prefs:[],history:[]}
}
export function preference(s,d){
 const item=s.library?.planner?.prefs.find(v=>v.id===d.id)
 const mode=optOutOnly(d)||d.custom&&!d.auto?'Manual only':item?.mode||'Eligible'
 return {mode,frequency:Math.min(d.frequency,item?.frequency||d.frequency),equipped:item?.equipped!==false}
}
export function setPreference(s,id,mode,frequency,equipped=true){
 const d=lookup(s,id),p=s.library?.planner
 guardPlan(p&&d&&planModes.includes(mode)&&Number.isInteger(frequency)&&frequency>=1&&frequency<=d.frequency&&typeof equipped==='boolean','Check the weekly limit and mode.')
 guardPlan(!optOutOnly(d)||mode==='Manual only','These activities stay optional or instructor supervised.')
 guardPlan(!s.priorities.some(v=>v.drillId===id&&v.state==='Active')||mode!=='Manual only'&&equipped&&frequency===d.frequency,'Review this active assignment under Lessons first.')
 const before=preference(s,d),next={id,mode,frequency,equipped}
 p.history.push({id,at:new Date().toISOString(),before,after:{mode,frequency,equipped}})
 p.prefs=p.prefs.filter(v=>v.id!==id)
 p.prefs.push(next)
 if(d.custom&&mode!=='Manual only')d.auto=true
 trace(s,'Selection',id,mode+' · '+frequency+' per week'+(equipped?'':' · missing equipment'))
}
export function validatePlanner(s){
 const p=s.library?.planner
 if(s.schema!==5){guardPlan(p===undefined,'Selection settings require format 5.');return}
 const valid=v=>v&&planModes.includes(v.mode)&&Number.isInteger(v.frequency)&&v.frequency>0&&v.frequency<=14&&typeof v.equipped==='boolean'
 guardPlan(p&&validDate(p.since)&&typeof p.enabled==='boolean'&&Array.isArray(p.prefs)&&Array.isArray(p.history),'Invalid selection settings.')
 guardPlan(new Set(p.prefs.map(v=>v.id)).size===p.prefs.length&&p.prefs.every(v=>valid(v)&&lookup(s,v.id))&&p.history.every(h=>h&&lookup(s,h.id)&&typeof h.at==='string'&&valid(h.before)&&valid(h.after)),'Invalid drill preference or change history.')
 for(const x of s.slots){
  if(x.selection)guardPlan(typeof x.selection.purpose==='string'&&Array.isArray(x.selection.warnings)&&x.selection.warnings.every(t=>typeof t==='string'),'Invalid selection summary.')
  for(const b of x.blocks)if(b.pick){
   guardPlan(typeof b.pick.reason==='string'&&typeof b.pick.content==='string'&&typeof b.pick.protocol==='string'&&(!b.pick.coach||s.priorities.some(p=>p.id===b.pick.coach)),'Invalid selected task.')
  }
 }
}
function exposures(s,w,exclude){
 const entries=new Map(),seen=new Set()
 function add(id,date,visit){
  const key=JSON.stringify([date,visit,id])
  if(seen.has(key))return
  seen.add(key)
  if(!entries.has(id))entries.set(id,[])
  entries.get(id).push(date)
 }
 for(const a of s.sessions)if(!a.void&&a.date>=shift(w,-28)&&a.date<=shift(w,6)){
  for(const b of a.results)if(b.blockState?['partial','done'].includes(b.blockState):b.tries||b.aTries||b.bTries||b.elapsed||a.complete&&a.results.length===1)add(b.drill,a.date,a.slot||a.id)
 }
 for(const x of availableSlots(s,s.slots.filter(x=>monday(x.date)===w&&!exclude.has(x.id)))){
  if(x.status!=='planned'||x.optional||linked(s,x.id).length)continue
  const draft=s.draft?.slot===x.id?s.draft.results:null
  for(const b of draft||resolveBlocks(s,x).blocks)if(!b.held&&b.blockState!=='skipped')add(b.drill,x.date,x.id)
 }
 return {add,count:id=>(entries.get(id)||[]).filter(d=>d>=w).length,
  recent:(id,date)=>(entries.get(id)||[]).filter(d=>d>=shift(date,-13)&&d<=date).sort()}
}
const compareID=(a,b)=>a===b?0:a<b?-1:1
function evidenceFor(s,until){
 const series=assess(s,until).filter(t=>t.current&&t.scored?.length&&!t.list[0].lessonId)
 const ranks=rank(s,until),focus=focusSkill(s)
 return {series,ranks,focus,mapped:new Set(s.events.filter(e=>!e.void&&['Bag mapping','Wedge test','carry report'].includes(e.kind)&&e.date<=until&&e.average>0&&e.swing?.trim().toLowerCase()==='full'&&s.clubs.some(c=>c.active&&c.id===e.clubId&&c.type!=='Putter')).map(e=>e.clubId)).size}
}
function grade(x,d,p,history,evidence,goal,coach,rule){
 const {series,ranks,focus}=evidence
 const recent=history.recent(d.id,x.date),last=recent.at(-1)
 const byDate=(a,b)=>compareID(b.scored.at(-1).date,a.scored.at(-1).date)
 const pool=series.filter(t=>t.skill===d.skill&&t.list[0].place===x.place&&t.scored.at(-1).date>=shift(x.date,-83)).sort(byDate)
 const ref=pool.find(t=>t.list[0].drill===d.id&&t.list[0].level===d.level)
 const prior=pool.find(t=>t.ready)
 const target=prior?Math.max(1,Math.min(5,prior.list[0].level+(prior.pass?1:prior.below?-1:0))):2
 const score=ranks.find(t=>t.skill===d.skill)
 let value=0,why=[]
 if(coach){value+=coach.tier==='Required'?1100:950;why.push('Instructor · '+coach.title)}
 if(p.mode==='Required'&&!coach){value+=400;why.push('Required · '+(history.count(d.id)+1)+' of '+p.frequency)}
 if(rule){value+=160;why.push('Approved plan swap')}
 if(goal===d.skill){value+=28;why.push(goal+' block')}
 if(focus===d.skill){value+=12;why.push('Current focus')}
 if(score?.pts){value+=Math.min(20,score.pts*6);why.push(score.pts>0?'Repeated weakness':'Maintenance')}
 if(ref){
  const n=ref.scored.length
  const due=!last||last<=shift(x.date,-4)
  if(n<6&&due&&d.mode==='hits'){value+=23;why.push('Repeat reference · '+n+'/6 matched dates')}
  else if(ref.ready){value+=ref.pass?-4:ref.below?9:3;why.push(ref.status)}
 }
 if(prior){value-=Math.abs(target-d.level)*6;why.push('Level '+d.level+' · target '+target+' from matched sets')}
 else {value-=Math.max(0,d.level-2)*4;why.push('Level '+d.level+' · provisional')}
 if(p.mode==='Preferred'){value+=7;why.push('Preferred')}
 if(last){
  value-=Math.min(12,recent.length*3)+(last>=shift(x.date,-1)?12:0)
  why.push('Last used or planned '+last)
 }
 return {value,reason:why.join(' · ')}
}
function causes(s,x,d,p,counts,evidence,coach){
 if(!enabled(s,d.id))return 'Disabled or archived'
 if(optOutOnly(d)&&!(coach&&d.custom&&d.derived==='flight'))return 'Optional or supervised activity'
 if(!p.equipped)return 'Equipment unavailable'
 if(!coach&&p.mode==='Manual only')return 'Manual only'
 if(coach&&(!d.auto||s.library.planner.prefs.some(v=>v.id===d.id&&v.mode==='Manual only')))return 'Assignment needs approval'
 if(!d.places.includes(x.place))return 'Different facility'
 if(!allowedAt(s,x,d))return conflictFor(s,x,d)?'Instructor protection':'Club, equipment or assignment restriction'
 if((d.id==='mix'||d.derived==='mix')&&evidence.mapped<3)return 'Needs three measured carries'
 if(counts.count(d.id)>=(coach?d.frequency:p.frequency))return 'Weekly limit reached'
 return ''
}
// Held minutes preserve the original visit size and are never logged as practice.
function reserveTime(min,reason){
 return {drill:'choice',min,reserve:true,reason}
}
function selectVisit(s,raw,x,used,ev,inspect,later=[]){
 const options=inventory(s,true),rules=raw.blocks.map(b=>ruleFor(s,raw,b.drill)).filter(Boolean)
 const warnings=[],chosen=[],traceRows=[]
 const purpose=visitType(raw)
 let free=x.planned,assigned=0
 const budget=Math.floor(x.planned*s.profile.share/100)
 const items=options.map(d=>{
  const p=preference(s,d),coach=assignedTo(s,{...x,category:purpose},d)
  const rule=rules.find(r=>r.target===d.id&&(d.content||String(d.rev))===r.content)
  const reason=causes(s,{...x,category:purpose},d,p,used,ev,coach)
  const row={id:d.id,name:d.name,reason,mode:p.mode}
  if(inspect)traceRows.push(row)
  return {d,p,coach,rule,row}
 })
 const choose=(v,min,reason)=>{
  const {d,coach,row}=v,ref=snapshot(d)
  chosen.push({drill:d.id,min,pick:{protocol:ref.protocol,content:ref.content,reason,
   ...(coach?{coach:coach.id,rev:coach.rev}:{})}})
  free-=min
  if(coach)assigned+=min
  row.selected=true;row.reason=reason
  used.add(d.id,x.date,x.id)
 }
 const order=(a,b)=>b.value-a.value||compareID(a.d.id,b.d.id)
 const eligibleItems=items.filter(v=>!v.row.reason)
 const fixed=id=>eligibleItems.find(v=>v.d.id===id)
 // Keep warm-up and virtual play inside the existing time envelope.
 let protectedMins=0
 for(const v of eligibleItems.filter(i=>i.coach&&i.coach.tier!=='Optional').sort((a,b)=>Number(b.coach.tier==='Required')-Number(a.coach.tier==='Required')||compareID(a.d.id,b.d.id))){
  if(protectedMins+v.d.min<=budget)protectedMins+=v.d.min
 }
 for(const id of ['warm','virtual']){
  const b=x.blocks.find(z=>z.drill===id&&!z.reserve)
  if(!b)continue
  const v=fixed(id)
  if(v&&free-protectedMins>=b.min)choose(v,b.min,id==='virtual'?'Virtual play · stop at the time limit, any hole count':'Scheduled warm-up')
  else if(v&&id==='virtual'&&free>protectedMins)choose(v,free-protectedMins,'Shortened virtual play · reserve instructor time')
  else warnings.push(id+' unavailable · '+(items.find(v=>v.d.id===id)?.row.reason||'reserved instructor time'))
 }
 const tasks=x.blocks.filter(b=>!['warm','virtual','review'].includes(b.drill)&&!b.reserve)
 const goals=tasks.map(b=>lookup(s,b.drill)?.skill)
 const general=eligibleItems.filter(v=>!fixedRole(v.d)&&!rules.some(r=>{
  if(r.source!==v.d.id||v.coach||v.p.mode==='Required'||!eligibleItems.some(t=>t.rule===r&&t.d.min<=free))return false
  v.row.reason='Approved alternative selected';return true
 }))
 const review=fixed('review'),reviewBlock=x.blocks.find(b=>b.drill==='review')
 const needReview=reviewBlock&&review&&review.d.min<=free-protectedMins&&!eligibleItems.some(v=>(v.coach||v.p.mode==='Required')&&v.d.min>free-review.d.min&&v.d.min<=free)?review.d.min:0
 free-=needReview
 // Reserve the available home repetitions across remaining open mat days.
 const laterHome=later.filter(y=>y.place==='Home'&&y.status==='planned'&&!y.optional&&y.planned>=8)
 const stock=general.filter(v=>v.d.skill==='Putting'&&!v.coach).reduce((n,v)=>n+Math.max(0,v.p.frequency-used.count(v.d.id)),0)
 const allowance=1+Math.floor(Math.max(0,stock-1-laterHome.length)/(1+laterHome.length))
 const usedSkills=new Set()
 let putts=0
 while(free>0){
  const goal=goals.find(g=>!usedSkills.has(g))||(!usedSkills.has(ev.focus)?ev.focus:goals[0])||ev.focus
  const ranked=[]
  for(const v of general){
   const {d,p,coach,rule,row}=v
   if(row.selected)continue
   if(d.min>free){row.reason='Needs '+d.min+' min · '+free+' available';continue}
   if(coach&&assigned+d.min>budget){row.reason='Exceeds instructor time budget';continue}
   if(coach&&coach.tier==='Optional'&&p.mode!=='Required'&&p.mode!=='Preferred'){row.reason='Optional instructor work · choose Preferred to include';continue}
   if(x.place==='Home'&&laterHome.length&&d.skill==='Putting'&&putts>=allowance&&!coach&&!rule&&p.mode!=='Required'){
    row.reason='Spread remaining sets across later home days';continue
   }
   const g=grade(x,d,p,used,ev,goal,coach,rule)
   if(x.place==="Home"&&d.skill==="Putting"&&v.p.frequency-used.count(d.id)>1&&laterHome.length<=2){g.value+=13;g.reason+=" · space repeat visits"}
   if(Math.abs(free-d.min)<=2)g.value+=4
   if(d.skill==='Putting'&&x.place==='Home'&&d.level===3&&x.title==='Pressure putting'){g.value+=8;g.reason+=' · pressure task'}
   if(x.place==='TrackMan'&&d.id==='drive'&&later.some(y=>y.place===x.place&&y.status==='planned')&&goal!==d.skill)g.value-=26
   if(d.skill==='Strategy'&&goal!=='Strategy')g.value-=25
   if(usedSkills.has(d.skill)&&goal!==d.skill)g.value-=15
   ranked.push({...v,...g})
  }
  if(!ranked.length)break
  ranked.sort(order)
  const top=ranked.filter(v=>v.value===ranked[0].value)
  const weekNumber=Math.floor(Date.parse(monday(x.date))/604800000)
  const winner=top[(weekNumber+new Date(x.date).getUTCDay())%top.length]
  if(top.length>1)winner.reason+=' · weekly rotation'
  choose(winner,winner.d.min,winner.reason)
  if(winner.d.skill==='Putting')putts++
  usedSkills.add(winner.d.skill)
 }
 free+=needReview
 if(review&&!review.row.selected&&free>=review.d.min&&(needReview||review.p.mode==='Required'||free<=10&&!later.some(y=>y.blocks.some(b=>b.drill==='review'))))choose(review,review.d.min,'Review decisions and record the next step')
 // Short spare intervals extend normal practice, never a lesson or scored dose.
 const flexible=chosen.filter(b=>!b.pick.coach&&!['warm','virtual','review'].includes(b.drill))
 for(const b of flexible){
  const extra=Math.min(b.drill==='choice'?3:Math.ceil(b.min*0.85),free)
  if(!extra)break
  b.min+=extra;free-=extra
  b.pick.reason+=' · '+extra+' min for setup and unscored practice'
 }
 const v=chosen.find(b=>b.drill==='virtual')
 if(v){chosen.splice(chosen.indexOf(v),1);chosen.splice(chosen.findIndex(b=>b.drill==='review')<0?chosen.length:chosen.findIndex(b=>b.drill==='review'),0,v)}
 for(const r of rules)if(!chosen.some(b=>b.drill===r.target))warnings.push('Review swap · '+lookup(s,r.target).name+' unavailable')
 for(const i of items)if(!i.row.selected&&!i.row.reason)i.row.reason=fixedRole(i.d)?'Different session purpose':'Other tasks filled the visit'
 if(v&&free>0){v.min+=free;free=0}
 if(free>0)chosen.push(reserveTime(free,'No compatible full drill fits the remaining time.'))
 if(raw.planned>x.planned)chosen.push(reserveTime(raw.planned-x.planned,'Previously unavailable time · review before using.'))
 return {after:{...raw,blocks:chosen,category:purpose,selection:{purpose,warnings}},trace:traceRows}
}


// New generation uses only the unsaved slots passed here. Existing schedules
// use a separate single-visit preview so declining cannot change another visit.
export function newVisits(s,raw,w){
 const p=s.library?.planner
 if(!p)return raw
 if(!p.enabled){
  // Pause ranking, retain exclusions for newly generated default routines.
  return raw.map(x=>{
   if(x.manual||x.optional||x.date<p.since)return x
   const blocks=x.blocks.map(b=>{
    const d=lookup(s,b.drill),pref=preference(s,d)
    return !pref.equipped||pref.mode==='Manual only'||!enabled(s,d.id)?reserveTime(b.min,'Excluded from automatic planning.'):b
   })
   return blocks.some(b=>b.reserve)?{...x,blocks,selection:{purpose:visitType(x),warnings:[]}}:x
  })
 }
 const used=exposures(s,w,new Set())
 const visible=availableSlots(s,raw),ev=evidenceFor(s,shift(w,-1))
 return raw.map((x,i)=>{
  if(x.date<p.since||x.date<s.profile.started||x.manual||x.optional||x.status!=='planned')return x
  const current=visible[i]
  if(current.status==='excused'||!current.planned)return {...x,selection:{purpose:visitType(x),warnings:['Excused at generation · review before resuming.']},blocks:[reserveTime(x.planned,'Review newly available time.')]}
  const remaining=visible.slice(i+1).filter(y=>y.date>=p.since)
  const after=selectVisit(s,x,current,used,ev,false,remaining).after
  if(x.place==='Home')after.title='Home practice'
  return after
 })
}
function reviewProjection(s,x){
 const list=s.slots.filter(y=>y.date===x.date).map(y=>y.id===x.id&&y.selection?{...y,selection:undefined}:y)
 return availableSlots(s,list).find(y=>y.id===x.id)
}
export function reviewable(s,x,from){
 if(!x||x.manual||x.optional||x.substituteFor||x.date<from||x.status!=='planned'||x.alloc?.length||x.blocks.some(b=>b.pick?.coach)||s.draft?.slot===x.id||linked(s,x.id).length||s.priorities.some(p=>p.slot===x.id&&p.state==='Active'))return false
 const v=reviewProjection(s,x)
 return !!v?.planned&&v.status==='planned'&&!v.inactiveAlternative
}
export function previewVisit(s,id,from=day()){
 const x=s.slots.find(t=>t.id===id)
 guardPlan(s.library?.planner?.enabled&&reviewable(s,x,from),'Only unstarted, flexible visits can be reviewed.')
 const current=reviewProjection(s,x)
 const used=exposures(s,monday(x.date),new Set([id]))
 const result=selectVisit(s,x,current,used,evidenceFor(s,from),true)
 if(x.place==='Home')result.after.title='Home practice'
 return {...result,before:structuredClone(x),from,policy:JSON.stringify(s.library.planner)}
}
export function approveVisit(s,proposal,from=day()){
 const id=proposal.before.id,check=previewVisit(s,id,from)
 guardPlan(proposal.from===from&&proposal.policy===check.policy&&JSON.stringify(proposal.trace)===JSON.stringify(check.trace)&&JSON.stringify(proposal.before)===JSON.stringify(check.before)&&JSON.stringify(proposal.after)===JSON.stringify(check.after),'The plan changed. Review again.')
 s.events.push(record({kind:'Adaptive selection',date:from,slot:id,before:structuredClone(check.before.blocks),after:structuredClone(check.after.blocks)}))
 guardPlan(check.after.blocks.some(b=>!b.reserve),'Keep the saved plan until a suitable drill fits.')
 Object.assign(s.slots.find(x=>x.id===id),check.after)
}
export function selectionGaps(s,w){
 if(!s.library?.planner?.enabled)return []
 const used=exposures(s,w,new Set()),list=[]
 for(const d of inventory(s,true)){
  const pref=preference(s,d)
  const coach=s.priorities.find(p=>p.drillId===d.id&&p.state==='Active'&&p.start<=shift(w,6)&&p.tier==='Required')
  if(!coach&&(pref.mode!=='Required'||!enabled(s,d.id)))continue
  const needed=coach?d.frequency:pref.frequency,count=used.count(d.id)
  if(count>=needed)continue
  const why=!enabled(s,d.id)?'inactive':!pref.equipped?'equipment unavailable':coach&&(!d.auto||pref.mode==='Manual only')?'pause the assignment and enable automatic selection before reactivating':coach?.until&&coach.until<w?'instructor review due':!d.places.some(place=>s.slots.some(x=>monday(x.date)===w&&x.place===place&&!availabilityOn(s,x.date).closed.has(place)))?'no matching open facility':'check saved visits, lesson scope and available time'
  list.push((coach?'Instructor · ':'')+d.name+' · '+count+' of '+needed+' scheduled or logged · '+why+'.')
 }
 return list
}
