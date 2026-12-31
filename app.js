import {activatePlanner,preference,planModes,optOutOnly,setPreference,selectionGaps,reviewable,previewVisit,approveVisit} from './selection.js'
import {todayModel,blockLabel,hasAttempts,reviewOutcome,pendingPart,freshBlock} from './progress.js'
import {manage,libraryButton,guideCard} from './manage.js'
import {enabled,trace,inventory,retired,shipped,snapshot as scoreSnapshot,describe,scoreLine,split,sameMeasure} from './library.js'
import {outdoorOption,approveOutdoor,reasons,modes,weekdayNumber,checkException,reviseException,occurs,availabilityOn,exceptionDates,availableSlots,effectiveSlot,previewImpact,practiceWindow,checkBooking,moveIssue,suggestMove,approveMove,homeOption,approveHome,replacementVisit,approveReplacement} from './availability.js'
import {tiers,life,visits,drillFor,drillList,coachFor,referenceOK,revision,visitType,coachState,protectedNow,scoped,clubReady,conflictFor,assignmentFits,assignedTo,allowedAt,resolveBlocks,draftConflict,propose,applyProposal} from './instructor.js'
import {skills,places,catalog,findDrill} from './drills.js'
import {focusLimit,uid,record,iso,day,at,shift,monday,inWeek,validDate,weekdays,metrics,percentages,num,sum,mean,median,sd,fmt,metricValue,ordered,byDate,empty,phase,values,lastValue,liveLesson,allocate,results,testKey,assess,ratio,rank,decision,focusSkill,eligible,generate,linked,status,ensureWeek,rebuild,planBlocks,adherence,shotStats,corridor,report} from './engine.js'
import {latestMap,mapGaps,summaryIdentity,summaryMetrics,summaryKinds,virtualRates,virtualLine,shotFields,roundFields,templates,stores,validatePractice,validateRow,validateState,csvText,decode,normalize,identity,signature,preview,digest,counts,pack,unpack} from './data.js'
import {openVault,writeVault,readVault,vaultCurrent} from './vault.js'
import {icon,brand,art,esc,dateLabel,tag,button,ib,card,sub,hint,spacer,row,numbers,field,numeric,note,select,tick,details,table,graph} from './view.js'
import {sources} from './sources.js'
// Production code never fetches a user profile. The local bundler may supply a private first-run seed.
import {sealBackup,openBackup,compareCopies} from './transfer.js'
import {portable,cloudKey,workbookKind,cloudHash,newSalt,sheetClient,nextSync,SyncError} from './cloud.js'
import {canConnect,loadGoogle,authorize,chooseWorkbook,revokeGoogle} from './google.js'
const privateSetup=null
const $=q=>document.querySelector(q),main=$('#main'),modal=$('#dialog')
let s,tab='Today',section='',date=day(),week=monday(date),viewDate=date,toastTimer,busy=false,blocked=false,offline=false,formHandler=null,screenImg=null
let ballFilter='',selectedMetric='index',filterSkill='All',filterPlace='All',filterLevel='All',filterMin='Any',clubFilter='',swingFilter='Full',lieFilter='',normFilter='',selectedReview='',pending=null,staged=null,restoreData=null,activeTest='',activeHistory='All'
const tabs=['Today','Week','Stats','Drills','Log'],statTabs=['Performance','Rounds','TrackMan','Wedges','Tests'],logTabs=['History','Lessons','Reports','Data']
const join=a=>a.join('')
const act=(title,a,id='')=>button(title,a,id,'text')
const primary=(title,a,id='',ic='')=>button(title,a,id,'primary',ic)
const title=(heading,desc='',right='')=>`<div class="between title"><div><h1>${esc(heading)}</h1>${desc?sub(desc):''}</div>${right}</div>`
const buttons=content=>'<div class="wrap">'+content+'</div>'
const stack=content=>'<div class="stack">'+content+'</div>'
const grid=(left,right)=>'<div class="grid">'+stack(left)+stack(right)+'</div>'
const ref=id=>sources[id]?`<a href="${esc(sources[id][2])}" target="_blank" rel="noreferrer">${esc(sources[id][0])}</a>`:'Instructor assignment'
const dateField=(v=date,k='date',label='Date',past=true)=>field(k,label,v,'date','required '+(past?'max="'+day()+'"':''))
const slotBy=id=>s.slots.find(x=>x.id===id)
const weekSlots=w=>availableSlots(s,s.slots.filter(x=>inWeek(x.date,w))).filter(x=>!x.inactiveAlternative).sort(byDate)
const pct=x=>num(x)?Math.round(x*100)+'%':'—'
const download=(name,str,type='application/json')=>{
 const a=document.createElement('a'),url=URL.createObjectURL(new Blob([str],{type}))
 a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),40000)
}
function notify(t){clearTimeout(toastTimer);$('#toast').textContent=t;$('#toast').className='show';toastTimer=setTimeout(()=>$('#toast').className='',3800)}
function closeDialog(){restoreData=null;modal.close();modal.replaceChildren();if(screenImg){URL.revokeObjectURL(screenImg);screenImg=null}formHandler=null}
function show(t,html,handler,submit='Save'){
 if(screenImg){URL.revokeObjectURL(screenImg);screenImg=null}
 formHandler=handler
 modal.innerHTML=`<div class="between heading"><h2 id="dialogtitle">${esc(t)}</h2>${ib('close','Close','close')}</div><div class="inner">${handler?`<form class="fields">${html}<p role="alert" class="err"></p><button class="primary wide submit">${esc(submit)}</button></form>`:html+'<p class="err" role="alert"></p>'}</div>`
 if(!modal.open)modal.showModal()
 else modal.querySelector('.heading button')?.focus({preventScroll:true})
 modal.scrollTop=0
}
function fail(e){
 const msg=e.message||String(e)
 if(modal.open&&modal.querySelector('.err')){modal.querySelector('.err').textContent=msg;modal.querySelector('.err').scrollIntoView({block:'nearest'})}
 else notify(msg)
}
function assert(cond,msg){if(!cond)throw Error(msg)}

async function save(fn,msg='',keep=false,checkpoint=false,draftOnly=false,restore=false){
 if(blocked||busy)throw Error('Wait for storage or reload the page.')
 busy=true
 let next
 try{
  next=draftOnly?{...s,draft:structuredClone(s.draft)}:structuredClone(s)
  fn(next)
  if(draftOnly)validatePractice(next.draft,true)
  else validateState(next)
  try{await writeVault(next,checkpoint,draftOnly,restore?{review:true}:undefined)}catch(err){
   blocked=true;pending=next
   show('Change not saved',hint(err.message+' Your last edit is in memory. Export it before reopening this page.','notice')+spacer+primary('Export recovery copy','emergency'))
   return false
  }
  s=next
  if(syncLink){
   syncDirty=true
   if(restore)restoreReview=true
   afterLocalChange(draftOnly)
  }
  if(!keep){closeDialog();render()}
  if(msg)notify(msg)
  return true
 }finally{busy=false}
}
function go(t,sec=''){
 closeDialog();tab=t;section=sec;week=monday(date);viewDate=date;render()
 window.scrollTo(0,0);main.focus({preventScroll:true})
}

function header(){
 $('#header').innerHTML=`<div class="bar"><div class="brand">${brand}Road to Scratch<small>2.8.1</small></div><nav class="nav" aria-label="Main">${join(tabs.map(t=>`<button data-a="nav" data-id="${t}" class="${t===tab?'on':''}" ${t===tab?'aria-current="page"':''}>${icon(t)}${t}</button>`))}</nav><div class="action"><button class="add" data-a="add" aria-label="Quick log">${icon('add')}<span>Quick log</span></button>${ib('settings','Settings','settings')}</div></div>`
}
function footer(){
 paintCloud()
 $('#foot').innerHTML=`<div class="between wrap"><span>${blocked?'Storage unavailable':privateSetup?'Personal edition · local storage':offline?'Offline ready · this browser':'This browser only'} · ${s.backup?'Backup requested '+esc(s.backup):'No backup exported'}</span>${buttons(act('Backup & restore','data')+act('Guide & research','guide'))}</div>`
}
function render(){
 header()
 let specs=tab==='Stats'?statTabs:logTabs
 if(['Stats','Log'].includes(tab)){
  if(!specs.includes(section))section=specs[0]
  main.innerHTML=title(tab==='Stats'?'Your game':'Practice log',tab==='Stats'?'Measured progress and on-course results.':'Sessions, coaching notes and private records.',tab==='Stats'?primary('Add stats','snapshot','','add'):primary('Add entry','add','','add'))+
  '<div class="tabs">'+join(specs.map(x=>button(x,'section',x,x===section?'on':'').replace('<button ','<button aria-pressed="'+(x===section)+'" ')))+'</div>'+({Performance:performancePage,Rounds:roundPage,TrackMan:trackPage,Wedges:wedgePage,Tests:testPage,History:historyPage,Lessons:lessonsPage,Reports:reportPage,Data:dataPage})[section]()
 }else main.innerHTML=tab==='Week'?weekPage():tab==='Today'?todayPage():drillPage()
 footer();updateTime()
}
function weekStrip(w,active){
 return '<div class="weekstrip">'+join(weekdays.map((name,i)=>{
  let d=shift(w,i),a=availableSlots(s,s.slots.filter(x=>x.date===d)).filter(x=>!x.optional&&status(s,x)!=='excused'),cls=!a.length?(availabilityOn(s,d).rules.length?'unavailable':'none'):a.every(x=>status(s,x)==='done')?'done':a.some(x=>status(s,x)==='missed')?'missed':'mark'
  return `<button data-a="day" data-id="${d}" aria-label="${name} ${d}, ${a.length} planned" class="${d===active?'on':''}"><small>${name.slice(0,3)}</small>${at(d).getDate()}<i class="dot ${cls}"></i></button>`
 }))+'</div>'
}
function slotTitle(x){return x.title}
function slotRow(x,mode='detail'){
 let st=status(s,x)
 return row(slotTitle(x),dateLabel(x.date)+' · '+x.place+' · '+(x.constraint&&x.planned?x.planned+' of '+x.baseMinutes:x.planned||x.baseMinutes)+' min'+(x.optional?' · Optional':'')+(st!=='planned'?' · '+st:''),ib('next','View '+x.title,'slot',x.id),x.place==='Home'?'Putting':x.place)
}
function blockRows(blocks){
 return join(blocks.map((b,i)=>row(b.name,b.skill+(b.score?' · '+b.score:''),buttons(tag(b.min+' min')+ib('next','Instructions for '+b.name,'drill',b.drill)),b.skill)))
}
function weeklyCard(){
 let w=monday(date),a=adherence(s,w,date)
 return card('This week',weekStrip(w,date)+`<div class="between"><strong>${a.minutes} min logged</strong><small>${a.all} planned</small></div><div class="progress"><i style="width:${a.all?Math.min(100,a.capped/a.all*100):0}%"></i></div>`+sub(a.done+' of '+a.slots+' sessions complete · '+a.missed+' missed · '+a.excused+' excused'),act('View plan','nav','Week'))
}

function todayPage(){
 let p=s.profile,l=liveLesson(s,date),slots=weekSlots(monday(date)),pendingSlots=slots.filter(x=>x.date>=date&&!['done','excused','missed'].includes(status(s,x))),x=pendingSlots.find(r=>r.date===date&&!r.optional)||pendingSlots.find(r=>r.date===date),draft=s.draft
 const daily=todayModel(s,date,slots),remaining=x&&pendingPart(linked(s,x.id))
 const finished=daily.visits.length>0&&daily.complete===daily.visits.length,latestPart=daily.visits.flatMap(v=>v.parts).filter(a=>a.complete).at(-1)
 let limits=availabilityOn(s,date),season=phase(p,date),current=lastValue(s,'index'),name=draft?.title||(finished?'Practice complete':'')||x?.title||(limits.off?'Planned day off':'')||(daily.excused.length?'Excused':'Recovery day')
 let assigned=focusSkill(s),top=rank(s,date).find(x=>x.skill===assigned),blocks=draft?.results||(x?planBlocks(s,x):[])
 let hero=`<section class="hero">${art}<div class="kicker"><span class="dot"></span>${draft?(draft.date===date?'Saved practice':'Saved · '+dateLabel(draft.date)):remaining?'Partially complete':x?'Today’s session':'Today’s plan'}</div><h2>${esc(name)}</h2>
 ${finished&&!draft?'<span>'+daily.minutes+' min logged'+(daily.known?' · '+daily.done+' of '+daily.total+' blocks done':'')+'</span>':x||draft?`<div class="flex meta"><span>${icon('time')}${draft?.planned||x?.planned} min</span><span>${icon('pin')}${esc(draft?.place||x?.place)}</span><span>${icon('Drills')}${draft?.date===date&&daily.known&&draft.slot&&daily.visits.some(v=>v.active)||remaining&&daily.known&&!draft?daily.done+' of '+daily.total+' done':blocks.length+' blocks'}</span></div>`:limits.rules.length?'<span>'+esc(limits.label)+' · No catch-up required</span>':'<span>Optional work is always off the clock.</span>'}
 <div class="wrap">${draft?button('Resume practice','resume','','light','play'):finished?button('View summary','summary',latestPart.id,'light'):x?button(remaining?'Review remaining':'Start practice','start',x.id,'light','play'):limits.rules.length?button('Availability','exceptionDay',date,'light'):button('Browse drills','nav','Drills','light','Drills')}${finished&&!draft?button('Extra practice','nav','Drills','ghost'):x&&!draft?button('Adjust','slot',x.id,'ghost','edit'):button('Week','nav','Week','ghost')}</div></section>`
 const next=pendingSlots.filter(a=>a!==x).slice(0,3)
 let agenda=x?.optional&&!draft?card('Optional practice',blockRows(blocks),act('Review','slot',x.id)):''
 let focus=card('Coach’s focus',`<div class="wrap">${tag(l?'Instructor':p.lock!=='Auto'?'Manual priority':top.confidence)}<strong>${esc(l?.title||assigned)}</strong></div>`+spacer+`<p class="drilldesc">${esc(l?l.instructions:top.why)}</p>`+spacer+act(l?'View lesson':'See priorities',l?'lessonView':'priorities',l?.id||''))
 const late=ordered(availableSlots(s,s.slots.filter(x=>x.date>=shift(date,-13)&&x.date<=date)).filter(x=>!x.optional&&status(s,x)==='missed'&&x.date>=shift(date,-13)))[0]
 const goal=card('Road to scratch',`<div class="between"><div><div class="big">${metricValue('index',current)}</div><small>Handicap index</small></div>${icon('arrow')}<div><div class="big">${metricValue('index',p.goal)}</div><small>Season goal</small></div></div>`+numbers([['score','Avg score'],['gir','GIR'],['three','3-putts']].map(([k,label])=>[metricValue(k,lastValue(s,k)),label]))+sub('Latest recorded figures · '+p.end),act('Stats','nav','Stats'))
 let latest=ordered(s.sessions.filter(z=>!z.void))[0],passed=assess(s).find(x=>(!s.library||x.current)&&x.pass&&!x.list[0].lessonId)
 return `<div class="between title"><div><div class="eyebrow">${dateLabel(date,{weekday:'long',month:'long',day:'numeric'})}</div><h1>${new Date().getHours()<12?'Good morning':new Date().getHours()<17?'Good afternoon':'Good evening'}${p.name?', '+esc(p.name):''}</h1></div><span class="tag">${icon(season==='Winter'?'winter':'flag')}${season} ${season==='Winter'?'training':'phase'}</span></div>`+
 grid(hero+todayProgress(daily)+(limits.rules.length?card('Today’s availability',availabilityLabel(date)+sub('Only eligible minutes count toward your targets.')+join(slots.filter(y=>y.date===date&&y.exceptionIds&&!y.planned).map(y=>slotRow(y))),act('Manage','exceptions')):'')+(needCoach().length?card('Instructor review due',hint('Check '+needCoach().map(p=>p.title).join(', ')+'. Your protected changes are still in effect.')+act('Review priorities','coachLog')):'')+(late?card('Missed practice',slotRow(late)+spacer+act('Review a new time','move',late.id)):'')+agenda+card('Up next',next.length?join(next.map(x=>slotRow(x))):sub('No more commitments this week. Choose a drill or plan ahead.'),act('Add session','plan',date))+(latest?card('Latest result',row(latest.title,latest.minutes+' min · '+dateLabel(latest.date),act('Summary','summary',latest.id))+(passed?spacer+hint(s.library?passed.list[0].name+' · Improved median. Vary once, then return to the reference.':'Two passes · '+passed.list[0].name+'. Try one harder variation.'):'') ):''),
 weeklyCard()+(s.priorities.some(p=>p.state==='Active')?coachSummary():focus)+goal+goalCard()+
 (s.custom.some(d=>!d.archived&&d.auto&&(!s.library?.planner||preference(s,d).mode!=='Manual only'))&&!s.priorities.some(p=>p.state==='Active')?card('Custom practice',sub('Your library can contribute to upcoming plans. Review the proposed minutes.')+act('Review plan','propose')):'')+
 (s.sessions.length&&(!s.backup||s.backup<=shift(date,-7))?card('Protect your progress',sub('Keep a full JSON backup outside this browser. Check your download after exporting.')+act('Backup & restore','data')):''))
}

function weekPage(){
 let a=adherence(s,week),v=weekSlots(week),p=s.profile
 return title('Your week',dateLabel(week,{month:'short',day:'numeric'})+' – '+dateLabel(shift(week,6),{month:'short',day:'numeric',year:'numeric'}),buttons(ib('prev','Previous week','week','-7')+act('This week','week','0')+ib('next','Next week','week','7')))+
 grid(card('Schedule',weekStrip(week,viewDate)+buttons(button('Add exception','exceptionNew',viewDate<date?date:viewDate,'soft','add')+act('Manage','exceptions'))+join(weekdays.map((n,i)=>{
  let d=shift(week,i),xs=v.filter(x=>x.date===d),league=i===6&&['Scoring','Pressure','Transition'].includes(phase(p,d))
  return `<div class="row" id="d${d}"><div class="grow"><div class="between"><div class="wrap"><strong>${n} · ${at(d).getDate()}</strong>${d===date?tag('Today'):''}${d===viewDate?tag('Selected'):''}</div>${ib('add','Plan '+d,'plan',d)}</div>${availabilityLabel(d)}${league&&!availabilityOn(s,d).off?sub('Sunday league · use TheGrint · optional review'):''}${xs.length?join(xs.map(x=>slotRow(x))):sub(availabilityOn(s,d).off?'Excused · no practice expected':'Open · recovery or optional practice')}</div></div>`
 })),act('Availability','availability')),exceptionCard(v)+selectionPanel()+card('Commitments',numbers([[a.all,'Planned min'],[a.minutes,'Actual min'],[pct(a.completion),'Due completed']])+sub(a.done+' of '+a.due+' due sessions complete · '+pct(a.time)+' time adherence · '+a.excused+' excused · '+a.missed+' missed. Optional and excused slots stay outside the denominator.')+spacer+buttons(primary(week>monday(date)?'Current week report':'Weekly report','review',week)+act('Priorities','priorities')))+card('Instructor & custom drills',sub('Preview the next 14 days at '+s.profile.share+'% maximum per visit.')+buttons(act('Review plan','propose',week>date?week:date)+act('Lessons','coachLog')))+card('Schedule changes',sub('Nothing moves without your approval. Open a session to change venue, excuse it or choose another day.')+join(v.filter(x=>status(s,x)==='missed').map(x=>row(x.title,dateLabel(x.date),act('Reschedule','move',x.id))))+join(s.events.filter(e=>e.kind==='move'&&inWeek(e.date,week)).map(e=>row('Moved from '+e.from,e.date))))+card('Course routines',sub('Optional. No penalty for skipping either routine.')+buttons(act('Warm-up','drill','pre')+act('Review','drill','post'))))
}

function drillPage(){
 let items=drillList(s).filter(d=>(filterSkill==='All'||d.skill===filterSkill)&&(filterPlace==='All'||d.places.includes(filterPlace))&&(filterLevel==='All'||d.level==filterLevel)&&(filterMin==='Any'||d.min<=Number(filterMin)))
 return title('Drill library','Choose a task that fits your time, facility and bag.',buttons(libraryButton(s)+plannerDoor()+primary('New drill','custom')+act('My drills','myDrills')))+`<div class="filters">${select('skill','Skill',['All',...skills],filterSkill,'data-filter')+select('place','Facility',['All',...places],filterPlace,'data-filter')+select('level','Level',['All',['1','Foundation'],['2','Transfer'],['3','Pressure'],['4','Level 4'],['5','Level 5']],filterLevel,'data-filter')+select('min','Max minutes',['Any',10,15,20,30],filterMin,'data-filter')}</div>`+
 (items.length?'<div class="cards">'+join(items.map(d=>card('',`<div class="between">${tag(d.skill)+(d.custom?tag(d.source):'')}<small>${d.min} min · L${d.level}</small></div><h3>${esc(d.name)}</h3><p class="grow drilldesc">${esc(d.why)}</p>${sub(d.kit+' · '+d.places.join(' / '))}${button('View drill','drill',d.id,'soft wide','arrow')}`)))+'</div>':hint('No drills match these filters. Try another facility or duration.'))
}
function instructions(d){
 return guideCard(d)+`<div class="steps">${join(d.steps.map((t,i)=>`<div class="start"><b>${i+1}</b><p>${esc(t)}</p></div>`))}</div>`+guideCard(d,true)
}
function drillDetail(id){
 if(id==='lesson'){let l=liveLesson(s,date);return l?lessonView(l.id):show('Lesson',sub('View the protected assignment in your plan.'))}
 let d=drillFor(s,id),ok=eligible(s,d),lesson=liveLesson(s,date)
 if(d.custom)return customView(d)
 const block=conflictFor(s,soloSlot(d,d.places[0]),d)
 show(d.name,(block?hint('Instructor override · '+block.title+'. This drill is held when it conflicts with the selected scope.','notice')+spacer:'')+buttons(tag(d.skill)+tag(d.min+' min')+tag('Level '+d.level))+spacer+hint(d.why)+sub(d.kit)+instructions(d)+
 (d.protocol?sub('Next · '+d.harder)+spacer+button('Manage drill','lib-item',id)+(s.library.planner?act('Selection','pickPref',id):'')+spacer:sub(d.score?'Measure · '+d.score+' · '+s.profile.pass+'% challenge. Retest on a different day.':'Unscored activity.')+sub('Next · '+d.harder)+spacer+ref(d.ref)+spacer)+
 (ok?select('place','Practice location',d.places)+spacer+primary('Start drill','solo',id,'play'):hint('Required equipment is unavailable. Update your bag or select an alternative.'))+spacer+
 (lesson?hint('Active lesson · '+lesson.title+'. Follow its restrictions.'): '')+act('Alternative · '+drillFor(s,d.alt).name,'drill',d.alt))
}
function slotView(id){
 let x=effectiveSlot(s,slotBy(id)),st=status(s,x),isDone=st==='done'
 let last=linked(s,id).at(-1)
 if(x.selection&&x.status==='excused'&&slotBy(id)?.status==='planned'&&x.planned&&x.blocks.every(b=>b.reserve))return show(x.title,hint(x.reason)+buttons((reviewable(s,slotBy(id),date)&&s.library?.planner?.enabled?act('Compare','comparePicks',id):'')+act('Review availability','exceptionDay',x.date)+act('Keep excused','close')))
 if(x.exceptionIds&&!x.planned){
  return show(x.title,buttons(tag('Excused')+tag(x.place)+tag(x.baseMinutes+' min removed'))+spacer+
   hint(x.constraint+'. Excluded from compliance. No replacement is required.')+
   scheduleAlternatives(x)+buttons(act('Review availability','exceptionDay',x.date)+act('Keep excused','close')))
 }
 show(x.title,buttons(tag(dateLabel(x.date))+tag(x.place)+tag(x.planned+' min')+tag(st))+spacer+
 (isDone?historyBlocks(last):slotExplanation(x)+blockRows(planBlocks(s,x)))+spacer+
 (last?act('Saved result','summary',last.id)+spacer:'')+
 (isDone?'':st==='excused'?(x.recoveredBy||x.substituteFor?sub(x.reason):primary('Restore commitment','reinstate',id)):buttons((x.date===date?primary('Start practice','start',id,'play'):'')+(x.date<=date?button('Log result','manual',id):'')+(x.date>=date&&!x.optional?button('Check readiness','readiness',id):'')+(x.substituteFor?button('Skip optional practice','excuse',id):button('Move','move',id)+button('Edit plan','editSlot',id)+button('Excuse','excuse',id)+button('Mark missed','miss',id)))))
}

