import {newVisits} from './selection.js'
import {split,enabled,successor,lookup,snapshot} from './library.js'
import {availableSlots,effectiveSlot} from './availability.js'
import {resolveBlocks,protectedNow,customReady,coachState} from './instructor.js'
import {skills,places,catalog,findDrill} from './drills.js'
export const uid=()=>crypto.randomUUID()
export const record=data=>({id:uid(),createdAt:new Date().toISOString(),...data})
export const iso=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
export const day=()=>iso(new Date())
export const at=d=>new Date(d+'T12:00:00')
export function shift(d,n){let a=at(d);a.setDate(a.getDate()+n);return iso(a)}
export const monday=d=>shift(d,-((at(d).getDay()+6)%7))
export const inWeek=(date,w)=>date>=w&&date<=shift(w,6)
export const validDate=x=>typeof x==='string'&&/^\d{4}-\d\d-\d\d$/.test(x)&&iso(at(x))===x
export const weekdays=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday']
export const metrics={index:'Handicap index',score:'Average score',fairway:'Fairways hit',accuracy:'Approach accuracy',gir:'Greens in regulation',p3:'Par 3 GIR',p4:'Par 4 GIR',p5:'Par 5 GIR',putts:'Putts per round',three:'Three-putts per round',scramble:'Scrambling',par:'Par or better',penalty:'Penalty events per round',short:'Short',left:'Left',right:'Right',long:'Long',front:'Front nine',back:'Back nine'}
export const percentages=['fairway','accuracy','gir','p3','p4','p5','scramble','par','short','left','right','long']
export const num=x=>typeof x==='number'&&Number.isFinite(x)
export const sum=a=>a.reduce((x,y)=>x+y,0)
export const mean=a=>a.length?sum(a)/a.length:null
export function median(a){if(!a.length)return null;const v=[...a].sort((x,y)=>x-y);return (v[Math.floor(v.length/2)]+v[Math.floor((v.length-1)/2)])/2}
export const sd=a=>{let m=mean(a);return a.length>1?Math.sqrt(sum(a.map(x=>(x-m)**2))/(a.length-1)):null}
export const fmt=(n,dp=1)=>num(n)?Number(n.toFixed(dp)).toString():'—'
export const metricValue=(k,v)=>num(v)?(k==='index'&&v<0?'+'+Math.abs(v).toFixed(1):v.toFixed(percentages.includes(k)?0:1)+(percentages.includes(k)?'%':'')):'—'
export const byDate=(a,b)=>(a.date||'').localeCompare(b.date||'')||a.createdAt.localeCompare(b.createdAt)
export const ordered=a=>[...a].sort(byDate).reverse()
export function empty(profile=null,date=day()){
 const clubs=['Driver','3W','3H','4i','5i','6i','7i','8i','9i','PW','50°','53°','56°','Putter'].map((name,i)=>record({name,type:i===13?'Putter':i>=9?'Wedge':i<3?'Wood':'Iron',active:true}))
 return {schema:3,exceptions:[],priorities:[],custom:[],profile:{share:40,name:'',hand:'Right',miss:'',goal:0,end:'2027-10-31',winter:[30,90,30,90,30,45,0],summer:[0,1,0,1,0,0,0],budget:90,phases:['03-16','05-01','09-01','11-01','12-01'],lock:'Auto',swings:['Full','Three-quarter','Half'],targets:{gir:55,three:1,playable:75,scramble:45},pass:80,easy:60,days:28,attempts:10,started:date,...profile?.settings},
 clubs,snapshots:(profile?.stats||[]).map(v=>record({...v,baseline:true})),rounds:[],shots:[],lessons:[],sessions:[],slots:[],reviews:[],goals:[],imports:[],events:[],legacy:[],draft:null,focus:{skill:'Approach',since:date},weeks:[]}
}
export function phase(p,date){
 const md=date.slice(5),[spring,summer,fall,review,winter]=p.phases
 return md>=winter||md<spring?'Winter':md<summer?'Transition':md<fall?'Scoring':md<review?'Pressure':'Review'
}
export function values(s,k,until=day()){
 const history=s.snapshots.filter(x=>(!x.date||x.date<=until)&&num(x[k])&&!x.void).sort(byDate)
 if(k!=='index'||!history.some(x=>x.window==='Corrected starting index'))return history
 // Keep the planning snapshot intact for all other metrics and the audit trail.
 return history.filter(x=>!(x.baseline&&x.window==='Planning baseline · period unknown'))
}
export const lastValue=(s,k,d)=>values(s,k,d).at(-1)?.[k]
export const liveLesson=(s,date)=>s.lessons.find(l=>l.id===protectedNow(s,date)[0]?.lessonId)
export function allocate(total,weights){
 let t=sum(weights);if(!t)return weights.map(()=>0)
 let a=weights.map(v=>v*total/t),r=a.map(Math.floor)
 a.map((v,i)=>[i,v-r[i]]).sort((x,y)=>y[1]-x[1]).slice(0,total-sum(r)).forEach(([i])=>r[i]++)
 return r
}
export function results(s,date=day()){
 return ordered(s.sessions.filter(x=>!x.void&&x.date<=date)).flatMap(x=>x.results.flatMap(split).map(r=>({...r,date:x.date,place:x.place,session:x.id}))).filter(r=>r.tries>0)
}
export const testKey=r=>r.protocol?JSON.stringify([r.drill,r.protocol,r.arm||'',r.priorityId||'',r.priorityRev||0,r.lessonId||'',r.place,r.setup.trim().toLowerCase(),r.level,r.clubId||'',(r.conditions||'').trim().toLowerCase()]):[r.drill,r.drillRev||0,r.priorityId||'',r.priorityRev||0,r.lessonId||'',r.place,r.setup.trim().toLowerCase(),r.level].join('|')
export function assess(s,date=day()){
 const p=s.profile,sets=new Map()
 for(const r of results(s,date)){
  const k=testKey(r)
  if(!sets.has(k))sets.set(k,[])
  sets.get(k).push(r)
 }
 return [...sets].map(([key,list])=>{
  if(list[0].protocol){
   const item=series(key,list),r=list[0],d=lookup(s,r.drill)
   item.current=!!d&&snapshot(d).protocol===r.protocol&&enabled(s,d.id)&&(!r.clubId||s.clubs.some(c=>c.id===r.clubId&&c.active))
   return item
  }
  const eligible=list.filter(r=>r.setup.trim()&&r.tries>=p.attempts&&r.date>=shift(date,1-p.days)&&r.drill!=='choice'&&(r.drillRev||r.drill==='lesson'||findDrill(r.drill)?.score))
  const pair=eligible.filter((x,i)=>eligible.findIndex(y=>y.date===x.date)===i).slice(0,2)
  const rates=pair.map(x=>100*x.hits/x.tries),two=pair.length===2,pass=two&&rates.every(x=>x>=p.pass),below=two&&rates.every(x=>x<p.pass)
  const status=list[0].lessonId&&two?'Instructor review':!two?'Provisional':pass?'Advance':rates.every(x=>x<p.easy)?'Simplify':'Hold'
  return {key,list,pair,rates,pass,below,status,skill:list[0].skill}
 })
}
export const ratio=(rows,a,b)=>{const v=rows.filter(x=>num(x[a])&&num(x[b])&&x[b]>0);return sum(v.map(x=>x[b]))?sum(v.map(x=>x[a]))*100/sum(v.map(x=>x[b])):null}
export function rank(s,date=day()){
 let p=s.profile,tests=assess(s,date),start=shift(date,-119)
 let priority=skills.slice(0,4).map(skill=>{
  let candidates=tests.filter(t=>(!s.library||date<s.library.since||t.ready&&t.current)&&t.skill===skill&&t.pair.length===2&&!t.list[0].lessonId).sort((a,b)=>b.pair[0].date.localeCompare(a.pair[0].date))
  let a=candidates[0],pts=a?.pass?-1:a?.below?2:0
  let why=[],ids=a?a.pair.map(r=>r.session):[]
  if(a)why.push(a.status+' · '+(a.pair[0].drillRev?'Custom test':a.pair[0].name)+(a.ready?' across six matched dates':' on two dates'))
  let [k,den]=({'Approach':['gir','girChances'],'Tee':['playable','drives'],'Short game':['saves','chances'],'Putting':['three',null]})[skill]
  let target=p.targets[k==='saves'?'scramble':k],recent=ordered(s.rounds.filter(r=>!r.void&&r.kind==='outdoor'&&r.date>=start&&r.date<=date&&r.comparable))
  let used=[]
  for(let holes of [18,9]){
   const r=recent.filter(x=>x.holes===holes&&num(x[k])&&(!den||x[den]>0)).slice(0,10)
   if(r.length!==10||r[4].date===r[5].date)continue
   const both=[r.slice(0,5),r.slice(5)].every(b=>den?sum(b.map(x=>x[den]))>=20&&ratio(b,k,den)<target:mean(b.map(x=>x[k]))>target*holes/18)
   if(both){pts+=2;used=r.map(x=>x.id);ids.push(...used);why.push('Below your target in two five-round groups ('+holes+' holes)');break}
  }
  const fees=recent.filter(x=>x.cost===skill&&!used.includes(x.id))
  if(new Set(fees.map(x=>x.date)).size>=2){pts++;ids.push(...fees.map(x=>x.id));why.push('Costly events on separate dates')}
  if(!why.length){
   const metric=({Approach:'gir',Putting:'three','Short game':'scramble',Tee:'penalty'})[skill]
   const v=lastValue(s,metric,date)
   if(num(v))why.push(metrics[metric]+' '+metricValue(metric,v)+' in your last snapshot.')
   if(skill==='Approach'&&num(lastValue(s,'short',date)))why.push(metricValue('short',lastValue(s,'short',date))+' short on the tracked par-3 view.')
   if(skill==='Tee'&&p.miss)why.push('Your reported miss is '+p.miss+'.')
   why.push(({Approach:'Test carry and target choice. Par-3 accuracy covers tee shots only.',Tee:'Measure playable finishes and the cost of your usual miss.',Putting:'Check start line now and pace on real greens.','Short game':'Keep a landing-zone and save test in rotation.'})[skill])
  }
  return {skill,pts,ids,why:why.join(' · '),confidence:ids.length?'Repeated':'Assessment needed'}
 })
 return priority.sort((a,b)=>b.pts-a.pts||Number(b.skill===s.focus.skill)-Number(a.skill===s.focus.skill))
}
// Maintenance is a planning convention. No single index can identify a swing issue.
export function focusLimit(s,date){
 const eligible=values(s,'index',date).filter(r=>r.date&&r.date>=shift(date,-55))
 const latest=eligible.at(-1)
 if(!latest||latest.index>s.profile.goal||latest.date<shift(date,-13))return 10
 const prior=eligible.findLast(r=>r.date<=shift(latest.date,-14))
 return prior&&prior.index<=s.profile.goal&&eligible.filter(r=>r.date>=prior.date).every(r=>r.index<=s.profile.goal)?5:10
}
export function decision(s,date){
 const ranks=rank(s,date),winner=ranks[0],old=ranks.find(x=>x.skill===s.focus.skill),week=monday(date)
 const prev=s.reviews.findLast(r=>r.week===shift(week,-7))
 const protectedSkill=protectedNow(s,date).some(p=>p.skill===winner.skill||p.skill===old.skill||p.restrict)
 const lead=winner.pts-old.pts>=2,change=!!(!protectedSkill&&lead&&prev?.lead&&prev.top===winner.skill&&winner.ids.some(id=>!prev.ids.includes(id))&&date>=shift(s.focus.since,14))
 return {week,top:winner.skill,lead,change,protectedSkill,ids:winner.ids,ranks}
}
export const focusSkill=s=>s.profile.lock==='Auto'?s.focus.skill:s.profile.lock
export function eligible(s,d){
 if(s.library&&d&&(!enabled(s,d.id)||successor(d.id)!==d.id))return false
 if(d?.custom)return customReady(s,d)
 if(!d)return false
 const types=s.clubs.filter(c=>c.active).map(c=>c.type)
 if(s.library){
  if(d.id==='tee-pair')return types.filter(t=>['Wood','Iron'].includes(t)).length>=2
  if(d.id==='mix')return types.filter(t=>['Iron','Wedge','Wood'].includes(t)).length>=3
  if(d.id==='strike-check')return types.includes('Iron')
 }
 if(d.id==='pre'||d.skill==='Putting')return types.includes('Putter')
 if(d.id==='drive'||d.id==='safe')return types.filter(t=>['Wood','Iron'].includes(t)).length>=(d.id==='safe'?2:1)
 if(d.id==='virtual')return types.some(t=>t!=='Putter')
 if(d.skill==='Strategy')return true
 if(d.id==='wedge'||d.id==='pitch')return types.includes('Wedge')
 if(d.id==='mix')return types.filter(t=>['Iron','Wedge'].includes(t)).length>=2
 if(['map','compare','flight','warm'].includes(d.id))return types.includes('Iron')
 if(d.id==='scramble')return types.includes('Putter')&&types.includes('Wedge')
 if(d.id==='chip')return types.includes('Wedge')||types.includes('Iron')
 return types.some(t=>t!=='Putter')
}
function planSlot(date,title,place,arr){return record({date,title,place,planned:sum(arr.map(x=>x[1])),blocks:arr.filter(x=>x[1]>0).map(([drill,min])=>({drill,min})),status:'planned',optional:false})}
export function generate(s,w){
 return availableSlots(s,baseWeek(s,w))
}
export function baseWeek(s,w){
 const p=s.profile,out=[],focus=focusSkill(s)
 let summer=p.summer.map((x,i)=>['Winter','Review'].includes(phase(p,shift(w,i)))?0:x)
 const parts=allocate(p.budget,summer)
 for(let i=0;i<7;i++){
  let date=shift(w,i),season=phase(p,date),mins=p.winter[i]
  if(season==='Winter'&&mins){
   let pair=[['Start-line control','setup','line'],['TrackMan development'],['Putting accuracy','cup','small'],['Virtual golf'],['Pressure putting','line','pressure'],['Putting assessment','line','cup','review'],['Sunday practice','setup','small']][i]
   let ids,weights
   if(i===1){ids=['warm','map',focus==='Tee'?'drive':focus==='Short game'?'wedge':'compare','mix','virtual'];weights=[10,30,20,15,15]}
   else if(i===3){ids=['warm',focus==='Approach'?'mix':focus==='Short game'?'wedge':'drive','virtual','review'];weights=[10,15,60,5]}
   else {ids=pair.slice(1);weights=i===5?[20,20,5]:[15,15]}
   if(s.library){
    ids=ids.map(successor)
    if(p.winter[i]&&s.library.rotation){
     if(i===1){
      const assigned=protectedNow(s,date).some(p=>['Approach','Tee'].includes(p.skill)||p.restrict)
      ids=['warm',...(assigned?['map']:['choice','virtual']),assigned||focus==='Short game'?'wedge':'map','mix','drive','review']
      weights=assigned?[10,25,20,15,15,5]:[10,10,15,20,15,15,5]
     }else if(i===3){ids=['warm','mix','virtual','review'];weights=[10,15,60,5]}
     else if(i===4){ids=['aim-rebuild','small','pressure'];weights=[10,8,12]}
     else{ids=['line','cup','review'];weights=[12,13,5]}
    }
   }
   let times=allocate(mins,weights)
   out.push(planSlot(date,pair[0],i===1||i===3?'TrackMan':'Home',ids.map((id,j)=>[id,times[j]])))
  }else if(summer[i]&&p.budget){
   let isRange=summer.slice(0,i).filter(Boolean).length%2===0
   // Spend each weekly skill budget exactly once, even when a visit has two locations.
   let weights=[30,30,20,10],ids=[season==='Transition'?'lag':season==='Pressure'?'clock':'read','mix',season==='Pressure'?'scramble':'chip','drive']
   if(s.library)ids=ids.map(successor)
   let idx=['Putting','Approach','Short game','Tee'].indexOf(focus)
   if(p.lock!=='Auto'){
    let take=idx===0?1:0;weights[take]-=9;weights[idx]+=9
   }
   let quota=allocate(p.budget,weights)
   // Reserve a single common pool so switching winners cannot double the cap.
   if(p.lock==='Auto'&&s.focus.adapted&&idx>=0){
    const pool=Math.floor(p.budget/(s.focus.limit===5?20:10)),putting=Math.ceil(pool/2)
    quota[0]-=putting;quota[1]-=pool-putting;quota[idx]+=pool
   }
   let priority=isRange?[1,3,0,2]:[0,2,1,3]
   // Group equal two-day plans by venue, avoiding short errands between facilities.
   let active=summer.filter(Boolean)
   let available=active.length===2&&active[0]===active[1]?
    (isRange?quota[1]+quota[3]:quota[0]+quota[2]):parts[i]
   for(let j of priority){
    let id=ids[j],already=sum(out.flatMap(x=>x.summer?x.blocks.filter(b=>b.category===j).map(b=>b.min):[])),t=Math.min(available,quota[j]-already)
    if(t>0){let place=[1,3].includes(j)?'Range':'Green',slot=out.find(x=>x.date===date&&x.place===place)
     if(!slot){slot=planSlot(date,place==='Green'?'Around the green':'Range work',place,[]);slot.summer=true;out.push(slot)}
     slot.blocks.push({drill:id,min:t,category:j});slot.planned+=t;available-=t}
   }
  }
 }
 if(s.library?.rotation)rotateOutdoor(out,w,p,focus,s.focus)
 return s.library?.planner?newVisits(s,out,w):out
}
export function linked(s,id){
 const slot=s.slots.find(x=>x.id===id)
 return s.sessions.filter(x=>x.slot===id&&!x.void&&(!slot||slot.date===x.date))
}
export function status(s,x,t=day()){
 const sessions=linked(s,x.id)
 if(sessions.some(r=>r.complete))return 'done'
 if(effectiveSlot(s,x).status==='excused')return 'excused'
 return sessions.length?'partial':x.date<t||x.status==='missed'?'missed':'planned'
}
export function ensureWeek(s,date){
 let w=monday(date)
 if(!s.weeks.includes(w)){
  s.weeks.push(w)
  const since=s.profile.started
  s.slots.push(...baseWeek(s,w).filter(x=>x.date>=since))
 }
}
export function rebuild(s,from){
 const previous=s.slots
 s.slots=s.slots.filter(x=>x.date<from||x.manual||s.library&&(x.status!=='planned'||x.alloc?.length||x.blocks.some(b=>b.pick?.coach)||s.priorities.some(p=>p.slot===x.id))||linked(s,x.id).length||s.draft?.slot===x.id)
 for(let w of s.weeks)for(let x of baseWeek(s,w)){
  if(x.date>=from&&!s.events.some(e=>e.kind==='move'&&e.from===x.date&&(e.place||e.old?.place)===x.place)&&!s.slots.some(z=>z.date===x.date&&!z.substituteFor&&(!z.summer||z.place===x.place ))){
   const prior=previous.find(z=>z.date===x.date&&z.place===x.place&&!z.manual)
   if(prior){
    x.id=prior.id;x.createdAt=prior.createdAt
    if(prior.alloc?.length){
     if(JSON.stringify(x.blocks)===JSON.stringify(prior.blocks))x.alloc=prior.alloc
     else s.events.push(record({kind:'review required',slot:x.id,date:from,reason:x.date+' · base plan changed. Review instructor balance again.',before:prior.alloc}))
    }
   }
   s.slots.push(x)
  }
 }
 // Keep a referenced original as excused when a template removes its day.
 const refs=new Set(s.slots.flatMap(x=>[x.substituteFor,x.recoveredBy]).filter(Boolean))
 for(const x of previous)if(refs.has(x.id)&&!s.slots.some(y=>y.id===x.id)){
  s.slots.push({...x,status:'excused',reason:'No longer in regular availability'})
 }
}
export const planBlocks=(s,x)=>resolveBlocks(s,x.id?effectiveSlot(s,x):x).blocks
export function adherence(s,w,t=day()){
 const relevant=availableSlots(s,s.slots.filter(x=>inWeek(x.date,w))).filter(x=>!x.optional)
 let slots=relevant.filter(x=>x.status!=='excused')
 const excused=relevant.length-slots.length
 let due=slots.filter(x=>x.date<=t||status(s,x,t)==='done'),by=x=>sum(linked(s,x.id).map(r=>r.minutes))
 let done=due.filter(x=>status(s,x,t)==='done').length,planned=sum(due.map(x=>x.planned))
 let capped=sum(due.map(x=>Math.min(x.planned,by(x)))),all=sum(slots.map(x=>x.planned))
 let minutes=sum(s.sessions.filter(x=>!x.void&&inWeek(x.date,w)).map(x=>x.minutes))
 return {all,excused,due:due.length,done,planned,minutes,capped,completion:due.length?done/due.length:null,time:planned?capped/planned:null,slots:slots.length,missed:due.filter(x=>status(s,x,t)==='missed').length}
}
// Retrospective count only. No extrapolation, simulated outcomes or strokes gained.
export function corridor(rows,front,back,left,right,aim){
 const usable=rows.filter(x=>!x.void&&!x.exclude&&num(x.carry)&&num(x.side))
 const inside=usable.filter(x=>x.carry>=front&&x.carry<=back&&x.side+aim>=-left&&x.side+aim<=right)
 return {n:usable.length,inside:inside.length,short:usable.filter(x=>x.carry<front).length,
  left:usable.filter(x=>x.side+aim< -left).length,right:usable.filter(x=>x.side+aim>right).length}
}
export function shotStats(rows){
 const valid=rows.filter(x=>!x.exclude&&!x.void),c=valid.map(x=>x.carry).filter(num),side=valid.map(x=>x.side).filter(num)
 let days=new Set(valid.filter(x=>num(x.carry)).map(x=>x.date)).size
 return {n:c.length,median:median(c),avg:mean(c),sd:sd(c),lateral:median(side),lateralSD:sd(side),left:side.filter(v=>v<0).length,right:side.filter(v=>v>0).length,grade:c.length>=12&&days>=2?'Working':c.length>=6?'Provisional':c.length?'Sparse':'Unmeasured'}
}
export function report(s,w,t=day()){
 const end=shift(w,6),cut=t<end?t:end,a=adherence(s,w,t),last=adherence(s,shift(w,-7),t),d=decision(s,cut)
 const pct=x=>x===null?'No commitments due':Math.round(100*x)+'%'
 let text=['Road to Scratch  /  '+w+' – '+end,'','Practice','Completed '+a.done+' of '+a.due+' due · '+pct(a.completion)+' · '+a.missed+' missed · '+a.excused+' excused',a.minutes+' total minutes · '+a.capped+' of '+a.planned+' eligible minutes · '+pct(a.time)]
 let practice=s.sessions.filter(x=>!x.void&&inWeek(x.date,w)),measured=practice.filter(x=>x.results.some(r=>r.tries>0))
 text.push(measured.length+' of '+practice.length+' logged sessions contain scored attempts.')
 if(last.time!==null&&a.time!==null&&a.time<.7&&last.time<.7)text.push('Two weeks below 70%. Consider reducing your next commitment.')
 text.push('','Performance')
 const recent=values(s,'index',cut).at(-1)
 if(focusLimit(s,cut)===5)text.push('Maintenance · sustained index goal. Next approved automatic outdoor focus shifts use up to 5% of the weekly budget. Keep instructor work intact.')
 if(!recent?.date||recent.date<shift(cut,-27))text.push('Data check · refresh your official index and current statistics when available.')
 let hi=lastValue(s,'index',cut)
 if(num(hi))text.push('Index '+metricValue('index',hi)+' · target '+metricValue('index',s.profile.goal)+' by '+s.profile.end+' · '+(hi<=s.profile.goal?'Target reached':fmt(hi-s.profile.goal)+' index points to go'))
 let changes=[]
 for(let k of ['index','score','gir','three','putts','penalty','scramble']){
  let v=values(s,k,cut),b=v.filter(x=>x.date&&x.date<w).at(-1),n=v.at(-1)
  if(n?.date&&inWeek(n.date,w)){
   const delta=b?n[k]-b[k]:null
   changes.push(metrics[k]+' '+metricValue(k,n[k])+(b?' · '+(!delta?'unchanged':(delta>0)===['gir','scramble'].includes(k)?'improved':'regressed')+' from '+metricValue(k,b[k]):' · no dated comparison'))
  }
 }
 for(let test of assess(s,cut)){
  if(test.list[0].protocol){
   const r=test.list[0]
   if(inWeek(r.date,w))changes.push((r.lessonId?'Instructor test':r.drillRev?'Custom test':r.name)+' · '+r.hits+'/'+r.tries+' · '+test.summary+' · '+test.status)
   continue
  }
  if(s.library&&cut>=s.library.since)continue
  let [n,b]=test.pair
  if(n&&inWeek(n.date,w))changes.push((n.lessonId?'Instructor test':n.drillRev?'Custom test':n.name)+' · '+n.hits+'/'+n.tries+(b?' vs '+b.hits+'/'+b.tries+' · '+(test.rates[0]===test.rates[1]?'unchanged':test.rates[0]>test.rates[1]?'improved':'regressed'):'')+' · '+test.status)
 }
 text.push(...(changes.length?changes:['No new comparable test or snapshot. Retest at the same setup.']))
 for(let holes of [9,18]){
  const rounds=s.rounds.filter(r=>!r.void&&r.kind==='outdoor'&&r.holes===holes&&r.date<=cut&&num(r.score)),cur=rounds.filter(r=>inWeek(r.date,w)),prior=rounds.filter(r=>inWeek(r.date,shift(w,-7)))
  if(cur.length)text.push(holes+' holes · mean '+fmt(mean(cur.map(r=>r.score)))+' over '+cur.length+(cur.length===1?' round. Prior week ':' rounds. Prior week ')+fmt(mean(prior.map(r=>r.score))))
 }
 let transferable=assess(s,cut).filter(a=>(!s.library||cut<s.library.since||a.current)&&!a.list[0].lessonId&&a.pass&&inWeek(a.pair[0].date,w))
 if(transferable.length)text.push(s.library&&cut>=s.library.since?'Next test · vary one condition once, then return to the reference setup.':'Next test · vary the target after your two passes, then compare against the next outdoor sample.')
 else if(a.minutes)text.push(s.library&&cut>=s.library.since?'Next test · repeat a reference set on a separate date. Compare two groups of three.':'Next test · repeat one scored task with the same setup on a second day before advancing.')
 text.push('Snapshot periods may overlap. Skill scores do not establish scoring transfer.','', 'Next focus')
 const lesson=liveLesson(s,cut)
 text.push('Planned priority · '+focusSkill(s))
 if(lesson){
  const active=protectedNow(s,cut),due=active.filter(p=>coachState(p,cut)!=='Active')
  const scored=practice.flatMap(r=>r.results).filter(r=>r.lessonId&&r.tries)
  text.push(active.length+' protected priorities · '+due.length+' due for review · '+scored.length+' scored instructor blocks. Follow the assigned changes until reviewed.')
 }
 for(let r of d.ranks.slice(0,2)){
  let why=r.why
  if(s.profile.miss)why=why.replace('Your reported miss is '+s.profile.miss+'.','')
  if(s.lessons.some(l=>why.includes(l.title)))why='Repeated result. Review private lesson details in the app.'
  text.push(r.skill+' · '+r.confidence+' · '+why)
 }
 if(!lesson)text.push(({Tee:'Check your playable corridor against left and right trouble before choosing a tee club.',Approach:'Compare stock carry to the front edge. Test a different club if your normal finish is short.',Putting:'Check the start line at home and the leave distance on a real green.','Short game':'Compare landing-zone hits with successful saves on the practice green.'})[focusSkill(s)])
 text.push(d.protectedSkill?'Hold the protected technical direction until review.':d.change?'Eligible shift toward '+d.top+' on review.':d.lead?'Confirm the lead with new evidence next week.':'Keep your focus. Verify where misses cost shots.', 'Check first-putt distance and trouble categories if available. No strokes gained inferred.','', 'Next week')
 const next=shift(w,7),slots=s.weeks.includes(next)?availableSlots(s,s.slots.filter(x=>inWeek(x.date,next))):generate(s,next)
 if(!slots.some(x=>x.status!=='excused'&&!x.optional))text.push('No eligible sessions planned. No makeup time added.')
 text.push(...slots.filter(x=>x.status!=='excused').sort(byDate).map(x=>x.date+' · '+x.place+' · '+x.planned+' min'+(x.optional?' optional':'')))
 return text.join('\n')
}

