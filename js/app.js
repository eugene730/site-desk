/* Site Desk: plan takeoff, estimate, scope reader, coordination and weekly report.
   Plain JavaScript, no build step. Data stays in the browser (localStorage + IndexedDB for plan images). */
{
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const KEY='sitedesk.v1';
const pad=n=>String(n).padStart(2,'0');
const ymd=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const today=()=>ymd(new Date());
const dayOff=n=>{const d=new Date();d.setDate(d.getDate()+n);return ymd(d)};
const parseD=s=>{const [y,m,d]=String(s).split('-').map(Number);return new Date(y,(m||1)-1,d||1)};
const daysTo=s=>Math.round((parseD(s)-parseD(today()))/864e5);
const fmtD=s=>s?parseD(s).toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'}):'';
const money=n=>'$'+(Math.round((+n||0)*100)/100).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2});
const num=(n,d=1)=>(+n||0).toLocaleString(undefined,{minimumFractionDigits:d,maximumFractionDigits:d});
const dp=u=>u==='cy'?2:u==='ea'?0:1;
const uid=()=>Math.random().toString(36).slice(2,9);

/* ---------- plan image storage (IndexedDB, falls back to memory) ---------- */
const IDB={
  db:null,
  open(){return this.db??=new Promise((res,rej)=>{try{const r=indexedDB.open('sitedesk',1);r.onupgradeneeded=()=>r.result.createObjectStore('files');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)}catch(e){rej(e)}})},
  async get(k){try{const db=await this.open();return await new Promise(res=>{const q=db.transaction('files').objectStore('files').get(k);q.onsuccess=()=>res(q.result);q.onerror=()=>res(null)})}catch(e){return null}},
  async set(k,v){try{const db=await this.open();await new Promise(res=>{const t=db.transaction('files','readwrite');t.objectStore('files').put(v,k);t.oncomplete=res;t.onerror=res})}catch(e){}}
};
let PLAN_SRC='',PDF=null;

/* ---------- sample data ---------- */
const SAMPLE_PLAN=`
<rect x="0" y="0" width="1000" height="640" fill="#ffffff"/>
<g stroke="#e6e9ee" stroke-width="1">${Array.from({length:50},(_,i)=>`<line x1="${i*20}" y1="0" x2="${i*20}" y2="640"/>`).join('')}${Array.from({length:32},(_,i)=>`<line x1="0" y1="${i*20}" x2="1000" y2="${i*20}"/>`).join('')}</g>
<g fill="none" stroke="#1b1f24" stroke-width="8" stroke-linecap="square">
<rect x="60" y="100" width="880" height="440"/>
<line x1="660" y1="100" x2="660" y2="380"/><line x1="660" y1="460" x2="660" y2="540"/>
<line x1="360" y1="100" x2="360" y2="220"/><line x1="360" y1="290" x2="360" y2="340"/>
<line x1="60" y1="340" x2="360" y2="340"/>
</g>
<g stroke="#ffffff" stroke-width="10">
<line x1="180" y1="540" x2="240" y2="540"/><line x1="770" y1="540" x2="830" y2="540"/>
<line x1="130" y1="100" x2="190" y2="100"/><line x1="450" y1="100" x2="530" y2="100"/><line x1="770" y1="100" x2="830" y2="100"/><line x1="60" y1="420" x2="60" y2="480"/>
</g>
<g stroke="#1b1f24" stroke-width="2" fill="none">
<line x1="130" y1="96" x2="190" y2="96"/><line x1="130" y1="104" x2="190" y2="104"/>
<line x1="450" y1="96" x2="530" y2="96"/><line x1="450" y1="104" x2="530" y2="104"/>
<line x1="770" y1="96" x2="830" y2="96"/><line x1="770" y1="104" x2="830" y2="104"/>
<line x1="56" y1="420" x2="56" y2="480"/><line x1="64" y1="420" x2="64" y2="480"/>
<path d="M180 540 A60 60 0 0 1 240 480"/><line x1="180" y1="540" x2="180" y2="480"/>
<path d="M770 540 A60 60 0 0 1 830 480"/><line x1="770" y1="540" x2="770" y2="480"/>
<path d="M360 220 A70 70 0 0 1 430 290"/><path d="M660 380 A80 80 0 0 0 580 460"/>
</g>
<g font-family="Inter,Arial,sans-serif" font-size="16" fill="#1b1f24" text-anchor="middle">
<line x1="60" y1="62" x2="660" y2="62" stroke="#1b1f24" stroke-width="1.5"/><line x1="60" y1="54" x2="60" y2="70" stroke="#1b1f24" stroke-width="1.5"/><line x1="660" y1="54" x2="660" y2="70" stroke="#1b1f24" stroke-width="1.5"/>
<text x="360" y="54">30'-0"</text>
<line x1="660" y1="62" x2="940" y2="62" stroke="#1b1f24" stroke-width="1.5"/><line x1="940" y1="54" x2="940" y2="70" stroke="#1b1f24" stroke-width="1.5"/>
<text x="800" y="54">14'-0"</text>
<line x1="24" y1="100" x2="24" y2="540" stroke="#1b1f24" stroke-width="1.5"/><line x1="16" y1="100" x2="32" y2="100" stroke="#1b1f24" stroke-width="1.5"/><line x1="16" y1="540" x2="32" y2="540" stroke="#1b1f24" stroke-width="1.5"/>
<text x="20" y="325" transform="rotate(-90 20 325)">22'-0"</text>
<text x="210" y="230" font-size="18" font-weight="600">OFFICE</text><text x="210" y="252" font-size="13">15'-0" x 12'-0"</text>
<text x="500" y="330" font-size="18" font-weight="600">FAMILY ROOM</text><text x="500" y="352" font-size="13">4" slab on 10 mil VB</text>
<text x="800" y="320" font-size="18" font-weight="600">GARAGE</text><text x="800" y="342" font-size="13">5" slab, verify</text>
<text x="210" y="450" font-size="18" font-weight="600">MUDROOM</text>
<text x="500" y="612" font-size="14">PLAN A-101: RESIDENTIAL ADDITION, GROUND FLOOR. SCALE 1/4" = 1'-0"</text>
</g>`;

const COSTS=()=>[
  {id:'conc',name:'Concrete slab, supply and place',unit:'cy',rate:265},
  {id:'mesh',name:'Reinforcing (bars or mesh)',unit:'sf',rate:1.15},
  {id:'vb',name:'Vapour barrier, 10 mil',unit:'sf',rate:0.38},
  {id:'form',name:'Slab edge forms',unit:'lf',rate:9.5},
  {id:'frame',name:'Interior wall framing 2x4',unit:'lf',rate:46},
  {id:'dry',name:'Drywall, hung, taped and finished',unit:'sf',rate:3.4},
  {id:'floor',name:'LVP flooring, installed',unit:'sf',rate:6.5},
  {id:'door',name:'Door, supply and install',unit:'ea',rate:640},
  {id:'win',name:'Window, install only',unit:'ea',rate:310}
];
const BASE=()=>({v:1,scales:{},company:'Your company name',costs:COSTS(),manual:[],waste:7,overhead:10,profit:12,
  exclusions:'Permits, engineering, testing and anything not listed above. Prices valid for 30 days.',
  checked:{},tool:'select',sel:null,draft:[],pendingScale:null,filter:'open',followed:{}});