function planForm(d,id=''){
 let x=effectiveSlot(s,slotBy(id)),options=drillList(s).filter(k=>eligible(s,k)).map(k=>[k.id,k.name])
 show(id?'Edit session':'Plan a session',dateField(d,'date','Day',false)+select('place','Facility',places,x?.place)+field('title','Session title',x?.title||'','text','placeholder="Defaults to the drill name"','full')+numeric('min','Minutes',x?.planned||30,1,300,1,'required')+
 select('drill','Drill',[...(x?[['keep','Keep all blocks']]:[]),...options],x?'keep':'line')+select('club','Visit club',clubChoices(),x?.club)+tick('optional','Optional · exclude from commitments',x?.optional)+hint('Warm-up and reflection routines are always optional. Choose a matching drill and venue. Changing a multi-block visit to one drill replaces only this plan.'),async f=>{
  let old=x&&structuredClone(slotBy(id)),blocks
  if(f.drill==='keep'){
   let mins=allocate(+f.min,x.blocks.map(b=>b.min))
   blocks=x.blocks.map((b,i)=>({...b,min:mins[i]})).filter(b=>b.min>0)
  }else blocks=[{drill:f.drill,min:+f.min}]
  const incompatible=blocks.map(b=>drillFor(s,b.drill)).find(d=>!d.places.includes(f.place))
  if(incompatible)throw Error('Choose a compatible location. '+incompatible.name+' uses '+incompatible.places.join(' or '))
  if(f.drill!=='keep'){
   const drill=drillFor(s,f.drill)
   assert(allowedAt(s,{id,date:f.date,club:f.club,place:f.place,blocks,planned:+f.min},drill),'Check the selected club, equipment or instructor restrictions.')
  }
  assert(!id||!linked(s,id).length,'A recorded practice cannot be edited as a future plan.')
  checkBooking(s,f.date,f.place,+f.min,id)
  if(old&&old.date!==f.date){
   const issue=moveIssue(s,{...old,place:f.place,planned:+f.min},f.date,date)
   assert(!issue,issue)
  }
  assert(!id||s.draft?.slot!==id,'Finish the current session before editing its plan.')
  await save(n=>{
   ensureWeek(n,f.date)
   let patch={date:f.date,club:f.club,alloc:f.drill==='keep'?(x?.alloc||[]):[],title:f.title.trim()||drillFor(s,blocks[0].drill).name,planned:+f.min,place:f.place,blocks,optional:!!f.optional||blocks.every(b=>['pre','post'].includes(b.drill)),status:'planned',manual:true}
   if(old){if(f.drill!=='keep')delete n.slots.find(a=>a.id===id).selection;Object.assign(n.slots.find(a=>a.id===id),patch);n.events.push(record({kind:f.date!==old.date?'move':'edit',slot:id,from:old.date,date:f.date,old}))}
   else n.slots.push(record(patch))
  },'Plan saved')
 },'Save plan')
}
// Schedule exceptions are first-class calendar rules. Preview uses the same
// projection as Today, Week, adherence and instructor proposals.
const ruleBy=id=>s.exceptions.find(x=>x.id===id)
const ruleName=r=>modes.find(([key])=>key===r.mode)[1]
const ruleDetail=r=>[ruleName(r),r.cap!==null?r.cap+' min per day':'',r.closed.length?'Closed · '+r.closed.join(', '):''].filter(Boolean).join(' · ')
function exceptionsPanel(){
 const current=s.exceptions.filter(r=>!r.stop&&(!r.end||r.end>=date)).sort((a,b)=>a.start.localeCompare(b.start))
 const older=s.exceptions.filter(r=>!current.includes(r))
 const renderRule=r=>row(r.reason+' · '+ruleName(r),exceptionDates(r)+(r.stop?' · Ended':'')+(r.skip.length?' · '+r.skip.length+' skipped':''),act('View','exceptionDetail',r.id))
 show('Availability & exceptions',
  hint('Use one date, an inclusive range or a recurring pattern. Shortened and excused time stays off your compliance target.')+spacer+
  buttons(primary('Add exception','exceptionNew',viewDate<date?date:viewDate,'add')+act('Regular week','availability'))+spacer+
  '<h3>Active & upcoming</h3>'+(current.length?join(current.map(renderRule)):sub('No exceptions yet. Your regular schedule applies.'))+
  (older.length?details('Past exceptions · '+older.length,join(older.map(renderRule))):''))
}
function exceptionDetail(id){
 const r=ruleBy(id),past=r.stop||r.end&&r.end<date
 const days=r.skip.filter(d=>d>=date).sort()
 show(r.reason,buttons(tag(ruleName(r))+tag(r.stop?'Ended':past?'Past':occurs(r,date)?'Applies today':'Scheduled'))+spacer+
  hint(exceptionDates(r))+spacer+sub(ruleDetail(r))+
  (r.note?sub(r.note):'')+spacer+
  (past?sub('Past availability remains in your log.'):buttons(primary('Edit','exceptionEdit',id)+button('End from today','exceptionStop',id)))+
  (r.every&&!past?spacer+button('Skip one date','skipDay',id)+join(days.map(d=>row(d,'Regular availability resumes for this rule.',act('Reapply','unskip',id+'|'+d)))):'')+
  (r.history.length?details('Prior versions · '+r.history.length,join(r.history.slice().reverse().map(h=>row('Changed '+h.effective,exceptionDates(h.before)+' · '+ruleDetail(h.before))))):'')+spacer+
  act('All exceptions','exceptions'))
}
function exceptionForm(when=date,original=null,working=null){
 const r=working||original||{start:when,end:when,reason:'Travel',mode:'off',cap:null,days:[weekdayNumber(when)],closed:[],every:0,note:''}
 const type=r.every?'weekly':r.start===r.end?'single':'range'
 show(original?'Edit exception':'Add exception',
  select('reason','Reason',reasons,r.reason)+select('pattern','When',[['single','One day'],['range','Date range'],['weekly','Recurring']],type)+
  field('start','Start date',r.start,'date','required')+field('end','End date',r.end,'date')+
  '<div class="full" id="recurrence">'+select('every','Repeat',Array.from({length:12},(_,i)=>[i+1,i?'Every '+(i+1)+' weeks':'Weekly']),r.every||1)+
  '<fieldset class="weekPick"><legend>Repeat on</legend><div>'+join(weekdays.map((v,i)=>'<label><input type="checkbox" name="day'+i+'" '+(r.days.includes(i)?'checked':'')+' aria-label="'+v+'"><span>'+v.slice(0,3)+'</span></label>'))+'</div></fieldset>'+sub('Weeks start on Monday. Leave the end date blank to continue until stopped.')+'</div>'+
  select('mode','Practice availability',modes,r.mode,'','full')+numeric('cap','Daily minutes',r.cap??'',1,600,1)+
  '<div class="full" id="closings"><h3>Unavailable facilities</h3><div class="fields">'+join(places.map((v,i)=>'<label class="check"><input type="checkbox" name="venue'+i+'" '+(r.closed.includes(v)?'checked':'')+'>'+esc(v)+'</label>'))+'</div></div>'+
  note('note','Private note · optional',r.note)+
  hint('Limits apply across the whole day. Overlaps use the tightest limit and all closures. Your reason and note stay out of weekly reports.')+
  (original?sub('Edits apply from today forward. Earlier dates keep the previous rule.'):''),
  f=>{
   const every=f.pattern==='weekly'?+f.every:0
   const patch={reason:f.reason,mode:f.mode,start:f.start,end:f.pattern==='single'?f.start:f.end||'',every,
    days:every?weekdays.map((_,i)=>i).filter(i=>f['day'+i]):[],
    cap:f.mode!=='off'&&f.cap?+f.cap:null,
    closed:['closed','limit'].includes(f.mode)?places.filter((_,i)=>f['venue'+i]):[],
    note:f.note,skip:every?(r.skip||[]):[],stop:''}
   if(original)assert(!patch.end||patch.end>=date,'Choose today or a future end date. Use End from today to retire the rule.')
   checkException(patch)
   previewRule(original,patch,'save')
  },'Preview impact')
 const input=k=>modal.querySelector('[name="'+k+'"]')
 const update=()=>{
  const pattern=input('pattern').value,mode=input('mode').value
  $('#recurrence').hidden=pattern!=='weekly'
  input('end').parentNode.hidden=pattern==='single'
  input('end').disabled=pattern==='single'
  input('end').required=pattern==='range'
  input('cap').parentNode.hidden=mode==='off'
  input('cap').disabled=mode==='off'
  input('cap').required=mode==='limit'
  input('cap').parentNode.firstChild.textContent=mode==='limit'?'Total minutes per day':'Minutes per day · optional'
  input('cap').parentNode.classList.add('full')
  $('#closings').hidden=!['closed','limit'].includes(mode)
 }
 input('mode').onchange=update
 input('pattern').onchange=()=>{
  if(input('pattern').value==='weekly'&&input('end').value===input('start').value)input('end').value=''
  update()
 }
 let pickedDays=!!r.every
 weekdays.forEach((_,i)=>input('day'+i).onchange=()=>{pickedDays=true})
 input('start').onchange=()=>{
  if(validDate(input('start').value)&&!pickedDays)weekdays.forEach((_,i)=>input('day'+i).checked=weekdayNumber(input('start').value)===i)
 }
 update()
}
let editPreview=null
function previewRule(old,patch,kind){
 const candidate=old?{...old,...patch}:record({...patch,history:[]})
 checkException(candidate)
 const change=n=>{
  if(old){const {changedDay,...edit}=patch;reviseException(n,old.id,edit,date)}
  else n.exceptions.push(candidate)
 }
 const next={...s,exceptions:structuredClone(s.exceptions)}
 change(next)
 const basis=old?{...candidate,start:old.start<candidate.start?old.start:candidate.start,every:Math.max(old.every,candidate.every)}:candidate
 const previewFrom=patch.changedDay||(!old?candidate.start:'')
 const result=previewImpact(s,next,{...basis,previewFrom},date)
 const removed=result.rows.filter(v=>v.b.status==='excused').length
 const reduced=result.rows.filter(v=>v.b.planned&&v.b.planned<v.a.planned).length
 const restored=result.rows.filter(v=>v.b.planned>v.a.planned).length
 editPreview={old,candidate}
 const label=x=>x.status==='excused'?'Excused':x.planned+' min'
 const buttonName=({stop:'End from today',skip:'Skip this date',unskip:'Reapply rule',save:'Save exception'})[kind]
 show('Review availability',hint(candidate.reason+' · '+ruleDetail(candidate))+
  sub(exceptionDates(candidate))+
  (kind!=='save'?hint(kind==='stop'?'Regular availability resumes today unless another rule applies.':buttonName+' · '+patch.changedDay,'notice'):'')+
  (candidate.start<date&&!old?hint('This also affects past dates in the range. Completed practice records are preserved.','notice'):'')+
  '<div class="full">'+numbers([[removed,'Excused'],[reduced,'Shortened'],[restored,'Increased']])+
  sub('Preview · '+result.from+' – '+result.until+'. The rule applies to its entire date range.')+
  (result.rows.length?table(['Visit','Before','After'],result.rows.map(({a,b})=>[dateLabel(a.date)+' · '+a.title,label(a),label(b)])):sub('No change to planned visits in this window.'))+'</div>'+
  (s.draft&&result.rows.some(z=>z.a.id===s.draft.slot)?hint('A saved practice is affected. Its draft and results will be retained.','notice'):'')+
  (result.rows.some(z=>z.b.heldAllocation||z.a.alloc?.length&&!z.b.planned)?hint('An approved assignment may need review. Your instructor priorities remain active.','notice'):'')+
  sub('Nothing moves to another day. You can review available alternatives after saving.')+
  buttons((kind==='save'?act('Back to edit','exceptionBack'):'')+act('Cancel','close')),async()=>{
   const ok=await save(n=>{
    change(n)
    n.events.push(record({date,kind:'availability',rule:candidate.id,reason:buttonName+' · '+exceptionDates(candidate)}))
   },'Availability updated')
   if(ok){
    editPreview=null
    const focus=patch.changedDay||result.rows.find(y=>y.a.date>=date)?.a.date||((candidate.start>=date&&kind==='save')?candidate.start:date)
    await action('day',focus)
    window.scrollTo(0,0)
   }
  },buttonName)
}
function skipOccurrence(id,when=''){
 const r=ruleBy(id)
 if(when)return previewRule(r,{skip:r.skip.filter(d=>d!==when),changedDay:when},'unskip')
 let first=date<r.start?r.start:date
 for(let i=0;i<90&&!occurs(r,first);i++)first=shift(first,1)
 show('Skip a recurrence',hint('Remove this restriction for one occurrence. Overlapping exceptions will still apply.')+
  field('date','Date',first,'date','min="'+date+'" required','full'),f=>{
   assert(occurs(r,f.date),'Select a date this recurring rule covers.')
   previewRule(r,{skip:[...r.skip,f.date],changedDay:f.date},'skip')
  },'Preview change')
}
function availabilityLabel(d){
 const a=availabilityOn(s,d)
 if(!a.rules.length)return ''
 return '<div class="availabilityLine">'+button(a.label,'exceptionDay',d,'soft')+'</div>'
}
function dayRestrictions(d){
 const a=availabilityOn(s,d)
 show(dateLabel(d),hint(a.label)+join(a.rules.map(r=>row(r.reason,ruleDetail(r),act('Review','exceptionDetail',r.id))))+spacer+buttons(button('Another exception','exceptionNew',d)+act('All exceptions','exceptions')))
}
function exceptionCard(slots){
 const impacted=slots.filter(x=>x.exceptionIds&&!x.optional&&!x.recoveredBy)
 return card('Availability & exceptions',
  (impacted.length?sub('Affected this week · '+impacted.length+(impacted.length===1?' visit.':' visits.')+' No makeup minutes added.')+join(impacted.map(x=>row(x.title,dateLabel(x.date)+' · '+(x.planned?x.planned+' min available':'Excused'),act('Options','slot',x.id)))):sub('Block time, set a daily limit or close a practice facility.'))+
  spacer+buttons(button('Add exception','exceptionNew',viewDate<date?date:viewDate,'soft','add')+act('Manage','exceptions')))
}
function scheduleAlternatives(x){
 if(s.slots.some(y=>y.substituteFor===x.id))return hint('You approved an optional alternative. The original stays excused.')
 if(x.optional||x.recoveredBy||linked(s,x.id).length||s.draft?.slot===x.id)return ''
 const home=homeOption(s,x,date),raw=slotBy(x.id)
 const alt=replacementVisit(s,raw,date),outside=outdoorOption(s,x,date)
 return '<section class="coachTile"><h3>Optional adjustments</h3>'+
  sub('Stay excused, or choose one change. No catch-up work is required.')+
  (outside?button('Review '+outside.place+' alternative','outdoorOption',x.id):'')+(home?button('Review '+home.planned+' min at home','homeAlternative',x.id):'')+
  (alt?button('Review replacing '+dateLabel(alt.date)+' practice','replaceVisit',x.id):'')+
  act('Look for another day','move',x.id)+'</section>'
}
function reviewHome(id){
 const home=homeOption(s,effectiveSlot(s,slotBy(id)),date)
 assert(home,'Home option is unavailable.')
 show('Optional home practice',hint('Your original visit stays excused. Skipping this alternative carries no penalty.')+
   sub(dateLabel(home.date)+' · '+home.planned+' min at home')+'<div class="full">'+blockRows(planBlocks(s,home))+'</div>',
   ()=>save(n=>approveHome(n,id,date),'Optional home visit added'),'Approve home practice')
}
function reviewReplacement(id){
 const x=slotBy(id),target=replacementVisit(s,x,date)
 assert(target,'No compatible replacement in the next two weeks.')
 show('Replace a visit',hint('This moves the original practice into an existing time window. The displaced practice will be excused. No extra visits are due.')+
  '<div class="full">'+row('Instead of '+target.title,dateLabel(target.date)+' · '+target.place+' · '+target.planned+' min')+
  row('Use '+x.title,dateLabel(target.date)+' · '+x.place+' · '+x.planned+' min')+'</div>'+
  tick('confirm','I approve replacing the scheduled visit.'),f=>{
   assert(f.confirm,'Confirm the replacement first.')
   return save(n=>approveReplacement(n,id,target.date,date),'Replacement approved')
  },'Approve replacement')
}
function moveForm(id){
 const x=slotBy(id),alt=suggestMove(s,x,date),target=replacementVisit(s,x,date)
 show('Review new time',hint(x.title+' · '+x.planned+' min at '+x.place+'. The previous date stays in your log.')+
  sub(alt?'Suggested open date · '+dateLabel(alt):'No open date fits the regular schedule in the next 14 days. Keep the original status or enter a date when you have confirmed access.')+
  (target?buttons(button('Review replacing '+dateLabel(target.date)+' practice','replaceVisit',id)):'')+
  field('date','Proposed day',alt,'date','min="'+date+'" required','full')+'<p id="overlap" role="status"></p>',async f=>{
   await save(n=>approveMove(n,id,f.date,date),'Move approved')
  },'Approve move')
 const input=modal.querySelector('[name=date]')
 const update=()=>{$('#overlap').textContent=input.value?moveIssue(s,x,input.value,date)||'No overlap. Confirm the time and facility are available.':''}
 input.onchange=update;update()
}

function readiness(id){
 const x=effectiveSlot(s,slotBy(id))
 show('Check readiness',details('Optional personal readings',sub('Use 1 for low and 5 for high. Record only what you know. Readings are saved on Continue for today, even if you cancel a proposed schedule change. They do not prescribe training.')+['Energy','Focus','Soreness'].map(k=>numeric(k.toLowerCase(),k+' · 1–5','',1,5,1)).join('')+numeric('recovery','Bevel recovery %','',0,100,1))+select('mode','Today’s choice',[['keep','Ready · keep plan'],['reduce','Fatigued · shorten'],['rest','Rest · excuse session'],['move','Conflict · propose new date']],'keep','','full')+
 numeric('minutes','Shortened minutes',Math.max(1,Math.floor(x.planned*2/3)),1,x.planned,1)+hint('If practice is unsafe, stop and choose rest. A shortened session retains the plan’s proportions and excludes removed minutes from adherence.'),async f=>{
   const readings=Object.fromEntries(['energy','focus','soreness','recovery'].filter(k=>f[k]).map(k=>[k,+f[k]]))
   if(f.mode==='reduce')assert(+f.minutes>0&&+f.minutes<x.planned&&!linked(s,id).length&&s.draft?.slot!==id,'Choose a shorter duration for an unstarted practice.')
   if(Object.keys(readings).length){
    const ok=await save(n=>{
     const old=n.events.find(v=>v.kind==='readiness'&&v.date===date&&!v.void)
     if(old)old.void=true
     n.events.push(record({kind:'readiness',date,energy:old?.energy,focus:old?.focus,soreness:old?.soreness,recovery:old?.recovery,...readings}))
    },'Today’s readings saved',true)
    if(!ok)return
    render()
   }
   if(f.mode==='rest')return excuse(id)
   if(f.mode==='move')return moveForm(id)
   if(f.mode==='keep')return slotView(id)
   assert(+f.minutes>0&&+f.minutes<x.planned,'Enter a shorter positive duration.')
   assert(s.draft?.slot!==id&&!linked(s,id).length,'Finish the current practice first.')
   await save(n=>{
    const slot=n.slots.find(a=>a.id===id),mins=allocate(+f.minutes,x.blocks.map(b=>b.min))
    n.events.push(record({date,kind:'shorten',slot:id,old:x,minutes:+f.minutes}))
    Object.assign(slot,{planned:+f.minutes,manual:true,blocks:x.blocks.map((b,i)=>({...b,min:mins[i]})).filter(b=>b.min)})
   },'Shorter session approved')
 },'Continue')
}
function excuse(id){
 show('Excuse this practice',select('reason','Reason',['Schedule conflict','Fatigue','Illness','Injury','Facility unavailable','Other'],'','','full')+hint('This removes the commitment from adherence. The original slot remains visible.'),f=>save(n=>{Object.assign(n.slots.find(x=>x.id===id),{status:'excused',manual:true,reason:f.reason});n.events.push(record({kind:'excuse',date,slot:id,reason:f.reason}))},'Session excused'),'Confirm excuse')
}

