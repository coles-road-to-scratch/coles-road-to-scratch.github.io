import {setPreference,preference,optOutOnly} from './selection.js'
import {skills,places} from './drills.js'
import {field as cards,drawings,evidence} from './field.js'
import {activate,inventory,lookup,activeDef,shipped,successor,retired,toggle,enabled,reviseCard,sameMeasure,trace,addRule,parsePack,inspect,importRow,importKey,exportPack,scoreLine,body} from './library.js'
import {monday,shift,ensureWeek,baseWeek,linked,eligible,sum,record} from './engine.js'
import {resolveBlocks,allowedAt} from './instructor.js'
import {availableSlots} from './availability.js'
import {esc,tag,button,sub,hint,spacer,row,field,numeric,note,select,tick,details,table} from './view.js'

const btn=(label,key,id='',style='soft')=>button(label,'lib-'+key,id,style)
const bar=x=>'<div class="wrap">'+x+'</div>'
const join=a=>a.join('')
const idOf=d=>d.content||d.id+'.'+d.rev
const caption=d=>d.name+' · '+d.min+' min · '+(d.mode==='notes'?'Notes':d.reps+' '+(d.mode||'hits'))+' · '+(d.protocol||'v'+d.rev)
const print=d=>tag(caption(d))+sub(d.why)+sub(d.kit+' · '+d.places.join(', '))+sub(d.layout)+join(d.steps.map((v,i)=>sub((i+1)+'. '+v)))+sub(d.score||'Notes only')+sub(d.failure)+sub(d.harder)
const must=(v,t)=>{if(!v)throw Error(t)}
export function guideCard(d,tail=false){
 if(!d.layout&&!d.protocol&&!d.references)return ''
 if(!tail)return (d.dose?sub(d.dose):'')+(d.layout?'<h3>Set up</h3><p>'+esc(d.layout)+'</p>':'')+(d.diagram&&Object.hasOwn(drawings,d.diagram)?'<div class="drawing" tabindex="0" role="img" aria-label="Setup illustration. Measurements in setup text.">'+drawings[d.diagram]+'</div>':'')
 const lines=[['Success',d.score||d.success],['Miss or stop',d.failure],['Log',d.log],['Interpretation',d.interpret],['Common mistakes',d.mistake],['On the course',d.course]]
 const source=(d.references||[]).map(url=>{
  let e=Object.values(evidence).find(x=>x[2]===url)
  try{if(new URL(url).protocol!=='https:')return ''}catch{return ''}
  return '<p><a target="_blank" rel="noreferrer noopener" href="'+esc(url)+'">'+esc(e?.[0]||url)+'</a></p>'+sub(e?.[1])
 }).join('')
 return join(lines.slice(0,3).filter(x=>x[1]).map(([k,t])=>'<p><strong>'+k+'</strong> '+esc(t)+'</p>'))+
 details('Interpretation & transfer',join(lines.slice(3).filter(v=>v[1]).map(([k,t])=>'<h3>'+k+'</h3>'+sub(t)))+sub(d.harder))+
 details('Source & test version',sub((d.family||'Personal')+' · '+(d.protocol||d.id)+'. Task doses and scoring are local coaching suggestions. A source can support a method without endorsing this test.')+source)
}
export function libraryButton(s){
 return btn(s.library?'Manage':'Enable 2.7 library',s.library?'home':'activate','','primary')
}
function projected(s,date,rotation=s.library.rotation){
 const n=structuredClone(s)
 n.library.rotation=rotation
 for(let i=0;i<14;i++)ensureWeek(n,shift(date,i))
 return n
}
function visits(n,date){
 return availableSlots(n).filter(x=>x.date>=date&&x.date<=shift(date,13)).sort((a,b)=>a.date.localeCompare(b.date))
}
const frozen=(s,x)=>x.blocks.some(b=>b.pick?.coach)||x.manual||x.optional||x.status!=='planned'||x.alloc?.length||s.draft?.slot===x.id||linked(s,x.id).length||s.priorities.some(p=>p.slot===x.id)
function detail(s,x){
 const a=resolveBlocks(s,x)
 return a.blocks.map(b=>b.name+' '+b.min+'m '+(b.protocol||'')).join(' / ')+(a.warnings.length?' · '+a.warnings.join(' '):'')
}
function saveWeek(n,cal,date){
 const w=monday(date)
 if(!n.weeks.includes(w)){
  n.slots.push(...structuredClone(cal.slots.filter(x=>monday(x.date)===w)))
  n.weeks.push(w)
 }
}
export async function manage(key,id,ctx){
 const {s,date,show,save,download,canUpgrade}=ctx
 const l=s.library,d=lookup(s,id)
 const cal=l&&projected(s,date),up=cal&&visits(cal,date)
 const change=(fn,msg='Library updated')=>save(n=>{
  must(!n.draft,'Finish the saved practice first. It will keep its original blocks.')
  fn(n)
 },msg,false,true)
 if(key==='activate'){
  return show('Activate the 2.7 library',hint('First update every device and finish any open session. Older apps cannot read the new library. Enable once on your primary device. Other devices should receive it through sync.')+
   sub('This keeps '+s.sessions.length+' sessions, '+s.custom.length+' custom drills and your calendar. New scores start separate comparisons. Review three replaced tasks and the optional rotation under Manage.')+
   tick('safe','I saved a separate verified backup and all devices are on 2.8 with the same latest history, or this is a disposable local trial.'),
   f=>{must(f.safe,'Confirm your recovery point first.');must(canUpgrade(),'Finish sync and resolve any comparison before activating.');return change(n=>activate(n,date),'Library enabled. Check sync before using another device.')},'Enable library')
 }
 must(l,'Enable the 2.7 library first.')
 if(key==='home'){
  const filter=id||'All',all=inventory(s,true)
  const filters=['All','Built-in','My versions','Custom','Instructor','Disabled','Archived']
  const owner=d=>s.priorities.some(p=>p.drillId===d.id)||d.source==='Instructor'
  const rows=all.filter(v=>({'All':true,'Built-in':!v.custom,'My versions':v.custom?v.rev>1:v.content!==shipped(v.id)?.content,'Custom':v.custom,'Instructor':owner(v),'Disabled':l.off.includes(v.id),'Archived':v.archived})[filter])
  const uses=v=>{
   const history=s.sessions.flatMap(x=>x.results).filter(r=>r.drill===v.id).length
   const next=up.find(x=>x.status==='planned'&&!linked(cal,x.id).length&&resolveBlocks(cal,x).blocks.some(b=>b.drill===v.id))
   return [v.skill,owner(v)?'Lesson / instructor':'',enabled(s,v.id)?'':'Inactive',history+' logged',next?'Next '+next.date:'No visit in 14 days',v.custom?'v'+v.rev:v.content.slice(0,12)].filter(Boolean).join(' · ')
  }
  return show('Manage drills',bar(button('Adaptive selection','planner')+btn('Plan rotation','rotate')+btn('Plan swaps','rules')+button('Instructor balance','propose')+button('New drill','custom')+btn('Import','import')+btn('Export','export')+btn('Change log','journal')+btn('2.6 archive','archive'))+spacer+hint('The planner chooses active drills. Edit only when you want a different task. Use Plan swaps for future visits. Completed work stays in History.')+spacer+
   bar(join(filters.map(k=>btn(k,'home',k,k===filter?'primary':'text'))))+join(rows.map(v=>row(v.name,uses(v),btn('Manage',v.custom?'custom':'item',v.id))))+(!rows.length?sub('No items here.'):''))
 }
 if(key==='custom')return show(d.name,bar(button('Open & edit','drill',id)+btn('Replace in plans','swap',id)+btn('Back','home'))+sub(caption(d))+join([...d.history].reverse().map(h=>details(h.reason+' · v'+h.before.rev,print(h.before)+btn('Restore as new version','restoreCustom',id+'|'+h.before.rev)))))
 if(key==='restoreCustom'){
  const [key,rev]=id.split('|'),x=lookup(s,key),old=x.history.find(h=>h.before.rev===+rev).before
  must(!s.priorities.some(p=>p.drillId===key),'Review the linked lesson before changing assigned work. Use Duplicate to preserve the assignment.')
  return show('Restore personal version',print(old)+hint('Restores content as a new revision with automatic planning off. Current archive status stays in effect.'),()=>change(n=>{
   const item=lookup(n,key),{history,...before}=item
   history.push({reason:'Restored v'+rev,at:new Date().toISOString(),before})
   Object.assign(item,structuredClone(old),{history,rev:item.rev+1,archived:before.archived,auto:false,content:crypto.randomUUID(),protocol:old.protocol||key+'.'+rev})
   trace(n,'Restore custom',key,'v'+rev)
  }),'Restore version')
 }
 if(key==='archive')return show('2.6 archive',hint('Original definitions for interpreting old scores. Historical logs stay intact.')+join(ctx.legacy.map(v=>details(v.name,sub(v.why)+sub(v.kit)+join(v.steps.map(sub))+sub(v.score)+sub(v.harder))))+btn('Manage','home'))
 if(key==='journal')return show('Library changes',join([...l.journal].reverse().map(x=>row(x.kind,x.at.slice(0,10)+' · '+(lookup(s,x.target)?.name||x.target)+' · '+x.reason)))||sub('No changes yet.'))
 if(key==='item'){
  const edits=l.edits.filter(x=>x.id===id)
  return show(d.name,sub(caption(d))+sub('Content '+d.content)+bar(button('See instructions','drill',id)+btn('Edit for me','edit',id)+button('Duplicate','duplicate',id)+btn(enabled(s,id)?'Disable':'Reactivate','toggle',id)+btn('Replace in plans','swap',id)+btn('Restore default','restore',id)+btn('Back','home'))+
  details('Original 2.7 card',print(shipped(id)))+join([...edits].reverse().map(x=>details(x.reason+' · '+x.at.slice(0,10),print(x.card)+btn('Restore this version','restore',id+'|'+x.card.content)))))
 }
 if(key==='restore'){
  const [k,v]=id.split('|'),src=v?l.edits.find(x=>x.id===k&&x.card.content===v)?.card:shipped(k)
  return show('Restore instructions',print(src)+hint('Append a revision. The original test series resumes. Disabled status stays unchanged.'),()=>change(n=>reviseCard(n,k,{},false,src)),'Restore')
 }
 if(key==='toggle'){
  return show(enabled(s,id)?'Disable drill':'Reactivate drill',hint(d.name+' · Changes future suggestions and solo starts. Existing results and commitments remain. Review any affected visits.')+join(up.filter(x=>x.blocks.some(b=>successor(b.drill)===id)).map(x=>sub(x.date+' · '+x.title))),()=>change(n=>toggle(n,id)),'Confirm')
 }
 if(key==='edit'){
  return show('Edit for me',hint('Use Duplicate for a new purpose. Change the test to start a new comparison. Adjust the diagram if measurements change.')+
   field('name','Name',d.name,'text','required','full')+note('why','Objective',d.why,'required')+note('kit','Equipment',d.kit)+note('layout','Setup & measurements',d.layout)+note('steps','One step per line',d.steps.join('\n'),'required')+
   join(shipped(id).places.map(p=>tick(p,p,d.places.includes(p))))+
   numeric('min','Minutes',d.min,1,300,1,'required')+numeric('frequency','Weekly cap',d.frequency,1,14,1,'required')+numeric('level','Difficulty',d.level,1,5,1,'required')+
   select('mode','Unit',[['hits','Hits'],['paired','Paired A and B'],['checks','Checklist'],['notes','Notes only']],d.mode)+numeric('reps','Total attempts',d.reps,0,9999,1,'required')+
   note('score','Hit definition',d.score)+note('failure','Failure or stop',d.failure)+note('log','What to log',d.log)+note('interpret','Interpretation',d.interpret)+note('mistake','Avoid',d.mistake)+note('harder','Progression',d.harder)+note('course','Course transfer',d.course)+
   tick('art','Keep the setup picture if still accurate',!!d.diagram)+tick('clarify','Only clarifying instructions. No change to measurements or scoring.'),f=>{
    const p={...f,places:shipped(id).places.filter(v=>f[v]),steps:f.steps.split('\n').map(t=>t.trim()).filter(Boolean),min:+f.min,frequency:+f.frequency,level:+f.level,reps:f.mode==='notes'?0:+f.reps,score:f.mode==='notes'?'':f.score,diagram:f.art?shipped(id).diagram:''}
    for(const v of [...places,'clarify','art'])delete p[v]
    const preview=reviseCard(structuredClone(s),id,p,!!f.clarify)
    show('Review drill change',hint(f.clarify?'Keep the score series.':'Start a separate score series. All earlier results stay intact.')+
     '<div class="grid full"><section><h3>Current</h3>'+print(d)+'</section><section><h3>Proposed</h3>'+print(preview)+'</section></div>'+
     sub('Scheduled blocks keep their time. Short sets count as practice. Check the next visits in Week.'),()=>change(n=>reviseCard(n,id,p,!!f.clarify)),'Apply revision')
   },'Preview change')
 }

 if(key==='rotate'){
  const next=!l.rotation,future=projected(s,date,next)
  const candidates=up.map(x=>{
   if(l.planner?.enabled||frozen(cal,x)||x.constraint)return null
   const y=baseWeek(future,monday(x.date)).find(y=>y.date===x.date&&y.place===x.place)
   if(!y||y.planned!==x.planned)return null
   const after={...x,blocks:y.blocks}
   if(detail(cal,x)===detail(future,after))return null
   return {x,after}
  }).filter(Boolean)
  return show('Practice rotation',hint(next?'Use the audited rotation for newly generated weeks. Your available days and total minutes stay the same.':'Return to the original allocation for newly generated weeks. Current protocols remain.')+
   sub('Tuesday balances carry, approach and driving. Thursday keeps virtual play. Your home days stay adjustable in Settings. Alternate outdoor tests when the surface is safe. Review instructor balance separately.')+
   sub('Select changes to existing visits below. Assigned, started, manual, reduced and excused commitments stay as saved.')+
   join(candidates.map(({x,after},i)=>tick('v'+i,x.date+' · '+x.place+' · '+x.planned+' min')+sub('Current · '+detail(cal,x))+sub('Proposed · '+detail(future,after)))),
   f=>change(n=>{
    n.library.rotation=next
    candidates.forEach(({x,after},i)=>{
     if(!f['v'+i])return
     saveWeek(n,cal,x.date)
     const slot=n.slots.find(y=>y.id===x.id)
     must(slot&&!frozen(n,slot),'Visit changed. Preview again.')
     n.events.push(record({kind:'rotation',date,slot:x.id,before:slot.blocks,after:after.blocks,reason:'Approved rotation'}))
     delete slot.selection;slot.blocks=after.blocks
    })
    trace(n,'Rotation','Schedule',next?'Audited':'Original allocation')
   }),next?'Use audited rotation':'Use original allocation')
 }
 if(key==='rules'){
  return show('Plan swaps',hint('Open a drill under Manage and choose Replace in plans. Rules run after lesson assignments.')+join(l.rules.map(r=>row(lookup(s,r.source).name+' → '+lookup(s,r.target).name,r.from+' · '+(r.to||'ongoing')+(r.paused?' · paused':''),btn(r.paused?'Resume':'Pause','pause',r.id))))+btn('Manage','home'))
 }
 if(key==='pause')return change(n=>{const r=n.library.rules.find(v=>v.id===id);r.paused=!r.paused;trace(n,r.paused?'Pause':'Resume',r.source,r.target)})
 if(key==='swap'){
  must(!['pre','post','warm','review','virtual','choice'].includes(id)&&!s.priorities.some(p=>p.drillId===id),'Protected activity. Review the visit or lesson instead.')
  const targets=inventory(s).filter(v=>v.skill===d.skill&&enabled(s,v.id)&&eligible(s,v)&&!['pre','post','warm','review','virtual','choice',id].includes(v.id)&&!s.priorities.some(p=>p.drillId===v.id))
  must(targets.length,'Add a compatible alternative for this skill first.')
  const possible=up.filter(x=>x.blocks.some(b=>successor(b.drill)===id))
  return show('Replace in plans',hint(d.name+' · automatic visits only. Existing lesson time is reserved first.')+
   select('target','Alternative',targets.map(t=>[t.id,t.name+' · '+t.min+' min']),'','required','full')+
   select('slot','Scope',[['','Date range or ongoing'],...possible.filter(x=>!frozen(cal,x)).map(x=>[x.id,x.date+' · '+x.title])],'','','full')+
   field('from','Start',date,'date','required min="'+date+'"')+field('to','End · optional','','date'),f=>{
    const one=possible.find(x=>x.id===f.slot),start=one?.date||f.from,end=one?.date||f.to
    const sim=structuredClone(cal),target=lookup(sim,f.target)
    addRule(sim,id,f.target,start,end,f.slot)
    const rows=possible.filter(x=>x.date>=start&&(!end||x.date<=end)&&(!one||x.id===one.id)).map(x=>{
     const after=resolveBlocks(sim,x),ok=!frozen(cal,x)&&after.blocks.some(b=>b.drill===target.id&&b.reason?.startsWith('Approved swap'))
     const total=sum(availableSlots(cal).filter(y=>monday(y.date)===monday(x.date)&&y.status==='planned'&&!y.optional).map(y=>y.planned))
     return {x,ok,line:x.date+' · '+x.place+' · '+x.planned+' min · '+total+' min planned this week'}
    })
    return show('Review plan swap',hint(caption(d)+' → '+caption(target))+sub('Preview covers the next 14 days. A continuing rule also applies to eligible future slots. No added minutes. Check equipment and surface before starting.')+
     join(rows.map(({x,ok,line},i)=>(ok?tick('v'+i,line,true):sub('Skipped · '+line+' · protected, outside limits or unavailable'))+sub(detail(cal,x))+sub('Proposed · '+(ok?detail(sim,x):'unchanged'))))+
     tick('future','Apply to eligible future dates after the preview',!end||end>shift(date,13)),g=>change(n=>{
      const selected=rows.filter(({ok},i)=>ok&&g['v'+i])
      const until=g.future?end:end&&end<shift(date,13)?end:shift(date,13)
      must(selected.length||g.future&&(!end||end>shift(date,13)),'Select an eligible visit or future date range.')
      if(one)saveWeek(n,cal,one.date)
      const skip=rows.filter(({ok},i)=>!ok||!g['v'+i]).map(({x})=>x.date+'|'+x.place)
      addRule(n,id,target.id,start,until,f.slot,skip)
     }),'Approve swap')
   },'Preview dates')
 }
 if(key==='export'){
  const items=inventory(s).filter(v=>v.source!=='Instructor'&&!s.priorities.some(p=>p.drillId===v.id))
  return show('Export drills',hint('Select definitions only. Lesson assignments, scores, sessions and Google settings stay out. Files are plain text. Check every field before sharing.')+join(items.map((v,i)=>tick('d'+i,v.name))),f=>{
   const pack=exportPack(s,items.filter((_,i)=>f['d'+i]).map(x=>x.id))
   must(pack.cards.length,'Select at least one drill.')
   show('Check private wording',hint('Edit any private wording below or cancel and deselect that drill. Keep names and measurements accurate.')+
    join(pack.cards.map(({body:b},i)=>details(b.name,join(Object.entries(b).filter(([k])=>!['reps','min','level','frequency','places','diagram','mode','skill'].includes(k)).map(([k,v])=>note(i+'-'+k,k,Array.isArray(v)?v.join('\n'):v)))))),v=>{
     const copy=structuredClone(pack)
     copy.cards.forEach((c,i)=>{
      for(const [k,val] of Object.entries(c.body))if((i+'-'+k) in v)c.body[k]=Array.isArray(val)?v[i+'-'+k].split('\n').filter(Boolean):v[i+'-'+k]
      const info=inspect(s,c)
      must(!info.reason.startsWith('Invalid'),info.reason)
     })
     const str=JSON.stringify(copy,null,2)
     parsePack(str);download('Practice-library-'+date+'.json',str);ctx.close()
    },'Download JSON')
  },'Review contents')
 }
 if(key==='import'){
  return show('Import drill library',hint('Use a drill library JSON file. A full backup goes in Log → Data. Imported copies default to manual only. Enable only the ones you want considered.')+'<input type="file" name="pack" required accept=".json,application/json">',async f=>{
   must(f.pack.size<=1048576,'File exceeds 1 MiB.')
   const p=parsePack(await f.pack.text()),seen=new Set(),rows=[]
   for(const c of p.cards){
    let t=inspect(s,c)
    if(t.ok){
     t.key=await importKey(c.body)
     if(seen.has(t.key)||l.imports.some(x=>x.key===t.key))t={reason:'Already imported · skipped'}
     else seen.add(t.key)
    }
    rows.push({c,t})
   }
   show('Review drill import',hint('Only selected rows will be saved. A separate copy has no assignment or score history. Adopting a successor starts a new comparison.')+
    join(rows.map(({c,t},i)=>'<div class="full">'+sub(c.id+' · '+t.reason)+(t.ok?details(c.body.name,print(c.body)+sub('Club · '+(c.body.clubName||'Any'))+sub(c.body.references.join(' '))+sub(c.body.log)+sub(c.body.interpret)+sub(c.body.course)+sub(c.body.mistake))+select('v'+i,'Action',[['','Skip'],['copy','Create personal copy'],...(t.adopt?[['adopt','Adopt successor']]:[]) ])+(l.planner&&!['pre','post','flight'].includes(c.id)?tick('enable'+i,'Consider this personal drill automatically',false):''):'')+'</div>')),v=>change(n=>{
     let count=0
     rows.forEach(({t,c},i)=>{
      if(!t.ok||!v['v'+i])return
      const adopt=v['v'+i]==='adopt'
      if(adopt&&!lookup(n,c.id)?.custom&&v['enable'+i])throw Error('Built-in revisions keep your existing preference. Clear automatic consideration or create a personal copy.')
      if(!importRow(n,c,t.key,adopt))return
      count++
      if(l.planner&&(!adopt||lookup(n,c.id)?.custom)){
       const x=lookup(n,n.library.imports.at(-1).id)
       setPreference(n,x.id,v['enable'+i]?'Eligible':'Manual only',x.frequency,true)
      }
     })
     must(count,'No new cards selected.')
    },'Selected drills saved'),'Save selected')
  },'Preview library')
 }
}

