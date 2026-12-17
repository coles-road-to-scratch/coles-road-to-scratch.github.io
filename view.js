import {at,fmt,mean,num} from './engine.js'
const paths={
 Today:'M3 10 12 3l9 7v10H3ZM9 20v-7h6v7',
 Week:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M7 3v4m10-4v4M3 10h18M8 14h1m5 0h1M8 17h1',
 Stats:'M4 4v16h17M8 16v-4m5 4V5m5 11V9',Drills:'M12 2a10 10 0 1 0 .01 0M12 6a6 6 0 1 0 .01 0M12 10a2 2 0 1 0 .01 0',
 Log:'M6 3h13v18H6q-2 0-2-2V5q0-2 2-2ZM8 3v18m3-13h5m-5 4h5',
 add:'M5 12h14M12 5v14',close:'M6 6l12 12M6 18 18 6',arrow:'M4 12h16m-7-7 7 7-7 7',prev:'M15 5l-7 7 7 7',next:'M9 5l7 7-7 7',
 settings:'M3 6h4m4 0h10M3 12h10m4 0h4M3 18h5m4 0h9M7 4h4v4H7ZM13 10h4v4h-4ZM8 16h4v4H8Z',
 time:'M12 2a10 10 0 1 0 .01 0M12 6v6l4 2',
 pin:'M12 22c-6-7-8-10-8-13a8 8 0 0 1 16 0c0 3-2 6-8 13ZM12 6a3 3 0 1 0 .01 0',
 flag:'M6 21V3l13 4-13 5M3 21h7',ok:'M4 12l5 5L20 6',edit:'M4 20l5-1L21 7l-4-4L5 15ZM14 6l4 4',down:'M12 3v13m-5-5 5 5 5-5M4 16v5h16v-5',
 Putting:'M3 5h7v5H3ZM6 10v3m10-9v13m0-12 6 2-6 2M9 17a7 3 0 1 0 14 0 7 3 0 1 0-14 0ZM5 16a2 2 0 1 0 .01 0',
 Tee:'M12 3a6 6 0 1 0 .01 0M7 16h10m-5 0v5',TrackMan:'M3 4h18v13H3ZM8 21h8m-4-4v4M7 12q6-10 10-3',
 save:'M5 3h12l4 4v14H3V3ZM7 3v6h9V3M7 21v-7h10v7',play:'M7 4v16l13-8Z',
 winter:'M12 2v20M4 7l16 10M4 17 20 7M9 4l3 3 3-3M9 20l3-3 3 3M4 10l4-1-1-4m10 14-1-4 4-1M4 14l4 1-1 4M17 5l-1 4 4 1',
 shield:'M12 2l9 4v5q0 7-9 11-9-4-9-11V6ZM8 12l3 3 5-6',book:'M12 6Q6 2 2 5v14q5-3 10 0 5-3 10 0V5q-4-3-10 1v13'}