const area1=[[60,100],[660,100],[660,540],[60,540]];
function sample(){
  return {...BASE(),
    project:{name:'Lakeview residential addition',client:'Sample client',address:'',due:dayOff(9)},
    plan:{kind:'sample',w:1000,h:640,name:'A-101 (sample)'},
    ftPerU:1/20,
    meas:[
      {id:uid(),type:'area',label:'Addition slab',pts:area1,item:'conc',depth:4},
      {id:uid(),type:'area',label:'Addition slab: reinforcing',pts:area1,item:'mesh'},
      {id:uid(),type:'area',label:'Addition slab: vapour barrier',pts:area1,item:'vb'},
      {id:uid(),type:'area',label:'Garage slab',pts:[[660,100],[940,100],[940,540],[660,540]],item:'conc',depth:5},
      {id:uid(),type:'line',label:'Slab perimeter forms',pts:[[60,100],[940,100],[940,540],[60,540],[60,100]],item:'form'},
      {id:uid(),type:'line',label:'Interior walls',pts:[[360,100],[360,340],[60,340]],item:'frame'},
      {id:uid(),type:'line',label:'Drywall, both sides, 8 ft',pts:[[360,100],[360,340],[60,340]],item:'dry',height:16},
      {id:uid(),type:'area',label:'Flooring, addition',pts:area1,item:'floor'},
      {id:uid(),type:'count',label:'Doors',pts:[[210,520],[800,520],[395,255],[620,420]],item:'door'},
      {id:uid(),type:'count',label:'Windows',pts:[[160,100],[490,100],[800,100],[60,450]],item:'win'}
    ],
    manual:[{id:uid(),name:'Pump truck, half day',unit:'ea',qty:1,rate:950}],
    items:[
      {id:uid(),type:'RFI',title:'Garage slab: 5" or 6"? Plan says verify',owner:'Structural engineer',due:dayOff(-2),status:'Open',amount:0,created:dayOff(-6)},
      {id:uid(),type:'RFI',title:'Vapour barrier: confirm 10 mil vs 15 mil',owner:'Architect',due:dayOff(0),status:'Open',amount:0,created:dayOff(-3)},
      {id:uid(),type:'Submittal',title:'Window schedule and shop drawings',owner:'Window supplier',due:dayOff(1),status:'Waiting',amount:0,created:dayOff(-5)},
      {id:uid(),type:'Change order',title:'Add floor drain in garage',owner:'Client',due:dayOff(-1),status:'Waiting',amount:1450,created:dayOff(-4)},
      {id:uid(),type:'Task',title:'Book concrete pump for pour',owner:'Site lead',due:dayOff(3),status:'Open',amount:0,created:dayOff(-2)},
      {id:uid(),type:'Task',title:'Send revised takeoff to client',owner:'Estimator',due:dayOff(-4),status:'Done',amount:0,created:dayOff(-7),done:dayOff(-3)}
    ],
    notes:`GENERAL NOTES, A-101
1. Addition slab: 4" concrete, 25 MPa (3600 psi), on 10 mil vapour barrier over 6" compacted granular.
2. Garage slab: 5" thick, verify with structural engineer.
3. Reinforcing: 10M (#3) bars @ 16" o.c. each way. Wire mesh acceptable as alternate, TBD.
4. Interior partitions: 2x4 @ 16" o.c., 1/2" drywall both sides, 8'-0" ceiling.
5. Windows by others. Supplier to provide shop drawings.
6. Flooring: LVP allowance $6.50/sf, client to select.
7. Floor drain in garage, see mechanical.`
  };
}
function blank(){
  return {...BASE(),company:S?.company||'Your company name',costs:S?.costs?JSON.parse(JSON.stringify(S.costs)):COSTS(),
    project:{name:'New project',client:'',address:'',due:dayOff(7)},plan:{kind:'none',w:1000,h:640,name:''},ftPerU:null,meas:[],items:[],notes:''};
}

let S=null;
const fix=d=>{d.scales??={};d.company??='Your company name';d.exclusions??=BASE().exclusions;d.project.address??='';return d};
try{const d=JSON.parse(localStorage.getItem(KEY)||'null');if(d&&d.v===1)S=fix(d)}catch(e){}
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){toast('Browser storage is full: save a project file')}};
window.claude?.hot?.snapshot?.(()=>S);

/* ---------- undo ---------- */
const H=[];
const commit=()=>{H.push(JSON.stringify(S));if(H.length>60)H.shift()};
function undo(){if(!H.length){toast('Nothing to undo');return}S=JSON.parse(H.pop());save();render();toast('Undone')}

/* ---------- calculations ---------- */
const cost=id=>S.costs.find(c=>c.id===id);
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
function rawQty(m){
  const f=(S.scales||{})[m.page||1]??((m.page||1)===(S.plan.page||1)?S.ftPerU:null);
  if(m.type==='count') return {v:m.pts.length,u:'ea'};
  if(!f) return {v:0,u:m.type==='line'?'lf':'sf'};
  if(m.type==='line'){let L=0;for(let i=1;i<m.pts.length;i++)L+=dist(m.pts[i-1],m.pts[i]);return {v:L*f,u:'lf'}}
  let a=0;const p=m.pts;for(let i=0;i<p.length;i++){const j=(i+1)%p.length;a+=p[i][0]*p[j][1]-p[j][0]*p[i][1]}
  return {v:Math.abs(a)/2*f*f,u:'sf'};
}
function qty(m){
  const r=rawQty(m),c=cost(m.item),u=c?c.unit:r.u;
  if(r.u==='sf'&&u==='cy') return {v:r.v*(+m.depth||4)/12/27,u:'cy',base:r};
  if(r.u==='lf'&&u==='sf') return {v:r.v*(+m.height||8),u:'sf',base:r};
  if(r.u==='lf'&&u==='cy') return {v:r.v*(+m.width||12)/12*(+m.depth||8)/12/27,u:'cy',base:r};
  return {v:r.v,u:r.u,base:r};
}
function estimate(){
  const rows={};
  for(const m of S.meas){const c=cost(m.item);if(!c)continue;const q=qty(m);if(q.u!==c.unit)continue;(rows[c.id]??={c,q:0,from:[]});rows[c.id].q+=q.v;rows[c.id].from.push(m.label)}
  const wf=u=>u==='ea'?1:1+S.waste/100;
  const lines=Object.values(rows).map(r=>({name:r.c.name,unit:r.c.unit,qty:r.q,wq:r.q*wf(r.c.unit),rate:r.c.rate,amt:r.q*wf(r.c.unit)*r.c.rate,from:r.from}));
  const man=S.manual.map(m=>({name:m.name,unit:m.unit,qty:+m.qty||0,wq:+m.qty||0,rate:+m.rate||0,amt:(+m.qty||0)*(+m.rate||0),manual:m}));
  const sub=[...lines,...man].reduce((s,l)=>s+l.amt,0);
  const oh=sub*S.overhead/100,pr=(sub+oh)*S.profit/100;
  return {lines,man,sub,oh,pr,total:sub+oh+pr};
}
const isOver=i=>i.status!=='Done'&&daysTo(i.due)<0;
const isSoon=i=>i.status!=='Done'&&daysTo(i.due)>=0&&daysTo(i.due)<=2;

function kpis(){
  const e=estimate(),open=S.items.filter(i=>i.status!=='Done').length,over=S.items.filter(isOver).length;
  $('#kpis').innerHTML=`<div class="kpi"><b>${money(e.total)}</b><span>Estimate total</span></div><div class="kpi"><b>${open}</b><span>Open items</span></div><div class="kpi"><b>${over}</b><span>Overdue</span></div>`;
  $('#pname').textContent=S.project.name+(S.project.due?' · bid due '+fmtD(S.project.due):'');
}
const toast=t=>{const el=$('#toast');el.textContent=t;el.style.display='block';clearTimeout(toast.t);toast.t=setTimeout(()=>el.style.display='none',2200)};
async function copy(t){try{await navigator.clipboard.writeText(t);toast('Copied')}catch(e){toast('Copy blocked: select the text and copy it')}}
function download(name,text,type='text/plain'){
  try{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type}));a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},500);toast('Downloading '+name)}
  catch(e){toast('Download blocked here. It works once the app is hosted.')}
}
const slug=s=>String(s).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||'project';