// First declared reference per date. A second set cannot replace a bad first set.
function series(key,list){
 const r=list[0],days=new Map()
 for(const x of [...list].reverse())if(x.role==='reference'&&!days.has(x.date))days.set(x.date,x)
 const scored=[...days.values()].filter(x=>x.setup.trim()&&x.tries===x.reps&&x.pairedFull!==false&&!/\[[^\]]*\]/.test(x.setup))
 const last=scored.slice(-6),pair=last.slice(-2).reverse(),rates=pair.map(x=>100*x.hits/x.tries)
 const med=xs=>median(xs.map(x=>x.hits)),a=last.slice(0,3),b=last.slice(3)
 const earlier=med(a),later=med(b),severe=last.every(x=>num(x.severe))
 const watch=r.drill==='drive'||last.some(x=>num(x.severe))
 const safe=!watch||severe&&sum(b.map(x=>x.severe))<=sum(a.map(x=>x.severe))
 const review=r.lessonId||r.priorityId||['flight','strike-check','choice','tee-pair','compare'].includes(r.drill)||r.mode!=='hits'
 const ready=last.length===6&&!review
 const pass=ready&&later>earlier&&safe,below=ready&&later<earlier
 const status=r.lessonId?'Instructor review':r.mode==='checks'?'Decision notes':!last.length?'Practice only':last.length<6?'Reference '+last.length+'/6':review?'Compare only':pass?'Vary once':below?'Review difficulty':!safe?'Check severe misses':'Hold setup'
 let summary=scored.length+' matched dates · '+r.reps+' attempts per set'
 if(last.length===6)summary+=' · daily median '+earlier+' → '+later+' of '+r.reps+(watch?(severe?' · severe '+sum(a.map(x=>x.severe))+' → '+sum(b.map(x=>x.severe)):' · severe count incomplete'):'')
 return {key,list,skill:r.skill,pair,rates,status,summary,ready,pass,below,scored}
}
function rotateOutdoor(out,w,p,focus,auto){
 const odd=Math.floor(Date.parse(w)/604800000)%2
 for(const x of out.filter(x=>x.summer)){
  const n=x.planned
  if(n<20)continue
  const range=x.place==='Range'
  const recipe=range?n<=30?[['warm',5],['mix',15],['drive',10]]:n>=60?[['warm',10],['mix',15],['drive',15],['wedge',20],['review',5]]:[['warm',10],['mix',15],['drive',15]]:
    n<=35?(odd?[['scramble',20],['clock',10]]:[['lag',15],['chip',15]]):
    odd?[['read-window',20],['chip',15],['clock',15]]:[['lag',15],['clock',15],['scramble',20]]
  const times=allocate(n,recipe.map(z=>z[1]))
  const target=recipe.findIndex(([id])=>!['warm','review'].includes(id)&&(findDrill(id)?.skill||'Putting')===focus)
  if(target>=0&&(auto.adapted||p.lock!=='Auto')){
   const donor=recipe.findIndex(([id],i)=>i!==target&&!['warm','review'].includes(id)&&times[i]>5)
   if(donor>=0){
    const extra=Math.min(times[donor]-5,Math.floor(n*(auto.limit===5?.05:.1)))
    times[target]+=extra;times[donor]-=extra
   }
  }
  x.blocks=recipe.map(([drill],i)=>({drill,min:times[i]})).filter(b=>b.min)
 }
}