function startSession(x,solo=false,approved=false,fill=''){
 if(s.draft)return show('Session already open',hint('Your current practice is saved. Resume or finish it first.')+spacer+primary('Resume practice','resume'))
 if(solo)checkBooking(s,date,x.place,x.planned)
 else {
  x=effectiveSlot(s,x)
  if(x.status==='excused'||status(s,x)==='done')return slotView(x.id)
  const part=pendingPart(linked(s,x.id))
  if(part)return continuePart(x,part)
 }
 let blocks=planBlocks(s,x)
 if(s.library){
  const plan=resolveBlocks(s,x)
  const alternatives=plan.unresolved&&!solo?drillList(s).filter(d=>!['pre','post','warm','review','flight','choice'].includes(d.id)&&!d.derived&&!s.priorities.some(p=>p.drillId===d.id)&&!blocks.some(b=>b.drill===d.id)&&d.min<=plan.unresolved&&allowedAt(s,x,d)):[]
  if(fill){
   const chosen=alternatives.find(d=>d.id===fill)
   assert(chosen,'Review the replacement again.')
   const fillBlock=resolveBlocks(s,{...x,manual:true,blocks:[{drill:chosen.id,min:chosen.min}],category:visitType(x)},[]).blocks[0]
   assert(fillBlock&&!fillBlock.held&&!fillBlock.lessonId,'Review the selected alternative.')
   const index=blocks.findIndex(b=>b.drill==='review')
   blocks.splice(index<0?blocks.length:index,0,{...fillBlock,reason:'One-visit alternative approved at start.'})
  }
  if(solo&&(!blocks.length||blocks[0].held))return show('Protected practice',hint(plan.warnings.join(' ')||'Review equipment or instructor scope.'))
  if(!approved&&(plan.warnings.length||blocks.some(b=>['TrackMan','Range','Green','Short area'].includes(x.place)&&b.skill!=='Strategy'||b.drill==='flight'||b.reason))){
   const total=sum(blocks.map(b=>b.min))
   return show('Check this practice',hint(plan.warnings.join(' ')||'Confirm space, equipment and any required measurements. Log unmeasured work as practice only.')+
    blockRows(blocks)+sub('Available '+x.planned+' min · proposed '+total+' min · held '+plan.unresolved+' min. Only actual time counts. Your instructor’s directions take precedence.')+
    (alternatives.length?select('fill','Use held minutes for an alternative',[['','Keep shorter visit'],...alternatives.map(d=>[d.id,d.name+' · '+d.min+' min → '+(d.min+total)+' min visit'])],'','','full')+sub('One visit only. The unused balance is excused if you complete the approved visit.'):'')+
    (total||alternatives.length?tick('ready','I have a safe facility and the listed equipment. Height tests require instructor approval. I accept these activities and any shorter commitment.'):'')+
    buttons((x.id?act('Review visit','slot',x.id)+(!linked(s,x.id).length?act('Excuse','excuse',x.id):''):'')+act('Instructor balance','propose')+libraryButton(s)),
    total||alternatives.length?f=>{assert(f.ready,'Check the setup and approve this visit.');assert(total||f.fill,'Choose an alternative or excuse this visit.');return startSession(x,solo,true,f.fill)}:null,'Start approved practice')
  }
  if(!blocks.length)return
 }
 if(solo&&blocks[0].held)return show('Protected practice',hint(blocks[0].reason+' Select a compatible activity or review your priority.')+buttons(act('View priorities','coachLog')+act('Browse drills','nav','Drills')))
 let draft=record({slot:solo?null:x.id,title:solo&&blocks[0].lessonId?blocks[0].name:x.title,date,place:x.place,planned:s.library?sum(blocks.map(b=>b.min)):x.planned,step:0,elapsed:0,started:Date.now(),results:blocks.map((b,blockIndex)=>({...b,blockIndex,blockState:'open',elapsed:0,undo:[],notes:''}))})
 return save(n=>{n.draft=draft},'',true).then(ok=>{if(ok){closeDialog();practice();window.scrollTo(0,0)}})
}
function soloSlot(d,place){return {title:d.name,place,planned:d.min,blocks:[{drill:d.id,min:d.min}],date,optional:['pre','post'].includes(d.id)}}
const seconds=d=>d.elapsed+(d.started?Math.max(0,Date.now()-d.started)/1000:0)
const timeText=t=>String(Math.floor(t/60)).padStart(2,'0')+':'+String(Math.floor(t%60)).padStart(2,'0')
function updateTime(){
 if(!$('#timer')||!s?.draft)return
 let a=s.draft,r=a.results[a.step],used=r.elapsed+seconds(a)-a.elapsed,left=r.min*60-used
 $('#timer').textContent=(left<0?'+':'')+timeText(Math.abs(left))
 $('#elapsed').textContent=timeText(seconds(a))+' elapsed · '+(left<=0?'Block time reached':a.started?'Running':'Paused')
}
function tickClock(d){
 let value=seconds(d);d.results[d.step].elapsed+=value-d.elapsed;d.elapsed=value
 if(d.started)d.started=Date.now()
}
function touchDraft(d){
 if(!$('#timer'))return
 const r=d.results[d.step]
 for(let k of ['setup','notes','level','conditions','clubId','role','severe']){let el=$('#session-'+k);if(el)r[k]=k==='level'?+el.value:k==='severe'?(el.value===''?null:Math.max(0,Math.trunc(+el.value))):el.value}
 if(r.protocol)r.clubLabel=nameOfClub(r.clubId)||''
}
// Serialize scoring and note edits. Re-read the current draft inside each queued transaction.
let draftQueue=Promise.resolve()
function draftChange(fn,paint=true){
 const copy=s.draft?structuredClone(s.draft):null
 if(!copy)return Promise.resolve()
 touchDraft(copy)
 draftQueue=draftQueue.then(async()=>{
  if(!s.draft||s.draft.id!==copy.id||blocked)return
  const ok=await save(n=>{
   const d=n.draft,r=d.results[copy.step],v=copy.results[copy.step]
   if(r){r.setup=v.setup;r.notes=v.notes;r.level=v.level;if(v.protocol)for(const k of ['conditions','clubId','clubLabel','role','severe'])r[k]=v[k]}
   if(fn){tickClock(d);fn(d,d.results[d.step])}
  },'',true,false,true)
  if(ok&&paint&&$('#timer')){
    if(paint==='score'&&copy.step===s.draft.step&&updateScoreInPlace())return
    const old=document.activeElement?.dataset
    practice()
    if(old?.a)Array.from(main.querySelectorAll('button[data-a]')).find(b=>b.dataset.a===old.a&&b.dataset.id===old.id)?.focus({preventScroll:true})
   }
 }).catch(fail)
 return draftQueue
}
// A tally changes the count, not the screen. Leave the focused button, open
// instructions, form fields and viewport in place after the draft write succeeds.
function updateScoreInPlace(){
 const counter=$('#session-score'),d=s.draft,b=d.results[d.step]
 if(!counter||b.mode==='paired')return false
 counter.textContent=b.hits+'/'+b.tries
 const role=$('#session-role')
 if(role)role.disabled=!!b.tries
 // Skip stays available only for an untouched open block.
 const skip=main.querySelector('[data-a="skipBlock"]')
 if(hasAttempts(b))skip?.remove()
 else if(!skip&&b.blockState!=='done'&&b.blockState!=='skipped'){
  main.querySelector('[data-a="swap"]')?.insertAdjacentHTML('beforebegin',act('Skip block','skipBlock'))
 }
 const elapsed=$('#session-outline')?.children[d.step]?.querySelector('small')
 if(elapsed)elapsed.textContent=(b.blockState?blockLabel(b)+' · ':'')+timeText(b.elapsed)+' / '+b.min+' min'
 updateTime()
 return true
}
function resumeSession(){
 const d=s.draft,l=liveLesson(s,date)
 if(!d)return render()
 const current=d.slot?effectiveSlot(s,slotBy(d.slot)):null
 const limits=availabilityOn(s,date)
 if(d.date!==day()||current?.status==='excused'||limits.closed.has(d.place)||current&&current.planned<d.planned||limits.cap!==null&&limits.cap<d.planned){
  return show('Availability changed',hint('The date or availability changed. Your saved practice is still here. Log work already done, update availability or leave the draft paused.')+buttons(primary('Log work done','finish')+act('Availability','exceptions')+act('Keep paused','close')+act('Discard draft','discard')))
 }
 const conflict=draftConflict(s,d,date)
 if(conflict)return show('Plan changed',hint('Your lesson or equipment changed during a saved practice. Finish the previous work as a partial session, or discard the draft before starting the updated plan.')+buttons(primary('Review previous work','finish')+act('Discard draft','discard')))
 closeDialog()
 practice()
}
function practice(){
 let d=s.draft;if(!d)return render()
 let b=d.results[d.step],i=d.step,finish=i===d.results.length-1,skipped=b.blockState==='skipped'
 const previously=b.protocol?null:assess(s).find(t=>t.key===testKey({...b,place:d.place}))
 const standard=drillFor(s,b.drill)
 const shortBlock=!b.lessonId&&standard&&b.min<standard.min
 const pace=shortBlock?hint('Short block · '+b.min+' min. Stop at the timer even if the full sequence below calls for more. Use your normal pace and record only completed attempts.'+(b.score?' A shortened set is practice only.':''),'notice')+spacer:''
 main.innerHTML=title(d.title,'Block '+(i+1)+' of '+d.results.length+' · '+d.place,act('Save & leave','leave'))+
 grid(card(b.name,buttons(tag(b.min+' min')+tag(b.skill)+(b.blockState&&b.blockState!=='open'?tag(blockLabel(b)):''))+spacer+hint(b.why)+spacer+pace+(!b.lessonId&&['map','mix','wedge','safe','tee-pair','virtual'].includes(b.drill)?distanceHint(b.drill==='wedge',b.drill,d.place):'')+instructions(b)+
 (skipped?hint('Skipped. Reopen to record attempts.'):b.score&&b.protocol?taskScoring(b):b.score?`<div class="divider"></div><div class="between"><h3>${esc(b.score)}</h3><span class="counter" id="session-score" role="status" aria-live="polite">${b.hits}/${b.tries}</span></div>${sub(b.lessonId?'Use your instructor’s criteria. Reassess at review.':'Target '+s.profile.pass+'% · '+(previously?previously.status:'Use the same setup for a retest.'))}${spacer}<div class="flex scoring">${button('Miss','attempt','0','outline')+button('Hit','attempt','1','primary','ok')}</div>${buttons(act('Undo last','undo')+act('Set totals','totals'))}<div class="fields"><label>Setup or distance<input id="session-setup" value="${esc(b.setup)}" placeholder="e.g. 4 ft, large"></label><label>Level<select id="session-level">${[1,2,3,4,5].map(l=>'<option '+(l===b.level?'selected':'')+'>'+l+'</option>').join('')}</select></label></div>`:'')+
 spacer+`<label>Block notes<textarea id="session-notes" placeholder="What happened?">${esc(b.notes)}</textarea></label>`+sub('Next level · '+b.harder)+spacer+buttons((i?button('Previous','step','-1'):'')+primary(finish?'Finish & review':skipped||b.blockState==='done'?'Next block':'Complete & next',finish?'finish':'step','1','arrow')+(!finish?act('End early','finish'):'')+(skipped||b.blockState==='done'?act('Reopen block','reopenBlock'):(!hasAttempts(b)?act('Skip block','skipBlock'):'')+act('Swap drill','swap')))),
 card('Block timer',`<div class="timer" id="timer"></div><p class="sub" id="elapsed"></p>`+spacer+button(d.started?'Pause':'Resume','pause','','soft wide')+act('Discard draft','discard'))+sub('The timer pauses when you leave the app. After an interruption, check actual minutes before saving.')+card('Session outline','<div id="session-outline">'+join(d.results.map((r,j)=>row(r.name,(r.blockState?blockLabel(r)+' · ':'')+timeText(r.elapsed)+' / '+r.min+' min',i===j?tag('Now'):act('Open','jump',j))))+'</div>'))
 updateTime()
}
function totals(){
 let r=s.draft.results[s.draft.step]
 show('Attempt totals',numeric('hits','Successes',r.hits,0,9999,1,'required')+numeric('tries','Attempts',r.tries,0,9999,1,'required'),async f=>{
  assert(+f.hits<=+f.tries,'Successes exceed attempts')
  await draftChange((d,b)=>{b.hits=+f.hits;b.tries=+f.tries;b.undo=[]},'score');if(!blocked)closeDialog()
 })
}
function swap(){
 let v=s.draft,b=v.results[v.step],l=liveLesson(s,date)
 assert(!b.lessonId&&(!s.library||!b.priorityId),'Keep your instructor’s assignment. Pause if it is unavailable.')
 const context=slotBy(v.slot)||{date,place:v.place,blocks:v.results,planned:v.planned}
 let allowed=drillList(s).filter(d=>d.id!==b.drill&&(!s.library||d.id!=='flight'&&d.min<=b.min&&!assignedTo(s,context,d))&&allowedAt(s,context,d))
 assert(allowed.length,'No suitable swap. Finish the session or rest.')
 assert(!b.tries&&!b.aTries&&!b.bTries,'This block has logged attempts. Finish it first to preserve them.')
 show('Swap this block',select('id','Compatible alternative',allowed.map(d=>[d.id,d.name]),b.alt,'required','full')+hint('Duration and notes stay intact.'),async f=>{
  const next=resolveBlocks(s,{...context,blocks:[{drill:f.id,min:b.min}],category:visitType(context)},[]).blocks[0]
  assert(next&&!next.held,'Review instructor restrictions.')
  await draftChange((d,r)=>{d.results[d.step]={...next,blockIndex:r.blockIndex??d.step,blockState:'open',elapsed:r.elapsed,undo:[],notes:r.notes}});if(!blocked)closeDialog()
 })
}
const roundExtra=()=>field('course','Course')+field('tees','Tees')+numeric('holes','Holes completed','',1,18,1)+numeric('score','Score','',1,500,1)+field('settings','Putting, mulligans and settings','','text','','full')+field('segment','Holes played, e.g. front 9')
async function finish(){
 await draftChange(d=>{d.started=null})
 if(blocked)return
 let d=s.draft
 const last=d.step===d.results.length-1
 const states=d.results.map((r,i)=>reviewOutcome(r,i===d.step,last))
 const outcomes=d.results.map((r,i)=>select('out'+i,(i+1)+' · '+r.name,
  [['done','Done'],['partial','Partial'],...(!hasAttempts(r)&&!r.severe?[['open','Not started'],['skipped','Skipped']]:[])],states[i],'','full')).join('')
 show('Finish practice',numeric('minutes',d.continuationOf?'New minutes only':'Actual minutes',Math.max(1,Math.round(d.elapsed/60)),1,1440,1,'required')+select('complete','Visit outcome',[['yes','Completed'],['no','Partial']],states.every(v=>v==='done')?'yes':'no')+sub('Completed closes the visit. Check each block separately. For an exact pause, close this window and tap Save & leave.')+outcomes+note('notes','Session review')+(d.results.some(x=>x.drill==='virtual')?'<h3>Virtual golf · optional</h3>'+roundExtra():'')+hint('Unscored blocks never become failed attempts. Minutes are counted once.'),async f=>{
  assert(f.holes||!(f.course||f.score||f.settings||f.tees||f.segment),'Enter holes played to save virtual golf.')
  let id=d.id,ok=await save(n=>{
   const a=n.draft
   assert(a?.id===id,'Draft changed. Review Today again.')
   a.results.forEach((r,i)=>{
    const v=f['out'+i]
    assert(['open','done','skipped','partial'].includes(v)&&(!hasAttempts(r)&&!r.severe||!['open','skipped'].includes(v)),'Review the outcome of '+r.name)
    r.blockIndex??=i
    r.blockState=v
   })
   assert(f.complete!=='yes'||a.results.some(r=>['done','partial'].includes(r.blockState)),'Mark the work you did or save this visit as Partial.')
   for(const r of a.results)if(r.protocol){
    assert(r.severe==null||r.severe<=r.tries+(r.aTries||0)+(r.bTries||0),'Check the severe miss count for '+r.name+'.')
    if(!r.clubLabel&&r.clubId)r.clubLabel=nameOfClub(r.clubId)||''
    // Keep the immutable content reference. Finished blocks do not carry repeated
    // evidence, long setup illustrations or other non-result card metadata.
    for(const k of ['refs','references','mistake','interpret','course','family','dose','kit','alt','log','layout','diagram','success','failure','undo','optional'])delete r[k]
   }
   const credit=a.slot?effectiveSlot(n,n.slots.find(y=>y.id===a.slot)):null
   n.sessions.push({...a,commitment:s.library&&credit?Math.min(a.planned,credit.planned):credit?.planned,minutes:+f.minutes,complete:f.complete==='yes',notes:f.notes})
   if(f.holes)n.rounds.push(record(normalize('rounds',{date:a.date,kind:'virtual',holes:f.holes,course:f.course,score:f.score,tees:f.tees,settings:f.settings,segment:f.segment},n)))
   n.draft=null
  },'Practice saved')
  if(ok)summary(id)
 },'Save session')
}
function oldInstructions(r){
 if(r.steps?.length&&(!r.protocol||r.lessonId))return instructions(r)
 const custom=s.custom.find(d=>d.id===r.drill)
 const d=custom?(custom.rev===r.drillRev?custom:custom.history.find(h=>h.before.rev===r.drillRev)?.before):r.content?(s.library?.edits.find(e=>e.card.content===r.content)?.card||shipped(r.drill)):findDrill(r.drill)
 return d?instructions(d):sub('Use the original session notes.')
}
function historyBlocks(x){
 return join(x.results.map(r=>details(r.name+' · '+(r.blockState?blockLabel(r)+' · ':'')+(hasAttempts(r)?scoreLine(r):'Notes'),sub(r.setup)+sub(r.notes)+oldInstructions(r))))
}
function summary(id){
 let x=s.sessions.find(r=>r.id===id)
 show('Session summary','<h3>'+esc(x.title)+'</h3>'+sub(dateLabel(x.date)+' · '+x.place+' · '+x.minutes+' min · '+(x.complete?'Complete':'Partial'))+join(x.results.map(r=>row(r.name,[r.blockState?blockLabel(r):'',r.setup,r.notes,r.protocol?describe(r):''].filter(Boolean).join(' · '),tag(hasAttempts(r)?scoreLine(r):timeText(r.elapsed||0)))))+spacer+sub(x.notes)+(s.library&&x.results.length?details('Instructions used',historyBlocks(x)):'')+(x.slot&&linked(s,x.slot).length>1?details('Other parts of this visit',join(linked(s,x.slot).filter(a=>a.id!==x.id).map(a=>act('Summary · '+a.minutes+' min','summary',a.id)))):'')+spacer+act('Practice history','history')+buttons(primary('See tests','tests')+button('Done','close')))
}
function manual(id){
 const x=effectiveSlot(s,slotBy(id))
 if(x&&s.draft?.slot===id)return resumeSession()
 show('Log practice',dateField(x?.date||date)+select('place','Location',places,x?.place)+select('drill','Drill',[['','Unscored practice'],...(s.library?[...inventory(s,true),...retired]:drillList(s)).map(d=>[d.id,d.name+(s.library&&!eligible(s,d)?' · history only':'')])],x?planBlocks(s,x).find(r=>r.lessonId)?.drill||planBlocks(s,x)[0]?.drill:undefined,'','full')+numeric('minutes','Minutes',x?.planned||'',1,1440,1,'required')+select('complete','Outcome',['Completed','Partial'])+numeric('hits','Successes','',0,9999,1)+numeric('tries','Attempts','',0,9999,1)+field('setup','Test setup or distance')+numeric('level','Level','',1,5,1)+note('notes','Notes')+manualProtocol(),async f=>{
  let d=drillFor(s,f.drill)
  assert(!x||x.date===f.date,'Use the scheduled date for credit. Log another day separately from Quick log.')
  const owner=d?.custom?assignedTo(s,{...(x||{}),date:f.date,place:f.place,blocks:x?.blocks||[{drill:d.id,min:+f.minutes}],planned:+f.minutes},d):null
  assert(!d||d.places.includes(f.place),'Incompatible facility. Choose '+d?.places.join(' or '))
  assert(!f.tries&&!f.hits||d?.score&&f.hits&&+f.tries>0&&+f.tries>=+f.hits,'Select a scored drill and enter valid totals.')
  const extra=logProtocol(d,f)
  let r=record({date:f.date,slot:x?.id||null,...(x?{commitment:x.planned}:{}),title:d?.name||x?.title||'Practice',place:f.place,complete:f.complete==='Completed',minutes:+f.minutes,notes:f.notes,results:d?[{...extra,name:d.name,drill:d.id,drillRev:d.rev,priorityRev:owner?.rev,priorityId:owner?.id,lessonId:owner?.lessonId,skill:d.skill,setup:f.setup,level:+f.level||d.level,hits:+f.hits,tries:+f.tries}]:[]})
  await save(n=>n.sessions.push(r),'Practice saved')
 })
}

function performancePage(){
 let k=selectedMetric,series=values(s,k),last=series.at(-1),prev=series.at(-2),p=s.profile,hi=lastValue(s,'index')
 let counts=Object.keys(metrics).filter(m=>!['front','back'].includes(m))
 let rows=counts.map(m=>{let a=values(s,m),x=a.at(-1);return [metrics[m],metricValue(m,x?.[m]),metricValue(m,a.at(-2)?.[m]),x?.date||'—',m==='fairway'&&x?.incomplete?'Incomplete':x?.window||'Unknown']})
 let accuracy=values(s,'accuracy').at(-1)
 let hist=series.map(x=>[x.date||'Earlier',metricValue(k,x[k]),x.source,x.roundCount??'?',x.window||'Unknown'])
 let left=card('Handicap & trends',(k==='index'?startingIndex():'')+select('metric','Measure',counts.map(m=>[m,metrics[m]]),k,'data-stat')+numbers([[metricValue(k,last?.[k]),'Latest'],[metricValue(k,prev?.[k]),'Previous'],[series.length,'Readings']])+graph(series.slice(-24).map(x=>x[k]),metrics[k])+sub('In recorded order · last 24. Unknown dates and overlapping periods limit trend interpretation.')+details('Data table',table(['Date','Value','Source','Rounds','Period'],hist))+
 (k==='gir'?hint('TheGrint’s 2020 groups averaged 44% at a 6 handicap and 59% at scratch. A population comparison only.')+ref('G05'):k==='three'?hint('Shot Scope’s scratch reference was one three-putt every 39.2 holes. Check first-putt distances and round length before comparing.')+ref('G10'):''),act('Update index','handicap'))+
 card('Statistical snapshots',table(['Measure','Latest','Prior','As of','Coverage'],rows)+sub('Each measure uses its own latest value. The two nine-hole averages are excluded from coaching.')+details('Held for reconciliation',table(['Date','Front','Back'],s.snapshots.filter(x=>!x.void&&(num(x.front)||num(x.back))).map(x=>[x.date||'Earlier',x.front,x.back]))),act('Add snapshot','snapshot'))
 let right=card('Season goal',numbers([[metricValue('index',hi),'Current'],[metricValue('index',p.goal),'Target']])+sub(p.end+' · '+(num(hi)&&hi<=p.goal?'Target reached':'Update from TheGrint. No index recalculation.')))+
 card('Approach pattern',(accuracy?join(['accuracy','short','left','right','long'].map(m=>`<div class="between"><span>${m==='accuracy'?'Hit':metrics[m]}</span><strong>${metricValue(m,accuracy[m])}</strong></div><div class="progress"><i style="width:${accuracy[m]||0}%"></i></div>`))+sub(dateLabel(accuracy.date)):sub('Add the five categories from an Approach Accuracy snapshot.'))+spacer+hint('Tracked par-3 tee shots only. A short finish or left miss alone cannot diagnose the swing.')+spacer+ref('G04'))+goalCard()
 return grid(left,right)
}
function snapshot(indexOnly=false,old=null){
 const q=old||{}
 let metricField=k=>numeric(k,metrics[k]+(percentages.includes(k)?' (%)':''),q[k]??'',k==='index'?-20:0,k==='index'?54:percentages.includes(k)?100:500,'any',indexOnly?'required':'')
 show(indexOnly?'Update handicap':'New snapshot',dateField(q.date||date)+field('source','Source',q.source||'TheGrint','text','required')+(indexOnly?'':field('window','Sample period or filter',q.window)+numeric('roundCount','Rounds covered',q.roundCount,1,100000,1)+
 '<label class="full">Reference screenshot · stays here<input type="file" accept="image/*" id="shot-image"></label><img class="shotpreview full" id="reference" hidden alt="Provided statistics">'+hint('Enter visible figures only. Use whole percentages, such as 44 for 44%. Blank fields stay unknown.'))+
 metricField('index')+(indexOnly?tick('correctStart','Correct the starting index · retain original history'):'')+sub('Enter a plus handicap as a negative value, e.g. −1.2 for +1.2.')+(!indexOnly?join(Object.keys(metrics).filter(k=>k!=='index').map(metricField))+tick('incomplete','Fairway coverage is incomplete',old?q.incomplete:true)+note('notes','Context',q.notes):''),f=>commitEntry('snapshots',normalize('snapshots',{...f,...(f.correctStart?{window:'Corrected starting index'}:{}),incomplete:f.incomplete?'yes':'no'},s),old),'Save reading')
 if(!indexOnly)$('#shot-image').onchange=e=>{let file=e.target.files[0];if(file){if(screenImg)URL.revokeObjectURL(screenImg);screenImg=URL.createObjectURL(file);$('#reference').src=screenImg;$('#reference').hidden=false}}
}
async function commitEntry(type,obj,old=null,approved=false){
 if(old)assert(!s[type].some(x=>x.id!==old.id&&!x.void&&signature(type,x)===signature(type,obj)),'Another record already has these values. Check History before correcting.')
 if(!approved&&!old){
  assert(!s[type].some(x=>!x.void&&signature(type,x)===signature(type,obj)),'This record already exists.')
  const conflict=s[type].find(x=>!x.void&&identity(type,x)===identity(type,obj))
  if(conflict){
   assert(signature(type,obj)!==signature(type,conflict),'This record already exists.')
   return show('Similar record',hint('There is another entry for this period, round or shot number. Check both before keeping another.')+table(['Field','Saved','New'],templates[type].filter(k=>obj[k]!=null||conflict[k]!=null).map(k=>[k,conflict[k],obj[k]])),()=>commitEntry(type,obj,null,true),'Keep both')
  }
 }
 let rec=record({...obj,...(old?{replaces:old.id}:{})})
 await save(n=>{if(old)n[type].find(x=>x.id===old.id).void=true;n[type].push(rec)},'Saved on this device')
}

function roundPage(){
 let r=ordered(s.rounds.filter(x=>!x.void)),out=r.filter(x=>x.kind==='outdoor'),sim=r.filter(x=>x.kind==='virtual')
 const group=(rows,t,kind)=>card(t,rows.length?numbers([[rows.length,'Rounds'],[fmt(mean(rows.map(x=>x.score).filter(num))),'Avg score'],[fmt(mean(rows.map(x=>x.putts).filter(num))),'Avg putts']])+graph(rows.slice(0,20).reverse().map(x=>x.score).filter(num),t)+numbers([['gir','girChances','GIR'],['fairway','fairwayChances','Fairways'],['saves','chances','Scrambles']].map(([a,b,l])=>[fmt(ratio(rows,a,b))+(num(ratio(rows,a,b))?'%':''),l]))+sub('Rates use summed known opportunities. Scoring trend shows up to 20 recent rounds.'):sub('No matching rounds yet.'),act('Log round','round',kind))
 return '<div class="cols">'+group(out.filter(x=>x.holes===18),'Outdoor · 18 holes','outdoor')+group(out.filter(x=>x.holes===9),'Outdoor · 9 holes','outdoor')+'</div>'+spacer+
 card('Outdoor history',outdoorBreakdown(out)+join(out.map(x=>entryRow('rounds',x)))||sub('Optional post-round summaries only. Continue to score in TheGrint.'))+spacer+
 card('Virtual golf',sub('Listed by holes completed and course settings. Never included in outdoor totals.')+matchedScores(sim,false)+join(sim.map(x=>entryRow('rounds',x))),act('Log virtual','round','virtual'))
}
function roundForm(kind='outdoor',q=null){
 if(kind==='virtual')return virtualForm(q)
 let x=q||{}
 show('Outdoor summary',dateField(x.date||date)+field('course','Course',x.course||'','text','required')+field('tees','Tees',x.tees)+numeric('holes','Holes completed',x.holes??18,1,18,1,'required')+join(Object.entries(roundFields).map(([k,n])=>numeric(k,n,x[k]??'',0,500,1,k==='score'?'required':'')))+(extraCounts(x)+select('cost','Confirmed costly category',['',...skills.slice(0,4)],x.cost)+tick('comparable','Comparable to my usual outdoor setup',x.comparable))+note('notes','Optional review',x.notes)+hint('Use actual penalty strokes. Add optional breakdowns only if known. Skip any unknown fields.'),f=>commitEntry('rounds',normalize('rounds',{...f,kind,comparable:f.comparable?'yes':'no'},s),q))
}
const clubs=()=>s.clubs.filter(x=>x.active)
const equipmentNames=()=>s.clubs.map(c=>[c.id,c.name+(c.active?'':' (retired)')])
const shotContext=(r,c,sw,lie,norm)=>!r.void&&(!ballFilter||ballFilter==='?'&&!r.ballType||ballFilter==='='+r.ballType)&&r.clubId===c&&r.swing===sw&&r.lie===lie&&r.normalized===norm
const lies=['Mat','Tee','Turf','Rough','Sand','Other']