/* ---------- plan: zoom, pan, PDF ---------- */
let Z=null;
const fitZ=()=>{Z={x:0,y:0,w:S.plan.w,h:S.plan.h}};
const SCALES=[['Set by two clicks',0],['1/8" = 1\'-0"',1/8],['3/16" = 1\'-0"',3/16],['1/4" = 1\'-0"',1/4],['3/8" = 1\'-0"',3/8],['1/2" = 1\'-0"',1/2],['3/4" = 1\'-0"',3/4],['1" = 1\'-0"',1],['1:50 (metric)',-50],['1:100 (metric)',-100],['1:200 (metric)',-200]];
function applyPreset(v){
  const ppi=S.plan.ppi;if(!ppi||!v)return false;
  if(v>0){S.ftPerU=1/(ppi*v)}else{const r=-v;S.ftPerU=r/(ppi*12)}
  return true;
}
async function pdfLib(){
  if(window.pdfjsLib) return window.pdfjsLib;
  await new Promise((res,rej)=>{const s=document.createElement('script');s.src='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';s.onload=res;s.onerror=()=>rej(new Error('PDF reader could not load'));document.head.appendChild(s)});
  window.pdfjsLib.GlobalWorkerOptions.workerSrc='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  return window.pdfjsLib;
}
async function renderPdfPage(n){
  const page=await PDF.doc.getPage(n);
  const v1=page.getViewport({scale:1});
  const sc=Math.min(4,3000/Math.max(v1.width,v1.height));
  const vp=page.getViewport({scale:sc});
  const c=document.createElement('canvas');c.width=Math.round(vp.width);c.height=Math.round(vp.height);
  const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);
  await page.render({canvasContext:ctx,viewport:vp}).promise;
  return {src:c.toDataURL('image/png'),w:c.width,h:c.height,ppi:72*sc};
}
function busy(on,t='Loading plan…'){const w=$('.planwrap');if(!w)return;w.querySelector('.busy')?.remove();if(on)w.insertAdjacentHTML('beforeend',`<div class="busy">${esc(t)}</div>`)}
async function setPlan(p,name,pages,page=1,keep=false){
  if(!keep)commit();
  PLAN_SRC=p.src;await IDB.set('plan:'+page,p.src);
  S.plan={kind:'img',w:p.w,h:p.h,name,ppi:p.ppi||null,pages:pages||1,page};
  if(!keep){S.meas=[];S.scales={}}
  S.ftPerU=(S.scales||{})[page]??null;
  S.tool=S.ftPerU?'line':'scale';S.draft=[];S.sel=null;S.pendingScale=null;fitZ();save();render();
}
async function loadFile(file){
  busy(true);
  try{
    if(/pdf$/i.test(file.type)||/\.pdf$/i.test(file.name)){
      const lib=await pdfLib();
      PDF={doc:await lib.getDocument({data:new Uint8Array(await file.arrayBuffer())}).promise,name:file.name};
      const p=await renderPdfPage(1);await setPlan(p,file.name,PDF.doc.numPages,1);
      toast(PDF.doc.numPages>1?`PDF has ${PDF.doc.numPages} pages. Showing page 1.`:'Plan loaded. Pick the drawing scale or set it by two clicks.');
    }else{
      const src=await new Promise((res,rej)=>{const fr=new FileReader();fr.onload=()=>res(fr.result);fr.onerror=rej;fr.readAsDataURL(file)});
      const img=await new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=rej;i.src=src});
      await setPlan({src,w:img.naturalWidth,h:img.naturalHeight},file.name,1);
      toast('Plan loaded. Set the scale next.');
    }
  }catch(e){busy(false);toast('Could not open that file: '+(e.message||'unknown error'))}
}
async function gotoPage(n){
  const cached=await IDB.get('plan:'+n);
  if(cached){const img=await new Promise(res=>{const i=new Image();i.onload=()=>res(i);i.src=cached});await setPlan({src:cached,w:img.naturalWidth,h:img.naturalHeight,ppi:S.plan.ppi},S.plan.name,S.plan.pages,n,true);return}
  if(!PDF){toast('Upload the PDF again to open a new page');render();return}
  busy(true,'Rendering page '+n+'…');
  const p=await renderPdfPage(n);await setPlan(p,PDF.name,PDF.doc.numPages,n,true);
}

/* ---------- takeoff view ---------- */
const TOOLS=[['select','Select / pan'],['scale','Set scale'],['line','Length'],['area','Area'],['count','Count']];
const HINT={select:'Drag to move around the plan. Scroll or use + and − to zoom. Click a shape to select it.',
 scale:'Click both ends of a dimension you know, such as the 30\'-0" line above the plan. Or pick the drawing scale from the list.',
 line:'Click along walls or edges. Hold Shift for straight lines. Press Finish or Enter when done.',
 area:'Click the corners of a slab, floor or roof. Hold Shift for straight edges. Press Finish or Enter to close it.',
 count:'Click each door, fixture or item to count. Press Finish or Enter when done.'};
const DEF={line:'frame',area:'conc',count:'door'};

