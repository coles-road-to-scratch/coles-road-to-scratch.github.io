// Schema 4. Only private changes are stored. Bundled protocols remain resolvable.
import {field,drawings} from './field.js'
import {catalog,findDrill,skills,places} from './drills.js'
const uuid=()=>crypto.randomUUID()
const now=()=>new Date().toISOString()
const requireThat=(ok,reason)=>{if(!ok)throw Error(reason)}
const plain=x=>x&&typeof x==='object'&&!Array.isArray(x)
const integer=(v,a,b)=>Number.isInteger(v)&&v>=a&&v<=b
const goodID=x=>typeof x==='string'&&/^[\w.-]{1,140}$/.test(x)&&!Object.hasOwn(Object.prototype,x)&&x!=='prototype'
const text=(x,required=true)=>typeof x==='string'&&(!required||x.trim())&&x.length<=4000&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f]|<\s*[/!a-z]|(?:javascript|data|vbscript)\s*:/i.test(x)
const exact=(o,keys)=>plain(o)&&Object.keys(o).every(k=>keys.includes(k))
const url=x=>{try{let u=new URL(x);return text(x)&&u.protocol==='https:'&&!u.username&&!u.password}catch{return false}}
const date=x=>typeof x==='string'&&/^\d{4}-\d\d-\d\d$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x
export const shipped=id=>field.find(d=>d.id===id)
export const successor=id=>field.find(d=>d.origin===id)?.id||id
export const retired=catalog.filter(d=>successor(d.id)!==d.id)
export const activeDef=(s,id)=>s.library?.edits.findLast(d=>d.id===id)?.card||shipped(id)
export const enabled=(s,id)=>!s.library?.off.includes(id)&&!s.custom.find(d=>d.id===id)?.archived
export function lookup(s,id){
 if(!s.library)return findDrill(id)||s.custom.find(d=>d.id===id)
 const d=activeDef(s,id)
 return d||s.custom.find(x=>x.id===id)||findDrill(id)
}
export function inventory(s,all=false){
 const list=[...s.custom,...(s.library?field.map(d=>activeDef(s,d.id)):catalog)]
 return all?list:list.filter(d=>enabled(s,d.id))
}
export function activate(s,asOf){
 if(s.schema===4)return
 requireThat(s.schema===3&&!s.library&&!s.draft&&date(asOf),'Finish the saved session before activating.')
 requireThat(!s.custom.some(d=>shipped(d.id)),'A custom ID collides. Keep your original export for review.')
 s.library={format:1,since:asOf,edits:[],off:[],rules:[],journal:[],imports:[],rotation:false}
 s.schema=4
}
export function trace(s,kind,target,reason){
 s.library.journal.push({id:uuid(),at:now(),kind,target,reason})
}
export function toggle(s,id){
 requireThat(shipped(id),'Unknown built-in drill.')
 const off=s.library.off,i=off.indexOf(id)
 if(i>=0)off.splice(i,1)
 else off.push(id)
 trace(s,i>=0?'Reactivate':'Disable',id,lookup(s,id).name)
}
const fields=['name','skill','places','min','level','kit','why','layout','steps','score','failure','log','interpret','mistake','harder','course','frequency','reps','mode','diagram','references','clubName']
const immutable=['mode','level','score','reps','failure','skill','club','clubName','places','layout','kit','why','harder']
export const sameMeasure=(d,p)=>immutable.every(k=>!(k in p)||JSON.stringify(p[k])===JSON.stringify(d[k]))
function checkBody(d){
 requireThat(['name','why','score','kit','layout','failure','log','interpret','mistake','harder','course','clubName'].every(k=>text(d[k],['name','why'].includes(k))),'Check plain text and required name and objective.')
 requireThat(Array.isArray(d.steps)&&integer(d.steps.length,1,30)&&d.steps.every(k=>text(k)),'Use 1–30 plain instruction steps.')
 requireThat(skills.includes(d.skill)&&Array.isArray(d.places)&&d.places.length&&d.places.every(x=>places.includes(x))&&new Set(d.places).size===d.places.length,'Check skill and facilities.')
 requireThat(integer(d.min,1,300)&&integer(d.frequency,1,14)&&integer(d.level,1,5),'Invalid duration, difficulty or frequency.')
 requireThat(['notes','paired','hits','checks'].includes(d.mode)&&(d.mode==='notes'?d.reps===0&&!d.score:integer(d.reps,1,9999)&&text(d.score))&&(d.mode!=='paired'||d.reps%2===0),'Check unit, repetitions or scoring criteria.')
 requireThat((d.diagram===''||goodID(d.diagram)&&!!drawings[d.diagram])&&Array.isArray(d.references)&&d.references.length<=12&&d.references.every(url),'Use bundled diagrams and HTTPS references only.')
}
export function reviseCard(s,id,patch,wording=false,restore=null){
 const prev=activeDef(s,id),base=shipped(id)
 requireThat(base&&(!restore||restore.id===id),'Unknown built-in drill.')
 requireThat(exact(patch,fields)&&(!patch.skill||patch.skill===base.skill),'Duplicate for a new purpose.')
 requireThat(!wording||sameMeasure(prev,patch),'These changes need a separate score series.')
 const card={...(restore||prev),...patch,content:uuid(),protocol:restore?.protocol||(wording?prev.protocol:uuid())}
 requireThat(card.places.every(p=>base.places.includes(p)),'Use a compatible venue.')
 card.success=card.score||base.success
 if(!restore){card.dose=card.min+' min · up to '+card.frequency+' visits weekly';card.family='Personal adaptation';card.refs=[]}
 checkBody({...card,clubName:''})
 s.library.edits.push({id,at:now(),parent:prev.content,reason:restore?'Restore':wording?'Clarify':'Change test',card})
 trace(s,restore?'Restore':wording?'Clarify':'Change test',id,card.content)
 return card
}
export function ruleFor(s,x,id){
 if(!s.library||x.alloc?.length||s.priorities.some(p=>p.slot===x.id&&p.state==='Active')||x.manual||x.optional||x.status!=='planned'||x.date<s.library.since||s.draft?.slot===x.id||s.sessions.some(y=>y.slot===x.id&&!y.void))return
 return s.library.rules.findLast(r=>r.source===successor(id)&&!r.paused&&r.from<=x.date&&(!r.to||r.to>=x.date)&&(!r.slot||r.slot===x.id)&&(!r.skip.includes(x.date+'|'+x.place)))
}
export function addRule(s,source,target,from,to='',slot='',skip=[]){
 const d=lookup(s,target),a=lookup(s,source)
 requireThat(a&&d&&a.skill===d.skill&&enabled(s,target)&&!d.archived&&(!d.custom||!s.priorities.some(p=>p.drillId===d.id)),'Choose an enabled alternative for the same skill outside a lesson.')
 requireThat(date(from)&&from>=s.library.since&&(!to||date(to)&&to>=from),'Check replacement dates.')
 const r={id:uuid(),at:now(),from,to,source,target,slot,skip,paused:false,content:d.content||String(d.rev)}
 s.library.rules.push(r)
 checkRules(s)
 trace(s,'Replace',source,target+' · '+from)
 return r
}
function checkRules(s){
 const edges=new Map()
 for(const r of s.library.rules){
  requireThat(goodID(r.id)&&lookup(s,r.source)&&lookup(s,r.target)&&date(r.from)&&(!r.to||date(r.to)&&r.to>=r.from)&&typeof r.slot==='string'&&Array.isArray(r.skip)&&r.skip.every(x=>text(x))&&typeof r.paused==='boolean'&&goodID(r.content),'Invalid library replacement.')
  if(!r.paused)edges.set(r.source,[...(edges.get(r.source)||[]),r.target])
 }
 const checked=new Set()
 function visit(id,path){
  requireThat(!path.has(id),'Circular replacement. Pause a rule first.')
  if(checked.has(id))return
  for(const next of edges.get(id)||[])visit(next,new Set([...path,id]))
  checked.add(id)
 }
 for(const id of edges.keys())visit(id,new Set())
}
export function validateLibrary(s){
 const l=s.library
 if(s.schema===3){requireThat(l===undefined,'Unmarked library data.');return}
 requireThat(l?.format===1&&date(l.since)&&typeof l.rotation==='boolean'&&['off','rules','edits','journal','imports'].every(k=>Array.isArray(l[k])),'Invalid drill library.')
 requireThat(l.off.every(shipped)&&!s.custom.some(d=>shipped(d.id))&&l.journal.every(x=>goodID(x.id)&&typeof x.reason==='string'&&typeof x.kind==='string')&&l.imports.every(x=>typeof x.key==='string'&&s.custom.some(d=>d.id===x.id)),'Unknown or duplicate library entry.')
 const contents=new Map(field.map(d=>[d.content,d])),versions=new Map(field.map(d=>[d.id,d.content])),protocols=new Map(field.map(d=>[d.protocol,d]))
 for(const {id,card,parent} of l.edits){
  const base=shipped(id)
  requireThat(base&&card?.id===id&&card.skill===base.skill&&card.places.every(p=>base.places.includes(p))&&versions.get(id)===parent&&goodID(card.content)&&goodID(card.protocol),'Broken revision history.')
  checkBody({...card,clubName:''})
  const prev=protocols.get(card.protocol)
  requireThat(!prev||prev.id===id&&sameMeasure(prev,card),'Inconsistent scoring revision.')
  requireThat(!contents.has(card.content),'Repeated content identifier.');contents.set(card.content,card);versions.set(id,card.content);protocols.set(card.protocol,card)
 }
 checkRules(s)
 for(const session of [...s.sessions,...(s.draft?[s.draft]:[])])for(const r of session.results){
  if(!r.protocol){requireThat(!shipped(r.drill)||findDrill(r.drill),'New drill missing scoring version.');continue}
  requireThat(['practice','reference'].includes(r.role)&&typeof r.conditions==='string'&&(!r.clubId||s.clubs.some(c=>c.id===r.clubId))&&(r.severe==null||integer(r.severe,0,9999)),'Invalid comparison conditions.')
  const d=protocols.get(r.protocol)
  requireThat(goodID(r.protocol)&&goodID(r.content)&&(d?.id===r.drill&&contents.get(r.content)?.protocol===r.protocol||s.custom.some(c=>c.id===r.drill))&&integer(r.reps,0,9999)&&['notes','paired','hits','checks'].includes(r.mode)&&(!d||r.mode===d.mode&&r.reps===d.reps),'Invalid score version.')
  if(r.mode==='paired')requireThat(r.tries===0&&['a','b'].every(k=>integer(r[k+'Tries'],0,r.reps/2)&&integer(r[k+'Hits'],0,r[k+'Tries'])),'Invalid paired result.')
 }
}
export function snapshot(d){
 if(!d?.protocol&&!d?.custom)return {}
 return {content:d.content||d.id+'.'+d.rev,protocol:d.protocol||d.id+'.'+d.rev,mode:d.mode||'hits',reps:d.reps,role:'practice',conditions:'',clubId:d.club||'',severe:null,...(d.mode==='paired'?{aHits:0,aTries:0,bHits:0,bTries:0}:{})}
}
export function split(r){
 if(r.mode!=='paired')return [r]
 return ['a','b'].map(k=>({...r,arm:k.toUpperCase(),name:r.name+' · '+k.toUpperCase(),tries:r[k+'Tries'],hits:r[k+'Hits'],pairedFull:r.aTries===r.reps/2&&r.bTries===r.reps/2,reps:r.reps/2}))
}
export function scoreLine(r){
 return r.mode==='paired'?'A '+r.aHits+'/'+r.aTries+' · B '+r.bHits+'/'+r.bTries:r.tries?r.hits+'/'+r.tries:''
}
export function describe(r){
 const flags=[r.protocol,r.arm,r.clubId&&r.clubLabel,r.conditions,r.role,r.severe!=null?'severe '+r.severe:'']
 return flags.filter(Boolean).join(' · ')
}