function filteredShots(){
 let c=clubFilter,sw=swingFilter,v=lieFilter||'Mat',norm=normFilter==='yes'
 return ordered(s.shots.filter(r=>shotContext(r,c,sw,v,norm)))
}
function scatter(rows){
 let pts=rows.filter(x=>!x.exclude&&num(x.carry)&&num(x.side))
 if(!pts.length)return hint('Enter carry and signed landing side on the same shot to plot dispersion.')
 let max=Math.max(5,...pts.map(x=>Math.abs(x.side))),lo=Math.floor(Math.min(...pts.map(x=>x.carry)))-5,hi=Math.ceil(Math.max(...pts.map(x=>x.carry)))+5
 return `<svg class="graph" role="img" aria-label="Carry against signed lateral landing distance. Table below." viewBox="0 0 400 225"><rect x="42" y="10" width="344" height="176" rx="10" fill="#eff4e9"/><path d="M214 10v176" stroke="#44865d" stroke-dasharray="5 4"/>
 ${[0,.5,1].map(k=>`<text font-size="12" fill="#334a3a" x="36" text-anchor="end" y="${25+150*k}">${fmt(hi-k*(hi-lo))}</text><path stroke="#d2dfca" d="M42 ${21+150*k}h344"/>`).join('')}
 ${pts.map(x=>`<circle cx="${214+x.side/max*158}" cy="${171-(x.carry-lo)*150/(hi-lo)}" r="4.5" fill="#236644" opacity=".78"><title>${x.carry} yd, side ${x.side}</title></circle>`).join('')}<g font-size="12" fill="#334a3a"><text x="44" y="205">L ${fmt(max)} yd</text><text x="214" text-anchor="middle" y="205">Target line</text><text x="385" text-anchor="end" y="205">R ${fmt(max)} yd</text></g></svg>`
}
function contextFilters(){
 const names=[...new Set(s.shots.filter(x=>!x.void&&x.ballType).map(x=>x.ballType))]
 const options=[['','All balls · pooled'],['?','Unknown ball'],...names.map(v=>['='+v,v])]
 if(!options.some(([v])=>v===ballFilter))ballFilter=''
 return select('ballType','Ball type',options,ballFilter,'data-bag')+select('lie','Surface',lies,lieFilter||'Mat','data-bag')+select('norm','Normalization',[['no','As measured'],['yes','Normalized']],normFilter,'data-bag')
}
function trackPage(){
 if(!s.clubs.some(c=>c.id===clubFilter))clubFilter=clubs()[0]?.id||''
 let shots=filteredShots(),raw=shots.filter(x=>!x.exclude),recent=raw.slice(0,30),prior=raw.slice(30,60),a=shotStats(recent),b=shotStats(prior)
 let filter='<div class="filters">'+select('club','Club',equipmentNames(),clubFilter,'data-bag')+select('swing','Swing',[...new Set([...s.profile.swings,...s.shots.map(x=>x.swing)])],swingFilter,'data-bag')+contextFilters()+'</div>'
 let gap=clubs().filter(c=>c.type!=='Putter').map(c=>[c.name,shotStats(ordered(s.shots.filter(x=>shotContext(x,c.id,swingFilter,lieFilter||'Mat',normFilter==='yes')&&!x.exclude)).slice(0,30))]).sort((a,b)=>(b[1].median??-1)-(a[1].median??-1))
 let tableShots=table(['Date','Series','#',...Object.values(shotFields),'Ball','Excluded'],shots.slice(0,150).map(x=>[x.date,x.session,x.order,...Object.keys(shotFields).map(k=>x[k]),x.ballType,x.exclude]))
 return mappingPanel(false)+filter+grid(card('Carry & dispersion',buttons(tag(a.grade)+tag(a.n+' carries'))+numbers([[fmt(a.median),'Median yd'],[fmt(a.sd),'Carry SD'],[fmt(a.lateralSD),'Side SD']])+scatter(recent)+sub('Up to 30 valid shots. Vertical axis is carry in yards. Missing values stay blank. '+a.left+' left · '+a.right+' right. A left finish alone does not prove a hook.')+spacer+
 details('Metric averages and sample counts',table(['Metric','Latest 30','n','Prior 30','n'],Object.entries(shotFields).map(([k,n])=>{
  let x=recent.map(r=>r[k]).filter(num),y=prior.map(r=>r[k]).filter(num);return [n,fmt(mean(x)),x.length,fmt(mean(y)),y.length]
 })))+sub('Previous median carry · '+fmt(b.median)+' yd. Match ball type and conditions before interpreting change.'),primary('Add shot','shot','','add'))+
 card('Shot history',tableShots+sub('Latest 150 shown. Export for full history.')+buttons(act('Import rows','import','shots')+act('Manage shots','manageShots'))),
 card('Individual shot gaps',sub(swingFilter+' · '+(lieFilter||'Mat')+' · median carry by club')+table(['Club','Yards','Gap','n'],gap.map(([name,x],i)=>[name,fmt(x.median),i&&num(x.median)?fmt(gap[i-1][1].median-x.median):'—',x.n]))+buttons(act('Edit equipment','bag')+act('Compare landing zones','corridor')))+
 carryHistory()+card('Bay assessments',sub('Keep distance maps separate from skill tests. A local skills test can run in Range mode.')+buttons(act('Map a club','drill','map')+act('Random greens','drill','mix')+act('Log test','vendor'))+spacer+ref('T01')))
}
function corridorForm(){
 const options=clubs().filter(c=>c.type!=='Putter').map(c=>[c.id,c.name])
 assert(options.length,'Add an active club in Settings.')
 show('Compare landing zones',hint('Use a familiar hole. Enter boundaries in yards from the center line and the tee. Use negative aim for left. Results use your current swing, surface and normalization filters.')+
 select('a','First club',options,clubFilter)+select('b','Second club',options,options[1]?.[0])+
 numeric('front','Minimum carry','',0,700,'any','required')+numeric('back','Maximum carry','',0,700,'any','required')+
 numeric('left','Space to left','',0,400,'any','required')+numeric('right','Space to right','',0,400,'any','required')+
 numeric('aim','Aim offset',0,-400,400,'any','required')+'<div class="full" id="analysis" aria-live="polite"></div>',f=>{
  assert(+f.front<+f.back,'Maximum carry must be greater than the minimum.')
  const rows=[...new Set([f.a,f.b])].map(id=>{
   let shots=ordered(s.shots.filter(x=>shotContext(x,id,swingFilter,lieFilter||'Mat',normFilter==='yes')&&!x.exclude)).slice(0,30)
   let r=corridor(shots,+f.front,+f.back,+f.left,+f.right,+f.aim)
   return [s.clubs.find(c=>c.id===id).name,r.n?r.inside+'/'+r.n:'No pairs',r.short,r.left,r.right]
  })
  modal.querySelector('.err').textContent=''
  $('#analysis').innerHTML=table(['Club','In zone','Short','Left','Right'],rows)+sub('Latest 30 shots per club with the selected conditions. Only paired carry and side values count. Miss categories can overlap. These are past landings shifted by your aim, with no estimate for wind, roll, lie changes or penalty risk.')
  $('#analysis').scrollIntoView({block:'nearest'})
 },'Compare shots')
}
function wedgePage(){
 let wedges=clubs().filter(c=>c.type==='Wedge')
 return mappingPanel(true)+'<div class="filters">'+contextFilters()+'</div>'+card('Wedge matrix',sub('Median carry in yards · sample SD · shot count. Choose a cell to see its history. Each swing and surface has its own series.')+spacer+
 '<div class="tablebox"><table><thead><tr><th>Club</th>'+join(s.profile.swings.map(sw=>'<th>'+esc(sw)+'</th>'))+'</tr></thead><tbody>'+join(wedges.map(c=>'<tr><th>'+esc(c.name)+'</th>'+join(s.profile.swings.map((sw,i)=>{
  let a=shotStats(ordered(s.shots.filter(x=>shotContext(x,c.id,sw,lieFilter||'Mat',normFilter==='yes')&&!x.exclude)).slice(0,30))
  return '<td>'+button(a.n?fmt(a.median)+' ± '+fmt(a.sd)+' · '+a.n:'Add carry','cell',c.id+'|'+i,'soft')+'</td>'
 }))+'</tr>'))+'</tbody></table></div>'+buttons(act('Configure wedges & swings','bag')+act('Wedge test','drill','wedge')))+spacer+hint('Fewer than six measured shots is sparse. Twelve across at least two dates gives a working estimate. Profiles use the most recent 30 valid shots. Retiring a club preserves its measurements.')
}
let lastShot={}
function shotForm(q=null){
 let x=q||lastShot,c=clubs()
 if(q&&!c.some(z=>z.id===q.clubId))throw Error('Reactivate the original club before correcting this shot. Its history has been kept separate.')
 if(!q&&clubFilter&&!c.some(z=>z.id===clubFilter))throw Error('Select an active club before recording a new shot.')
 if(!c.length)return bagForm()
 let date0=x.date||date,session=x.session||'Bay 1',order=q?.order??(Math.max(0,...s.shots.filter(r=>r.date===date0&&r.session===session).map(r=>r.order))+1)
 show(q?'Correct shot':'Record a shot',dateField(date0)+field('session','Session label',session,'text','required')+numeric('order','Shot number',order,1,99999,1,'required')+select('club','Club',c.map(z=>[z.name,z.name]),c.find(z=>z.id===(q?.clubId||clubFilter))?.name)+select('swing','Swing',[...new Set([...s.profile.swings,q?.swing||swingFilter])],q?.swing||swingFilter)+select('lie','Surface',lies,q?.lie||lieFilter)+field('ballType','Ball type',q?x.ballType:ballFilter==='?'?'':ballFilter?ballFilter.slice(1):x.ballType)+tick('normalized','Normalized distances',q?q.normalized:normFilter==='yes')+
 join(Object.entries(shotFields).map(([k,label])=>numeric(k,label,q?.[k]??'',-700,30000)))+field('exclude','Exclude device error only · reason',q?.exclude,'text','','full')+note('notes','Notes',q?.notes)+tick('another','Save and enter next shot',!q),async f=>{
  const y=normalize('shots',{...f,normalized:f.normalized?'yes':'no'},s)
  assert(!s.shots.some(r=>!r.void&&r.id!==q?.id&&identity('shots',r)===identity('shots',y)),'Shot number already used in this session.')
  if(ballFilter)ballFilter=y.ballType?'='+y.ballType:'?'
  lastShot=y;clubFilter=y.clubId;lieFilter=y.lie;normFilter=y.normalized?'yes':'no';swingFilter=y.swing
  await commitEntry('shots',y,q)
  if(f.another&&!blocked){shotForm();modal.querySelector('[name=carry]').focus()}
 },'Save shot')
}
function manageShots(page=0){
 const a=filteredShots()
 show('Manage readings',join(a.slice(page,page+30).map(r=>row(r.session+' · #'+r.order,dateLabel(r.date)+' · '+fmt(r.carry)+' yd'+(r.exclude?' · Excluded':'') ,act('Edit','correctShot',r.id))))+buttons((page?act('Previous','manageShots',page-30):'')+(a.length>page+30?act('Next','manageShots',page+30):''))||sub('No shots yet.'))
}

function testPage(){
 const tests=assess(s),records=s.sessions.filter(x=>!x.void&&x.vendor)
 return card('Skill assessments',hint(s.library?'Choose Reference before starting. Only the first declared set per matching setup per day can count. Finish the exact set. Compare the latest six dates in groups of three. Other scores stay visible. Older tests retain their original rules.':'Compare like setups. Enter a setup and at least '+s.profile.attempts+' attempts on two dates within '+s.profile.days+' days. Your pass mark is '+s.profile.pass+'%.')+spacer+(tests.length?join(tests.map((t,i)=>{
  let r=t.list[0]
  if(r.protocol)return details([r.name,r.place,r.setup||'No setup',r.conditions,r.clubLabel,'L'+r.level,t.status].filter(Boolean).join(' · '),hint(t.summary)+sub('Scoring version '+r.protocol+(t.current?'':' · historical or inactive'))+table(['Date','Score','Use','Severe','Notes'],t.list.map(x=>[x.date,x.hits+'/'+x.tries,t.scored.includes(x)?'Reference':'Practice',x.severe??'—',x.notes||'']))+sub(r.lessonId?'Keep assigned work through review.':t.pass?'Vary one condition once. Return to this setup next time.':t.below?'Check task difficulty and conditions before changing anything.':'Repeat under matching conditions. Compare outdoor outcomes separately.'))
  return details(r.name+(r.drillRev?' · v'+r.drillRev:'')+' · '+r.place+' · '+(r.setup||'No setup')+' · L'+r.level+' · '+t.status,graph(t.list.slice(0,15).reverse().map(x=>Math.round(x.hits/x.tries*100)),r.name)+table(['Date','Score','Rate'],t.list.map(x=>[x.date,x.hits+'/'+x.tries,pct(x.hits/x.tries)]))+hint(r.lessonId?'Keep the instructor’s change until it is reviewed.':t.status==='Advance'?drillFor(s,r.drill)?.harder||'Consult your instructor.':t.status==='Simplify'?'Use a wider target for a separate series.':'Repeat this task without changing the setup.'))
 })):sub('Your first scored practice will appear here.')),act('Log test','manual'))+spacer+card('TrackMan assessments',matchedScores(records,true)+join(ordered(records).map(x=>row(x.title,dateLabel(x.date)+' · '+x.setup,tag(x.vendor))))||sub('Record a standardized score. Keep the same settings for comparisons.'),act('Add result','vendor'))
}
function vendorForm(){
 show('TrackMan assessment',dateField()+field('title','Test name','Range test','text','required')+field('setup','Settings / version','','text','required')+field('vendor','Vendor result','','text','required')+numeric('minutes','Additional minutes',0,0,300,1,'required')+sub('Leave at zero if already included in a logged session.'),f=>save(n=>n.sessions.push(record({...f,minutes:+f.minutes,place:'TrackMan',complete:true,results:[]})),'Assessment saved'))
}
function goalCard(){
 const goals=s.goals.filter(x=>!x.void)
 return card('Milestones',join(goals.map(x=>row(x.title,x.due+(x.done?' · Achieved':''),act(x.done?'Reopen':'Complete','goalToggle',x.id))))||sub('Set a measurable target for your next assessment.'),act('Add goal','goal'))
}
function entryRow(k,x){
 let pair=({sessions:[x.title,x.minutes+' min · '+x.place],rounds:[(x.course||'Round')+' · '+x.holes+' holes',x.kind+' · '+(x.kind==='virtual'?virtualLine(x):x.score??'unscored')],snapshots:[x.source,x.window||'Snapshot'],lessons:[x.title,s.priorities.some(p=>p.lessonId===x.id&&p.state==='Active')?'Active lesson':'Lesson'],legacy:[x.Drill||x.Type,'Original · '+x.Date],events:[x.kind,x.clubLabel||x.reason||x.from||'Plan revision']})[k]
 return row(pair[0],(k==='legacy'?'':dateLabel(x.date)+' · ')+pair[1],ib('next','Open '+pair[0],'entry',k+'|'+x.id))
}
let historyLimit=50
function historyPage(){
 let types=['sessions','snapshots','rounds','lessons','legacy','events']
 let history=types.filter(k=>activeHistory==='All'||k===activeHistory).flatMap(k=>s[k].filter(x=>!x.void).map(x=>({...x,entity:k}))).sort(byDate).reverse()
 return grid(card('Recent activity',select('history','Show',['All',...types],activeHistory,'data-history')+spacer+(join(history.slice(0,historyLimit).map(x=>entryRow(x.entity,x)))||sub('No matching entries yet.'))+(history.length>historyLimit?act('Load more','older'):'') ,tag(history.length+' records')),card('Add to your log',quick())+goalCard()+readinessHistory())
}
function entry(id){
 let [k,key]=id.split('|'),x=s[k].find(a=>a.id===key)
 if(k==='lessons')return lessonView(key)
 let rows=Object.entries(x).filter(([a,v])=>!['id','slot','createdAt','started','elapsed','step','batch','raw'].includes(a)&&v!=null&&typeof v!=='object')
 show('Record details',join(rows.map(([a,v])=>row(k==='snapshots'?metrics[a]||a:k==='rounds'?roundCaptions[a]||a:summaryMetrics[a]?.[0]||a,String(v))))+spacer+
 (k==='legacy'?hint('Preserved as an original record. Check round length and practice units before using any figures.'):k==='sessions'?buttons(primary('Summary','summary',key)+act('Archive','archive',id)):k==='rounds'?buttons(primary('Correct round','editRound',key)+act('Archive','archive',id)):k==='snapshots'?x.baseline?hint('Protected baseline. Add a separate observation to update it.'):buttons(primary('Correct snapshot','editSnap',key)+act('Archive','archive',id)):''))
}

// Lesson notes, protected priorities and the editable drill library.
const instruction=(id)=>s.lessons.find(l=>l.id===id)
const clubChoices=()=>[['','Any suitable club'],...equipmentNames()]
const needCoach=()=>s.priorities.filter(p=>p.state==='Active'&&['Review due','Extension due'].includes(coachState(p,date)))
const linksFor=l=>[l.video,...(l.links||[])].filter(Boolean)
const levelOptions=[1,2,3,4,5].map(n=>[n,'Level '+n])
const nameOfClub=id=>s.clubs.find(c=>c.id===id)?.name
const scopeText=p=>[p.skill,nameOfClub(p.club),p.visit==='Any'?'All matching sessions':p.visit,p.slot?'Only '+p.boundDate:'',p.start+' → '+(p.until||'open'),p.follow?'Review '+p.follow:'',p.restrict?'Other swings restricted':'',p.blocked?.length?p.blocked.length+' specific drills held':''].filter(Boolean).join(' · ')
function priorityTile(p){
 const d=drillFor(s,p.drillId),state=coachState(p,date)
 const since=monday(date)
 const sessions=s.sessions.filter(v=>!v.void&&v.date>=since&&v.date<=date&&v.results.some(r=>r.priorityId===p.id&&(r.tries||r.elapsed>0||(!('elapsed' in r)&&v.complete))))
 return '<article class="coachTile">'+buttons(tag(state)+tag(p.tier))+'<h3>'+esc(p.title)+'</h3>'+sub(scopeText(p))+
  sub(d.name+' · '+d.min+' min · '+sessions.length+'/'+d.frequency+' sessions this week')+
  (state==='Extension due'?hint('The date range ended. Assignment scheduling is on hold. Conflicts stay blocked until you extend, pause or close it.','notice'):'')+
  (d.archived||!clubReady(s,p.club)||!clubReady(s,d.club)||p.slot&&!slotBy(p.slot)?hint('An assigned drill, club or visit is unavailable. Review this priority.','notice'):'')+
  buttons(act('Manage priority','managePriority',p.id)+act('View drill','drill',d.id)+act('Lesson','lessonView',p.lessonId))+'</article>'
}
function coachSummary(){
 const active=s.priorities.filter(p=>p.state==='Active'),due=needCoach()
 if(!active.length)return ''
 const upcoming=propose(s,date).changes.length
 return card('Instructor priorities',(upcoming?sub(upcoming+' upcoming visits have suggested changes.'):sub('No pending adjustments for the next 14 days.'))+ (due.length?hint(due.length+' due for review. Conflicting technical tasks remain on hold.','notice')+spacer:'')+
  join(active.map(p=>row(p.title,coachState(p,date)+' · '+p.skill+' · '+(nameOfClub(p.club)||p.tier),act('Review','managePriority',p.id))))+
  buttons(act('Review plan','propose')+act('All lessons','coachLog')))
}
function lessonsPage(){
 const active=s.priorities.filter(p=>p.state==='Active'),other=s.priorities.filter(p=>p.state!=='Active')
 return grid(card('Instructor priorities',sub('Every active priority protects its scope. Approve practice minutes separately.')+
  (active.length?join(active.map(priorityTile)):hint('Record a lesson to protect your instructor’s changes.'))+
  buttons(primary('Review plan','propose')+act('Practice balance','balance')),button('Add lesson','lesson','','soft','add'))+
  (other.length?card('Past and paused',join(other.map(priorityTile))):''),
  card('Lesson history',join(ordered(s.lessons).map(x=>row(x.title,dateLabel(x.date)+' · '+(x.instructor||x.place)+' · '+s.priorities.filter(p=>p.lessonId===x.id).length+' priorities',act('Open','lessonView',x.id))))||sub('Lesson observations and original instructions stay here.'))+
  card('My drills',sub(s.custom.filter(d=>!d.archived).length+' available · '+s.custom.filter(d=>d.archived).length+' archived')+buttons(act('New drill','custom')+act('Manage drills','myDrills'))))
}
function reviewFields(p={}){
 const existing=slotBy(p.slot)
 const options=availableSlots(s).filter(x=>x.date>=date&&!x.optional&&status(s,x)==='planned'||x.id===existing?.id).sort(byDate)
 return select('club','Club scope',clubChoices(),p.club)+select('visit','Session type',visits,p.visit)+
  select('slot','Limit to one planned visit',[['','No single-visit limit'],...options.map(x=>[x.id,x.date+' · '+x.title+' · '+x.place]),...(p.slot&&!existing?[[p.slot,'Unavailable · choose again']]:[])],p.slot,'','full')+
  field('start','Starts',p.start||'','date',p.id?'required':'placeholder="Lesson date"')+
  field('until','Applies through',p.until,'date')+field('follow','Review date',p.follow,'date')+
  select('tier','Assignment',tiers,p.tier||'Required')+
  details('Select conflicting drills individually',sub('Leave all unchecked to protect the entire skill. Checking drills limits the technical hold to those drills, including any cross-skill conflicts. Other instructor assignments keep priority.')+
  join((s.library?[...inventory(s,true),...retired]:drillList(s)).filter(d=>!['review','choice','pre','post'].includes(d.id)).map(d=>tick('block-'+d.id,d.name+' · '+d.skill,p.blocked?.includes(d.id)))))+
  tick('restrict','Also suspend other full swings, short-game drills and virtual play in this scope',p.restrict)+
  hint('Notes and videos are for review only. Set restrictions with the skill, club, session and conflicting drill fields. If a restriction is uncertain, pause that activity and check with your instructor.','notice')+hint('Default protection covers the selected skill, including unspecified clubs. Blank start uses the lesson date. Blank review defaults to 14 days later. Date limits stop scheduling. Protection stays until you review it. Open a future week to make its visits selectable.')
}
function prescriptionFields(){
 return select('assignment','Assigned drill',[['','Create from instructions'],...s.custom.filter(d=>!d.archived).map(d=>[d.id,d.name+' · '+d.skill])],'','','full')+
  '<div class="full fields" id="inlineDrill">'+field('drillName','Drill name','','text','placeholder="Use priority title"','full')+
  numeric('min','Minutes',15,1,300,1,'required')+numeric('reps','Repetitions',10,1,9999,1,'required')+
  numeric('frequency','Visits per week',2,1,14,1,'required')+select('level','Difficulty',levelOptions,1)+field('kit','Equipment','','text','','full')+'</div>'
}
function lessonForm(parent='',prefill=''){
 const l=instruction(parent),add=!!l
 const body=(add?hint('Add another priority to '+l.title+'. Existing priorities remain in place.'):dateField()+field('instructor','Instructor')+note('observations','Instructor observations'))+
  field('title','Technical priority','','text','required','full')+select('skill','Skill',skills)+select('place','Primary facility',places,l?.place||'TrackMan')+
  field('thought','Swing thought','','text','','full')+note('instructions','Practice instructions · one step per line','','required')+
  note('objective','Success criteria','','required')+prescriptionFields()+reviewFields()+
  tick('active','Activate protection on the start date',true)+(add?'':note('reference','Lesson reference notes')+note('videos','Optional HTTPS video links · one per line'))
 show(add?'Add priority':'Record a lesson',body,async f=>{
  const dt=l?.date||f.date,vids=(f.videos||'').split('\n').map(x=>x.trim()).filter(Boolean)
  assert(vids.every(referenceOK),'Use secure HTTPS links without embedded credentials.')
  assert(f.title.trim()&&f.instructions.trim()&&f.objective.trim(),'Enter the priority, practice instructions and success criteria.')
  const lesson=l||record({date:dt,title:f.title,instructor:f.instructor,observations:f.observations,thought:f.thought,place:f.place,skill:f.skill,instructions:f.instructions,objective:f.objective,reference:f.reference,video:vids[0]||'',links:vids.slice(1),progress:[],follow:f.follow})
  const drill=f.assignment?drillFor(s,f.assignment):record({custom:true,name:f.drillName.trim()||f.title,steps:f.instructions.split('\n').map(x=>x.trim()).filter(Boolean),skill:f.skill,kit:f.kit,why:f.title,score:f.objective,level:+f.level,places:[f.place],min:+f.min,reps:+f.reps,frequency:+f.frequency,auto:true,rev:1,history:[],source:'Instructor',tier:f.tier,club:f.club,notes:'',archived:false})
  assert(drill.skill===f.skill&&drill.places.includes(f.place),'Match the selected drill’s skill and primary facility.')
  if(s.library?.planner&&f.active&&f.assignment)assert((preference(s,drill).mode!=='Manual only'||drill.derived==='flight'&&drill.auto)&&preference(s,drill).equipped,'Enable this drill and confirm its equipment under Adaptive selection before assigning it.')
  const p=record({lessonId:lesson.id,title:f.title,thought:f.thought,cue:f.instructions,criteria:f.objective,drillId:drill.id,skill:f.skill,rev:1,history:[],state:f.active?'Active':'Paused',...scopePatch(f,dt,drill)})
  const ok=await save(n=>{
   if(!add)n.lessons.push(lesson)
   if(!f.assignment)n.custom.push(drill)
   n.priorities.push(p)
  },'Lesson and assignment saved')
  if(ok){go('Log','Lessons');if(f.active)previewCoaching(date,'Saved. Protection is active. Choose which visits to change.') }
 },add?'Save priority':'Save lesson')
 const selector=modal.querySelector('[name=assignment]')
 selector.onchange=()=>{
  const d=drillFor(s,selector.value)
  $('#inlineDrill').hidden=!!d
  if(d){
   modal.querySelector('[name=skill]').value=d.skill
   modal.querySelector('[name=place]').value=d.places[0]
   modal.querySelector('[name=club]').value=d.club||''
   modal.querySelector('[name=tier]').value=d.tier
  }
 }
 if(prefill){
  const d=drillFor(s,prefill)
  selector.value=prefill;selector.onchange()
  for(const [k,v] of Object.entries({title:d.name,instructions:d.steps.join('\n'),objective:d.score}))modal.querySelector('[name='+k+']').value=v
 }
}
function scopePatch(f,start,d){
 const slot=slotBy(f.slot)
 assert(!f.slot||slot,'Select an existing visit or clear the limit.')
 assert(!f.club||!d.club||d.club===f.club,'Select the drill’s club or update the drill.')
 assert(!slot||d.places.includes(slot.place),'The drill requires '+d.places.join(' or ')+'.')
 assert(!slot||f.visit==='Any'||visitType(slot)===f.visit,'The planned visit has a different session type.')
 const first=f.start||start
 assert(!slot||slot.date>=first&&(!f.until||slot.date<=f.until),'The visit falls outside this date range.')
 return {blocked:(s.library?[...inventory(s,true),...retired]:drillList(s)).filter(v=>f['block-'+v.id]&&v.id!==d.id).map(v=>v.id),club:f.club,visit:f.visit,slot:f.slot,boundDate:slot?.date||'',restrict:!!f.restrict,start:first,until:f.until,follow:f.follow||shift(first,14),tier:f.tier}
}
function lessonView(id){
 let l=instruction(id)
 const lines=[['Observations',l.observations],['Swing thought',l.thought],['Original instructions',l.instructions],['Success criteria',l.objective],['Original review',l.follow],['Reference notes',l.reference]]
 show(l.title,sub([l.date,l.instructor,l.place].filter(Boolean).join(' · '))+
  '<div class="full">'+join(lines.filter(([,v])=>v).map(([label,v])=>'<h3>'+label+'</h3>'+sub(v)))+
  join(linksFor(l).map((v,i)=>'<p><a rel="noopener noreferrer" target="_blank" href="'+esc(v)+'">Lesson video '+(i+1)+' · '+esc(new URL(v).hostname)+'</a></p>'))+
  join(s.priorities.filter(p=>p.lessonId===id).map(priorityTile))+spacer+button('Add another priority','addPriority',id)+
  join(l.progress.map(x=>row(x.date,x.text)))+'</div>'+note('notes','Progress or follow-up result','','required'),async f=>{
   assert(f.notes.trim(),'Enter a note.')
   await save(n=>n.lessons.find(z=>z.id===id).progress.push({text:f.notes,date}),'Progress recorded')
  },'Save progress note')
}
function managePriority(id){
 const p=coachFor(s,id),d=drillFor(s,p.drillId)
 show('Manage priority',hint(p.title+' · '+coachState(p,date))+
  '<div class="full">'+buttons(act('Open lesson','lessonView',p.lessonId)+act('Assigned drill','drill',d.id))+'</div>'+
  select('state','Priority status',life,p.state)+select('assignment','Drill',s.custom.filter(x=>x.id===d.id||!x.archived&&x.skill===p.skill).map(x=>[x.id,x.name]),d.id)+
  field('title','Technical priority',p.title,'text','required','full')+field('thought','Swing thought',p.thought,'text','','full')+
  note('instructions','Practice instructions',p.cue,'required')+note('objective','Success criteria',p.criteria,'required')+
  reviewFields(p)+hint('To extend, set a later end date or clear it. Move the review date after reassessment. Changes require fresh approval of affected drills.')+
  details('Change history · '+p.history.length,join(p.history.slice().reverse().map(h=>row(h.reason,h.at.slice(0,10)+' · '+h.before.title+' · '+h.before.state+' · '+scopeText(h.before)+ ' · '+h.before.cue))))+
  note('progress','Optional review note'),async f=>{
   const selected=drillFor(s,f.assignment)
   assert(f.title.trim()&&f.instructions.trim()&&f.objective.trim(),'Enter a title, instructions and criteria.')
   assert(!selected.archived||f.state!=='Active','Select an available drill before activating.')
   if(s.library?.planner&&f.state==='Active'&&(p.state!=='Active'||selected.id!==p.drillId))assert(preference(s,selected).mode!=='Manual only'&&preference(s,selected).equipped,'Enable the drill and confirm its equipment under Adaptive selection first.')
   const patch={...scopePatch(f,p.start,selected),drillId:selected.id,state:f.state,title:f.title,thought:f.thought,cue:f.instructions,criteria:f.objective}
   const ok=await save(n=>{
    revision(coachFor(n,id),patch,p.state+' → '+f.state)
    if(f.progress.trim())n.lessons.find(x=>x.id===p.lessonId).progress.push({text:f.progress,date})
   },'Priority updated')
   if(ok){go('Log','Lessons');previewCoaching(date,'Saved. Check the updated balance.')}
  },'Save priority')
}
function myDrills(){
 show('My drills',buttons(primary('Create drill','custom')+act('Review plan','propose'))+join(s.custom.map(d=>row(d.name,d.skill+' · '+d.min+' min · '+(d.archived?'Archived':d.source+' · '+d.tier),act('Open','drill',d.id)))))
}
function customForm(id='',duplicate=false){
 const d=id?drillFor(s,id):{}
 const locs=d.places||['Home']
 show(duplicate?'Duplicate drill':id?'Edit drill':'Create drill',
  field('name','Drill name',duplicate?d.name+' copy':d.name,'text','required','full')+
  select('skill','Skill',skills,d.skill||'Putting')+select('level','Difficulty',levelOptions,d.level||1)+
  note('why','Objective',d.why,'required')+note('steps','Instructions · one step per line',d.steps?.join('\n'),'required')+
  field('kit','Equipment',d.kit,'text','','full')+select('club','Required club',clubChoices(),d.club,'','full')+
  '<div class="full"><h3>Compatible facilities</h3><div class="fields">'+join(places.map((v,i)=>'<label class="check"><input type="checkbox" name="place'+i+'" '+(locs.includes(v)?'checked':'')+'>'+esc(v)+'</label>'))+'</div></div>'+
  numeric('min','Duration · min',d.min||10,1,300,1,'required')+numeric('reps','Repetitions',d.reps||10,1,9999,1,'required')+
  numeric('frequency','Visits per week',d.frequency||2,1,14,1,'required')+select('source','Source',['Personal','Instructor'],d.source)+
  select('tier','Assignment',tiers,d.tier||'Recommended')+(s.library?select('mode','Scoring',[['hits','Hits'],['paired','Paired A and B'],['checks','Decision checks'],['notes','Notes only']],d.mode||'hits')+note('layout','Setup & measurements',d.layout)+note('failure','Failure or stop',d.failure)+note('harder','Progression',d.harder)+note('log','What to log',d.log):'')+note('score','Success criteria',d.score,s.library?'':'required')+note('notes','Notes',d.notes)+
  (s.library&&id&&!duplicate?tick('cosmetic','Wording only. Same test, equipment and scoring.'):'')+(s.library?.planner?select('policy','Automatic selection',optOutOnly(d)?['Manual only']:planModes,duplicate?'Manual only':id?preference(s,d).mode:'Eligible','required','full'):tick('auto','Consider in generated plans',duplicate&&s.library?false:d.auto??true))+hint('A lesson sets the technical protection and assignment level. For other drills this level controls proposal order. Keep availability and equipment current.'),async f=>{
   const patch={name:f.name.trim(),skill:f.skill,level:+f.level,why:f.why.trim(),steps:f.steps.split('\n').map(v=>v.trim()).filter(Boolean),kit:f.kit,club:f.club,places:places.filter((v,i)=>f['place'+i]),min:+f.min,reps:+f.reps,frequency:+f.frequency,source:f.source,tier:f.tier,score:f.score.trim(),notes:f.notes,auto:f.policy?f.policy!=='Manual only':!!f.auto}
   assert(patch.places.length,'Choose one or more compatible facilities.')
   if(s.library){
    Object.assign(patch,{layout:f.layout,failure:f.failure,harder:f.harder,mode:f.mode,log:f.log})
    if(f.mode==='notes'){patch.reps=0;patch.score=''}
    if(f.mode==='paired')assert(patch.reps%2===0,'Choose equal sets for A and B.')
    if(duplicate)Object.assign(patch,{references:d.references||[],diagram:d.diagram||'',mistake:d.mistake||'',interpret:d.interpret||'',course:d.course||''})
   }
   assert(patch.name&&patch.why&&patch.steps.length&&(patch.score||patch.mode==='notes'),'Name, objective, steps and criteria are required.')
   const existing=id&&!duplicate
   if(s.library){
    assert(!existing||!s.draft?.results.some(r=>r.drill===id),'Finish the saved practice before changing this drill.')
    assert(!existing||d.skill===patch.skill,'Use Duplicate for a different skill.')
    assert(!existing||!f.cosmetic||sameMeasure({layout:'',mode:'hits',failure:'',harder:'',...d},patch),'This edit needs a new score series.')
    patch.content=uid();patch.protocol=f.cosmetic?scoreSnapshot(d).protocol:uid()
    if(duplicate)patch.derived=d.derived||d.id
    if(f.cosmetic&&d.mode===undefined)delete patch.mode
   }
   if(existing)assert(!s.priorities.some(p=>p.drillId===id&&(p.skill!==f.skill||p.club&&f.club&&p.club!==f.club)),'A linked priority uses another skill or club. Duplicate this drill to create a separate version.')
   const item=existing?d:record({...patch,custom:true,archived:false,history:[],rev:1})
   const ok=await save(n=>{if(existing)revision(drillFor(n,id),patch,'Edited drill');else n.custom.push(item)
    if(n.library?.planner){
     const old=existing?preference(s,d):{mode:'Eligible',frequency:patch.frequency,equipped:true}
     if(!existing||old.mode!==f.policy)setPreference(n,item.id,f.policy,Math.min(old.frequency,patch.frequency),old.equipped)
    }
   },'Drill saved')
   if(ok)drillDetail(item.id)
  },'Save drill')
}
function customView(d){
 const rows=results(s).filter(r=>r.drill===d.id)
 const refs=s.priorities.filter(p=>p.drillId===d.id)
 show(d.name,buttons(tag(d.archived?'Archived':d.source)+tag(d.tier)+tag('Level '+d.level))+spacer+
  hint(d.why)+sub(d.skill+' · '+d.min+' min · '+d.reps+' reps · '+d.frequency+'× weekly')+
  sub([nameOfClub(d.club),d.kit,d.places.join(' / ')].filter(Boolean).join(' · '))+instructions(d)+
  sub('Success · '+d.score)+sub(d.notes)+spacer+join(refs.map(p=>row(p.title,p.tier+' · '+coachState(p,date),act('Review','managePriority',p.id))))+
  (!d.archived&&eligible(s,d)?select('place','Practice location',d.places)+spacer+buttons(primary('Start drill','solo',d.id)+act('Review plan','propose')):hint('Unavailable for practice. Check archive status and equipment.'))+
  buttons((s.library?.planner?act('Selection','pickPref',d.id):'')+(!d.archived?act('Use in a lesson','linkDrill',d.id):'')+act('Edit','custom',d.id)+act('Duplicate','duplicate',d.id)+act(d.archived?'Restore':'Archive','archiveDrill',d.id))+
  details('Scored history · '+rows.length,table(['Day','Version','Place','Score'],rows.map(r=>[r.date,r.drillRev,r.place,r.hits+'/'+r.tries]))+act('Compare tests','tests'))+
  details('Previous versions · '+d.history.length,join(d.history.slice().reverse().map(h=>row('v'+h.before.rev+' · '+h.before.name,h.before.steps.join(' · '))))))
}
function archiveDrill(id){
 const d=drillFor(s,id)
 show(d.archived?'Restore drill':'Archive drill',(s.library?.planner?sub('Selection when active · '+preference(s,d).mode+' · '+preference(s,d).frequency+' per week.'):'' )+hint('Scores and prior instructions stay in history. An active priority will keep protecting its scope even if its drill is archived. Reapprove any replacement minutes.'),async()=>{
  const ok=await save(n=>revision(drillFor(n,id),{archived:!d.archived,...(n.library?{content:uid(),protocol:scoreSnapshot(d).protocol}:{})},d.archived?'Restored':'Archived'),'Library updated')
  if(ok)myDrills()
 },d.archived?'Restore drill':'Archive drill')
}