export const icon=k=>`<svg aria-hidden="true" class="ico" viewBox="0 0 24 24"><path d="${paths[k]||paths.flag}"/></svg>`
export const brand=`<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="23" fill="#d1eca2"/><path d="M12 33q11-9 24-3l-5 4q-11 5-19-1" fill="#235538"/><path d="M22 30V10l13 5-13 5" stroke="#163f2a" stroke-width="2" fill="#163f2a"/></svg>`
function trees(){
 let a=''
 for(let i=0;i<44;i++){
  let x=260+i*11,h=14+Math.abs(Math.sin(i*7.24))*30+(x>620?18:0),y=160+18*Math.sin(x/70)
  a+=`<path transform="translate(${x.toFixed(2)} ${y.toFixed(1)}) scale(${(h/40).toFixed(2)})" d="M0-39l-7 17 4-2-9 15 6-2-9 11h30L6-11l6 2-9-15 4 2Z"/>`
 }
 return a
}
export const art=`<svg class="art" viewBox="0 0 700 310" preserveAspectRatio="xMaxYMid slice" aria-hidden="true"><defs>
<linearGradient id="sky" x2="0" y2="1"><stop stop-color="#489080"/><stop offset=".48" stop-color="#f8d58a"/><stop offset="1" stop-color="#b8cd6b"/></linearGradient>
<linearGradient id="land" x2=".8" y2="1"><stop stop-color="#bfda73"/><stop offset="1" stop-color="#488855"/></linearGradient>
<linearGradient id="near"><stop stop-color="#568845"/><stop offset="1" stop-color="#1c5a3b"/></linearGradient>
</defs>
<path fill="url(#sky)" d="M0 0h700v310H0Z"/>
<circle cx="557" cy="88" r="45" fill="#ffecb0"/>
<path fill="#fce3a1" opacity=".55" d="M386 71q27-6 49-5 20-14 44-1l37 4Zm175-32 35-6q23-14 48-1l46 6Z"/>
<path fill="#467f6d" d="M180 120 348 62l35 13 18-4 48 24 17-8 56 24 23-7 35 2 76-31 44-6v115H0Z"/>
<path fill="#356a56" d="M190 153Q325 36 467 118T700 90v115H190"/>
<path fill="#24563e" d="M250 171Q400 107 524 150T710 98v110H250Z"/>
<g fill="#1e513a">${trees()}</g>
<path fill="#659450" d="M170 154q130-39 305 8 95 20 225-6v170H100Z"/>
<path fill="#9bb864" d="M190 195q140-30 274-10t236-26v151H0Z"/>
<path fill="url(#land)" d="M449 310C327 229 689 212 530 174c233 44-183 71 116 136Z"/>
<path fill="#39764a" d="M700 192q-85-23-163 19-76 47-219 8-94-30-193 2l23 104h552Z"/>
<path fill="#89b754" d="M700 190q-58-7-183 33c-110 46 119 28 183 45Z"/>
<path fill="#d6db84" d="M700 206q-87-4-160 23c-63 26 126 2 160 8Z"/>
<path fill="#264d31" opacity=".6" d="M576 224l109-6-111 9Z"/>
<ellipse cx="577" cy="224" rx="8" ry="2.3" fill="#183c28"/>
<path d="M577 224v-105" stroke="#fff7d6" stroke-width="3"/>
<path fill="#ffbd49" d="M578 119q15 8 24 5t21 8q-13 0-22 6t-23 3Z"/>
<path fill="#b19c63" d="M641 245q27-6 59 1v18c-20-10-86-3-84-12q0-5 25-7Z"/>
<path fill="#f7d995" d="M641 248q27-6 59 1v15c-20-10-86-3-84-12q8 2 25-4Z"/>
<path fill="url(#near)" d="M190 265q154-83 309-4 79 29 201 6v58H180Z"/>
<path fill="#184932" d="M374 310q195-69 326-25v31Z"/>
<path d="M456 50q6-2 11 4 2-7 10-7m8 13q4-1 7 3 2-5 7-4" stroke="#234530" fill="none" stroke-width="1.8"/>
</svg>`
export const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
export const dateLabel=(d,opts={weekday:'short',month:'short',day:'numeric'})=>d?at(d).toLocaleDateString('en-US',opts):'Undated'
export const tag=(s,cls='')=>`<span class="tag ${cls}">${esc(s)}</span>`
export const button=(txt,a,id='',cls='outline',ic='')=>`<button type="button" class="${cls}" data-a="${a}" data-id="${esc(id)}">${ic?icon(ic):''}${esc(txt)}</button>`
export const ib=(k,label,a,id='')=>`<button type="button" class="icon" aria-label="${esc(label)}" title="${esc(label)}" data-a="${a}" data-id="${esc(id)}">${icon(k)}</button>`
export const card=(title,body,act='',cls='')=>`<section class="card ${cls}">${title?`<div class="between head"><h2>${esc(title)}</h2>${act}</div>`:''}${body}</section>`
export const sub=t=>`<p class="sub">${esc(t)}</p>`
export const hint=(t,c='hint')=>`<div class="${c}">${esc(t)}</div>`
export const spacer='<div class="spacer"></div>'
export const row=(title,desc,end='',ic='')=>`<div class="row"><div class="flex">${ic?`<span class="bubble ${esc(ic.toLowerCase())}">${icon(ic)}</span>`:''}<div><h3>${esc(title)}</h3>${desc?`<small>${esc(desc)}</small>`:''}</div></div>${end}</div>`
export const numbers=arr=>`<div class="numbers">${arr.map(([v,k])=>`<div><b>${esc(v)}</b><small>${esc(k)}</small></div>`).join('')}</div>`
export const field=(k,label,v='',type='text',attrs='',cls='')=>`<label class="${cls}">${esc(label)}<input type="${type}" name="${k}" value="${esc(v)}" ${attrs}></label>`
export const numeric=(k,label,v='',min=0,max=100,step='any',attrs='')=>field(k,label,v,'number',`min="${min}" max="${max}" step="${step}" ${attrs}`)
export const note=(k,label,v='',attrs='')=>`<label class="full">${esc(label)}<textarea name="${k}" ${attrs}>${esc(v)}</textarea></label>`
export const select=(k,label,items,v='',attrs='',cls='')=>`<label class="${cls}">${esc(label)}<select name="${k}" ${attrs}>${items.map(item=>{let [a,b]=Array.isArray(item)?item:[item,item];return `<option value="${esc(a)}" ${String(a)===String(v)?'selected':''}>${esc(b)}</option>`}).join('')}</select></label>`
export const tick=(k,label,v=false)=>`<label class="check full"><input type="checkbox" name="${k}" ${v?'checked':''}>${esc(label)}</label>`
export const details=(t,b)=>`<details><summary>${esc(t)}</summary>${b}</details>`
export const table=(heads,rows)=>`<div class="tablebox" tabindex="0" role="region" aria-label="${esc(heads[0])} data"><table><thead><tr>${heads.map(h=>'<th>'+esc(h)+'</th>').join('')}</tr></thead><tbody>${rows.map(r=>'<tr>'+r.map(v=>'<td>'+esc(v??'—')+'</td>').join('')+'</tr>').join('')}</tbody></table></div>`
export function graph(data,label){
 let n=data.length
 if(n<2)return sub('Add a second measurement to see a trend.')
 let lo=Math.min(...data),hi=Math.max(...data),points=data.map((v,i)=>[43+342*i/(n-1),hi===lo?58:98-(v-lo)*82/(hi-lo)])
 return `<svg class="graph" role="img" aria-label="${esc(label)} trend from ${data[0]} to ${data.at(-1)}" viewBox="0 0 400 118">
 ${[16,57,98].map((y,i)=>`<path d="M43 ${y}H390" stroke="#dae5d8"/><text x="37" y="${y+4}" fill="#52685b" font-size="12" text-anchor="end">${fmt(hi-i*(hi-lo)/2)}</text>`).join('')}
 <polyline points="${points.join(' ')}" fill="none" stroke="#286647" stroke-width="3"/>
 ${points.map(([x,y],i)=>`<circle cx="${x}" cy="${y}" r="4" fill="#286647" stroke="white"><title>${data[i]}</title></circle>`).join('')}</svg>`
}