export function body(s,d){
 const defaults={layout:'',kit:'',failure:'',log:'',interpret:'',mistake:'',harder:'',course:'',mode:'hits',diagram:'',references:[],clubName:s.clubs.find(c=>c.id===d.club)?.name||''}
 return Object.fromEntries(fields.map(k=>[k,d[k]??defaults[k]]))
}
export function exportPack(s,ids){
 const cards=ids.map(id=>{
  const d=lookup(s,id)
  requireThat(d&&!s.priorities.some(p=>p.drillId===id)&&d.source!=='Instructor','Export personal or built-in drills only.')
  const edit=s.library.edits.findLast(e=>e.id===id)
  return {id,revision:d.content||id+'.'+d.rev,parent:edit?.parent||d.history?.at(-1)?.before?.content||(d.rev>1?id+'.'+(d.rev-1):''),protocol:d.protocol||id+'.'+d.rev,origin:d.custom?'Personal':'Built-in',body:body(s,d)}
 })
 return {format:'rts-drill-library',version:1,source:'2.7',exportId:uuid(),at:now(),cards}
}
export function parsePack(str){
 requireThat(typeof str==='string'&&new TextEncoder().encode(str).length<=1048576,'Select a library under 1 MiB.')
 let p
 try{p=JSON.parse(str)}catch{throw Error('Invalid JSON. Select a drill library file.')}
 requireThat(exact(p,['format','version','source','exportId','at','cards'])&&p.format==='rts-drill-library'&&p.version===1&&goodID(p.exportId)&&text(p.source)&&typeof p.at==='string'&&date(p.at.slice(0,10))&&Number.isFinite(Date.parse(p.at))&&Array.isArray(p.cards)&&integer(p.cards.length,1,100),'Choose a version 1 drill library with 1–100 cards. Backups use Restore.')
 const seen=new Set()
 for(const c of p.cards){
  requireThat(goodID(c?.id)&&!seen.has(c.id),'Invalid or repeated ID. No changes made.')
  seen.add(c.id)
 }
 return p
}
const fingerprint=b=>JSON.stringify(fields.map(k=>b[k]))
export function inspect(s,c){
 try{
  requireThat(exact(c,['id','revision','parent','protocol','origin','body'])&&goodID(c.id)&&goodID(c.revision)&&goodID(c.protocol)&&(!c.parent||goodID(c.parent))&&typeof c.parent==='string'&&c.revision!==c.parent&&['Personal','Built-in'].includes(c.origin)&&exact(c.body,fields),'Invalid keys, version or origin.')
  checkBody(c.body)
  const match=lookup(s,c.id),b=c.body,key=fingerprint(b)
  if(retired.some(v=>v.id===c.id))return {reason:'Blocked · legacy definition'}
  if(shipped(c.id)&&(b.skill!==shipped(c.id).skill||b.places.some(p=>!shipped(c.id).places.includes(p))))return {reason:'Incompatible · check original skill or venues'}
  if(inventory(s,true).some(d=>fingerprint(body(s,d))===key))return {reason:'Identical · skipped'}
  if(s.priorities.some(p=>p.drillId===c.id)||match?.source==='Instructor'||(match&&!enabled(s,c.id)))return {reason:'Blocked · protected or inactive'}
  const clubs=s.clubs.filter(v=>v.active&&(!b.clubName||v.name===b.clubName))
  if(b.clubName&&clubs.length!==1)return {reason:'Incompatible · match one active club named '+b.clubName}
  const adopt=!!match&&(!b.clubName||match.custom)&&b.skill===match.skill&&c.parent===(match.content||match.id+'.'+match.rev)&&(!match.custom?b.places.every(p=>match.places.includes(p)):true)
  return {ok:true,reason:match?'Conflict · separate copy or review successor':'New personal copy',adopt,club:b.clubName?clubs[0].id:'',key}
 }catch(e){return {reason:'Invalid · '+e.message}}
}
export async function importKey(b){
 const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(fingerprint(b)))
 return Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('')
}
export function importRow(s,c,key,adopt=false){
 const test=inspect(s,c)
 if(test.reason.startsWith('Identical')||s.library.imports.some(x=>x.key===key))return false
 requireThat(test.ok&&(!adopt||test.adopt),test.reason)
 const d=lookup(s,c.id),{clubName,...patch}=c.body
 if(adopt&&!d.custom){reviseCard(s,d.id,patch);return true}
 const change={...patch,club:test.club,auto:false,protocol:uuid(),content:uuid()}
 let id
 if(adopt){
  const {history,...before}=d
  d.history.push({at:now(),reason:'Approved library import',before})
  Object.assign(d,change,{rev:d.rev+1})
  id=d.id
 }else{
  id=uuid()
  s.custom.push({...change,custom:true,id,createdAt:now(),source:'Personal',tier:'Optional',history:[],rev:1,notes:'',archived:false,derived:shipped(c.id)?.id||''})
 }
 s.library.imports.push({id,key})
 trace(s,adopt?'Adopt':'Import',id,c.body.name)
 return true
}