function balanceForm(from=date){
 show('Practice balance',numeric('share','Maximum assigned time per visit (%)',s.profile.share,0,100,1,'required')+tick('extras','Include optional drills in this preview')+
  hint('A 40% limit permits up to 36 minutes in a 90-minute visit. Drills must fit in full. Set zero to propose removing existing allocations. Existing manual visits, warm-ups and virtual rounds are protected.'),
  f=>previewCoaching(from,'',+f.share,!!f.extras),'Preview changes')
}
function previewCoaching(from=date,message='',share=s.profile.share,extras=false){
 const plan=propose(s,from,share,extras)
 const affected=availableSlots(plan.calendar).filter(x=>x.exceptionIds&&!x.optional&&x.date>=from&&x.date<=plan.end)
 const description=blocks=>blocks.map(b=>b.name+' '+b.min+' min'+(b.protocol?' · '+b.protocol:'')).join(' · ')
 const items=plan.changes.map((v,i)=>{
  const added=sum(v.alloc.map(a=>a.minutes))
  return '<section class="full coachTile">'+tick('visit'+i,dateLabel(v.x.date)+' · '+v.x.place+' · '+v.x.planned+' min',true)+
   sub('Current · '+description(v.before))+'<h3>'+added+' assigned · '+sum(v.after.filter(b=>!b.priorityId&&!b.custom).map(b=>b.min))+' general min · '+(v.x.planned-sum(v.after.map(b=>b.min)))+' held min</h3>'+
   sub('Proposed · '+description(v.after))+join(v.after.filter(b=>b.reason).map(b=>hint(b.reason)))+'</section>'
 })
 show('Review training changes',(message?hint(message):'')+
  (affected.length?hint('Availability applied · '+affected.filter(x=>!x.planned).length+' excused and '+affected.filter(x=>x.planned).length+' shortened. No time added to other days.'):'')+
  sub(plan.from+' – '+plan.end+' · '+share+'% limit per visit · '+(extras?'Optional drills included':'Required and recommended'))+
  '<div class="full">'+buttons(act('Adjust balance','balance',from)+act('Keep schedule','close'))+'</div>'+
  (plan.gaps.length?hint('Required drills without a new placement · '+plan.gaps.join(', ')+'. Check frequency, time, club, date range and facility. No extra visits added.','notice'):'')+
  (items.length?join(items):hint('No available changes. Current plans, manual visits and active drafts stay in place.'))+
  sub('Only checked visits change. Accepting a future visit creates its regular week. The limit is saved with your approval.'),async f=>{
   const ids=plan.changes.filter((_,i)=>f['visit'+i]).map(c=>c.x.id)
   if(items.length)assert(ids.length,'Check at least one visit or choose Keep schedule.')
   await save(n=>applyProposal(n,plan,ids),'Saved · '+ids.length+' visits adjusted')
  },items.length?'Approve checked visits':'Save balance')
}
function slotExplanation(x){
 const a=resolveBlocks(s,x)
 if(x.constraint)a.warnings.unshift(x.constraint+' · '+(x.baseMinutes-x.planned)+' minutes excused.')
 if(x.heldAllocation)a.warnings.push('An instructor block no longer fits your time budget. Review the practice balance.')
 return join([...new Set([...a.warnings,...a.blocks.filter(b=>b.reason).map(b=>x.selection?b.name+' · '+b.reason:b.reason)])].map(v=>hint(v)+spacer))
}


function reportPage(){
 let w=selectedReview||monday(date),t=report(s,w,date),old=s.reviews.filter(x=>x.week===w)
 return grid(card('Week of '+dateLabel(w),buttons(act('Previous','reportWeek','-7')+(w<monday(date)?act('Next','reportWeek','7'):'')+act('Current','reportWeek','0'))+spacer+'<div class="report" id="report">'+esc(t)+'</div>'+spacer+buttons(primary('Copy report','copy')+button('Save review','freeze')+act('Download','downloadReport'))),
 card('Review decisions',sub('The copy omits session notes. Check setup names before sharing. Save a review to freeze the evidence for the next decision.')+spacer+act('How priorities work','priorities')+join(old.map(x=>row('Saved version',new Date(x.createdAt).toLocaleString(),act('Read','readReview',x.id)))))+
 card('Practice consistency',table(['Week','Min','Due done','Time'],s.weeks.filter(q=>q<=w).sort().reverse().slice(0,12).map(q=>{let a=adherence(s,q);return [q,a.minutes,pct(a.completion),pct(a.time)]}))+sub('Current streak · '+streak()+' completed practice days. Rest days with no required session are neutral.')))
}
function streak(){
 const calendar=availableSlots(s)
 let count=0
 for(let d of [...new Set(calendar.filter(x=>x.date<=date&&!x.optional&&x.status!=='excused').map(x=>x.date))].sort().reverse()){
  let a=calendar.filter(x=>x.date===d&&!x.optional&&x.status!=='excused')
  if(a.every(x=>status(s,x)==='done'))count++
  else if(d<date)break
 }
 return count
}
function saveReview(){
 let w=selectedReview||monday(date),d=decision(s,w===monday(date)?date:shift(w,6)),text=report(s,w),apply=d.change&&s.profile.lock==='Auto'&&w===monday(date)
 const limit=focusLimit(s,date)
 show('Save weekly review',hint(apply?'Fresh evidence supports shifting up to '+limit+'% of flexible time toward '+d.top+'. New weeks use this focus. Saved adaptive visits stay in place.':'Store this version and its evidence. Existing commitments stay in place.')+(apply?tick('apply','Use the new focus on upcoming plans',true):''),f=>save(n=>{n.reviews.push(record({...d,text}));if(f.apply){n.focus={skill:d.top,since:date,adapted:true,limit};if(!n.library?.planner)rebuild(n,shift(monday(date),7))}},'Review saved'))
}
function priorities(){
 const d=decision(s,date)
 show('Coaching priorities',hint('Current focus · '+focusSkill(s)+'. Active lessons have priority. Repeated evidence weighs more than one round.')+join(d.ranks.map(x=>row(x.skill,x.why,tag(x.pts+' pts'))))+spacer+
 sub('After two index readings at goal at least 14 days apart in 56 days, with no intervening miss and a reading in the last 14 days, the next approved automatic summer adjustment uses a 5% cap. Otherwise 10%. Your index alone never triggers a change.')+sub(s.library?'Six matched dates compare two groups of three. A lower recent median adds two priority points. An improved median with no severe-miss warning subtracts one. Instructor tests, paired comparisons and checklists do not change ranking.':'Two qualifying tests below target or two comparable outdoor blocks below target each add 2. Independent costly events on separate dates add 1. Two test passes subtract 1. Missing evidence stays unranked at zero.')+
 sub('Outdoor blocks require five comparable rounds each, matching hole counts within 120 days and 20 chances per block for rates. A 2-point lead needs two weekly reviews, fresh evidence and a 14-day hold. Save reviews in Log.')+spacer+buttons(act('Edit rules','settings')+act('Testing history','tests')))
}

function settings(){
 let p=s.profile
 show('Settings',buttons(act('Weekly availability','availability')+act('Availability & exceptions','exceptions')+act('Equipment','bag')+act('Backups','data'))+
 field('name','First name',p.name)+select('hand','Handedness',['Right','Left'],p.hand)+field('miss','Typical miss',p.miss)+select('lock','Focus override',['Auto',...skills.slice(0,4)],p.lock)+numeric('goal','Index goal',p.goal,-20,54,.1,'required')+dateField(p.end,'end','Goal date',false)+
 details(s.library?'Legacy assessment rules':'Assessment and coaching rules','<div class="fields">'+numeric('pass','Pass %',p.pass,1,100,1,'required')+numeric('easy','Simplify below %',p.easy,0,99,1,'required')+numeric('attempts','Attempts per test',p.attempts,1,100,1,'required')+numeric('days','Retest window in days',p.days,2,366,1,'required')+'<h3>Personal outdoor targets</h3>'+join(Object.keys(p.targets).map(k=>numeric(k,({gir:'GIR %',three:'Three-putts / 18',playable:'Playable tee %',scramble:'Scramble %'})[k],p.targets[k],0,k==='three'?18:100,.1,'required')))+hint('These are editable challenges. They are not scratch benchmarks.')+'</div>')+
 tick('apply','Refresh unstarted default plans from today',false)+sub('Manual edits and completed practice stay unchanged. A focus override affects new default plans.'),f=>save(n=>{
  let q=n.profile
  Object.assign(q,{name:f.name,hand:f.hand,miss:f.miss,lock:f.lock,end:f.end})
  for(let k of ['goal','pass','easy','days','attempts'])q[k]=+f[k]
  for(let k of Object.keys(q.targets))q.targets[k]=+f[k]
  if(f.apply)rebuild(n,date)
 },'Settings saved'))
}
function availability(){
 let p=s.profile
 show('Weekly availability','<div class="full">'+button('Availability & exceptions','exceptions')+'</div>'+hint('Winter minutes by day. Two equal outdoor days split by venue. Other patterns use the selected shares. Set a day to zero to keep it open. Edit a session separately for one-off changes.')+
 join(weekdays.map((d,i)=>numeric('w'+i,d+' · winter min',p.winter[i],0,300,1,'required')+select('s'+i,d+' · outdoor',[['0','Off'],['1','Available'],['2','Double share']],p.summer[i])))+numeric('budget','Outdoor minutes per week',p.budget,0,600,1,'required')+
 details('Season boundaries · MM-DD','<div class="fields">'+join(['Transition','Scoring','Pressure','Review','Winter'].map((d,i)=>field('p'+i,d,p.phases[i],'text','required')))+'</div>')+(s.library?.planner?tick('rebuild28','Also recalculate saved flexible visits, including today. Leave unchecked for new weeks only.'):hint('Saving recalculates future default sessions including today. Review instructor minutes again if the blocks change. Manual, completed and in-progress sessions are preserved.')),f=>save(n=>{
  let q=n.profile
  q.winter=q.winter.map((v,i)=>+f['w'+i]);q.summer=q.summer.map((v,i)=>+f['s'+i]);q.budget=+f.budget;q.phases=q.phases.map((v,i)=>f['p'+i])
  validateState(n);if(!n.library?.planner||f.rebuild28)rebuild(n,date)
 },'Availability updated'),'Apply schedule')
}

const clubTypes=['Wood','Iron','Wedge','Putter']
const formGrid=body=>'<div class="fields">'+body+'</div>'
const seriesName=c=>c.name+(num(c.loft)?' · '+c.loft+'°':'')
function bagForm(){
 const bag=s.clubs
 const lines=bag.map((c,i)=>'<div class="clubLine full">'+tick('c'+c.id,seriesName(c)+' · '+c.type+(c.active?'':c.removed?' · removed':' · archived'),c.active)+
  details('Edit '+c.name,formGrid(field('name'+i,'Club name',c.name,'text','required')+numeric('loft'+i,'Loft °',c.loft??'',0,90)+select('type'+i,'Type',clubTypes,c.type)+
  (!c.active&&!c.removed?tick('remove'+i,'Remove from archived list · recoverable'):'')+sub('Replacing equipment? Archive this club and add the replacement separately.')) )+'</div>')
 const removed=lines.filter((_,i)=>bag[i].removed)
 const equipment=join(lines.filter((_,i)=>!bag[i].removed))+(removed.length?details('Removed clubs · '+removed.length,sub('Check a club and save to return it to the active bag.')+join(removed)):'')
 show('Bag & wedge swings',hint('Uncheck and save to archive. Recheck to reactivate. Edit an archived club to remove it from the list. All history is retained.')+
 field('newClub','Add club')+select('type','Club type',clubTypes)+numeric('loft','New loft °','',0,90)+
 field('swings','Wedge feels · separate with commas',s.profile.swings.join(', '),'text','required','full')+sub('Keep Full to share full carries with Map My Bag. Earlier names stay in history.')+
 equipment,f=>save(n=>{
   n.clubs.forEach((c,i)=>{
    c.name=f['name'+i].trim()
    c.type=f['type'+i]
    if(f['loft'+i]!=='')c.loft=+f['loft'+i];else delete c.loft
    c.active=!!f['c'+c.id]
    if(c.active)delete c.removed
    else if(f['remove'+i])c.removed=true
   })
   assert(f.newClub.trim()||!f.loft,'Give the new club a name.')
   if(f.newClub.trim())n.clubs.push(record({name:f.newClub.trim(),type:f.type,active:true,...(f.loft?{loft:+f.loft}:{})}))
   let active=n.clubs.filter(c=>c.active)
   assert(active.length&&new Set(active.map(c=>c.name.toLowerCase())).size===active.length,'Use distinct active club names and keep one or more clubs.')
   n.profile.swings=f.swings.split(',').map(x=>x.trim()).filter(Boolean)
   assert(n.profile.swings.length&&new Set(n.profile.swings.map(x=>x.toLowerCase())).size===n.profile.swings.length,'Enter distinct swing names.')
   if(!active.some(c=>c.id===clubFilter))clubFilter=''
   if(!n.profile.swings.includes(swingFilter))swingFilter=n.profile.swings[0]
 },'Bag saved'))
}
const roundCaptions={...roundFields,relative:'Score relative to par',gimme:'Gimmes',settings:'Putting & conditions',segment:'Holes played',...Object.fromEntries(virtualRates.map(([k,_,label])=>[k+'Pct',label+' %']))}
const referenceField=()=>details('Use a screenshot',field('refImage','Local reference only','','file','accept="image/*" id="shot-image"')+'<img class="shotpreview full" id="reference" hidden alt="Reference for manual entry">'+sub('Copy only what you can read. The image stays on this device.'))
function wireReference(){
 $('#shot-image').onchange=e=>{let file=e.target.files[0];if(file){if(screenImg)URL.revokeObjectURL(screenImg);screenImg=URL.createObjectURL(file);$('#reference').src=screenImg;$('#reference').hidden=false}}
}
function virtualForm(old){
 const x=old||{}
 const optNum=(k,n,max=500)=>numeric(k,n,x[k]??'',0,max,1)
 show('Virtual golf',dateField(x.date||date)+numeric('holes','Holes played',x.holes??'',1,18,1,'required')+
 field('course','Course',x.course,'text','required','full')+
 select('direction','Score vs par',['Over','Under','Even','Unknown'],num(x.relative)?x.relative<0?'Under':x.relative===0?'Even':'Over':'Over')+
 numeric('relative','Strokes from par',num(x.relative)?Math.abs(x.relative):'',0,500,1)+note('notes','Observations',x.notes)+
 details('Optional score & simulator settings',formGrid(optNum('score','Total strokes')+field('tees','Tees',x.tees)+field('settings','Putting mode & conditions',x.settings)+field('gimme','Gimmes · e.g. 6 ft or off',x.gimme)+field('segment','Which holes? e.g. 1–7',x.segment)+sub('Automatic putting and gimmes can change scores. Compare like settings only.')))+
 details('Optional stats',formGrid(optNum('putts','Putts')+optNum('three','Holes with three putts')+optNum('penalty','Penalty strokes')+
 hint('Use a percentage OR counts for each stat. For greens we use holes played if you leave the total blank. For other stats enter the total only if known.')+
 join(virtualRates.map(([a,b,title])=>'<h3>'+esc(title)+'</h3>'+numeric(a+'Pct','Percent · 0–100',x[a+'Pct']??'')+optNum(a,roundFields[a],18)+optNum(b,roundFields[b],18)))))+referenceField(),f=>{
  if(f.direction==='Unknown'){assert(!f.relative,'Clear strokes or choose Over or Under.');delete f.relative}
  else if(f.direction==='Even'){assert(!+f.relative,'Even par means zero strokes from par.');f.relative=0}
  else if(f.relative!=='')f.relative=+f.relative*(f.direction==='Under'?-1:1)
  if(f.gir!==''&&f.girChances==='')f.girChances=f.holes
  if(f.relative!==undefined&&f.relative!==''&&f.score!=='')assert(+f.score-f.relative>=+f.holes,'Total strokes and score relative to par disagree.')
  return commitEntry('rounds',normalize('rounds',{...x,...f,kind:'virtual'},s),old)
 },'Save virtual round')
 wireReference()
}
function summaryInputs(i,label,tech){
 const input=(k,n)=>{
  const [name,min,max]=summaryMetrics[k]
  return numeric(k+i,n||name,'',min,max,k==='samples'?1:'any','inputmode="'+(min<0?'text':'decimal')+'"')
 }
 return '<div class="full measure">'+input('average',label)+details(tech?'Session metrics':'More',formGrid(join(Object.keys(summaryMetrics).filter(k=>k!=='average').map(k=>input(k)))))+'</div>'
}
function summaryForm(kind){
 const tech=kind==='Technical practice', wedge=kind==='Wedge test'
 const bag=clubs().filter(c=>wedge?c.type==='Wedge':c.type!=='Putter')
 const cells=tech?[{}]:bag.flatMap(c=>(wedge?s.profile.swings:['Full']).map(swing=>({c,swing})))
 if(!cells.length)return bagForm()
 show(tech?'Technical practice':wedge?'Wedge test':'Map My Bag',dateField()+field('conditions','Session or conditions')+
 (tech?select('clubId','Summary covers',[['','Whole session'],...clubs().map(c=>[c.id,seriesName(c)])])+numeric('minutes','New minutes to log','',1,1440,1)+sub('Leave minutes blank if already logged. Add another summary for a different club. These averages stay out of your carry map.'):hint('Enter average carry in yards for any rows. Empty rows stay unchanged. Specify a different session name for another test on the same date.'))+
 referenceField()+join(cells.map(({c,swing},i)=>summaryInputs(i,tech?'Average carry · yd':seriesName(c)+(wedge?' · '+swing:'')+' (yd)',tech)))+
 note('notes','Notes or extra readings with units'),f=>save(n=>{
  assert(f.date<=day(),'Choose a measurement date up to today.')
  const sessionId=tech&&f.minutes?uid():null
  const batch=[]
  cells.forEach(({c,swing},i)=>{
   const readings=Object.fromEntries(Object.keys(summaryMetrics).filter(k=>f[k+i]!=='').map(k=>[k,+f[k+i]]))
   if(!tech&&!Object.keys(readings).length)return
   const club=c||clubs().find(z=>z.id===f.clubId)
   const item=record({kind,date:f.date,clubId:club?.id||'',clubLabel:club?seriesName(club):'Whole session',swing:swing||'Session',conditions:f.conditions.trim(),notes:f.notes.trim(),...readings,...(sessionId?{sessionId}:{})})
   assert(tech||item.average>0,'Add average carry for '+item.clubLabel+' or clear its extra fields.')
   assert(!n.events.some(v=>!v.void&&v.kind===kind&&summaryIdentity(v)===summaryIdentity(item)),item.clubLabel+' already saved for this date and session. Check history before adding another.')
   batch.push(item)
  })
  assert(batch.length,'Enter at least one average carry.')
  if(sessionId)n.sessions.push(record({id:sessionId,title:'Technical practice · '+batch[0].clubLabel,date:f.date,place:'TrackMan',minutes:+f.minutes,results:[],complete:true,notes:f.notes.trim()}))
  n.events.push(...batch)
 },'Saved on this device'),tech?'Save summary':'Save measured carries')
 wireReference()
}


