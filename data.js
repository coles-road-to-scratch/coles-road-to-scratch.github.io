import {validatePlanner} from './selection.js'
import {shipped,validateLibrary} from './library.js'
import {validateAvailability,migrateAvailability} from './availability.js'
import {checkCoach,drillFor,migrateCoach} from './instructor.js'
import {metrics,percentages,validDate,record,day,shift,uid,num,empty} from './engine.js'
import {skills,places,findDrill} from './drills.js'
export const shotFields={carry:'Carry · yd',total:'Total · yd',side:'Side · yd (+ right)',target:'Target · yd',path:'Club path °',face:'Face angle °',ftp:'Face to path °',ball:'Ball speed · mph',clubSpeed:'Club speed · mph',launch:'Launch °',spin:'Spin · rpm',landing:'Landing °'}
export const roundFields={score:'Gross score',putts:'Putts',three:'Three-putts',penalty:'Penalty strokes',gir:'Greens hit',girChances:'Holes assessed for greens',fairway:'Fairways hit',fairwayChances:'Holes with a fairway target',playable:'Tee shots in play',drives:'Tee shots tracked',saves:'Pars or better after missing the green',chances:'Missed greens tracked'}
export const templates={
 snapshots:['date','source','window','roundCount',...Object.keys(metrics),'incomplete','notes'],
 rounds:['date','kind','course','holes','tees',...Object.keys(roundFields),'cost','comparable','settings','notes','firstNear','firstMid','firstFar','ob','water','unplayable','otherPenalty','segment','relative','gimme','girPct','fairwayPct','playablePct','savesPct'],
 shots:['date','session','order','club','swing','lie','normalized','ballType',...Object.keys(shotFields),'exclude','notes'],
 legacy:['Date','Type','Drill','Score','Putts','Notes','Timestamp']
}
export const stores=['clubs','snapshots','rounds','shots','sessions','slots','lessons','goals','reviews','imports','legacy','events','custom','priorities','exceptions']
function check(cond,msg){if(!cond)throw Error(msg)}
const between=(x,a,b)=>num(x)&&x>=a&&x<=b
const str=x=>typeof x==='string'
const plain=x=>x&&typeof x==='object'&&!Array.isArray(x)
function safeObject(x){
 if(x&&typeof x==='object')for(const [k,v] of Object.entries(x)){
  check(!['__proto__','constructor','prototype'].includes(k),'Unsafe field name')
  safeObject(v)
 }
}
export function validateRow(type,x,stored=false){
 check(plain(x),'Expected one record')
 check(type==='legacy'||validDate(x.date)||type==='snapshots'&&x.baseline&&x.date===null,'Use YYYY-MM-DD for the date')
 if(type!=='legacy'&&x.date)check(x.date<=(stored?shift(day(),1):day()),'Measurements cannot be future dated')
 if(type==='legacy'){check(str(x.Date)&&str(x.Type)&&x.Date&&x.Type,'Missing legacy date or type');return}
 for(const k of templates[type])if(x[k]!=null)check(['string','number','boolean'].includes(typeof x[k]),'Invalid '+k)
 if(type==='snapshots'){
  check(Object.keys(metrics).some(k=>num(x[k])),'Enter at least one statistic')
  for(let k of [...Object.keys(metrics),'roundCount'])if(x[k]!=null)check(between(x[k],k==='index'?-20:k==='roundCount'?1:0,percentages.includes(k)?100:k==='index'?54:100000),metrics[k]||k+' out of range')
  if(x.roundCount!=null)check(Number.isInteger(x.roundCount),'Round count must be whole')
  if(['short','long','left','right','accuracy'].every(k=>num(x[k])))check(Math.abs(x.short+x.long+x.left+x.right+x.accuracy-100)<=2,'Approach distribution must total about 100%')
  check(str(x.source)&&x.source.trim(),'Missing source')
 }else if(type==='rounds'){
  check(['outdoor','virtual'].includes(x.kind),'Choose outdoor or virtual')
  check(Number.isInteger(x.holes)&&between(x.holes,1,18),'Enter 1–18 completed holes')
  if(x.relative!=null)check(x.kind==='virtual'&&Number.isInteger(x.relative)&&between(x.relative,-100,500),'Use whole strokes relative to par.')
  if(x.gimme!=null)check(str(x.gimme),'Check gimme setting')
  for(const [a,b] of [['gir','girChances'],['fairway','fairwayChances'],['playable','drives'],['saves','chances']]){
   const pct=x[a+'Pct']
   if(pct!=null)check(x.kind==='virtual'&&between(pct,0,100)&&x[a]==null&&x[b]==null,'For '+roundFields[a]+', use a percentage from 0 to 100 or counts, not both.')
  }
  check(num(x.score)||x.kind==='virtual','Outdoor rounds need a score')
  for(const k of Object.keys(roundFields))if(x[k]!=null)check(Number.isInteger(x[k])&&between(x[k],k==='score'?x.holes:0,['score','putts','penalty'].includes(k)?500:x.holes),'Check '+roundFields[k])
  for(let [a,b] of [['gir','girChances'],['fairway','fairwayChances'],['saves','chances'],['playable','drives'],['putts','score']])check(x[a]==null||x[b]==null||x[a]<=x[b],a+' exceeds '+b)
  for(const [keys,limit] of [[['firstNear','firstMid','firstFar'],x.holes],[['ob','water','unplayable','otherPenalty'],x.penalty??500]]){
   let total=0
   for(const k of keys)if(x[k]!=null){check(Number.isInteger(x[k])&&x[k]>=0,'Check the count for '+k);total+=x[k]}
   check(total<=limit,'First-putt counts cannot exceed holes and assigned penalty strokes cannot exceed total penalties.')
   if(keys[0]==='ob'&&total)check(num(x.penalty),'Include total penalty strokes before assigning types.')
  }
  check(!x.segment||str(x.segment),'Check holes played')
  check(!x.cost||skills.includes(x.cost),'Unknown trouble category')
 }else if(type==='shots'){
  check(['Mat','Tee','Turf','Rough','Sand','Other'].includes(x.lie),'Use Mat, Tee, Turf, Rough, Sand or Other for lie')
  check(typeof x.normalized==='boolean','Set normalized to yes or no for each shot')
  check(str(x.clubId)&&str(x.session)&&str(x.swing)&&x.clubId&&x.session&&Number.isInteger(x.order)&&x.order>0&&x.swing&&x.lie,'Need club, swing, lie, session and positive shot number')
  check(Object.keys(shotFields).some(k=>num(x[k])),'No measurements')
  for(let k of Object.keys(shotFields))if(x[k]!=null){
   let a=['path','face','ftp','launch','landing'].includes(k)
   check(between(x[k],k==='side'||k==='carry'?-700:a?-180:0,a?180:k==='spin'?30000:700),'Check '+k+' and units')
  }
 }
}
export function validatePractice(x,isDraft=false){
 check(plain(x)&&validDate(x.date)&&places.includes(x.place)&&Array.isArray(x.results),'Invalid session data')
 for(const r of x.results){
  check(plain(r)&&(shipped(r.drill)||findDrill(r.drill)||r.drill==='lesson'||r.drillRev)&&Number.isInteger(r.tries)&&Number.isInteger(r.hits)&&r.hits>=0&&r.hits<=r.tries&&str(r.setup)&&str(r.name)&&skills.includes(r.skill)&&Number.isInteger(r.level)&&between(r.level,1,5),'Invalid practice result')
  if(r.blockState!==undefined)check(['open','partial','skipped','done'].includes(r.blockState),'Invalid block outcome')
  if(r.blockIndex!==undefined)check(Number.isSafeInteger(r.blockIndex)&&r.blockIndex>=0,'Invalid block index')
  if(isDraft)check(Array.isArray(r.steps)&&r.steps.every(str)&&Array.isArray(r.undo)&&r.undo.every(v=>v===1||v===0)&&between(r.min,1,1440)&&num(r.elapsed),'Invalid draft block')
 }
 if(isDraft)check(str(x.id)&&Number.isInteger(x.step)&&x.results[x.step]&&num(x.elapsed)&&between(x.planned,1,1440)&&(x.started===null||num(x.started)),'Invalid practice draft')
 else check(between(x.minutes,0,1440)&&typeof x.complete==='boolean','Invalid actual minutes or outcome')
}
export function validateState(s){
 safeObject(s);check([3,4,5].includes(s?.schema)&&plain(s.profile),'Unsupported database version')
 let p=s.profile
 check(['Right','Left'].includes(p.hand)&&str(p.name)&&str(p.miss)&&between(p.goal,-20,54)&&plain(p.targets)&&['gir','three','playable','scramble'].every(k=>between(p.targets[k],0,100)),'Invalid profile or targets')
 check([p.winter,p.summer,p.phases,p.swings].every(Array.isArray)&&[p.attempts,p.days,p.budget].every(Number.isInteger),'Invalid calendar settings')
 check(validDate(p.started)&&validDate(p.end)&&p.winter.length===7&&p.summer.length===7&&[...p.winter,...p.summer].every(v=>Number.isInteger(v)&&between(v,0,300)),'Invalid calendar')
 check(p.phases.length===5&&p.phases.every((v,i)=>validDate('2027-'+v)&&(!i||v>p.phases[i-1])),'Season starts must be valid and increasing')
 check(p.swings.length&&p.swings.every(v=>str(v)&&v.trim())&&p.easy<p.pass&&between(p.pass,1,100)&&between(p.easy,0,99)&&between(p.attempts,1,100)&&between(p.days,2,366)&&between(p.budget,0,600)&&['Auto',...skills.slice(0,4)].includes(p.lock)&&Object.values(p.targets).every(num),'Invalid practice settings')
 check(Array.isArray(s.weeks)&&s.weeks.every(v=>validDate(v)&&new Date(v+'T12:00:00').getDay()===1)&&skills.slice(0,4).includes(s.focus.skill)&&validDate(s.focus.since),'Missing plan dates')
 const ids=new Set()
 for(let k of stores){
  check(Array.isArray(s[k]),'Missing '+k)
  for(let x of s[k]){
   check(plain(x)&&str(x.id)&&/^[a-z0-9-]{1,80}$/i.test(x.id)&&!ids.has(x.id)&&str(x.createdAt)&&Number.isFinite(Date.parse(x.createdAt)),'Duplicate or invalid ID in '+k)
   ids.add(x.id)
   if(templates[k])validateRow(k,x,true)
  }
 }
 const clubs=new Set(s.clubs.map(c=>c.id)),slots=new Set(s.slots.map(x=>x.id))
 check(new Set(s.clubs.filter(c=>c.active).map(c=>String(c.name).trim().toLowerCase())).size===s.clubs.filter(c=>c.active).length,'Duplicate active club names')
 check(new Set(s.weeks).size===s.weeks.length,'Repeated week in backup')
 for(const x of s.slots){
  check(['planned','missed','excused'].includes(x.status)&&!('baseMinutes' in x)&&!('exceptionIds' in x),'Invalid stored plan state')
  for(const id of [x.substituteFor,x.recoveredBy])check(!id||slots.has(id)&&id!==x.id,'Missing or invalid replacement link')
 }
 const shotIds=new Set()
 for(let x of s.shots){
  check(clubs.has(x.clubId),'Shot references missing club')
  if(x.void)continue
  const key=identity('shots',x)
  check(!shotIds.has(key),'Duplicate session and shot number')
  shotIds.add(key)
 }
 const batches=new Set(s.imports.map(v=>v.id))
 for(const k of Object.keys(templates))for(const x of s[k]){
  if(x.batch)check(batches.has(x.batch),'Missing import batch')
  if(x.replaces)check(s[k].some(a=>a.id===x.replaces&&a.void),'Missing prior revision')
 }
 check(s.clubs.some(c=>c.active),'No active clubs')
 for(let x of s.clubs)check((x.loft==null||between(x.loft,0,90))&&str(x.name)&&x.name.trim()&&typeof x.active==='boolean'&&['Wood','Iron','Wedge','Putter'].includes(x.type),'Invalid club')
 for(let x of s.slots)check(validDate(x.date)&&places.includes(x.place)&&Array.isArray(x.blocks)&&x.blocks.length&&x.blocks.every(b=>drillFor(s,b.drill)&&Number.isInteger(b.min)&&b.min>0)&&x.planned===x.blocks.reduce((a,b)=>a+b.min,0),'Invalid session plan')
 for(let x of [...s.sessions,...(s.draft?[s.draft]:[])]){
  check(!x.slot||slots.has(x.slot),'Missing planned session')
  validatePractice(x,x===s.draft)
  if(x.continuationOf!==undefined)check(x.slot&&s.sessions.some(a=>a.id===x.continuationOf&&a.id!==x.id&&a.date===x.date&&a.slot===x.slot),'Missing earlier practice segment')
  for(let r of x.results)if(r.lessonId)check(s.lessons.some(l=>l.id===r.lessonId),'Missing assigned lesson')
 }
 if(s.draft)check(!ids.has(s.draft.id)&&/^[a-z0-9-]{1,80}$/i.test(s.draft.id),'Invalid draft ID')
 for(let x of s.goals)check(str(x.title)&&validDate(x.due),'Invalid milestone')
 for(let x of s.events){
  check(validDate(x.date)&&str(x.kind),'Invalid event')
  if(x.kind==='readiness'){
   check(['energy','focus','soreness','recovery'].some(k=>num(x[k])),'Add a readiness reading')
   for(const k of ['energy','focus','soreness','recovery'])if(x[k]!=null)check(Number.isInteger(x[k])&&between(x[k],k==='recovery'?0:1,k==='recovery'?100:5),'Invalid readiness score')
  }
  if(summaryKinds.includes(x.kind)){
   const technical=x.kind==='Technical practice'
   check((technical&&!x.clubId)||clubs.has(x.clubId),'Choose a valid club.')
   check(str(x.conditions)&&str(x.swing)&&x.swing.trim()&&str(x.notes),'Check summary labels.')
   if(x.sessionId!=null)check(technical&&s.sessions.some(r=>r.id===x.sessionId&&r.date===x.date&&r.place==='TrackMan'&&r.title==='Technical practice · '+x.clubLabel&&!r.slot),'Missing linked technical session.')
   check(technical||between(x.average,0.01,700),'Enter a measured average carry in yards.')
   for(const [k,[label,min,max]] of Object.entries(summaryMetrics))if(x[k]!=null)
    check(between(x[k],min,max)&&(k!=='samples'||Number.isInteger(x[k])), 'Check '+label)
   check(x.samples!==1||x.spread==null,'Carry SD needs more than one shot.')
   check(Object.keys(summaryMetrics).some(k=>num(x[k]))||x.notes.trim()||x.sessionId,'Add a reading or notes.')
  }
  if(x.kind==='carry report'){
   check(clubs.has(x.clubId)&&str(x.swing)&&x.swing.trim()&&str(x.conditions)&&x.conditions.trim()&&Number.isInteger(x.samples)&&between(x.samples,1,100000)&&between(x.average,0,700)&&(x.spread==null||x.samples>1&&between(x.spread,0,700)),'Check club, conditions, carry, sample size and optional SD. SD requires multiple shots.')
  }
 }
 for(let x of s.lessons)check(validDate(x.date)&&str(x.instructions)&&str(x.title)&&x.title.trim()&&places.includes(x.place)&&Array.isArray(x.progress)&&skills.includes(x.skill)&&(!x.until||validDate(x.until)&&x.until>=x.date),'Invalid lesson or end date')
 for(let x of s.imports)check(validDate(x.date)&&templates[x.type]&&Number.isInteger(x.count)&&Number.isInteger(x.held),'Invalid import log')
  for(let x of s.reviews)check(validDate(x.week)&&Array.isArray(x.ids)&&str(x.text),'Invalid weekly review')
 checkCoach(s);validateLibrary(s);validatePlanner(s)
 validateAvailability(s)
 return s
}
export function csvRows(txt){
 const lines=[];let row=[],word='',quote=false,closed=false
 txt=txt.replace(/^\uFEFF/,'')
 for(let i=0;i<txt.length;i++){
  let ch=txt[i]
  if(quote){
   if(ch==='"'){if(txt[i+1]==='"'){word+='"';i++}else{quote=false;closed=true}}
   else word+=ch
  }else if(ch===','||ch==='\r'||ch==='\n'){
   row.push(word);word='';closed=false
   if(ch!==','){if(row.some(x=>x.trim()))lines.push(row);row=[];if(ch==='\r'&&txt[i+1]==='\n')i++}
  }else if(ch==='"'&&!word&&!closed)quote=true
  else{check(!closed&&ch!=='"','Malformed CSV quotes');word+=ch}
 }
 check(!quote,'Unclosed CSV quote');row.push(word);if(row.some(x=>x.trim()))lines.push(row)
 return lines
}
export function csvText(keys,rows){
 const cell=v=>{const value=v??'';let t=String(value);if(str(value)&&/^\s*[=+@\-\t\r]/.test(t))t="'"+t
 return '"'+t.replaceAll('"','""')+'"'}
 return [keys.join(','),...rows.map(x=>keys.map(k=>cell(x[k])).join(','))].join('\r\n')
}
export function decode(txt){
 check(txt.length<=25000000,'Split imports larger than 25 MB')
 if(/^[\s\uFEFF]*[\[{]/.test(txt)){
  let rows=JSON.parse(txt.trim());safeObject(rows)
  check(Array.isArray(rows)&&rows.length&&rows.every(plain),'Use an array of rows. Full backups use Restore.')
  return {headers:[...new Set(rows.flatMap(x=>Object.keys(x)))],rows}
 }
 let [headers,...lines]=csvRows(txt)
 check(headers&&lines.length&&new Set(headers.map(h=>h.trim().toLowerCase())).size===headers.length&&headers.every(k=>k.trim()&&!['__proto__','constructor','prototype'].includes(k)),'Check CSV headers and include at least one row.')
 return {headers,rows:lines.map(r=>r.length===headers.length?Object.fromEntries(headers.map((h,i)=>[h,r[i]])):null)}
}
export function normalize(type,obj,s){
 let x={},numbers=type==='shots'?[...Object.keys(shotFields),'order']:type==='snapshots'?[...Object.keys(metrics),'roundCount']:type==='rounds'?[...Object.keys(roundFields),'holes','firstNear','firstMid','firstFar','ob','water','unplayable','otherPenalty','relative','girPct','fairwayPct','playablePct','savesPct']:[]
 for(let k of templates[type]){
  let v=obj[k];if(v==null||str(v)&&!v.trim())continue
  check(['string','number','boolean'].includes(typeof v),'Invalid '+k)
  if(numbers.includes(k)){
   let t=String(v).trim();if(k.endsWith('Pct')||percentages.includes(k)&&type==='snapshots')t=t.replace(/%$/,'')
   check(/^[-+]?(?:\d+\.?\d*|\.\d+)$/.test(t),'Invalid '+k+' · use a decimal point')
   x[k]=k==='index'&&t.startsWith('+')?-Number(t):Number(t)
  }else if(['normalized','comparable','incomplete'].includes(k)){
   check(/^(true|false|yes|no|1|0)$/i.test(String(v)),'Use yes or no for '+k);x[k]=/^(true|yes|1)$/i.test(String(v))
  }else x[k]=String(v).trim()
 }
 if(type==='shots'){
  let club=s.clubs.find(c=>c.active&&c.name.toLowerCase()===x.club?.toLowerCase())
  check(club,'Match an active club name in Settings');x.clubId=club.id
 }
 validateRow(type,x)
 if(type==='rounds'&&num(x.three))check(3*x.three<=(x.putts??x.score??Infinity),'Three-putt holes require at least three putts each.')
 return x
}
export function identity(type,x){
 if(type==='shots')return JSON.stringify([x.date,x.session,x.order])
 if(type==='rounds')return JSON.stringify([x.kind,x.date,x.course||'',x.holes])
 if(type==='legacy')return x.Timestamp||JSON.stringify([x.Date,x.Type,x.Drill,x.Score])
 return JSON.stringify([x.date,x.source,x.window||''])
}
export const signature=(type,x)=>JSON.stringify(templates[type].map(k=>x[k]??null))
export function preview(s,type,rows,map){
 const retired=new Set(s[type].filter(x=>x.void).map(x=>signature(type,x)))
 let seen=new Set(s[type].filter(x=>!x.void).map(x=>signature(type,x))),keys=new Set(s[type].filter(x=>!x.void).map(x=>identity(type,x)))
 return rows.map((raw,i)=>{
  try{
   check(raw,'Column count differs from header')
   let x=normalize(type,Object.fromEntries(Object.entries(map).map(([k,v])=>[v,raw[k]])),s)
   let key=identity(type,x),sig=signature(type,x),status=seen.has(sig)?'Duplicate':retired.has(sig)||keys.has(key)?'Review':'Ready'
   keys.add(key);seen.add(sig)
   return {i,raw,x,status}
  }catch(e){return {i,raw,status:'Error',error:e.message}}
 })
}
export async function digest(txt){
 const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(txt))
 return Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('')
}
export const counts=s=>Object.fromEntries(stores.map(k=>[k,s[k].length]))
export async function pack(s){
 validateState(s)
 let data=JSON.parse(JSON.stringify(s))
 return {format:'road-to-scratch',version:s.schema,at:new Date().toISOString(),counts:counts(data),hash:await digest(JSON.stringify(data)),data}
}
export async function unpack(txt){
 const b=JSON.parse(txt)
 check(b.format==='road-to-scratch'&&[1,2,3,4,5].includes(b.version)&&b.data?.schema===b.version,'Use a Road to Scratch backup from version 2.0 through 2.8')
 check(b.hash===await digest(JSON.stringify(b.data)),'Checksum mismatch. Keep your current data and try another copy.')
 for(const k of b.version===1?stores.slice(0,-3):b.version===2?stores.slice(0,-1):stores)check(b.counts[k]===b.data[k].length,'Record count mismatch')
 return validateState(migrateAvailability(migrateCoach(b.data)))
}

// A rolling map is a dated observation. Never reconstruct or pool shots from it.
export const summaryKinds=['Bag mapping','Wedge test','Technical practice']
export const summaryMetrics={
 average:['Average carry · yd',0,700],total:['Total · yd',0,700],samples:['Shots',1,100000],
 spread:['Carry SD · yd',0,700],lateral:['Dispersion width · yd',0,1400],
 ...Object.fromEntries(Object.entries(shotFields).filter(([k])=>!['carry','total'].includes(k)).map(([k,label])=>{
  const angle=['path','face','ftp','launch','landing'].includes(k)
  return [k,[label,angle?-180:k==='side'?-700:0,angle?180:k==='spin'?30000:700]]
 }))
}
export function latestMap(state,wedge=false,until=day()){
 const active=new Map(state.clubs.filter(c=>c.active&&(wedge?c.type==='Wedge':c.type!=='Putter')).map(c=>[c.id,c]))
 const rows=new Map()
 for(const x of state.events){
  if(!['Bag mapping','Wedge test','carry report'].includes(x.kind)||x.void||x.date>until||!active.has(x.clubId)||!(x.average>0))continue
  const swing=(wedge?state.profile.swings:['Full']).find(label=>label.toLowerCase()===x.swing.trim().toLowerCase())
  if(!swing)continue
  const key=JSON.stringify([x.clubId,swing]),prev=rows.get(key)
  if(prev&&(prev.date>x.date||prev.date===x.date&&prev.createdAt>x.createdAt))continue
  const c=active.get(x.clubId)
  rows.set(key,{...x,swing,label:c.name+(wedge?' · '+swing:''),type:c.type})
 }
 return Array.from(rows.values()).sort((a,b)=>b.average-a.average)
}
export function mapGaps(rows){
 return rows.slice(1).map((b,i)=>{
  const a=rows[i],yards=a.average-b.average
  const bands=num(a.spread)&&num(b.spread)&&yards<=a.spread+b.spread
  return {a,b,yards,flag:bands?'SD bands overlap':yards<=5?'Close carries':yards>=16?'Test the gap':'—'}
 })
}
export function summaryIdentity(x){
 return JSON.stringify([x.kind,x.date,x.clubId,x.swing.trim().toLowerCase(),x.conditions.trim().toLowerCase()])
}
export const virtualRates=[['gir','girChances','Greens in regulation'],['fairway','fairwayChances','Fairways hit'],['playable','drives','Tee shots in play'],['saves','chances','Scrambling']]
export function virtualLine(x){
 const score=num(x.relative)?(x.relative>0?'+':'')+x.relative+' to par':x.score??'unscored'
 const rates=virtualRates.map(([a,b,title])=>{
  if(num(x[a+'Pct']))return title+' '+x[a+'Pct']+'%'
  if(!num(x[a]))return ''
  return title+' '+x[a]+(x[b]>0?' / '+x[b]+' ('+Math.round(100*x[a]/x[b])+'%)':' recorded')
 })
 return [score,x.settings,x.gimme&&'Gimmes '+x.gimme,...rates].filter(v=>v!==''&&v!=null).join(' · ')
}