function centroid(p){let x=0,y=0;for(const q of p){x+=q[0];y+=q[1]}return [x/p.length,y/p.length]}
function planInner(){
  const p=S.plan;if(!Z)fitZ();
  const k=Z.w/700;
  let bg='';
  if(p.kind==='sample')bg=SAMPLE_PLAN;
  else if(p.kind==='img'&&PLAN_SRC)bg=`<image href="${esc(PLAN_SRC)}" x="0" y="0" width="${p.w}" height="${p.h}"/>`;
  else if(p.kind==='img')bg=`<rect width="${p.w}" height="${p.h}" fill="#fff"/><text x="${p.w/2}" y="${p.h/2}" text-anchor="middle" font-size="${p.w/30}" fill="#666">Plan image not found. Upload it again.</text>`;
  else bg=`<rect width="${p.w}" height="${p.h}" fill="#fff"/><text x="${p.w/2}" y="${p.h/2-10}" text-anchor="middle" font-size="26" fill="#555" font-family="Inter,Arial">Upload a plan to start</text><text x="${p.w/2}" y="${p.h/2+24}" text-anchor="middle" font-size="16" fill="#777" font-family="Inter,Arial">PDF, PNG or JPG</text>`;
  const ms=S.meas.filter(m=>(m.page||1)===(S.plan.page||1)).map(m=>{
    const sel=m.id===S.sel,pts=m.pts.map(q=>q.join(',')).join(' '),op=S.sel&&!sel?.3:1,id=`data-mid="${m.id}"`;
    let g='';
    if(m.type==='area') g=`<polygon ${id} points="${pts}" fill="${sel?'rgba(29,95,209,.28)':'rgba(29,95,209,.10)'}" stroke="#1d5fd1" stroke-width="${sel?2.4:1.4}" vector-effect="non-scaling-stroke"/>`;
    else if(m.type==='line') g=`<polyline ${id} points="${pts}" fill="none" stroke="#1d5fd1" stroke-width="${sel?4:2.4}" vector-effect="non-scaling-stroke"/><polyline ${id} points="${pts}" fill="none" stroke="transparent" stroke-width="${k*14}"/>`;
    else g=m.pts.map((q,i)=>`<g ${id}><circle cx="${q[0]}" cy="${q[1]}" r="${k*8}" fill="#b3261e"/><text x="${q[0]}" y="${q[1]+k*3}" font-size="${k*9}" fill="#fff" text-anchor="middle" font-family="Inter,Arial" font-weight="700">${i+1}</text></g>`).join('');
    let lab='';
    if(sel){const q=qty(m),c=m.type==='line'?m.pts[Math.floor((m.pts.length-1)/2)]:centroid(m.pts);const t=`${m.label}: ${num(q.v,dp(q.u))} ${q.u}`;
      lab=`<g><rect x="${c[0]-t.length*k*4}" y="${c[1]-k*22}" width="${t.length*k*8}" height="${k*20}" rx="${k*3}" fill="#14284b"/><text x="${c[0]}" y="${c[1]-k*8}" font-size="${k*12}" fill="#fff" text-anchor="middle" font-family="Inter,Arial" font-weight="600">${esc(t)}</text></g>`}
    return `<g opacity="${op}">${g}</g>${lab}`;
  }).join('');
  const d=S.draft,t=S.tool;
  let dr='';
  if(d.length){
    if(t==='count') dr=d.map(q=>`<circle cx="${q[0]}" cy="${q[1]}" r="${k*8}" fill="#b3261e" opacity=".7"/>`).join('');
    else dr=`<polyline points="${d.map(q=>q.join(',')).join(' ')}" fill="${t==='area'?'rgba(29,95,209,.12)':'none'}" stroke="#d14b1d" stroke-dasharray="6 4" stroke-width="2.4" vector-effect="non-scaling-stroke"/>`+d.map(q=>`<circle cx="${q[0]}" cy="${q[1]}" r="${k*4}" fill="#d14b1d"/>`).join('');
  }
  return `<svg id="plan" viewBox="${Z.x} ${Z.y} ${Z.w} ${Z.h}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Plan with measurements"><g>${bg}</g><g>${ms}</g><g>${dr}</g><line id="rub" stroke="#d14b1d" stroke-width="2" vector-effect="non-scaling-stroke" stroke-dasharray="6 4" x1="0" y1="0" x2="0" y2="0" visibility="hidden"/></svg>`;
}
function renderPlan(){const w=$('.planwrap');if(w){w.innerHTML=planInner();w.classList.toggle('pan',S.tool==='select')}}
function mCard(m){
  const q=qty(m),c=cost(m.item);
  const opts=S.costs.map(x=>`<option value="${x.id}"${x.id===m.item?' selected':''}>${esc(x.name)} (${x.unit})</option>`).join('');
  let extra='';
  if(q.base.u==='sf'&&c?.unit==='cy')extra=`<label>Depth (in)<input type="number" step="0.5" min="0" data-f="depth" data-id="${m.id}" value="${esc(m.depth??4)}"></label>`;
  else if(q.base.u==='lf'&&c?.unit==='sf')extra=`<label>Height (ft)<input type="number" step="0.5" min="0" data-f="height" data-id="${m.id}" value="${esc(m.height??8)}"></label>`;
  else if(q.base.u==='lf'&&c?.unit==='cy')extra=`<label>Width × depth (in)<span style="display:flex;gap:4px"><input type="number" data-f="width" data-id="${m.id}" value="${esc(m.width??12)}"><input type="number" data-f="depth" data-id="${m.id}" value="${esc(m.depth??8)}"></span></label>`;
  const base=q.base.u!==q.u?`<span class="note">${num(q.base.v)} ${q.base.u} measured</span>`:'';
  const mismatch=c&&c.unit!==q.u?`<span class="note" style="color:var(--red)">This item is priced per ${c.unit}. Pick an item that matches a ${m.type==='count'?'count':m.type==='line'?'length':'area'}.</span>`:'';
  return `<div class="m${m.id===S.sel?' sel':''}" data-pick="${m.id}">
   <div class="mhead"><input aria-label="Measurement name" data-f="label" data-id="${m.id}" value="${esc(m.label)}"><span class="qty">${num(q.v,dp(q.u))} ${q.u}</span><button class="x" data-del="${m.id}" aria-label="Delete measurement">✕</button></div>
   <div class="${extra?'row2':''}"><label>Price as<select data-f="item" data-id="${m.id}">${opts}</select></label>${extra}</div>${base}${mismatch}
   <div><button class="sm" data-dup="${m.id}">Duplicate</button></div></div>`;
}
function vTakeoff(){
  const p=S.plan;
  const pages=p.pages>1?`<label class="note" style="display:inline-flex;gap:6px;align-items:center">Page<select id="pg" style="width:auto;min-height:34px">${Array.from({length:p.pages},(_,i)=>`<option${i+1===p.page?' selected':''}>${i+1}</option>`).join('')}</select></label>`:'';
  const preset=p.ppi?`<label class="note" style="display:inline-flex;gap:6px;align-items:center">Drawing scale<select id="preset" style="width:auto;min-height:34px">${SCALES.map(([l,v])=>`<option value="${v}">${l}</option>`).join('')}</select></label>`:'';
  const hint=S.pendingScale?`<div class="hint"><b>Measured ${num(S.pendingScale,0)} plan units.</b> What is the real length?
   <div class="row2" style="margin-top:8px"><input id="scaleIn" placeholder="e.g. 30'-0&quot; or 30" aria-label="Real length"><button class="pri" id="scaleOk">Apply</button></div></div>`
   :`<div class="hint">${HINT[S.tool]}${!S.ftPerU&&p.kind!=='none'?' <b>Set the scale first.</b>':''} ${preset}</div>`;
  return `<div class="grid"><section>
   <div class="tools">${TOOLS.map(([k,l])=>`<button class="sm${S.tool===k?' on':''}" data-tool="${k}">${l}</button>`).join('')}
   <button class="sm" id="finish"${S.draft.length?'':' disabled'}>Finish</button><button class="sm" id="undoPt"${S.draft.length?'':' disabled'}>Undo point</button><button class="sm" id="undo">Undo</button>
   <span class="zoom"><button class="sm" id="zin" aria-label="Zoom in">+</button><button class="sm" id="zout" aria-label="Zoom out">−</button><button class="sm" id="zfit">Fit</button></span></div>
   ${hint}
   <div class="planwrap${S.tool==='select'?' pan':''}">${planInner()}</div>
   <div class="actions"><label class="sm" style="display:inline-flex;gap:8px;align-items:center;color:var(--ink)"><b>Upload plan</b><input type="file" id="upl" accept="application/pdf,.pdf,image/*" style="max-width:230px;min-height:34px;padding:3px"></label>${pages}</div>
   <p class="note">${esc(p.name||'No plan yet')}. Scale: ${S.ftPerU?`1 ft = ${num(1/S.ftPerU,1)} plan units`:'not set'}.${p.kind==='sample'?' Sample plan, scale already set from the 30\'-0" dimension.':''}</p>
  </section>
  <aside class="card"><h2>Takeoff (${S.meas.length})</h2>${p.pages>1?`<p class="note">Showing page ${p.page}. ${S.meas.filter(m=>(m.page||1)!==p.page).length} measurements on other pages still count in the estimate.</p>`:''}<div class="mlist">${S.meas.filter(m=>(m.page||1)===(p.page||1)).map(mCard).join('')||'<p class="note">No measurements yet. Pick Length, Area or Count and click on the plan.</p>'}</div></aside></div>`;
}
function svgPt(e){const svg=$('#plan');const p=svg.createSVGPoint();p.x=e.clientX;p.y=e.clientY;const r=p.matrixTransform(svg.getScreenCTM().inverse());return [Math.round(r.x*10)/10,Math.round(r.y*10)/10]}
function ortho(p,e){
  const d=S.draft;if(!e.shiftKey||!d.length)return p;const a=d[d.length-1];
  return Math.abs(p[0]-a[0])>Math.abs(p[1]-a[1])?[p[0],a[1]]:[a[0],p[1]];
}
function finish(){
  const d=S.draft,t=S.tool;
  if(t==='scale'||t==='select') return;
  if((t==='line'&&d.length<2)||(t==='area'&&d.length<3)||(t==='count'&&!d.length)){toast(t==='area'?'An area needs 3 points':'Add more points');return}
  commit();
  const label={line:'Length',area:'Area',count:'Count'}[t]+' '+(S.meas.length+1);
  const m={id:uid(),type:t,label,pts:d.slice(),item:DEF[t],page:S.plan.page||1};
  if(t==='area') m.depth=4;
  S.meas.push(m);S.sel=m.id;S.draft=[];save();render();
}
function parseFt(s){
  s=String(s).trim();
  let m=s.match(/^(\d+(?:\.\d+)?)\s*(?:'|ft)?\s*(?:-?\s*(\d+(?:\.\d+)?)\s*(?:"|in)?)?$/);
  if(m) return +m[1]+(m[2]?+m[2]/12:0);
  m=s.match(/^(\d+(?:\.\d+)?)\s*m$/i); if(m) return +m[1]*3.28084;
  return null;
}
function zoomAt(f,cx,cy){
  if(!Z)fitZ();
  const nw=Math.min(S.plan.w*4,Math.max(S.plan.w/40,Z.w*f)),r=nw/Z.w,nh=Z.h*r;
  cx??=Z.x+Z.w/2;cy??=Z.y+Z.h/2;
  Z={x:cx-(cx-Z.x)*r,y:cy-(cy-Z.y)*r,w:nw,h:nh};renderPlan();
}

/* ---------- estimate view ---------- */
function vEstimate(){
  const e=estimate();
  const tr=e.lines.map(l=>`<tr><td>${esc(l.name)}<div class="note">${esc(l.from.join(', '))}</div></td><td class="n">${num(l.qty,dp(l.unit))} ${l.unit}</td><td class="n">${num(l.wq,dp(l.unit))}</td><td class="n">${money(l.rate)}</td><td class="n">${money(l.amt)}</td><td></td></tr>`).join('');
  const mr=e.man.map(l=>`<tr><td><input data-mf="name" data-id="${l.manual.id}" value="${esc(l.manual.name)}" aria-label="Item"></td><td class="n"><span style="display:flex;gap:4px;justify-content:end"><input type="number" data-mf="qty" data-id="${l.manual.id}" value="${esc(l.manual.qty)}" style="max-width:80px" aria-label="Quantity"><select data-mf="unit" data-id="${l.manual.id}" style="max-width:70px" aria-label="Unit">${['ea','sf','lf','cy','hr','ls'].map(u=>`<option${u===l.manual.unit?' selected':''}>${u}</option>`).join('')}</select></span></td><td class="n">${num(l.qty,0)}</td><td class="n"><input type="number" step="0.01" data-mf="rate" data-id="${l.manual.id}" value="${esc(l.manual.rate)}" style="max-width:110px" aria-label="Rate"></td><td class="n">${money(l.amt)}</td><td><button class="x" data-mdel="${l.manual.id}" aria-label="Remove line">✕</button></td></tr>`).join('');
  const costs=S.costs.map(c=>`<tr><td><input data-cf="name" data-id="${c.id}" value="${esc(c.name)}" aria-label="Cost item"></td><td><select data-cf="unit" data-id="${c.id}" aria-label="Unit">${['sf','lf','cy','ea'].map(u=>`<option${u===c.unit?' selected':''}>${u}</option>`).join('')}</select></td><td class="n"><input type="number" step="0.01" data-cf="rate" data-id="${c.id}" value="${esc(c.rate)}" style="max-width:110px" aria-label="Rate"></td><td><button class="x" data-cdel="${c.id}" aria-label="Remove cost item">✕</button></td></tr>`).join('');
  const parts=[['Direct cost',e.sub],['Overhead',e.oh],['Profit',e.pr]];
  return `<div class="grid"><section>
   <h2>Estimate: ${esc(S.project.name)}</h2>
   <div class="scroll"><table class="stack"><thead><tr><th>Item</th><th class="n">Takeoff</th><th class="n">With waste</th><th class="n">Rate</th><th class="n">Amount</th><th></th></tr></thead>
   <tbody>${tr||''}${mr}${!tr&&!mr?'<tr><td colspan="6" class="note">Measure something on the plan or add a line.</td></tr>':''}</tbody></table></div>
   <p><button class="sm" id="addMan">Add a line</button></p>
   <h3>Cost library</h3><p class="note">Sample rates. Replace them with your own prices or supplier quotes; they're kept for new projects.</p>
   <div class="scroll"><table><thead><tr><th>Item</th><th>Unit</th><th class="n">Rate</th><th></th></tr></thead><tbody>${costs}</tbody></table></div>
   <p><button class="sm" id="addCost">Add cost item</button></p>
  </section>
  <aside class="card"><h2>Bid summary</h2><div class="big">${money(e.total)}</div><p class="note">${S.project.due?'Due '+fmtD(S.project.due):''}</p>
   ${parts.map(([l,v])=>`<div class="brow"><span>${l}</span><div class="bar"><i style="width:${e.total?v/e.total*100:0}%"></i></div><span style="text-align:right">${money(v)}</span></div>`).join('')}
   <div class="row2" style="grid-template-columns:repeat(3,minmax(0,1fr));margin-top:12px">
    <label>Waste %<input type="number" id="waste" value="${S.waste}"></label><label>Overhead %<input type="number" id="overhead" value="${S.overhead}"></label><label>Profit %<input type="number" id="profit" value="${S.profit}"></label></div>
   <div class="actions"><button class="pri" id="printQuote">Print or save quote as PDF</button><button class="sm" id="copyQuote">Copy quote text</button><button class="sm" id="csv">Download spreadsheet (CSV)</button></div>
   <p class="note">Waste applies to measured lengths, areas and volumes, not to counted items.</p></aside></div>`;
}
function quoteText(){
  const e=estimate();
  return [`${S.company}`,`QUOTE: ${S.project.name}`,S.project.client?`For: ${S.project.client}`:'',`Date: ${fmtD(today())}`,'',
   ...[...e.lines,...e.man].map(l=>`${l.name}: ${num(l.wq,dp(l.unit))} ${l.unit} @ ${money(l.rate)} = ${money(l.amt)}`),
   '',`Subtotal: ${money(e.sub)}`,`Overhead (${S.overhead}%): ${money(e.oh)}`,`Profit (${S.profit}%): ${money(e.pr)}`,`TOTAL: ${money(e.total)}`,'',`Exclusions: ${S.exclusions}`].filter((l,i,a)=>l!==''||a[i-1]!=='').join('\n');
}
function csvText(){
  const e=estimate(),q=v=>'"'+String(v).replace(/"/g,'""')+'"';
  const rows=[['Item','Takeoff qty','Unit','Qty with waste','Rate','Amount']];
  for(const l of [...e.lines,...e.man])rows.push([l.name,l.qty.toFixed(2),l.unit,l.wq.toFixed(2),l.rate.toFixed(2),l.amt.toFixed(2)]);
  rows.push([],['Subtotal','','','','',e.sub.toFixed(2)],[`Overhead ${S.overhead}%`,'','','','',e.oh.toFixed(2)],[`Profit ${S.profit}%`,'','','','',e.pr.toFixed(2)],['Total','','','','',e.total.toFixed(2)]);
  return rows.map(r=>r.map(q).join(',')).join('\r\n');
}
function printDoc(html){
  const p=$('#print');p.innerHTML=html;
  try{window.print()}catch(e){}
  setTimeout(()=>toast('If no print window opened, use Copy instead (printing works once hosted)'),400);
}
function quoteHTML(){
  const e=estimate(),asks=readNotes().filter(l=>l.ask);
  return `<div class="hd"><div><h1>${esc(S.company)}</h1><div class="muted">Quote</div></div><div style="text-align:right"><b>${esc(S.project.name)}</b><div class="muted">${esc(S.project.address||'')}</div><div class="muted">Date: ${fmtD(today())}</div></div></div>
   ${S.project.client?`<p><b>Prepared for:</b> ${esc(S.project.client)}</p>`:''}
   <table><thead><tr><th>Item</th><th class="n">Qty</th><th>Unit</th><th class="n">Rate</th><th class="n">Amount</th></tr></thead><tbody>
   ${[...e.lines,...e.man].map(l=>`<tr><td>${esc(l.name)}</td><td class="n">${num(l.wq,dp(l.unit))}</td><td>${esc(l.unit)}</td><td class="n">${money(l.rate)}</td><td class="n">${money(l.amt)}</td></tr>`).join('')}
   <tr><td colspan="4" class="n">Subtotal</td><td class="n">${money(e.sub)}</td></tr><tr><td colspan="4" class="n">Overhead (${S.overhead}%)</td><td class="n">${money(e.oh)}</td></tr><tr><td colspan="4" class="n">Profit (${S.profit}%)</td><td class="n">${money(e.pr)}</td></tr>
   <tr class="tot"><td colspan="4" class="n">Total</td><td class="n">${money(e.total)}</td></tr></tbody></table>
   ${asks.length?`<p><b>Clarifications</b></p><ul>${asks.map(l=>`<li>${esc(l.s.replace(/^\d+[.)]\s*/,''))}</li>`).join('')}</ul>`:''}
   <p><b>Exclusions</b><br>${esc(S.exclusions)}</p>`;
}

/* ---------- scope reader ---------- */
const PATS=[
 [/\d+'-\d+"/g,'size'],[/(?<![\d'-])\d+(?:\.\d+)?(?:\/\d+)?"(?!\s*o\.?c)/g,'thickness'],[/@\s*\d+"\s*o\.?c\.?/gi,'spacing'],
 [/\d+\s*mil\b/gi,'barrier'],[/\d{3,4}\s*psi|\d+\s*MPa/gi,'strength'],[/#\d+|\b\d+M\b/g,'rebar'],[/\b2x\d+\b/g,'lumber'],[/\$\d+(?:\.\d+)?\/(?:sf|lf|ea)/gi,'allowance']];
const ASK=/\b(verify|tbd|by others|allowance|see (?:mechanical|structural|electrical|engineer|architect)|to select|confirm|alternate|n\.?i\.?c\.?|not in contract)\b/i;
const MAP=[[/slab|concrete/i,'conc'],[/reinforc|rebar|mesh/i,'mesh'],[/vapou?r/i,'vb'],[/partition|framing|2x4/i,'frame'],[/drywall/i,'dry'],[/floor(?!\s*drain)|lvp/i,'floor'],[/window/i,'win'],[/door/i,'door']];
function readNotes(){
  const all=S.notes.split('\n').map(s=>s.trim()).filter(Boolean),numd=all.filter(s=>/^\d+[.)]/.test(s));
  return (numd.length?numd:all.filter(s=>s.length>12)).map((s,i)=>{
    const tags=[];for(const [re,k] of PATS){for(const m of s.matchAll(re))tags.push([k,m[0].trim()])}
    const ask=s.match(ASK);const items=MAP.filter(([re])=>re.test(s)).map(([,id])=>id).filter(id=>cost(id));
    const inTake=items.filter(id=>S.meas.some(m=>m.item===id));
    return {k:'n'+i+':'+s.slice(0,40),s,tags,ask:ask?ask[0]:null,items,inTake};
  });
}
function vScope(){
  const L=readNotes(),asks=L.filter(l=>l.ask).length,missing=L.filter(l=>l.items.length>l.inTake.length).length;
  const list=L.map(l=>{
    const linked=l.items.map(id=>{const c=cost(id);const ok=l.inTake.includes(id);return `<span class="chip"${ok?'':' style="border-color:var(--red);color:var(--red)"'}>${ok?'In takeoff':'Not measured yet'}: ${esc(c.name)}</span>`}).join('');
    return `<div class="sl"><input type="checkbox" data-chk="${esc(l.k)}"${S.checked[l.k]?' checked':''} aria-label="Reviewed"><div class="tx">${esc(l.s)}
     <div class="chips">${l.tags.map(([k,v])=>`<span class="chip">${k}: ${esc(v)}</span>`).join('')}${linked}${l.ask?`<span class="chip q">Open question: "${esc(l.ask)}"</span>`:''}</div>
     ${l.ask?`<p style="margin:8px 0 0"><button class="sm" data-rfi="${esc(l.s)}">Raise RFI</button></p>`:''}</div></div>`}).join('');
  const done=L.filter(l=>S.checked[l.k]).length;
  return `<div class="two"><section><h2>Plan notes and specs</h2><p class="note">Paste the general notes, spec sections or the scope from an invitation to bid.</p>
   <textarea id="notes" aria-label="Plan notes">${esc(S.notes)}</textarea></section>
   <section><h2>Scope checklist</h2><p>${L.length} scope lines · ${done} reviewed · <b>${asks} open questions</b> · ${missing} not yet measured</p>
   <div class="bar" style="margin-bottom:12px"><i style="width:${L.length?done/L.length*100:0}%"></i></div>
   <div class="scope">${list||'<p class="note">Nothing to read yet. Paste notes on the left.</p>'}</div></section></div>`;
}

/* ---------- coordination ---------- */
const TYPES=['RFI','Submittal','Task','Change order'];
function badge(i){if(i.status==='Done')return '<span class="badge b-done">Done</span>';if(isOver(i))return `<span class="badge b-over">${-daysTo(i.due)}d overdue</span>`;if(isSoon(i))return `<span class="badge b-soon">${daysTo(i.due)===0?'Due today':'Due in '+daysTo(i.due)+'d'}</span>`;return `<span class="badge b-open">${esc(i.status)}</span>`}
function draftMsg(i){
  const late=isOver(i);
  return `Hi ${i.owner},\n\nFollowing up on ${i.type==='RFI'?'our RFI':'the '+i.type.toLowerCase()} for ${S.project.name}: "${i.title}". ${late?`It was due ${fmtD(i.due)}`:`It's due ${fmtD(i.due)}`}, and it affects our schedule${i.type==='Change order'?` (change value ${money(i.amount)})`:''}.\n\nCould you send an update by ${fmtD(dayOff(1))}? Happy to jump on a quick call if that's easier.\n\nThanks,\n${S.company}`;
}
function vCoord(){
  const f=S.filter;
  const shown=S.items.filter(i=>f==='all'||(f==='open'&&i.status!=='Done')||(f==='over'&&isOver(i))||(f==='done'&&i.status==='Done'))
    .sort((a,b)=>(a.status==='Done')-(b.status==='Done')||a.due.localeCompare(b.due));
  const rows=shown.map(i=>`<tr><td><span class="badge b-open">${esc(i.type)}</span></td><td><b>${esc(i.title)}</b>${i.type==='Change order'?`<div class="note">${money(i.amount)}</div>`:''}</td><td>${esc(i.owner)}</td><td><input type="date" data-due="${i.id}" value="${esc(i.due)}" style="min-height:34px;padding:4px 6px" aria-label="Due date"></td><td>${badge(i)}</td>
    <td><select data-st="${i.id}" aria-label="Status">${['Open','Waiting','Done'].map(s=>`<option${s===i.status?' selected':''}>${s}</option>`).join('')}</select></td><td><button class="x" data-idel="${i.id}" aria-label="Delete item">✕</button></td></tr>`).join('');
  const fus=S.items.filter(i=>isOver(i)||isSoon(i));
  const fu=fus.map(i=>`<div class="fu"><div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">${badge(i)}<b>${esc(i.type)}: ${esc(i.title)}</b></div>
    <pre>${esc(draftMsg(i))}</pre><button class="sm pri" data-copyfu="${i.id}">Copy message</button> <button class="sm" data-fol="${i.id}">${S.followed[i.id]===today()?'<span class="ok">Followed up today</span>':'Mark followed up'}</button></div>`).join('');
  const co=S.items.filter(i=>i.type==='Change order');
  const counts={open:S.items.filter(i=>i.status!=='Done').length,over:S.items.filter(isOver).length,done:S.items.filter(i=>i.status==='Done').length,all:S.items.length};
  return `<h2>RFIs, submittals, tasks and change orders</h2>
   <form class="form" id="addItem"><label>Type<select id="nType">${TYPES.map(t=>`<option>${t}</option>`).join('')}</select></label>
   <label>What<input id="nTitle" required placeholder="e.g. Confirm footing depth at garage"></label><label>Who owns it<input id="nOwner" required placeholder="e.g. Architect"></label>
   <label>Due<input type="date" id="nDue" required value="${dayOff(3)}"></label><label>Value ($)<input type="number" id="nAmt" placeholder="Change orders"></label><button class="pri">Add</button></form>
   <div class="two" style="grid-template-columns:minmax(0,1.5fr) minmax(0,1fr)"><section>
   <div class="filters">${[['open','Open'],['over','Overdue'],['done','Done'],['all','All']].map(([k,l])=>`<button class="sm${f===k?' on':''}" data-filt="${k}">${l} (${counts[k]})</button>`).join('')}</div>
   <div class="scroll"><table class="stack"><thead><tr><th>Type</th><th>Item</th><th>Owner</th><th>Due</th><th>State</th><th>Status</th><th></th></tr></thead><tbody>${rows||'<tr><td colspan="7" class="note">Nothing here.</td></tr>'}</tbody></table></div>
   <p class="note">Change orders: ${money(co.filter(i=>i.status==='Done').reduce((s,i)=>s+(+i.amount||0),0))} approved, ${money(co.filter(i=>i.status!=='Done').reduce((s,i)=>s+(+i.amount||0),0))} pending.</p></section>
   <section><h2>Follow-ups to send (${fus.length})</h2><p class="note">Drafted for anything overdue or due in the next 2 days. Copy and send from your own email or phone.</p>${fu||'<p>All caught up.</p>'}</section></div>`;
}

/* ---------- report ---------- */
function reportText(){
  const e=estimate(),wk=dayOff(-7);
  const done=S.items.filter(i=>i.status==='Done'&&(i.done||'')>=wk),open=S.items.filter(i=>i.status!=='Done'),over=open.filter(isOver);
  const co=S.items.filter(i=>i.type==='Change order');
  const nxt=open.filter(i=>!isOver(i)).sort((a,b)=>a.due.localeCompare(b.due)).slice(0,5);
  const asks=readNotes().filter(l=>l.ask);
  return [`WEEKLY STATUS: ${S.project.name}`,`${S.company} · week ending ${fmtD(today())}`,'',
  'ESTIMATE',`Current total ${money(e.total)} (direct ${money(e.sub)}, overhead ${S.overhead}%, profit ${S.profit}%).${S.project.due?' Bid due '+fmtD(S.project.due)+'.':''}`,
  `Takeoff: ${S.meas.length} measurements across ${e.lines.length} cost items.`,'',
  'DONE THIS WEEK',...(done.length?done.map(i=>`- ${i.type}: ${i.title}`):['- Nothing closed this week']),'',
  'OVERDUE',...(over.length?over.map(i=>`- ${i.type}: ${i.title} (${i.owner}, due ${fmtD(i.due)})`):['- None']),'',
  'COMING UP',...(nxt.length?nxt.map(i=>`- ${fmtD(i.due)}: ${i.title} (${i.owner})`):['- Nothing scheduled']),'',
  'CHANGE ORDERS',`- Approved ${money(co.filter(i=>i.status==='Done').reduce((s,i)=>s+(+i.amount||0),0))}, pending ${money(co.filter(i=>i.status!=='Done').reduce((s,i)=>s+(+i.amount||0),0))}`,'',
  'OPEN SCOPE QUESTIONS FROM THE PLANS',...(asks.length?asks.map(l=>`- ${l.s.replace(/^\d+[.)]\s*/,'')}`):['- None'])].join('\n');
}
function vReport(){
  return `<div class="grid"><section><h2>Weekly report</h2><p class="note">Written from the takeoff, estimate, scope notes and coordination log. Nothing to type.</p><div class="report">${esc(reportText())}</div></section>
  <aside class="card"><h2>Send it</h2><p>Copy the report into an email to the client or the team, or print it.</p>
  <div class="actions"><button class="pri" id="copyRep">Copy report</button><button class="sm" id="printRep">Print or save as PDF</button></div></aside></div>`;
}

/* ---------- project view ---------- */
function vProject(){
  const P=S.project;
  return `<div class="two"><section><h2>Project details</h2><div class="form2">
   <label>Your company name (shown on quotes)<input id="pjCompany" value="${esc(S.company)}"></label>
   <label>Project name<input id="pjName" value="${esc(P.name)}"></label>
   <label>Client<input id="pjClient" value="${esc(P.client)}"></label>
   <label>Site address<input id="pjAddr" value="${esc(P.address)}"></label>
   <label>Bid due<input type="date" id="pjDue" value="${esc(P.due)}"></label></div>
   <h3>Exclusions on the quote</h3><textarea id="pjExcl" style="min-height:100px" aria-label="Exclusions">${esc(S.exclusions)}</textarea></section>
   <section><h2>Files</h2><p>Projects are kept in this browser. Save a project file to back it up, move it to another computer or send it to a colleague.</p>
   <div class="actions"><button class="pri" id="saveFile">Save project file</button><label class="sm" style="display:inline-flex;gap:8px;align-items:center;color:var(--ink)"><b>Open project file</b><input type="file" id="openFile" accept=".json,application/json" style="max-width:220px;min-height:34px;padding:3px"></label></div>
   <h3>Start over</h3><div class="actions"><button class="sm" id="newProj">New blank project</button><button class="sm" id="loadSample">Load the sample project</button></div>
   <p class="note">A new project keeps your company name and cost library. Undo (Ctrl+Z) brings back the last change.</p></section></div>`;
}
async function saveFile(){
  const pages={};if(S.plan.kind==='img')for(let i=1;i<=(S.plan.pages||1);i++){const v=i===(S.plan.page||1)?PLAN_SRC:await IDB.get('plan:'+i);if(v)pages[i]=v}
  download(slug(S.project.name)+'.sitedesk.json',JSON.stringify({app:'site-desk',v:2,state:S,pages}),'application/json');
}
async function openFile(file){
  try{const d=JSON.parse(await file.text());if(d.app!=='site-desk'||!d.state)throw new Error('not a Site Desk file');
    commit();S=fix(d.state);const pg=d.pages||(d.plan?{[S.plan.page||1]:d.plan}:{});for(const k in pg)await IDB.set('plan:'+k,pg[k]);PLAN_SRC=pg[S.plan.page||1]||'';PDF=null;fitZ();save();location.hash='#takeoff';render();toast('Project opened')}
  catch(e){toast('Could not open: '+e.message)}
}

/* ---------- routing / render ---------- */
const VIEWS={takeoff:vTakeoff,estimate:vEstimate,scope:vScope,coordination:vCoord,report:vReport,project:vProject};
let view='takeoff';
function route(){view=VIEWS[location.hash.slice(1)]?location.hash.slice(1):'takeoff';render()}
function render(){
  document.querySelectorAll('#nav a').forEach(a=>a.classList.toggle('cur',a.getAttribute('href')==='#'+view));
  const f=document.activeElement,key=f&&f.dataset&&(['f','mf','cf'].find(k=>f.dataset[k])),pos=f&&f.selectionStart;
  $('#main').innerHTML=VIEWS[view]();kpis();
  if(key){const el=document.querySelector(`[data-id="${CSS.escape(f.dataset.id)}"][data-${key}="${f.dataset[key]}"]`);if(el&&el!==f){el.focus();try{el.setSelectionRange(pos,pos)}catch(e){}}}
}
addEventListener('hashchange',route);

const M=$('#main');
let drag=null,space=false,moved=false;
M.addEventListener('pointerdown',e=>{
  const svg=e.target.closest&&e.target.closest('svg#plan');if(!svg)return;
  if(S.tool==='select'||space||e.button===1){drag={x:e.clientX,y:e.clientY,z:{...Z},w:svg.clientWidth,h:svg.clientHeight};moved=false;svg.setPointerCapture?.(e.pointerId);$('.planwrap').classList.add('panning');e.preventDefault()}
});
M.addEventListener('pointermove',e=>{
  if(drag){const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.abs(dx)+Math.abs(dy)>3)moved=true;
    const s=Math.max(drag.z.w/drag.w,drag.z.h/drag.h);Z={...drag.z,x:drag.z.x-dx*s,y:drag.z.y-dy*s};$('#plan')?.setAttribute('viewBox',`${Z.x} ${Z.y} ${Z.w} ${Z.h}`);return}
  const svg=e.target.closest&&e.target.closest('svg#plan');const r=$('#rub');if(!r)return;
  if(!svg||!S.draft.length||S.tool==='count'||S.tool==='select'){r.setAttribute('visibility','hidden');return}
  const p=ortho(svgPt(e),e),a=S.draft[S.draft.length-1];r.setAttribute('x1',a[0]);r.setAttribute('y1',a[1]);r.setAttribute('x2',p[0]);r.setAttribute('y2',p[1]);r.setAttribute('visibility','visible');
});
addEventListener('pointerup',e=>{
  if(!drag)return;const wasMoved=moved;drag=null;$('.planwrap')?.classList.remove('panning');
  if(!wasMoved&&S.tool==='select'){const mid=e.target.closest&&e.target.closest('[data-mid]')?.dataset.mid;S.sel=mid&&mid!==S.sel?mid:null;render()}
  else if(wasMoved){setTimeout(()=>moved=false,0)}
});
M.addEventListener('wheel',e=>{const svg=e.target.closest&&e.target.closest('svg#plan');if(!svg)return;e.preventDefault();const p=svgPt(e);zoomAt(e.deltaY>0?1.15:1/1.15,p[0],p[1])},{passive:false});

M.addEventListener('click',e=>{
  const t=e.target.closest('button,[data-pick],svg#plan');if(!t)return;
  const d=t.dataset;
  if(t.id==='plan'){
    if(S.tool==='select'||S.pendingScale||moved||space||S.plan.kind==='none')return;
    const p=ortho(svgPt(e),e);S.draft.push(p);
    if(S.tool==='scale'&&S.draft.length===2){S.pendingScale=dist(S.draft[0],S.draft[1]);S.draft=[];render();$('#scaleIn')?.focus();return}
    renderPlan();$('#finish').disabled=$('#undoPt').disabled=!S.draft.length;return;
  }
  if(d.tool){S.tool=d.tool;S.draft=[];S.pendingScale=null;render();return}
  if(t.id==='finish'){finish();return}
  if(t.id==='undoPt'){S.draft.pop();render();return}
  if(t.id==='undo'){undo();return}
  if(t.id==='zin'){zoomAt(1/1.4);return}
  if(t.id==='zout'){zoomAt(1.4);return}
  if(t.id==='zfit'){fitZ();renderPlan();return}
  if(t.id==='scaleOk'){const ft=parseFt($('#scaleIn').value);if(!ft){toast('Enter a length like 30\'-0", 30 or 9.1 m');return}commit();S.ftPerU=ft/S.pendingScale;(S.scales??={})[S.plan.page||1]=S.ftPerU;S.pendingScale=null;S.tool='line';save();render();toast('Scale set. Start measuring.');return}
  if(d.del){commit();S.meas=S.meas.filter(m=>m.id!==d.del);save();render();return}
  if(d.dup){commit();const m=S.meas.find(x=>x.id===d.dup);const c={...m,id:uid(),label:m.label+' (copy)',pts:m.pts.map(p=>p.slice())};S.meas.splice(S.meas.indexOf(m)+1,0,c);S.sel=c.id;save();render();return}
  if(d.pick&&!e.target.closest('input,select,button')){S.sel=S.sel===d.pick?null:d.pick;render();return}
  if(t.id==='addMan'){commit();S.manual.push({id:uid(),name:'New line',unit:'ea',qty:1,rate:0});save();render();return}
  if(d.mdel){commit();S.manual=S.manual.filter(m=>m.id!==d.mdel);save();render();return}
  if(t.id==='addCost'){commit();S.costs.push({id:uid(),name:'New cost item',unit:'sf',rate:0});save();render();return}
  if(d.cdel){if(S.meas.some(m=>m.item===d.cdel)){toast('This item is used in the takeoff. Change those measurements first.');return}commit();S.costs=S.costs.filter(c=>c.id!==d.cdel);save();render();return}
  if(t.id==='copyQuote'){copy(quoteText());return}
  if(t.id==='printQuote'){printDoc(quoteHTML());return}
  if(t.id==='csv'){download(slug(S.project.name)+'-estimate.csv',csvText(),'text/csv');return}
  if(d.rfi){commit();S.items.push({id:uid(),type:'RFI',title:d.rfi.replace(/^\d+[.)]\s*/,''),owner:'Architect',due:dayOff(2),status:'Open',amount:0,created:today()});save();toast('RFI added to Coordination');render();return}
  if(d.filt){S.filter=d.filt;render();return}
  if(d.idel){commit();S.items=S.items.filter(i=>i.id!==d.idel);save();render();return}
  if(d.copyfu){copy(draftMsg(S.items.find(i=>i.id===d.copyfu)));return}
  if(d.fol){S.followed[d.fol]=today();save();render();return}
  if(t.id==='copyRep'){copy(reportText());return}
  if(t.id==='printRep'){printDoc(`<pre>${esc(reportText())}</pre>`);return}
  if(t.id==='saveFile'){saveFile();return}
  if(t.id==='newProj'){commit();S=blank();PLAN_SRC='';PDF=null;fitZ();save();location.hash='#project';render();toast('New project started. Undo brings the old one back.');return}
  if(t.id==='loadSample'){commit();const c=S.company,cs=S.costs;S=sample();if(c!=='Your company name')S.company=c;PLAN_SRC='';PDF=null;fitZ();save();location.hash='#takeoff';render();return}
});
M.addEventListener('dblclick',e=>{if(e.target.closest('svg#plan')&&S.draft.length&&S.tool!=='count'){S.draft.pop();finish()}});
let typing=null;
const softCommit=()=>{if(!typing){commit();typing=setTimeout(()=>typing=null,1500)}else{clearTimeout(typing);typing=setTimeout(()=>typing=null,1500)}};
M.addEventListener('input',e=>{
  const t=e.target,d=t.dataset;
  if(d.f){const m=S.meas.find(x=>x.id===d.id);if(!m)return;softCommit();m[d.f]=['depth','height','width'].includes(d.f)?+t.value:t.value;
    if(d.f==='item'&&cost(t.value)?.unit==='sf'&&m.type==='line'&&m.height==null)m.height=8;save();if(d.f!=='label')render();else kpis();return}
  if(d.mf){const m=S.manual.find(x=>x.id===d.id);softCommit();m[d.mf]=d.mf==='name'||d.mf==='unit'?t.value:+t.value;save();if(d.mf!=='name')render();return}
  if(d.cf){const c=S.costs.find(x=>x.id===d.id);softCommit();c[d.cf]=d.cf==='rate'?+t.value:t.value;save();if(d.cf!=='name')render();else kpis();return}
  if(['waste','overhead','profit'].includes(t.id)){softCommit();S[t.id]=+t.value||0;save();render();return}
  if(t.id==='notes'){softCommit();S.notes=t.value;save();clearTimeout(M.nt);M.nt=setTimeout(()=>{const p=t.selectionStart;render();const n=$('#notes');n.focus();n.setSelectionRange(p,p)},600);return}
  const P={pjName:'name',pjClient:'client',pjAddr:'address'};
  if(P[t.id]){softCommit();S.project[P[t.id]]=t.value;save();kpis();return}
  if(t.id==='pjCompany'){softCommit();S.company=t.value;save();return}
  if(t.id==='pjExcl'){softCommit();S.exclusions=t.value;save();return}
});
M.addEventListener('change',e=>{
  const t=e.target,d=t.dataset;
  if(d.st){commit();const i=S.items.find(x=>x.id===d.st);i.status=t.value;if(t.value==='Done')i.done=today();save();render();return}
  if(d.due&&t.value){commit();S.items.find(x=>x.id===d.due).due=t.value;save();render();return}
  if(d.chk){S.checked[d.chk]=t.checked;save();render();return}
  if(t.id==='pjDue'&&t.value){commit();S.project.due=t.value;save();kpis();return}
  if(t.id==='upl'&&t.files[0]){loadFile(t.files[0]);return}
  if(t.id==='openFile'&&t.files[0]){openFile(t.files[0]);return}
  if(t.id==='pg'){gotoPage(+t.value);return}
  if(t.id==='preset'){const v=+t.value;if(v){commit();applyPreset(v);(S.scales??={})[S.plan.page||1]=S.ftPerU;S.tool='line';S.pendingScale=null;save();render();toast('Scale set to '+t.selectedOptions[0].text)}else{S.tool='scale';render()}return}
});
M.addEventListener('submit',e=>{
  if(e.target.id!=='addItem')return;e.preventDefault();commit();
  S.items.push({id:uid(),type:$('#nType').value,title:$('#nTitle').value.trim(),owner:$('#nOwner').value.trim(),due:$('#nDue').value,status:'Open',amount:+$('#nAmt').value||0,created:today()});
  S.filter='open';save();render();toast('Added');
});
addEventListener('keydown',e=>{
  const inField=/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName);
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'&&!inField){e.preventDefault();undo();return}
  if(view!=='takeoff'||inField)return;
  if(e.key===' '){space=true;$('.planwrap')?.classList.add('pan');e.preventDefault()}
  if(e.key==='Enter'&&S.draft.length){e.preventDefault();finish()}
  if(e.key==='Escape'){S.draft=[];S.pendingScale=null;render()}
  if(e.key==='+'||e.key==='='){zoomAt(1/1.25)}
  if(e.key==='-'){zoomAt(1.25)}
});
addEventListener('keyup',e=>{if(e.key===' '){space=false;if(S.tool!=='select')$('.planwrap')?.classList.remove('pan')}});
addEventListener('drop',e=>{const f=e.dataTransfer?.files?.[0];if(f&&view==='takeoff'){e.preventDefault();loadFile(f)}});
addEventListener('dragover',e=>{if(view==='takeoff')e.preventDefault()});
addEventListener('beforeprint',()=>{if(!$('#print').innerHTML)$('#print').innerHTML=quoteHTML()});
addEventListener('afterprint',()=>{$('#print').innerHTML=''});

async function boot(d){
  if(d&&d.v===1)S=fix(d);
  if(!S)S=sample();
  if(S.plan.kind==='img')PLAN_SRC=(await IDB.get('plan:'+(S.plan.page||1)))||(await IDB.get('plan'))||'';
  fitZ();route();
}
window.claude?.hot?.ready?window.claude.hot.ready(boot):boot(window.claude?.hot?.data??null);
}