function gapTitle(g){return g.a.label+' / '+g.b.label}
function distanceHint(wedge=false,task='',place=''){
 if(protectedNow(s,date).length)return ''
 let rows=latestMap(s,wedge,date)
 if(task==='map')rows=rows.filter(x=>x.type==='Iron')
 if(task==='safe')rows=rows.filter(x=>x.type!=='Wedge')
 if(task==='mix')rows=rows.filter(x=>x.type!=='Wood')
 if(place==='Short area')rows=rows.filter(x=>x.average<=45)
 const gaps=mapGaps(rows)
 if(!rows.length)return ''
 const gap=gaps.find(g=>g.flag==='SD bands overlap'||g.flag==='Close carries')||gaps.find(g=>g.flag==='Test the gap')
 if(task)return hint('Carry reference · '+rows.slice(0,4).map(x=>x.label+' '+fmt(x.average)+' yd').join(' · ')+'. Check conditions and follow the drill below.')+spacer
 return hint(gap?gapTitle(gap)+' · '+fmt(gap.yards)+' yd apart. Alternate three shots each under the same conditions. Check separation before relying on the gap.':'Measured carry · '+rows[0].label+' '+fmt(rows[0].average)+' yd. Verify today’s carry and choose a landing area away from trouble.')+spacer
}
function targetFinder(wedge){
 const rows=latestMap(s,wedge,date)
 show('Plan a carry',numeric('target','Landing distance · yd','',1,700,'any','required')+hint('Use a safe landing area. Allow room for dispersion, lie, wind and rollout. Carry averages do not guarantee a hazard clearance.')+'<div class="full" id="carryAdvice" aria-live="polite"></div>',f=>{
  const nearest=[...rows].sort((a,b)=>Math.abs(+f.target-a.average)-Math.abs(+f.target-b.average)).slice(0,3)
  $('#carryAdvice').innerHTML=hint('Nearest measured averages · '+(protectedNow(s,date).length?'Follow your instructor’s club and swing restrictions.':'Use only if appropriate for the shot.'))+
   join(nearest.map(x=>row(x.label,fmt(x.average)+' yd · '+fmt(Math.abs(f.target-x.average))+' yd '+(f.target>x.average?'short':f.target<x.average?'long':'difference')+' · '+x.date+(num(x.spread)?' · SD '+fmt(x.spread):' · variability unknown'))))
 },'Compare carries')
}
function mappingPanel(wedge){
 const bag=clubs().filter(c=>wedge?c.type==='Wedge':c.type!=='Putter'),rows=latestMap(s,wedge,date)
 const gaps=mapGaps(rows)
 const history=ordered(s.events.filter(v=>!v.void&&[...summaryKinds,'carry report'].includes(v.kind)&&(!wedge||v.kind==='Wedge test'||s.clubs.some(c=>c.id===v.clubId&&c.type==='Wedge'))))
 const swings=wedge?s.profile.swings:['Full']
 const matrix=table(['Club',...swings],bag.map(c=>[seriesName(c),...swings.map(sw=>{
  const x=rows.find(x=>x.clubId===c.id&&x.swing===sw)
  return x?fmt(x.average):'—'
 })]))
 const log=history.map(x=>row(x.date+' · '+(x.clubLabel||nameOfClub(x.clubId))+' · '+x.swing,[x.kind,x.conditions,...Object.keys(summaryMetrics).filter(k=>num(x[k])).map(k=>summaryMetrics[k][0]+' '+fmt(x[k],2)),x.notes].filter(Boolean).join(' · '),act('Archive','archive','events|'+x.id)))
 return card(wedge?'Wedge carries':'Map My Bag',buttons(primary(wedge?'Log wedge test':'Update carries',wedge?'wedgeSummary':'mapBag')+(!wedge?button('Technical practice','techSummary'):'')+act('Edit bag','bag')+(rows.length?act('Plan a carry','targetFinder',wedge?'wedge':'bag'):''))+
 sub('Latest measured averages in yards. A dash means unknown. Rolling reports are never added together. Full wedge carries appear in both views.')+matrix+
 (gaps.length?details('Distance gaps · '+gaps.filter(x=>x.flag!=='—').length+' to check',table(['Longer / shorter','Gap · yd','Review'],gaps.map(g=>[gapTitle(g),fmt(g.yards),g.flag]))+sub('Check gaps up to 5 yd or from 16 yd and overlapping ±1 SD bands. These are practice cues. Confirm comparable settings in history.')):'')+
 distanceHint(wedge)+details('Summary history · '+history.length,join(log)||sub('No measurements saved.')))+spacer
}
function startingIndex(){
 const series=values(s,'index'),start=series.filter(x=>x.window==='Corrected starting index').at(-1)
 if(!start)return ''
 const delta=series.at(-1).index-start.index
 return hint('Corrected start '+metricValue('index',start.index)+' · '+(delta===0?'No change':fmt(Math.abs(delta))+(delta<0?' lower':' higher'))+' since '+start.date+'. The original planning snapshot stays in History.')+spacer
}

function homePutting(){
 const slot=weekSlots(monday(date)).find(x=>x.date===date&&x.place==='Home'&&status(s,x,date)==='planned'&&x.id!==s.draft?.slot&&(!s.library||!resolveBlocks(s,x).unresolved)&&planBlocks(s,x).every(b=>(b.skill==='Putting'||b.drill==='review')&&!b.held&&!b.priorityId))
 const drills=drillList(s).filter(d=>d.skill==='Putting'&&d.places.includes('Home')&&allowedAt(s,soloSlot(d,'Home'),d))
 show('Home putting',numeric('minutes','Minutes','',1,1440,1,'required inputmode="numeric"')+select('drill','Drill',[['','Unscored'],...drills.map(d=>[d.id,d.name])])+
 (slot?tick('credit','Completed today’s scheduled home session · '+slot.planned+' min'):'')+
 details('Optional results & notes',formGrid(numeric('hits','Successes','',0,9999,1)+numeric('tries','Attempts','',1,9999,1)+field('setup','Distance and cup')+note('notes','Notes')+manualProtocol(true))),f=>{
  const d=drills.find(d=>d.id===f.drill)
  assert(!f.hits&&!f.tries||d?.score&&f.hits&&f.tries&&+f.hits<=+f.tries,'Choose a scored drill and enter successes and attempts.')
  const owner=d?.custom?assignedTo(s,f.credit?slot:soloSlot(d,'Home'),d):null
  const item=record({date,place:'Home',title:d?.name||'Home putting',minutes:+f.minutes,notes:f.notes,complete:true,...(slot&&f.credit?{slot:slot.id,commitment:slot.planned}:{}),results:d?[{...logProtocol(d,f),name:d.name,drill:d.id,skill:d.skill,level:d.level,setup:f.setup,hits:+f.hits,tries:+f.tries,drillRev:d.rev,priorityId:owner?.id,lessonId:owner?.lessonId,priorityRev:owner?.rev}]:[]})
  return save(n=>n.sessions.push(item),'Putting saved')
 },'Save putting')
}
const quick=()=>'<div class="actions">'+join([['Practice','manual'],['Home putting','homePutting'],['Lesson','lesson'],['Snapshot','snapshot'],['Handicap','handicap'],['Outdoor round','round'],['Virtual golf','virtual'],['Technical practice','techSummary'],['Map My Bag','mapBag'],['Wedge test','wedgeSummary'],['TrackMan shot','shot'],['Skills test','vendor'],['Import file','import'],['Weekly review','review']].map(([name,a])=>button(name,a,'','soft')) )+'</div>'
function guide(){
 show('Guide & references',hint('Open Today and start the scheduled visit. For ad hoc practice choose a drill. Always use TheGrint on the course.')+spacer+
 details('Adaptive drill selection',sub('Open Drills → Adaptive selection. Check both devices are on 2.8, have the same synced revision and have independent backups before enabling it once. Sync the second device before making changes there.')+sub('Opening a new week saves it. Change a saved flexible visit only through Week → Review visits → Compare. Check the differences and approve that visit, or keep it. A personal drill import starts manual unless you opt in. Instructor assignments stay protected.')+sub('A required target that cannot fit appears under Week. It never creates extra visits. The club and facility must match. Uncheck the equipment box when a drill needs unavailable supplies.'))+
 sub('Use Log → Lessons to add a technical priority, review restrictions or approve replacement minutes. Drills → My drills stores your assignments. Updating on the same website keeps this device’s saved records. Keep independent backups.')+sub('Under Week, add an exception for one day, a range or a recurring change. Review affected visits before saving. Restrictions never create catch-up time.')+sub('Settings changes your bag, goals and time. Log holds your lessons, historical records, weekly review and JSON backup. Export a copy before clearing this browser or switching devices.')+
 sub(privateSetup?'This file runs without hosting. Open the same file in the same normal browser profile. For the installable version, serve the separate web folder over HTTPS.':'Install from a browser menu where supported, or Share → Add to Home Screen on iPhone. Confirm Offline ready before disconnecting.')+
 sub('Storage belongs to this browser profile and origin. Anyone using the same profile may access it. See Log → Data for this device’s Google connection and last verified revision. Always keep private backups outside the browser.')+spacer+
 details('Research register · 44 sources',join(Object.entries(sources).map(([key,v])=>'<p>'+ref(key)+'</p>'+sub(v[1])+spacer)))+act('Backup & restore','data'))
}

function dataPage(){
 return '<div id="syncPanel">'+cloudCard()+'</div>'+spacer+grid(card('Import records',hint('Preview a CSV or JSON array before saving. Use the templates below. Native TrackMan and TheGrint files have not been verified.')+spacer+buttons(primary('Review file','import')+button('Use screenshot','snapshot'))+spacer+
 join(Object.keys(templates).map(type=>row(({snapshots:'Stat snapshots',rounds:'Outdoor & virtual',shots:'TrackMan readings',legacy:'Original Sheet'})[type],s[type].filter(x=>!x.void).length+' records',buttons(act('Template','template',type)+act('CSV','csv',type)))))+
 sub('Shot units · yards, degrees, mph and rpm. Right is positive. Percentages use 0–100. Date format YYYY-MM-DD.')+details('Example field mapping',table(['Data','Fields'],[['Shots','session, order, club, swing, lie, normalized, carry, side'],['Rounds','kind = outdoor or virtual, holes, score'],['Snapshots','source, window, gir, putts, index'],['Legacy','Original seven Sheet columns']]))+details('Import history',join(s.imports.map(x=>row(x.type,x.date+' · '+x.count+' accepted · '+x.held+' held')))||sub('No imports.'))),
 card('Practice CSVs',sub('Use these for analysis. Restore from the full backup below.')+buttons(act('Sessions','csv','sessions')+act('Drill results','csv','results')+act('Lessons','csv','lessons')))+
 card('Backup & recovery',(s.library?(privateSetup?'':'<p><a href="./recovery.html" target="_blank" rel="noopener">Verify a backup without restoring</a></p>')+spacer:'')+sub('Keep an independent copy of your data. CSV extracts are for analysis. Use JSON to restore all records, including assignments and saved drafts. Versions 2.0 through 2.8 are supported. Keep separate backups even when connected. Confirm the latest revision before switching devices.')+spacer+button('Export full backup','backup','','primary wide','down')+spacer+button('Export encrypted backup','secure','','soft wide')+sub('The full backup above is readable JSON. Choose encrypted for transfers. This protects the file only.')+spacer+button('Restore JSON','restore','','outline wide')+spacer+act('Previous restore point','rollback')+sub(s.backup?'Last export requested '+s.backup:'No export recorded on this device.')+spacer+hint('Backups contain private information. Keep them off public repositories. Verify a full backup before any restore or device change.','notice'))+
 card('Storage',sub('Saves use IndexedDB and can be lost if site data is cleared. Request persistent storage if supported.')+act('Check storage','persist')+act('Guide & research','guide')))
}
function importForm(type='snapshots'){
 show('Import data',select('type','Destination',Object.keys(templates),type,'','full')+'<label class="full">CSV or JSON file<input type="file" accept=".csv,.json,text/csv,application/json" name="file"></label>'+note('paste','Or paste a CSV table or JSON array')+hint('Supply one source. Blank means unknown. This is a review step only. For shot data use yards, degrees, mph and rpm.'),async(f,form)=>{
  const file=form.elements.file.files[0];assert(!!file!==!!f.paste.trim(),'Choose a file or paste data.')
  const raw=file?await file.text():f.paste
  let decoded=decode(raw)
  assert(decoded.headers.length<=100,'Too many columns. Select a smaller extract.')
  staged={...decoded,type:f.type,hash:await digest(raw),raw}
  mapping()
 },'Map fields')
}
function mapping(){
 const {headers,type,hash}=staged
 let opts=[['','Ignore'],...templates[type]]
 show('Match columns',hint('Confirm each mapping. Unknown columns remain in the raw accepted row. '+(s.imports.some(x=>x.hash===hash)?'This file has been seen before.':''))+join(headers.map((h,i)=>select('m'+i,h,opts,templates[type].find(v=>v.toLowerCase()===h.toLowerCase().trim())||'')))+
 (type==='shots'?tick('units','I verified yards, mph, degrees and rpm. Side is positive right. Each row marks normalized as yes or no.'):''),f=>{
  let map=Object.fromEntries(headers.map((h,i)=>[h,f['m'+i]]).filter(x=>x[1]))
  assert(Object.keys(map).length&&new Set(Object.values(map)).size===Object.keys(map).length,'Choose unique destination columns.')
  assert(type!=='shots'||f.units,'Verify shot units first.')
  staged.map=map;staged.checks=preview(s,type,staged.rows,map)
  reviewImport()
 },'Preview rows')
}

function reviewImport(){
 const a=staged.checks,ready=a.filter(x=>x.status==='Ready'),held=a.filter(x=>x.status!=='Ready')
 show('Review import',hint(a.length+' rows · '+ready.length+' ready · '+held.filter(x=>x.status==='Duplicate').length+' duplicate · '+held.filter(x=>x.status==='Review').length+' conflicts · '+held.filter(x=>x.status==='Error').length+' invalid.')+
 (staged.type==='legacy'?hint('All accepted rows stay in the legacy archive. Round lengths, scoring units and timestamps must be confirmed before use.','notice'):'')+
 '<div class="full">'+table(['Row','Result','Reason or mapped data','Source'],a.slice(0,200).map(r=>[r.i+1,r.status,r.error||JSON.stringify(r.x),JSON.stringify(r.raw)]))+
 sub('First 200 shown. Download the full review for all rows. Duplicates and conflicts are held. Resolve them in a new source file or enter separately.')+
 buttons(act('Download review','reviewFile')+act('Remap','mapping'))+'</div>'+
 (ready.length?tick('apply','Accept only the '+ready.length+' ready rows and keep the rest out of the database.'):sub('No records can be added.')),ready.length?async f=>{
  assert(f.apply,'Confirm the accepted row count.')
  let batch=record({date,type:staged.type,hash:staged.hash,map:staged.map,count:ready.length,held:held.length})
  await save(n=>{n.imports.push(batch);for(let r of ready)n[staged.type].push(record({...r.x,raw:r.raw,batch:batch.id}))},ready.length+' records added',false,true)
  staged=null
 }:null,'Import accepted rows')
}
async function backup(password=""){
 const snapshot=structuredClone(s);if(snapshot.draft){tickClock(snapshot.draft);snapshot.draft.started=null}
 const bundle=await pack(snapshot),json=JSON.stringify(bundle)
 const contents=password?await sealBackup(json,password):json
 download('Scratch-'+(password?'encrypted-':'backup-')+bundle.at.replace(/[:.]/g,'-')+'.json',contents)
 await save(n=>n.backup=date,'Backup requested. Check Downloads.')
}
function restoreForm(){
 show('Verify backup','<label class="full">Full JSON backup<input type="file" name="file" required accept=".json,application/json"></label>'+field('password','Passphrase · encrypted files only','','password','autocomplete="off"','full')+hint('No changes until the checksum, version and references pass, and you confirm replacement.'),async(f,form)=>{
  const raw=await openBackup(await form.elements.file.files[0].text(),f.password)
  restoreData=await unpack(raw);confirmRestore(JSON.parse(raw).at)
 },'Verify file')
}
function confirmRestore(at=''){
 const sides=compareCopies(s,restoreData,stores)
 const protectedKeys=['date','source','window',...Object.keys(metrics),'incomplete']
 const missingBaseline=s.snapshots.some(x=>x.baseline&&!x.void&&!restoreData.snapshots.some(y=>y.baseline&&!y.void&&protectedKeys.every(k=>(x[k]??null)===(y[k]??null))))
 const review=hint('Formats '+s.schema+' → '+restoreData.schema+' · library changes '+(s.library?.journal.length||0)+' → '+(restoreData.library?.journal.length||0))+hint((at?'Exported '+at+'. ':'Previous checkpoint. ')+'Local only = IDs you will lose here. Changed = shared IDs with different contents. A matching count does not guarantee matching records. Back up both copies first. If you edited both independently, cancel and reconcile them before replacing.')+
 sub('Current draft · '+(s.draft?.title||'None')+' / Incoming · '+(restoreData.draft?.title||'None')+'. Any local draft, settings and focus will be replaced too.')
 show('Confirm local restore',hint('The current copy becomes the previous restore point. Linked devices pause sync for review before restored data can be published.','notice')+'<div class="full">'+review+table(['Store','Current','Backup','Local only','Changed'],sides)+'</div>'+
 (missingBaseline?hint('This file is missing a protected baseline from this device. Cancel if you meant to bring your profile into a new copy. Preserve a separate full export first.','notice')+tick('replaceBaseline','I understand the protected baseline will be absent on this device.'):'')+
 tick('check','I have saved my current copy and approve replacing this browser’s records.'),async f=>{
  assert(f.check,'Confirm replacement first.')
  assert(!missingBaseline||f.replaceBaseline,'Your protected baseline would be lost. Cancel or acknowledge this separately.')
  assert(!syncLink||s.schema<=restoreData.schema,'Use an isolated, disconnected test profile for an older format.');let d=structuredClone(restoreData);ensureWeek(d,date)
  if(d.draft)d.draft.started=null
  d.backup=null
  const ok=await save(n=>{for(let k of Object.keys(n))delete n[k];Object.assign(n,d)},'Backup restored',false,true,false,true)
  if(ok){restoreData=null;lastShot={};clubFilter='';ballFilter='';lieFilter='';normFilter='';swingFilter=s.profile.swings[0];selectedReview='';go('Today')}
 },'Restore on this device')
}
function exportRows(k,templateOnly){
 const keys={sessions:['id','date','slot','title','place','minutes','complete','vendor','setup','notes','continuationOf'],
 results:['session','date','place','name','drill','drillRev','priorityId','priorityRev','lessonId','setup','level','hits','tries','elapsed','notes',...(s.library?['content','protocol','arm','conditions','role','clubId','severe']:[]),'blockIndex','blockState'],
 lessons:['id','date','title','place','skill','instructor','observations','thought','instructions','objective','follow','reference','video']}
 let rows=templateOnly?[]:k==='results'?s.sessions.filter(x=>!x.void).flatMap(x=>x.results.flatMap(split).map(r=>({...r,session:x.id,date:x.date,place:x.place}))):s[k].filter(x=>!x.void)
 download('Scratch-'+k+(templateOnly?'-template':'')+'.csv',csvText(templates[k]||keys[k],rows),'text/csv;charset=utf-8')
}

async function action(a,id){
 if(a.startsWith('lib-'))return manage(a.slice(4),id,{s,date,show,save,download,close:closeDialog,legacy:catalog,canUpgrade:canAdvance})
 switch(a){
 case 'planner':return plannerHome()
 case 'pickPref':return editPreference(id)
 case 'togglePlanner':return togglePlanner()
 case 'reviewPicks':return reviewPicks(id)
 case 'comparePicks':return comparePicks(id)
 case 'nav':return go(id)
 case 'section':return go(tab,id)
 case 'close':return closeDialog()
 case 'add':return show('Quick log',quick())
 case 'data':return go('Log','Data')
 case 'settings':return settings()
 case 'guide':return guide()
 case 'availability':return availability()
 case 'exceptions':return exceptionsPanel()
 case 'exceptionNew':return exceptionForm(id||date)
 case 'exceptionEdit':return exceptionForm(date,ruleBy(id))
 case 'exceptionDay':return dayRestrictions(id)
 case 'exceptionDetail':return exceptionDetail(id)
 case 'exceptionStop':return previewRule(ruleBy(id),{stop:date},'stop')
 case 'exceptionBack':return exceptionForm(date,editPreview.old,editPreview.candidate)
 case 'skipDay':return skipOccurrence(id)
 case 'unskip':return skipOccurrence(...id.split('|'))
 case 'homeAlternative':return reviewHome(id)
 case 'replaceVisit':return reviewReplacement(id)
 case 'priorities':return priorities()
 case 'homePutting':return homePutting()
 case 'mapBag':return summaryForm('Bag mapping')
 case 'wedgeSummary':return summaryForm('Wedge test')
 case 'techSummary':return summaryForm('Technical practice')
 case 'targetFinder':return targetFinder(id==='wedge')
 case 'bag':return bagForm()
 case 'tests':return go('Stats','Tests')
 case 'history':return go('Log','History')
 case 'week':
 case 'day':{
  let when=a==='day'?id:+id?shift(week,+id):date
  viewDate=when;week=monday(when)
  if(!s.weeks.includes(week)&&week>=monday(date))await save(n=>ensureWeek(n,when),'',true)
  tab='Week';render()
  if(a==='day')document.getElementById('d'+when)?.scrollIntoView({block:'center'})
  return
 }
 case 'slot':return slotView(id)
 case 'plan':return planForm(id)
 case 'editSlot':return planForm(slotBy(id).date,id)
 case 'move':return moveForm(id)
 case 'outdoorOption':{
  const other=outdoorOption(s,effectiveSlot(s,slotBy(id)),date)
  assert(other,'No compatible venue available.')
  return show('Review outdoor alternative',hint('Confirm access and a safe landing area at '+other.place+'. Same drills, '+other.planned+' min, same day. The original stays excused. This alternative is optional.')+blockRows(planBlocks(s,other)),()=>save(n=>approveOutdoor(n,id,date,other.place),'Optional practice approved'),'Approve venue')
 }
 case 'readiness':return readiness(id)
 case 'excuse':return excuse(id)
 case 'reinstate':checkBooking(s,slotBy(id).date,slotBy(id).place,slotBy(id).planned,id)
 case 'miss':return save(n=>Object.assign(n.slots.find(z=>z.id===id),{status:a==='miss'?'missed':'planned',manual:true}),'Schedule updated')
 case 'start':return startSession(slotBy(id))
 case 'solo':return startSession(soloSlot(drillFor(s,id),modal.querySelector('select').value),true)
 case 'coachLog':return go('Log','Lessons')
 case 'linkDrill':return lessonForm('',id)
 case 'custom':return customForm(id)
 case 'duplicate':return customForm(id,true)
 case 'archiveDrill':return archiveDrill(id)
 case 'myDrills':return myDrills()
 case 'managePriority':return managePriority(id)
 case 'addPriority':return lessonForm(id)
 case 'balance':return balanceForm(id||date)
 case 'propose':return previewCoaching(id||date)
 case 'resume':return resumeSession()
 case 'discard':return show('Discard unfinished session',hint('This removes the draft and its unsubmitted attempts. The previous restore point will be replaced with a copy of the current records.')+tick('ok','Discard this unfinished session only'),async f=>{
  assert(f.ok,'Confirm before discarding.')
  await save(n=>{n.draft=null},'Draft removed',false,true)
 },'Discard draft')
 case 'pairTotals':return pairTotals()
 case 'attempt':return draftChange((d,b)=>{b.hits+=+id;b.tries++;b.undo.push(+id)},'score')
 case 'undo':return draftChange((d,b)=>{if(b.undo.length){b.hits-=b.undo.pop();b.tries--}},'score')
 case 'reopenBlock':return draftChange((d,r)=>r.blockState='open')
 case 'skipBlock':{
  const i=s.draft.step
  await draftChange((d,r)=>{
   assert(d.step===i&&!hasAttempts(r)&&!r.severe,'Keep your attempts. Use Partial in Finish practice.')
   r.blockState='skipped'
   if(d.results[i+1])d.step++
  })
  if(s.draft?.results[i]?.blockState==='skipped'&&s.draft.step===i)return finish()
  return window.scrollTo(0,0)
 }
 case 'step':
 case 'jump':{
  const source=s.draft.step
  return draftChange((d,r)=>{
   if(source!==d.step)return
   let i=a==='step'?d.step+Number(id):Number(id)
   if(!d.results[i])return
   if(a==='step'&&i>source&&r.blockState!=='skipped')r.blockState='done'
   d.step=i
  }).then(()=>window.scrollTo(0,0))
 }
 case 'pause':return draftChange(d=>d.started=d.started?null:Date.now())
 case 'totals':return totals()
 case 'swap':return swap()
 case 'finish':return finish()
 case 'leave':await draftChange(d=>{
  d.started=null
  // A deliberate jump to inspect a finished block should not restart it.
  if(['done','skipped'].includes(d.results[d.step].blockState)){
   const next=d.results.findIndex(r=>!['done','skipped'].includes(r.blockState))
   if(next>=0)d.step=next
  }
 },false);if(!blocked)return go('Today');return
 case 'summary':return summary(id)
 case 'manual':return manual(id)
 case 'drill':return drillDetail(id)
 case 'handicap':return snapshot(true)
 case 'snapshot':return snapshot()
 case 'editSnap':return snapshot(false,s.snapshots.find(x=>x.id===id))
 case 'round':return roundForm(id||'outdoor')
 case 'virtual':return roundForm('virtual')
 case 'editRound':{const x=s.rounds.find(x=>x.id===id);return roundForm(x.kind,x)}
 case 'corridor':return corridorForm()
 case 'shot':return shotForm()
 case 'manageShots':return manageShots(+id||0)
 case 'correctShot':return shotForm(s.shots.find(x=>x.id===id))
 case 'cell':{let [c,i]=id.split('|');clubFilter=c;swingFilter=s.profile.swings[+i];go('Stats','TrackMan');if(!filteredShots().length)shotForm();return}
 case 'carryReport':return carryReport()
 case 'vendor':return vendorForm()
 case 'entry':return entry(id)
 case 'older':historyLimit+=50;return render()
 case 'archive':{
  let [k,key]=id.split('|')
  return show('Archive entry',hint('The record stays in your backup but is excluded from results. Any related commitment becomes open again. Technical summaries and their linked minutes archive together.')+tick('ok','Confirm archive'),f=>{assert(f.ok,'Confirm first');return save(n=>{let x=n[k].find(r=>r.id===key);assert(!x.baseline,'Protected baseline');x.void=true
   if(k==='events'&&x.kind==='Technical practice'&&x.sessionId){const linked=n.sessions.find(t=>t.id===x.sessionId);if(linked)linked.void=true}
   if(k==='sessions')for(const e of n.events)if(e.kind==='Technical practice'&&e.sessionId===key)e.void=true},'Entry archived',false,true)},'Archive')
 }
 case 'lesson':return lessonForm()
 case 'lessonView':return lessonView(id)
 case 'goal':return show('New milestone',field('title','Measurable goal','','text','required','full')+field('due','Review by',shift(date,28),'date','required','full'),f=>save(n=>n.goals.push(record({...f,done:false})),'Milestone added'))
 case 'goalToggle':return save(n=>{let x=n.goals.find(g=>g.id===id);x.done=!x.done;x.achieved=x.done?date:null},'Milestone updated')
 case 'review':selectedReview=id&&id<monday(date)?id:monday(date);return go('Log','Reports')
 case 'reportWeek':selectedReview=+id?shift(selectedReview||monday(date),+id):monday(date);return render()
 case 'freeze':return saveReview()
 case 'readReview':return show('Saved review','<div class="report">'+esc(s.reviews.find(x=>x.id===id).text)+'</div>')
 case 'copy':try{await navigator.clipboard.writeText($('#report').textContent);notify('Copied to clipboard')}catch{show('Select and copy',note('report','Report',$('#report').textContent));modal.querySelector('textarea').select()}return
 case 'downloadReport':return download('Practice-review-'+(selectedReview||monday(date))+'.txt',$('#report').textContent,'text/plain')
 case 'import':return importForm(id||'snapshots')
 case 'mapping':return mapping()
 case 'reviewFile':return download('Import-review.json',JSON.stringify({source:staged.raw,checks:staged.checks},null,2))
 case 'template':return exportRows(id,true)
 case 'csv':return exportRows(id,false)
 case 'secure':return show('Encrypted backup',hint('Use a long, unique passphrase. There is no reset. Save it separately. The app, personal HTML, emergency and CSV exports remain readable on this device.')+field('password','Passphrase','','password','required minlength="12" autocomplete="new-password"','full')+field('again','Repeat passphrase','','password','required autocomplete="new-password"','full'),f=>{
  assert(f.password===f.again,'Passphrases must match.')
  return backup(f.password)
 },'Encrypt and download')
 case 'backup':return backup()
 case 'restore':return restoreForm()
 case 'rollback':{let r=await readVault('previous');assert(r,'No prior checkpoint.');restoreData=validateState(r.state);return confirmRestore()}
 case 'emergency':return download('Recovery.json',JSON.stringify(await pack(pending||s)))
 case 'cloudSetup':return setupCloud()
 case 'cloudAuth':return startAuth()
 case 'cloudChoose':return showPicker()
 case 'cloudSync':return syncNow(true)
 case 'cloudReview':return reviewSync()
 case 'cloudCopy':return copyBranch(id)
 case 'cloudForget':return disconnectDialog()
 case 'cloudInfo':return cloudInfo()
 case 'persist':return show('Device storage',hint(await navigator.storage?.persist?.()?'Persistent storage granted. Keep backups anyway.':'Persistence is unavailable or was declined. Keep independent backups.'))
 }
}
document.addEventListener('click',async e=>{
 const b=e.target.closest('button[data-a]');if(!b)return
 const a=b.dataset.a
 try{
  if($('#timer')&&!modal.open&&s.draft?.date!==day()&&!['finish','leave','nav','data','discard'].includes(a))return resumeSession()
  if($('#timer')&&!modal.open&&['nav','add','settings','data','guide'].includes(a))await draftChange(d=>d.started=null,false)
  await action(a,b.dataset.id||'')
 }catch(err){fail(err)}
})
modal.addEventListener('cancel',e=>{e.preventDefault();closeDialog()})
modal.addEventListener('submit',async e=>{
 e.preventDefault();if(!formHandler||busy)return
 const f=e.target,btn=f.querySelector('.submit')
 btn.disabled=true
 try{await formHandler(Object.fromEntries(new FormData(f)),f)}catch(err){fail(err)}finally{btn.disabled=false}
})
main.addEventListener('input',e=>{if(e.target.id?.startsWith('session-'))draftChange(null,false)})
main.addEventListener('change',e=>{
 let v=e.target.value,n=e.target.name
 if(e.target.hasAttribute('data-filter')){
  if(n==='skill')filterSkill=v;if(n==='place')filterPlace=v;if(n==='level')filterLevel=v;if(n==='min')filterMin=v
 }else if(e.target.hasAttribute('data-bag')){
  if(n==='ballType')ballFilter=v;if(n==='club')clubFilter=v;if(n==='swing')swingFilter=v;if(n==='lie')lieFilter=v;if(n==='norm')normFilter=v
 }else if(n==='metric')selectedMetric=v
 else if(n==='history')activeHistory=v
 else return
 render();main.querySelector('[name="'+n+'"]')?.focus()
})

document.addEventListener('visibilitychange',()=>{
 if(document.hidden&&s?.draft?.started&&$('#timer')&&!blocked){
  const stopped=Date.now()
  draftChange(d=>{
   // Account only through the time the page was backgrounded.
   const excess=Math.min(d.results[d.step].elapsed,Math.max(0,(d.started-stopped)/1000))
   d.results[d.step].elapsed-=excess;d.elapsed-=excess;d.started=null
  })
 }
})
async function boot(){
 try{
  s=await openVault(!!privateSetup)
  if(!s)s=empty(privateSetup)
  if(canConnect()){
   syncLink=await readVault('link')
   if(syncLink){
    syncDirty=!!(await readVault('dirty'))
    restoreReview=!!(await readVault('restoreReview'))
    syncSecret=syncLink.deviceKey
    syncMessage='Reconnect to check for updates.'
   }
  }
  validateState(s)
  if(s.draft)s.draft.started=null
  swingFilter=s.profile.swings[0]
  if(!s.weeks.includes(monday(date))){
   ensureWeek(s,date)
   // A different window may still be scoring this draft. Leave automatic
   // week materialization in memory until the next explicit save in that case.
   if(!s.draft){await writeVault(s);if(syncLink)syncDirty=true}
  }
  render()
  if(!privateSetup&&'serviceWorker' in navigator&&location.protocol!=='file:'){
   navigator.serviceWorker.register('./sw.js').then(()=>navigator.serviceWorker.ready).then(()=>{offline=true;footer()}).catch(()=>notify('Offline install unavailable. Keep this tab open.'))
  }
  setInterval(async()=>{
   updateTime()
   if(login&&!tokenValue()&&!checking){login=null;syncMessage='Google authorization expired. Reconnect to continue.';paintCloud()}
   if(date!==day()&&!modal.open&&$('#timer')&&!busy){
    await draftChange(d=>d.started=null,false)
    if(!blocked)resumeSession()
   }
   if(date!==day()&&!modal.open&&!$('#timer')&&!busy){
    date=day();week=monday(date);viewDate=date
    // A midnight repaint must not claim the active tab's write version.
    if(s.weeks.includes(week))render()
    else if(s.draft){
     const next=structuredClone(s)
     ensureWeek(next,date);s=next;render()
    }else try{await save(n=>ensureWeek(n,date))}catch(e){fail(e)}
   }
  },500)
 }catch(err){
  main.innerHTML=title('Unable to open local storage')+hint(err.message+' Use a regular, storage-enabled browser or the HTTPS edition. Existing data has not been cleared.','notice')+(s?button('Export recovery','emergency'):'')
 }
}

// Additional optional observations stay separate from measured shot records.
function readinessHistory(){
 const readings=ordered(s.events.filter(v=>v.kind==='readiness'&&!v.void)).slice(0,28)
 return readings.length?card('Personal readiness',sub('Latest 28 dates · energy, focus and soreness on a 1–5 scale. Private to this log and full backups.')+table(['Day','Energy','Focus','Sore','Bevel %'],readings.map(v=>[v.date,v.energy,v.focus,v.soreness,v.recovery]))):''
}
const bands={firstNear:'First putts under 6 ft',firstMid:'First putts 6–20 ft',firstFar:'First putts over 20 ft',ob:'OB or lost · strokes',water:'Penalty area · strokes',unplayable:'Unplayable · strokes',otherPenalty:'Other penalty strokes'}
function extraCounts(x){
 return details('Optional putt and penalty breakdown',sub('Count holes by first-putt length. Assign penalty strokes by type, without double counting. Leave unknowns empty.')+join(Object.entries(bands).map(([k,label])=>numeric(k,label,x[k]??'',0,k.startsWith('first')?18:500,1))))
}
function outdoorBreakdown(rows){
 const totals=Object.entries(bands).map(([k,name])=>{
  const measured=rows.filter(v=>num(v[k]))
  return [name,sum(measured.map(v=>v[k])),measured.length]
 }).filter(a=>a[2])
 return totals.length?details('Putt and penalty totals',sub('Totals across outdoor rounds of all lengths. Coverage varies by field. Blank entries are excluded.')+table(['Measure','Total','Rounds reporting'],totals)):''
}
function matchedScores(rows,vendor){
 const groups=new Map()
 for(const x of ordered(rows)){
  const labels=vendor?[x.title,x.setup]:[x.course,x.tees,x.holes+' holes',num(x.relative)?'Relative':'Gross',x.settings,x.gimme||'Gimmes unspecified',x.segment||(x.holes===18?'Full round':'')]
  if(labels.some(v=>!String(v??'').trim()))continue
  const value=vendor?(/^[+-]?\d+(\.\d+)?$/.test(String(x.vendor).trim())?Number(x.vendor):null):(x.relative??x.score)
  if(!num(value)||Math.abs(value)>1000000)continue
  const key=JSON.stringify(labels.map(v=>String(v).trim()))
  if(!groups.has(key))groups.set(key,{labels,seq:[]})
  groups.get(key).seq.push([x.date,value])
 }
 const sets=[...groups.values()].filter(v=>v.seq.length>=2)
 return sub(vendor?'Compare numeric results only for the exact same test name and settings. Enter score scale and protocol version in Settings. Vendor scoring stays external.':'Compare scored rounds with matching course, tees, hole count, putting and gimme settings. Confirm any unspecified details before comparing. Identify the same holes for partial rounds.')+
 join(sets.map(({labels,seq})=>details(labels.join(' · ')+' · '+seq.length+' results',graph(seq.slice(0,20).reverse().map(x=>x[1]),labels.join(' · '))+sub('Latest 20 plotted. Most recent change · '+fmt(seq[0][1]-seq[1][1],2)+' points or strokes. Verify comparable conditions.')+table(['Date','Result'],seq))))
}
function carryHistory(){
 const reports=ordered(s.events.filter(x=>x.kind==='carry report'&&!x.void&&x.clubId===clubFilter&&x.swing===swingFilter))
 return card('Reported averages',sub('Selected club and swing only. Conditions are listed per report. These summaries never change the shot chart, gapping or wedge matrix.')+
 join(reports.map(x=>row(x.date+' · '+nameOfClub(x.clubId)+' · '+x.swing,x.average+' yd mean · n='+x.samples+' · SD '+fmt(x.spread)+' · '+x.conditions,act('Archive','archive','events|'+x.id)))),act('Add report','carryReport'))
}
function carryReport(){
 show('Summary-only carry',dateField()+select('clubId','Club',equipmentNames(),clubFilter)+select('swing','Swing',s.profile.swings,swingFilter)+numeric('average','Mean carry · yd','',0,700,'any','required')+numeric('samples','Measured shots','',1,100000,1,'required')+numeric('spread','Carry SD · yd','',0,700)+field('conditions','Source, surface, ball and conditions','','text','required','full')+hint('Only use a reported mean. No shots are generated. Use shot entry instead when individual shots are available.'),async f=>{
  const input={...f,kind:'carry report',average:+f.average,samples:+f.samples,spread:f.spread?+f.spread:null,conditions:f.conditions.trim()}
  assert(!s.events.some(e=>!e.void&&Object.keys(input).every(k=>e[k]===input[k])),'Identical report already saved.')
  const ok=await save(n=>n.events.push(record(input)),'Report saved',true)
  if(ok){clubFilter=f.clubId;swingFilter=f.swing;closeDialog();render()}
 })
}


// Local changes are durable before transport. No access tokens in the golf database.
let syncLink=null,syncSecret=null,syncDirty=false,restoreReview=false,login=null
let pairing=null,syncMessage='',syncTimer,checking=false,review=null,attempts=0,notBefore=0,checkedAt=0
const tokenValue=()=>login&&Date.now()<login.until?login.value:''
const syncTime=()=>checkedAt||syncLink?.last?new Date(checkedAt||syncLink.last).toLocaleString():'Never'
const canCloud=()=>!privateSetup&&canConnect()&&!!crypto.subtle&&!!window.CompressionStream&&!!window.DecompressionStream
function statusLine(){
 if(!navigator.onLine)return 'Offline · changes stay on this device'
 if(checking)return 'Checking Google Sheets…'
 if(syncMessage.startsWith('A different tab')||syncMessage.startsWith('Sync paused')||syncMessage.startsWith('Cannot unlock')||syncMessage.startsWith('Sheet history')||syncMessage.startsWith('Save could not')||syncMessage.startsWith('Google denied'))return 'Check sync · open Device sync'
 if(review)return 'Review needed · no automatic replacement'
 if(syncLink&&!tokenValue())return 'Reconnect to check Google Sheets'
 if(syncDirty)return 'Changes waiting on this device'
 return syncMessage||'Ready to connect'
}
function cloudCard(){
 if(!canCloud())return card('Device sync',sub('Local edition. Use the hosted HTTPS edition in a current browser for Google sign-in and automatic updates. Back up this copy before moving to the website.'),act('How to move','cloudInfo'))
 const cfg=syncLink||pairing
 const buttonsHere=checking?sub('Keep this tab open. Your practice remains saved locally.'):buttons(
  (review?primary('Review copies','cloudReview'):'')+
  (cfg?button('Sync now','cloudSync','','soft'):'')+
  (!cfg||!tokenValue()?primary(syncLink?'Reconnect to Google':pairing?'Sign in with Google':'Connect Google Sheets',cfg?'cloudAuth':'cloudSetup'):'')+
  (cfg&&tokenValue()?act('Choose Sheet','cloudChoose'):'')+
  (cfg?act('Disconnect','cloudForget'):'')+act('Setup & safety','cloudInfo'))
 return card('Private sync',sub('Road to Scratch 2.8.1')+hint(cfg?statusLine():'Connect the same private Sheet on each device. No records leave this app until you authorize and confirm.')+
  (syncMessage&&syncMessage!==statusLine()?sub(syncMessage):'')+
  sub('Last successful sync · '+syncTime()+(syncLink?' · revision '+syncLink.seq:''))+
  (cfg?sub('Sheet ending '+cfg.id.slice(-6)+' · '+(syncLink?.deviceKey?'Remembered on this device':'Unlock each session')):'')+
  buttonsHere+sub('Uploads are encrypted. Keep separate backups. Finish or use Save & leave before switching devices.'))
}
function paintCloud(){
 const panel=$('#syncPanel'),status=$('#syncstatus')
 if(panel)panel.innerHTML=cloudCard()
 if(!status)return
 const active=syncLink||pairing
 status.innerHTML=active&&!$('#timer')?'<div class="syncbar"><div><strong>'+esc(statusLine())+'</strong><small>Last success · '+esc(syncTime())+(syncLink?' · #'+syncLink.seq:'')+'</small></div>'+act('Device sync','data')+'</div>':''
}
function cloudInfo(){
 show('One private training history',hint('Use a dedicated HTTPS site. Only the hosted edition can sign in. The downloaded file is local.')+
  sub('First device • Restore your existing full backup once, or start with disposable practice data for a trial. Create a free, unbilled Google project using the setup guide. Enter the browser client ID and the URL of a private Sheet that only you own.')+
  sub('Google sign-in grants access to files you select for this app. If asked, choose that Sheet with Google Picker. Create a unique sync passphrase. Save it privately. It cannot be recovered.')+
  sub('Other devices • Open the installed app first. Connect the same client and file, unlock with the same phrase and review the incoming history. Choose the Google copy if this device is empty.')+
  sub('Once authorized, the app checks on return, while open, after saves and on reconnect. Reauthorize when requested. Wait for the new revision before switching. If offline edits overlap, compare and export both copies before choosing a complete version.')+
  sub('Keep sharing Restricted. Never publish the file or edit RTS_Sync_v1. Disconnect leaves the worksheet and local records intact. To remove Google permission use your Google Account’s third-party connections.'))
}
function setupCloud(){
 assert(canCloud(),'Open the hosted edition first.')
 show('Connect a private Sheet',hint('Use a dedicated unbilled Google project and a Sheet owned only by you. Start with a disposable private trial. Never paste a client secret, token or Google password.')+
  field('client','Web client ID','','text','required autocomplete="off" spellcheck="false"','full')+
  field('book','Private Google Sheets link','','url','required autocomplete="off"','full')+
  tick('verified','I have verified the unbilled setup and approve Google sign-in and reading this selected file.')+
  sub('No spreadsheet changes until you review a separate confirmation. The client ID and file ID will stay on this device.'),async f=>{
   assert(f.verified,'Confirm setup before connecting.')
   const clientId=f.client.trim(),id=f.book.match(/^https:\/\/docs\.google\.com\/spreadsheets\/(?:u\/\d+\/)?d\/([\w-]+)(?:[/?#]|$)/)?.[1]
   assert(/^\d+-[\w-]+\.apps\.googleusercontent\.com$/.test(clientId),'Copy the web client ID ending in .apps.googleusercontent.com.')
   const kind=await workbookKind(id||'')
   pairing={id,clientId,kind}
   return startAuth()
  },'Continue')
}
async function startAuth(){
 assert(canCloud()&&!checking,'Wait until the current check finishes.')
 const cfg=syncLink||pairing
 assert(cfg,'Enter the client ID and link first.')
 checking=true;paintCloud()
 try{await loadGoogle()}catch(e){syncMessage=e.message;throw e}finally{checking=false;paintCloud()}
 show('Authorize Google',hint('Select the account that owns the private Sheet ending '+cfg.id.slice(-6)+'. You can cancel before any upload.')+
  (!syncSecret?field('phrase','Sync passphrase · at least 12 characters','','password','minlength="12" required autocomplete="off"','full')+
   (!syncLink?field('repeat','Repeat sync passphrase','','password','minlength="12" required autocomplete="off"','full'):'')+
   tick('remember','Trust this private device. Remember a non-exportable unlock key here. Anyone using this profile can read local data.'):'')+
  sub('This is a separate phrase you choose. Use the same one on your other devices. Google sign-in expires and can be renewed. Never enter your Google password here.'),async f=>{
   if(!syncSecret){
    assert(f.phrase?.trim().length>=12,'Choose at least 12 characters.')
    assert(syncLink||f.phrase===f.repeat,'The passphrases do not match.')
   }
   const result=await authorize(cfg.clientId)
   if(!modal.open||!modal.querySelector('form .submit:disabled')||cfg!==(syncLink||pairing))return
   login=result
   if(!syncSecret){
    pairing={...cfg,phrase:f.phrase,remember:!!f.remember}
   }
   closeDialog()
   await syncNow(true)
  },'Sign in with Google')
}
function showPicker(){
 assert(tokenValue(),'Reconnect to Google first.')
 show('Choose Sheet',hint('Google needs permission for this specific file. Use the website-restricted Google Picker browser key from your project. It is not saved in this app.')+
  field('picker','Restricted Picker browser key','','password','required autocomplete="off"','full')+
  sub('Select only the file ending '+(syncLink||pairing).id.slice(-6)+'. Do not select the original workbook.'),async f=>{
   assert(/^AIza[\w-]{30,60}$/.test(f.picker.trim()),'Check the restricted browser key in the Google console.')
   closeDialog();checking=true;paintCloud()
   try{await chooseWorkbook(syncLink||pairing,tokenValue(),f.picker.trim())}
   catch(e){syncMessage=e.message;return}
   finally{checking=false;paintCloud()}
   await syncNow(true)
  },'Open Google Picker')
}
function disconnectDialog(){
 show('Disconnect this device',hint('Local history stays. The Sheet is untouched. This forgets the link, sync key and last common version on this device. Export any pending data before disconnecting.')+
  (tokenValue()?tick('revoke','Also revoke the app’s Google grant. Other devices may need permission again.'):'')+
  tick('ok','Keep my device history and disconnect.'),async f=>{
   assert(f.ok&&!checking,'Confirm disconnection when sync is idle.')
   if(f.revoke)await revokeGoogle(tokenValue())
   clearTimeout(syncTimer)
   if(syncLink)await writeVault(s,false,false,null)
   login=pairing=syncSecret=syncLink=review=null
   syncDirty=restoreReview=false;checkedAt=notBefore=attempts=0;syncMessage=''
   closeDialog();paintCloud();notify('Disconnected. Local records kept.')
  },'Disconnect')
}
function scheduleSync(ms){
 clearTimeout(syncTimer)
 if(!syncLink||!navigator.onLine||!tokenValue()||!syncSecret||review||blocked)return
 syncTimer=setTimeout(()=>syncNow(false),Math.max(ms,notBefore-Date.now()))
}
function afterLocalChange(draftOnly){
 review=null;syncMessage=restoreReview?'Local restore needs your review.':'Saved locally.'
 if(!draftOnly)paintCloud()
 scheduleSync(draftOnly?10000:4000)
}
function currentLink(cfg,index,key,remember){
 return {clientId:cfg.clientId,id:cfg.id,kind:cfg.kind,salt:index.salt,tag:index.tag,seq:index.seq,
  sheetId:index.sheetId,last:Date.now(),deviceKey:remember?key:null}
}
async function commitCloud(cfg,index,base,local,key,remember,previous){
 assert(s===previous&&!busy&&!blocked,'A local edit arrived. Sync again to compare the latest copy.')
 const merged={...structuredClone(local),backup:previous.backup??null}
 const changed=JSON.stringify(portable(previous))!==JSON.stringify(portable(merged))
 if(changed&&merged.draft)merged.draft.started=null
 ensureWeek(merged,date);validateState(merged)
 const dirty=await cloudHash(merged)!==await cloudHash(base)
 const link=currentLink(cfg,index,key,remember)
 assert(s===previous&&!busy&&!blocked&&!$('#timer')&&(!modal.open||modal.querySelector('[name=approval]')),'Device busy. Close the form or practice, then sync again.')
 busy=true
 try{
  await writeVault(merged,changed,false,{link,base,pending:dirty})
  s=merged;syncLink=link;syncSecret=key;pairing=review=null;syncDirty=dirty;restoreReview=false
  checkedAt=link.last;attempts=notBefore=0
  syncMessage=dirty?'New week prepared. Upload pending.':'Up to date · revision '+link.seq
  if(modal.open)closeDialog()
  if(changed){
   lastShot={};clubFilter='';swingFilter=s.profile.swings[0];ballFilter=lieFilter=normFilter=selectedReview=''
   render();notify('Updated from private sync')
  }
 }finally{busy=false}
}
async function syncNow(manual=false){
 clearTimeout(syncTimer)
 if(checking||blocked)return
 const cfg=syncLink||pairing
 if(!cfg)return
 if(!navigator.onLine){syncMessage='Check your internet connection. Your local history is safe.';paintCloud();return}
 if(!tokenValue()||!syncSecret&&!pairing?.phrase&&!review){paintCloud();if(manual)await startAuth();return}
 if($('#timer')||modal.open||busy||document.hidden){scheduleSync(15000);return}
 if(notBefore>Date.now()&&attempts){syncMessage='Retry scheduled after '+new Date(notBefore).toLocaleTimeString()+'.';paintCloud();scheduleSync(1000);return}
 const initial=s,client=sheetClient(cfg.id,tokenValue)
 const unchanged=()=>initial===s&&!blocked&&!busy&&!modal.open&&!$('#timer')
 checking=true;review=null;paintCloud()
 let openPreview=false
 try{
  await vaultCurrent()
  const index=await client.head(syncLink)
  if(syncLink)assert(index.sheetId===syncLink.sheetId,'Sync tab identity changed. Check the file before continuing.')
  if(!index.seq)index.salt=newSalt()
  const key=syncSecret||await cloudKey(pairing?.phrase||'',index.salt)
  const remember=!!(syncLink?.deviceKey||pairing?.remember)
  const remote=index.seq?await client.read(index,key):null
  const base=syncLink?await readVault('ancestor'):null
  if(syncLink)assert(base,'Shared history checkpoint missing. Export your local copy before reconnecting.')
  await vaultCurrent()
  if(!unchanged()){syncMessage='Saved locally. Waiting for an idle moment.';return}
  const step=nextSync(base,initial,remote,restoreReview)
  // Avoid persisting an unlock phrase or sending it to Google.
  if(pairing&&!syncLink&&step.action==='review'){syncSecret=key;delete pairing.phrase}
  if(['create','review'].includes(step.action)){
   review={cfg,index,key,remember,remote,initial,conflicts:step.conflicts||[],create:!index.seq}
   syncMessage=step.action==='create'?'Confirm the first upload.':'Compare the local and Google copies.'
   openPreview=manual
  }else{
   const push=step.action==='send'||step.action==='combine'
   const confirmed=push?await client.publish(index,key,step.state,async()=>await vaultCurrent()&&unchanged()):index
   if(!unchanged()){syncMessage='New local change waiting. Checking again soon.';return}
   if(step.action==='same'&&syncLink&&!syncDirty&&syncLink.seq===index.seq){
    checkedAt=Date.now();syncMessage='Up to date · revision '+index.seq;attempts=notBefore=0
   }else await commitCloud(cfg,confirmed,step.state,step.state,key,remember,initial)
  }
 }catch(e){
  syncMessage=e.message||'Google check failed. Your local history is safe.'
  if(e.status===401||/Cannot unlock|A different tab/.test(syncMessage)){
   login=null;syncSecret=null
   if(pairing)delete pairing.phrase
  }
  if(e.status===0||e.status===429||e.status>=500||e.status===400||e.status===409){
   attempts=Math.min(5,attempts+1)
   notBefore=Date.now()+Math.max(e.status===429?60000:0,5000*(2**attempts))+Math.floor(Math.random()*1000)
  }else if(!/Device busy|local edit|Another revision|newer revision|Local changes/.test(syncMessage))notBefore=Date.now()+60000
 }finally{
  checking=false;paintCloud()
  scheduleSync(attempts?1000:syncDirty?10000:90000)
 }
 if(openPreview&&!modal.open)reviewSync()
}

async function copyBranch(id){
 assert(review?.remote,'Sync again to refresh the comparison.')
 const data=id==='google'?review.remote:portable(review.initial)
 const result=await pack(data)
 download('Scratch-'+id+'-'+result.at.replace(/[:.]/g,'-')+'.json',JSON.stringify(result))
 notify('Private JSON requested. Verify the saved file.')
}
function reviewSync(){
 const item=review
 assert(item&&s===item.initial,'Tap Sync now to refresh the comparison.')
 const {cfg,index,key,remote,initial,create,remember}=item
 const baseKeys=['date','source','window',...Object.keys(metrics),'incomplete']
 const wouldLose=(a,b)=>a.snapshots.some(x=>x.baseline&&!x.void&&!b.snapshots.some(y=>y.baseline&&!y.void&&baseKeys.every(k=>(x[k]??null)===(y[k]??null))))
 const account=hint(cfg.kind+' · '+index.name+' · …'+cfg.id.slice(-6))
 let form=account
 if(create){
  form+=sub('This creates a new tab named RTS_Sync_v1, its revision markers, and the encrypted first copy. Existing tabs stay untouched. Each change appends an encrypted version. Do not edit or share the tab.')+
   hint('Use the device with the history you want. Review your imported profile before creating the first copy.','notice')+
   table(['Collection','Device'],stores.map(k=>[k,initial[k].length]))
 }else{
  const rows=compareCopies(initial,remote,stores)
  form+=libraryDiff(initial,remote)+hint('Review needed · '+item.conflicts.join(', ')+'. Google revision '+index.seq+'. Neither copy was replaced.')+
   sub('Pick one complete history. Device only counts IDs missing from Google. Changed counts shared IDs with different contents. If both have important edits, download both private JSON copies first and reconcile missing entries after choosing.')+
   table(['Store','Here','Google','Device only','Changed'],rows)+
   sub('Local draft · '+(initial.draft?.title||'None')+'. Google draft · '+(remote.draft?.title||'None')+'. The chosen copy also supplies your settings, lessons and priorities.')+
   details('Inspect differences',join(stores.map(k=>{
    const here=new Map(initial[k].map(v=>[v.id,v])),there=new Map(remote[k].map(v=>[v.id,v]))
    const ids=[...new Set([...here.keys(),...there.keys()])].filter(id=>JSON.stringify(here.get(id))!==JSON.stringify(there.get(id)))
    if(!ids.length)return ''
    const summary=v=>v?[v.date,v.name||v.title||v.course||v.kind||v.club||v.source||v.skill,v.minutes? v.minutes+' min':'',v.void?'archived':''].filter(Boolean).join(' · ')||v.id.slice(0,8):'Missing'
    return details(k+' · '+ids.length,table(['Device','Google'],ids.slice(0,25).map(id=>[summary(here.get(id)),summary(there.get(id))]))+sub('First 25 differences. Export both for full detail.'))
   })))+
   buttons(act('Download device JSON','cloudCopy','device')+act('Download Google JSON','cloudCopy','google'))+
   sub('Both downloads are readable files. Keep them private.')+
   select('choice','Which complete history should be current?',[
    ['','Choose after reviewing'],...(remote.schema>=initial.schema&&!wouldLose(initial,remote)?[['pull','Use Google on this device']]:[]),
    ...(initial.schema>=remote.schema&&!wouldLose(remote,initial)?[['push','Make this device current for everyone']]:[])
   ],'','required','full')+
   ((wouldLose(initial,remote)||wouldLose(remote,initial))?hint('Choices that discard a protected baseline are blocked. If both are blocked, cancel and reconcile the two exports first.','notice'):'')
 }
 form+=tick('approval',create?'I approve creating the private sync tab and uploading this device’s history.':'I have protected any unique records and approve the selected replacement.')
 show(create?'Approve first upload':'Compare before syncing',form,async f=>{
  assert(f.approval&&!checking&&s===initial&&item===review,'Confirm this choice or refresh the comparison.')
  assert(tokenValue(),'Reconnect to Google to refresh this comparison.')
  const client=sheetClient(cfg.id,tokenValue)
  const current=()=>s===initial&&review===item&&modal.open&&!!modal.querySelector('[name=approval]')&&!blocked&&!busy
  checking=true;paintCloud()
  try{
   await vaultCurrent()
   const push=create||f.choice==='push'
   const next=push?portable(initial):remote
   if(!create)assert(next.schema>=Math.max(initial.schema,remote.schema),'Never replace a newer library with an older format. Save both copies and review.')
   if(!create)assert(['pull','push'].includes(f.choice)&&!wouldLose(push?remote:initial,next),'This would drop a protected baseline.')
   const confirmed=push?await client.publish(index,key,next,async()=>await vaultCurrent()&&current()):await client.head(index)
   if(!push){
    assert(confirmed.seq===index.seq&&confirmed.tag===index.tag&&confirmed.sheetId===index.sheetId,'A newer revision arrived. Close this review and use Sync now.')
    assert(await cloudHash(await client.read(confirmed,key))===await cloudHash(remote),'Google history changed. Review again.')
   }
   assert(current(),'Close this review and check again.')
   await commitCloud(cfg,confirmed,next,next,key,remember,initial)
  }catch(e){
   syncMessage=e.message
   if(e.status===401||/A different tab/.test(syncMessage))login=null
   throw e
  }finally{checking=false;paintCloud();scheduleSync(syncDirty?6000:90000)}
 },create?'Create and verify':'Confirm and verify')
}
window.addEventListener('online',()=>{paintCloud();scheduleSync(1200)})
window.addEventListener('offline',()=>{clearTimeout(syncTimer);paintCloud()})
document.addEventListener('visibilitychange',()=>{
 if(!document.hidden){paintCloud();scheduleSync(1500)}
})
window.addEventListener('focus',()=>scheduleSync(1800))
modal.addEventListener('invalid',e=>{for(let el=e.target;el;el=el.parentElement)if(el.tagName==='DETAILS')el.open=true},true)
boot()


function libraryDiff(a,b){
 if(!a.library&&!b.library)return ''
 const names=x=>(x.library?.journal||[]).slice(-5).map(v=>v.kind+' · '+(drillFor(x,v.target)?.name||v.target)+' · '+v.reason).join(' / ')
 return hint('Format on device '+a.schema+' · Google '+b.schema+'. Save both full copies before resolving competing changes.')+
 details('Library differences',sub('Device · '+names(a))+sub('Google · '+names(b))+
 table(['Drill','Here','Google'],catalogueDiff(a,b)))
}
function catalogueDiff(a,b){
 const describe=(s,id)=>{const v=drillFor(s,id);return v?[(v.archived||s.library?.off.includes(id))?'Inactive':'Active',v.name,v.content||v.rev||'Original',...(s.library?.planner?[preference(s,v).mode,preference(s,v).frequency+' / week',preference(s,v).equipped?'Ready':'No equipment']:[])].join(' · '):'Missing'}
 return [...new Set([...inventory(a,true),...inventory(b,true)].map(x=>x.id))].map(id=>[id,describe(a,id),describe(b,id)]).filter(x=>x[1]!==x[2])
}
const measureRoles=[['practice','Practice / estimate'],['reference','Measured reference']]
function taskScoring(b){
 const input=(k,label,v,type='text',attrs='')=>field(k,label,v??'',type,'id="session-'+k+'" '+attrs)
 const pick=(k,label,items)=>select(k,label,items,b[k],'id="session-'+k+'"')
 return '<div class="divider"></div>'+hint(b.reps+' attempts · '+(b.mode==='paired'?'two separate sets':'one set')+'. Choose Reference before the first attempt. Use a stable setup label. Estimates and partial sets are practice.')+
 '<div class="fields">'+select('role','Purpose',measureRoles,b.role,'id="session-role"'+(b.tries||b.aTries||b.bTries?' disabled':''))+
 input('setup','Setup or distance',b.setup)+pick('level','Level',[1,2,3,4,5])+input('conditions','Surface & conditions',b.conditions)+
 (b.clubId&&(drillFor(s,b.drill).club||b.priorityId||slotBy(s.draft.slot)?.club)?sub(nameOfClub(b.clubId)):pick('clubId','Club or first of pair',clubChoices()))+
 input('severe','Severe misses if known',b.severe,'number','min="0" step="1"')+'</div>'+spacer+
 (b.mode==='paired'?buttons(tag(scoreLine(b))+primary('Enter A and B','pairTotals')):
 '<div class="flex scoring">'+button('Miss','attempt','0','outline')+'<strong id="session-score" style="min-width:6ch;text-align:center;font-variant-numeric:tabular-nums" role="status" aria-live="polite">'+b.hits+'/'+b.tries+'</strong>'+button('Hit','attempt','1','primary','ok')+'</div>'+buttons(act('Undo last','undo')+act('Set totals','totals')))
}
function pairFields(r={}){
 return ['a','b'].map(k=>numeric(k+'Hits',k.toUpperCase()+' successes',r[k+'Hits']??'',0,r.reps/2||4999,1)+numeric(k+'Tries',k.toUpperCase()+' attempts',r[k+'Tries']??'',0,r.reps/2||4999,1)).join('')
}
function pairPatch(f,reps){
 const p={}
 for(const k of ['a','b']){
  let hits=f[k+'Hits'],tries=f[k+'Tries']
  assert((!hits&&!tries||hits&&tries)&&+hits<=+tries&&+tries<=reps/2,'Provide a score and attempt count per observed condition. Use zero only for an observed miss.')
  p[k+'Hits']=+hits;p[k+'Tries']=+tries
 }
 return p
}
function pairTotals(){
 const r=s.draft.results[s.draft.step]
 show('Separate conditions',hint('Log each side separately up to '+r.reps/2+' attempts each. Add the order, club names and errors to notes.')+pairFields(r),async f=>{
  const p=pairPatch(f,r.reps)
  await draftChange((_,b)=>Object.assign(b,p));if(!blocked)closeDialog()
 })
}
function manualProtocol(home=false){
 return s.library?select('role','Purpose',measureRoles)+field('conditions','Surface & conditions')+select('clubId','Club or first of pair',clubChoices())+numeric('severe','Severe misses if known','',0,9999,1)+
 details('Paired drill only',sub('Leave ordinary totals blank. Record conditions separately. For two clubs include both names in setup.')+formGrid(pairFields()))+
 sub('Choose Reference only for a measured set designated in advance. Enter the setup. Leave estimates as Practice.'):''
}
function logProtocol(d,f){
 if(!s.library)return {}
 if(!d||(!d.protocol&&!d.custom)){
  assert(!f.aHits&&!f.aTries&&!f.bHits&&!f.bTries&&!f.conditions&&!f.clubId&&!f.severe&&f.role!=='reference','Choose a current drill or put these details in notes for an archived result.')
  return {}
 }
 const m=scoreSnapshot(d),clubId=d.club||f.clubId||''
 const paired=['aHits','aTries','bHits','bTries'].some(k=>f[k])
 assert(m.mode==='paired'?!f.hits&&!f.tries:!paired,'Use only the correct scoring fields. Paired drills use A and B instead of totals.')
 assert(!d.club||!f.clubId||d.club===f.clubId,'Use the assigned club.')
 const severe=f.severe?+f.severe:null
 assert(severe==null||severe<=+f.tries+(+f.aTries||0)+(+f.bTries||0),'More severe misses than attempts.')
 return {...m,role:f.role,clubId,clubLabel:nameOfClub(clubId)||'',conditions:f.conditions||'',severe,...(m.mode==='paired'?pairPatch(f,m.reps):{})}
}


// Read-only daily recap. Attendance and individual block outcomes are independent.
function progressDetail(e){
 const r=e.r
 return [hasAttempts(r)?scoreLine(r):'',r.elapsed>0?timeText(r.elapsed)+' timed':'',r.setup,r.conditions,r.notes].filter(Boolean).join(' · ')
}
function blockRecap(b){
 const e=b.entries.at(-1),r=e.r
 const label=e.closed&&r.blockState==='open'?'Not started':e.draft&&e.current&&(!r.blockState||r.blockState==='open')?'Paused':!r.blockState&&e.draft?'Unconfirmed':blockLabel(r)
 const detail=progressDetail(e)
 const prior=b.entries.slice(0,-1).map(z=>sub('Earlier · '+(progressDetail(z)||blockLabel(z.r)))).join('')
 const info=[r.min?r.min+' min planned':'',hasAttempts(r)?scoreLine(r):'',r.elapsed>0?timeText(r.elapsed)+' timed':''].filter(Boolean).join(' · ')
 return '<div class="dayblock" data-state="'+esc(r.blockState||'')+'"><div class="between"><strong>'+esc(r.name)+'</strong>'+tag(label)+'</div>'+
 (info?sub(info):'')+(e.planned?act('Instructions','drill',r.drill):prior||r.notes||r.setup||r.conditions?details('Result & notes',prior+sub(detail||label)):'')+'</div>'
}
function todayProgress(m){
 const n=m.visits.length
 const extra=[...m.extra,...(m.otherDraft?[m.otherDraft]:[])]
 const subtitle=n?[m.complete+' of '+n+' sessions complete',m.minutes+' min logged',m.planned+' min planned'].join(' · '):'Optional work won’t affect your completion.'
 const fraction=m.known&&m.total?m.done/m.total:n?m.complete/n:0
 const head='<div class="between"><h2>Today’s progress</h2>'+tag(m.label)+'</div>'+spacer+
 (n&&m.known&&m.total?'<strong>'+m.done+' of '+m.total+' blocks done</strong>':'')+
 (n?'<div class="progress" aria-hidden="true"><i style="width:'+Math.round(fraction*100)+'%"></i></div>':'')+sub(subtitle)
 const body=m.visits.map(v=>{
  const outcome=v.done?'Complete':v.active?'Paused':v.parts.length?'Partial':'Planned'
  return '<div class="dayvisit"><h3>'+esc(v.x.title)+'</h3>'+sub(outcome+' · '+v.x.place+' · '+v.minutes+' / '+v.x.planned+' min')+
   (v.active?sub('Saved draft · '+timeText(v.active.elapsed)+' timed. Minutes count after you finish.'):'')+
   (!v.known?sub(v.active||v.parts.length?'Only recorded results are shown. Individual block completion wasn’t fully recorded.':'Review the available drills before starting.'):'')+
   (!v.parts.length&&!v.active?slotExplanation(v.x):'')+join(v.blocks.map(blockRecap))+
   (v.parts.length?buttons(join(v.parts.map((a,i)=>act('Summary'+(v.parts.length>1?' '+(i+1):'')+' · '+a.minutes+' min','summary',a.id)))):'')+
   (!v.done&&!s.draft&&n>1?primary(pendingPart(v.parts)?'Review remaining':'Start visit','start',v.x.id):'')+'</div>'
 }).join('')
 const extras=extra.length?'<div class="dayvisit"><h3>Extra practice · '+sum(m.extra.map(a=>a.minutes))+' min</h3>'+
 join(extra.map(a=>row(a.title,(a===m.otherDraft?'Saved draft':a.minutes+' min · '+(a.complete?'Complete':'Partial')),a===m.otherDraft?act('Resume','resume'):act('Summary','summary',a.id))+
 join(a.results.map(r=>blockRecap({entries:[{r,draft:a===m.otherDraft,current:a.results[a.step]===r}]})))))+'</div>':''
 return card('',head+body+(m.excused.length?sub('Excused · '+m.excused.map(x=>x.title).join(', ')+'. No catch-up required.'):'')+extras+
  (n||extras?buttons(act('Practice history','history')+(!s.draft&&!availabilityOn(s,date).off?act('Extra practice','nav','Drills'):'')):''),'','daily')
}
function continuePart(x,part){
 const {a,pendingBlocks,skipped}=part
 const remaining=pendingBlocks.length?pendingBlocks:skipped
 const minutes=sum(linked(s,x.id).map(z=>z.minutes))
 const room=Math.min(x.planned,a.planned)-minutes
 const blockedMessage=t=>show('Review this visit',hint(t+' Your saved work stays in history.')+buttons(act('View visit','slot',x.id)+act('Summary','summary',a.id)))
 if(!remaining.length)return blockedMessage('All blocks are marked done. The saved session outcome is partial.')
 if(!Number.isInteger(room)||room<remaining.length||x.date!==day()||a.place!==x.place||availabilityOn(s,date).closed.has(x.place))return blockedMessage('The remaining work no longer fits this visit. Check today’s schedule.')
 const weights=remaining.map(r=>Math.max(1,r.min-Math.floor(r.elapsed/60)))
 const budget=Math.min(room,sum(weights))
 const times=budget===sum(weights)?weights:allocate(budget-remaining.length,weights.map(n=>n-1)).map(n=>n+1)
 const results=remaining.map((r,i)=>freshBlock(r,drillFor(s,r.drill),times[i]))
 const draft=record({date,slot:x.id,title:a.title,place:x.place,planned:Math.min(x.planned,a.planned),step:0,elapsed:0,started:null,continuationOf:a.id,results})
 if(results.some(r=>r.clubId&&!clubReady(s,r.clubId))||draftConflict(s,draft,date))return blockedMessage('Your instructions, equipment or priority changed. Review your plan before practicing.')
 return show('Continue practice',hint(minutes+' min already saved. Log only new time and attempts. Earlier scores and notes stay in their original summary.')+
  (pendingBlocks.length?'':sub('Only skipped blocks remain. Continue if you want to retry them.'))+
  blockRows(results)+sub('Up to '+budget+' more minutes. Check space, equipment and your instructor’s directions.'),async()=>{
   assert(!s.draft&&date===day()&&linked(s,x.id).at(-1)?.id===a.id&&!draftConflict(s,draft,date),'This visit changed. Reopen Today.')
   draft.started=Date.now()
   if(await save(n=>{n.draft=draft},'',true)){closeDialog();practice();window.scrollTo(0,0)}
  },'Start remaining blocks')
}

// 2.8 selection controls. Preview changes outside the stored calendar.
function plannerDoor(){
 return s.library?button('Adaptive selection','planner','','soft'):''
}
function canAdvance(){
 return !pairing&&!review&&!checking&&!restoreReview&&(!syncLink||!syncDirty&&!!syncLink.seq&&!!tokenValue()&&navigator.onLine)
}
function plannerHome(){
 const p=s.library?.planner
 if(!s.library)return show('Enable the library first',hint('Upgrade every device and back up your history before activating the 2.7 library. Then return to Adaptive selection.')+libraryButton(s))
 if(!p)return show('Enable adaptive selection',hint('New weeks will choose drills across your library. Existing visits stay in place unless you approve a change. Instructor priorities come first.')+
  sub('This upgrades the private data format. All devices must be on 2.8 first. Earlier versions cannot read the upgraded history. Activate once and let the other devices receive it.')+
  sub('Keep your current backup and passphrase. Finish any saved practice first. You can pause adaptive planning later without downgrading your records.')+
  tick('verified28','I verified my full backup and all devices have 2.8 with matching history, or this is an isolated trial.'),async f=>{
   assert(f.verified28,'Confirm the backup and devices before continuing.')
   assert(canAdvance(),'Finish sync on this device and resolve any comparison before upgrading.')
   if(await save(n=>activatePlanner(n,date),'Adaptive selection enabled. Check sync before switching devices.',false,true))plannerHome()
  },'Enable adaptive selection')
 const items=inventory(s,true)
 const rows=items.map(d=>{
  const pref=preference(s,d),owner=s.priorities.some(v=>v.drillId===d.id&&v.state==='Active')
  return row(d.name,[!enabled(s,d.id)?'Inactive':owner?'Instructor':pref.mode,d.skill,pref.equipped?pref.frequency+' / week':'Equipment unavailable'].join(' · '),act('Edit','pickPref',d.id))
 })
 show('Adaptive selection',buttons(tag(p.enabled?'On · new weeks':'Paused')+act(p.enabled?'Pause':'Resume','togglePlanner')+ (p.enabled?act('Review visits','reviewPicks',week):''))+
  sub('Changes apply to new weeks. Review saved visits one at a time. Disabled and archived drills stay out. Instructor assignments come first.')+
  details('How drills are chosen',sub('Eligible drills compete on fit, recent practice, your priorities and comparable results. Preferred gives a modest boost. Required aims for the weekly target when it fits. Manual only stays available for independent practice.')+sub('A new drill gets no extra weight. Matching reference sets can earn another assessment. Six comparable dates are needed to adjust difficulty. Short visits, closures and incompatible equipment can limit placement.'))+
  details('Selection history',join(p.history.slice().reverse().map(h=>row(lookupName(h.id),h.at.slice(0,10)+' · '+h.before.mode+' → '+h.after.mode+' · '+h.after.frequency+' / week'+(h.after.equipped?'':' · equipment unavailable'))))||sub('No preference changes yet.'))+spacer+join(rows))
}
function lookupName(id){return drillFor(s,id)?.name||'Drill'}
function togglePlanner(){
 const enabled=s.library.planner.enabled
 show(enabled?'Pause adaptive selection':'Resume adaptive selection',hint('Only new weeks will change. Existing visits and all results stay saved. '+(enabled?'New weeks use standard routines while paused.':'New weeks consider the whole eligible library.')),async()=>{
  if(await save(n=>{n.library.planner.enabled=!enabled;trace(n,enabled?'Pause':'Resume','Planner','Automatic selection')},'Planner updated'))plannerHome()
 },enabled?'Pause for new weeks':'Resume for new weeks')
}
function editPreference(id){
 const d=drillFor(s,id),pref=preference(s,d),protectedDrill=s.priorities.some(t=>t.drillId===id&&t.state==='Active')
 if(optOutOnly(d))return show(d.name,hint('This activity stays manual. Pre-round and post-round routines are optional. Height changes require instructor approval.')+buttons(act('Back','planner')))
 if(protectedDrill)return show(d.name,hint('A live instructor assignment controls this drill. Edit it under Lessons to change its priority or status.')+buttons(act('Lessons','coachLog')+act('Back','planner')))
 show(d.name,sub(d.skill+' · '+d.places.join(' / ')+' · '+d.min+' min · level '+d.level)+
  select('policy','Automatic selection',planModes,pref.mode,'required','full')+
  numeric('frequency','Weekly limit or required target',pref.frequency,1,d.frequency,1,'required')+
  sub('Card limit · '+d.frequency+' per week. Required reserves compatible time after instruction. Warm-up, review and virtual play keep their session roles.')+
  tick('kit','I have the equipment for this drill',pref.equipped)+sub(d.kit||'Check setup before practice.')+
  hint('Your saved visits stay as planned. Review them separately to request different drills.'),async f=>{
   if(await save(n=>setPreference(n,id,f.policy,+f.frequency,!!f.kit),'Selection saved'))plannerHome()
  },'Save preference')
}
function selectionPanel(){
 if(!s.library?.planner)return s.library?card('Automatic planning',sub('Choose drills across your library for new weeks.')+plannerDoor()):''
 const gaps=selectionGaps(s,week),active=s.library.planner.enabled
 return card('Adaptive selection',tag(active?'On · new weeks':'Paused')+spacer+
  (gaps.length?hint('Required work to review · '+gaps.join(' ')+' No extra visits added.','notice'):sub('Saved plans change only with your approval.'))+
  buttons((active?primary('Review visits','reviewPicks',week):'')+act('Drill preferences','planner')))
}
function reviewPicks(w){
 if(!s.library.planner.enabled)return plannerHome()
 const visits=weekSlots(w||monday(date)).filter(x=>x.date>=date)
 show('Review saved visits',hint('Preview one visit at a time. New preferences never rewrite a saved plan. Assigned, optional, excused, started and manual visits stay protected.')+
  (join(visits.map(x=>row(x.title,dateLabel(x.date)+' · '+x.place+' · '+x.planned+' min',reviewable(s,slotBy(x.id),date)?act('Compare','comparePicks',x.id):tag('Protected'))))||sub('No upcoming visits saved this week. Open a future week to generate its plan.'))+buttons(act('Preferences','planner')+act('Week','nav','Week')))
}
function comparePicks(id){
 const trial=previewVisit(s,id,date)
 const x=trial.before
 const current=resolveBlocks(s,effectiveSlot(s,x))
 const projection={...s,slots:s.slots.map(a=>a.id===id?trial.after:a)}
 const proposed=resolveBlocks(projection,effectiveSlot(projection,trial.after))
 const line=v=>join(v.blocks.map(b=>row(b.name,b.reason||b.skill,tag(b.min+' min','pickDuration'))))+join(v.warnings.map(w=>sub(w)))
 const title=dateLabel(x.date)+' · '+x.place
 show('Compare visits',hint(title+' · only this visit can change.')+'<section class="full"><h3>Saved</h3>'+line(current)+'</section><section class="full"><h3>Proposed</h3>'+line(proposed)+'</section>'+
  details('Why other drills were left out',join(trial.trace.filter(v=>!v.selected).map(v=>row(v.name,v.reason))))+
  (trial.after.blocks.some(b=>!b.reserve)?tick('apply28','Approve the proposed drills for this visit only.'):hint('No suitable replacement fits. Keep your saved plan.'))+
  '<div class="full">'+act('Keep saved visit','reviewPicks',monday(x.date))+'</div>',trial.after.blocks.some(b=>!b.reserve)?async f=>{
    assert(f.apply28,'Review and check this visit before applying.')
    if(await save(n=>approveVisit(n,trial,date),'Visit updated',false,true))slotView(id)
  }:null,'Apply this visit')
}
