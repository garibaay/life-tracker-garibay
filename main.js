/*
 * Life Tracker v4.0 — Plugin para Obsidian
 * Journalit-style: sidebar izquierdo + dashboard home + tema oscuro elegante
 */
"use strict";
const{Plugin,ItemView,TFile,Notice,PluginSettingTab,Setting}=require("obsidian");

// ═══ HELPERS ═══════════════════════════════════════════════════════════════════
const T={
  today:()=>new Date().toISOString().split("T")[0],
  off:(d,n)=>{const dt=new Date(d+"T12:00:00");dt.setDate(dt.getDate()+n);return dt.toISOString().split("T")[0];},
  fmtL:d=>new Date(d+"T12:00:00").toLocaleDateString("es-MX",{weekday:"long",day:"numeric",month:"long"}),
  fmtM:d=>new Date(d+"T12:00:00").toLocaleDateString("es-MX",{day:"numeric",month:"short"}),
  fmtS:d=>new Date(d+"T12:00:00").toLocaleDateString("es-MX",{weekday:"short"}).slice(0,2),
  yr:d=>parseInt(d.split("-")[0]),
  mo:d=>parseInt(d.split("-")[1])-1,
  wk:d=>{const dt=new Date(d+"T12:00:00"),day=dt.getDay(),diff=dt.getDate()-day+(day===0?-6:1),m=new Date(dt);m.setDate(diff);return m.toISOString().split("T")[0];},
  avg:(arr,f)=>{const v=arr.filter(e=>e[f]>0);return v.length?(v.reduce((a,e)=>a+e[f],0)/v.length).toFixed(1):"—";},
  streak:entries=>{if(!entries.length)return 0;const s=[...entries].sort((a,b)=>b.date.localeCompare(a.date));let n=0,c=T.today();for(const e of s){if(e.date===c||e.date===T.off(c,-1)){n++;c=e.date;}else break;}return n;},
  hStreak:(entries,name)=>{const s=entries.filter(e=>e.habits&&e.habits[name]).sort((a,b)=>b.date.localeCompare(a.date));if(!s.length)return 0;let n=0,c=T.today();for(const e of s){if(e.date===c||e.date===T.off(c,-1)){n++;c=e.date;}else break;}return n;},
  hRate:(entries,name)=>entries.length?Math.round(entries.filter(e=>e.habits&&e.habits[name]).length/entries.length*100):0,
  gymS:gh=>{const s=[...gh].sort((a,b)=>b.date.localeCompare(a.date));if(!s.length)return 0;let n=0,c=T.today();for(const e of s){if(e.date===c||e.date===T.off(c,-1)){n++;c=e.date;}else break;}return n;},
  viceS:(vh,name)=>{const done=new Set(vh.filter(e=>e.vices&&e.vices[name]).map(e=>e.date));let n=0,d=T.today();while(!done.has(d)&&n<9999){n++;d=T.off(d,-1);}return n;},
};

const PAL=["#4ade80","#60a5fa","#f97316","#facc15","#e879f9","#34d399","#818cf8","#fb7185","#38bdf8","#a78bfa"];
const DEF_EX=["Press banca","Sentadilla","Peso muerto","Press militar","Dominadas","Remo con barra","Curl bíceps","Tríceps polea","Prensa pierna","Zancadas","Hip thrust","RDL"];
const DEF={
  habits:[{name:"Meditación",color:"#4ade80"},{name:"Lectura",color:"#60a5fa"},{name:"Sin azúcar",color:"#facc15"},{name:"Ejercicio",color:"#f97316"}],
  vices:[{name:"Alcohol",color:"#fb7185"},{name:"Fumar",color:"#f97316"},{name:"Cafeína excesiva",color:"#a78bfa"}],
  studyAreas:["Trading","Universidad","English","Python"],
  customExercises:[],
  dataFolder:"LifeTracker",
};

// ═══ COLORS ════════════════════════════════════════════════════════════════════
const C={
  bg0:"#0d0d0f",bg1:"#111114",bg2:"#16161a",bg3:"#1c1c21",bg4:"#232329",
  bd:"#2a2a32",bdL:"#333340",
  acc:"#4ade80",accD:"#22c55e",accG:"rgba(74,222,128,0.12)",accG2:"rgba(74,222,128,0.06)",
  t0:"#f4f4f6",t1:"#a0a0b0",t2:"#666680",t3:"#44445a",
  red:"#fb7185",blue:"#60a5fa",yel:"#facc15",ora:"#f97316",pur:"#a78bfa",
};

function hex2rgba(hex,a){const r=parseInt(hex.slice(1,3),16),g=parseInt(hex.slice(3,5),16),b=parseInt(hex.slice(5,7),16);return`rgba(${r},${g},${b},${a})`;}
function heatC(v,max,hex){if(!v)return C.bg3;return hex2rgba(hex,0.12+Math.min(v/max,1)*0.78);}
function moodC(v){return["#1a1a20","#1a2e1a","#1e4a1e","#28703a","#34a84e","#4ade80"][v]||"#1a1a20";}

// ═══ CSS ══════════════════════════════════════════════════════════════════════
const CSS=`
.lt-shell{display:flex;height:100%;background:${C.bg1};color:${C.t0};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;overflow:hidden;}
.lt-sb{width:56px;background:${C.bg0};border-right:1px solid ${C.bd};display:flex;flex-direction:column;align-items:center;padding:12px 0;gap:2px;flex-shrink:0;z-index:10;}
.lt-logo{width:36px;height:36px;background:${C.accG};border:1px solid ${C.acc};border-radius:10px;display:flex;align-items:center;justify-content:center;font-size:18px;margin-bottom:12px;flex-shrink:0;}
.lt-ni{width:40px;height:40px;border-radius:10px;display:flex;align-items:center;justify-content:center;cursor:pointer;font-size:16px;transition:all .15s;position:relative;border:1px solid transparent;flex-shrink:0;}
.lt-ni:hover{background:${C.bg4};}
.lt-ni.on{background:${C.accG};border-color:rgba(74,222,128,.25);}
.lt-ni.on::before{content:'';position:absolute;left:-12px;top:50%;transform:translateY(-50%);width:3px;height:20px;background:${C.acc};border-radius:0 3px 3px 0;}
.lt-tip2{position:absolute;left:52px;background:${C.bg3};border:1px solid ${C.bd};border-radius:7px;padding:5px 10px;font-size:.74rem;white-space:nowrap;color:${C.t0};pointer-events:none;opacity:0;transition:opacity .15s;z-index:100;}
.lt-ni:hover .lt-tip2{opacity:1;}
.lt-sp{flex:1;}
.lt-main{flex:1;overflow-y:auto;background:${C.bg1};scrollbar-width:thin;scrollbar-color:${C.bd} transparent;}
.lt-main::-webkit-scrollbar{width:5px;}
.lt-main::-webkit-scrollbar-thumb{background:${C.bd};border-radius:3px;}
.lt-pg{padding:26px 30px 60px;max-width:1080px;}
.lt-ph{margin-bottom:22px;}
.lt-pt{font-size:1.6rem;font-weight:700;color:${C.t0};letter-spacing:-.02em;margin:0 0 3px;}
.lt-ps{font-size:.82rem;color:${C.t1};}
.lt-card{background:${C.bg2};border:1px solid ${C.bd};border-radius:14px;padding:18px 20px;}
.lt-csm{background:${C.bg2};border:1px solid ${C.bd};border-radius:12px;padding:14px 16px;}
.lt-ct{font-size:.66rem;text-transform:uppercase;letter-spacing:.12em;color:${C.t2};margin-bottom:11px;font-weight:700;}
.lt-g2{display:grid;grid-template-columns:1fr 1fr;gap:12px;}
.lt-g3{display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px;}
.lt-stats{display:flex;gap:10px;flex-wrap:wrap;margin-bottom:20px;}
.lt-sv{background:${C.bg2};border:1px solid ${C.bd};border-radius:12px;padding:14px 18px;flex:1;min-width:90px;}
.lt-svv{font-size:1.45rem;font-weight:700;color:${C.acc};line-height:1;}
.lt-svl{font-size:.63rem;color:${C.t2};text-transform:uppercase;letter-spacing:.08em;margin-top:4px;}
.lt-btn{display:inline-flex;align-items:center;gap:6px;padding:8px 15px;border-radius:9px;border:1px solid ${C.bd};background:${C.bg3};color:${C.t0};font-size:.82rem;font-weight:600;cursor:pointer;transition:all .15s;font-family:inherit;}
.lt-btn:hover{background:${C.bg4};border-color:${C.bdL};}
.lt-bta{background:${C.accG};border-color:rgba(74,222,128,.3);color:${C.acc};}
.lt-bta:hover{background:rgba(74,222,128,.18);}
.lt-btp{background:${C.acc};border-color:${C.acc};color:#000;font-weight:700;}
.lt-btp:hover{background:${C.accD};border-color:${C.accD};}
.lt-btsm{padding:5px 11px;font-size:.75rem;border-radius:7px;}
.lt-arr{width:28px;height:28px;border-radius:7px;border:1px solid ${C.bd};background:${C.bg3};color:${C.t1};cursor:pointer;display:flex;align-items:center;justify-content:center;font-size:12px;transition:all .15s;}
.lt-arr:hover{background:${C.bg4};color:${C.t0};}
.lt-inp{background:${C.bg3};border:1px solid ${C.bd};border-radius:8px;padding:8px 12px;color:${C.t0};font-size:.85rem;font-family:inherit;box-sizing:border-box;transition:border-color .15s;}
.lt-inp:focus,.lt-ta:focus,.lt-da:focus,.lt-sel:focus{border-color:${C.acc};outline:none;}
.lt-inp::placeholder,.lt-ta::placeholder,.lt-da::placeholder{color:${C.t3};}
.lt-ta{background:${C.bg3};border:1px solid ${C.bd};border-radius:8px;padding:10px 12px;color:${C.t0};font-size:.85rem;font-family:Georgia,serif;resize:vertical;min-height:70px;box-sizing:border-box;width:100%;line-height:1.65;}
.lt-da{background:${C.bg3};border:1px solid ${C.bd};border-radius:10px;padding:16px;color:${C.t0};font-size:.93rem;font-family:Georgia,serif;resize:vertical;min-height:260px;box-sizing:border-box;width:100%;line-height:1.9;}
.lt-sel{background:${C.bg3};border:1px solid ${C.bd};border-radius:7px;padding:6px 10px;color:${C.t0};font-size:.82rem;font-family:inherit;cursor:pointer;}
.lt-inp-n{width:70px;text-align:center;}
.lt-em{width:44px;height:44px;border-radius:11px;border:1.5px solid ${C.bd};background:${C.bg3};font-size:1.3rem;cursor:pointer;transition:all .15s;display:flex;align-items:center;justify-content:center;}
.lt-em:hover{border-color:${C.acc};background:${C.accG2};}
.lt-em.on{border-color:${C.acc};background:${C.accG};transform:scale(1.08);}
.lt-wb{padding:7px 12px;border-radius:9px;border:1.5px solid ${C.bd};background:${C.bg3};color:${C.t1};font-size:.82rem;cursor:pointer;transition:all .15s;font-family:inherit;}
.lt-wb.on{border-color:${C.blue};background:rgba(96,165,250,.12);color:${C.blue};}
.lt-hi{display:flex;align-items:center;gap:10px;padding:10px 13px;border-radius:10px;border:1px solid ${C.bd};background:${C.bg3};cursor:pointer;transition:all .15s;margin-bottom:7px;}
.lt-hi:hover{border-color:${C.bdL};background:${C.bg4};}
.lt-hi.on{border-color:rgba(74,222,128,.3);background:rgba(74,222,128,.06);}
.lt-xt{display:flex;align-items:center;gap:12px;padding:12px 15px;border-radius:10px;border:1.5px solid ${C.bd};background:${C.bg3};cursor:pointer;transition:all .15s;width:100%;font-family:inherit;font-size:.88rem;color:${C.t0};}
.lt-xt.on{border-color:rgba(74,222,128,.4);background:rgba(74,222,128,.08);}
.lt-bars{display:flex;align-items:flex-end;gap:4px;height:58px;}
.lt-bc{display:flex;flex-direction:column;align-items:center;gap:3px;flex:1;}
.lt-bf{width:100%;max-width:28px;border-radius:3px 3px 0 0;min-height:3px;}
.lt-bl{font-size:.59rem;color:${C.t2};text-transform:capitalize;}
.lt-hmscroll{overflow-x:auto;padding-bottom:4px;scrollbar-width:thin;scrollbar-color:${C.bd} transparent;}
.lt-hmleg{display:flex;align-items:center;gap:5px;margin-top:7px;font-size:.65rem;color:${C.t2};}
.lt-hmc{cursor:pointer;}.lt-hmc:hover{opacity:.7;}
.lt-prog{width:100%;height:4px;background:${C.bg4};border-radius:2px;overflow:hidden;margin-top:5px;}
.lt-pf{height:100%;border-radius:2px;transition:width .5s;}
.lt-scr{display:flex;gap:3px;flex-wrap:wrap;}
.lt-sb2{width:31px;height:31px;border-radius:8px;border:1.5px solid ${C.bd};background:${C.bg3};color:${C.t1};font-size:.79rem;font-weight:700;cursor:pointer;display:flex;align-items:center;justify-content:center;font-family:inherit;transition:all .15s;}
.lt-sb2.on{color:#000;font-weight:700;}
.lt-vi{display:flex;align-items:center;gap:12px;padding:11px 14px;border-radius:10px;border:1.5px solid ${C.bd};background:${C.bg3};cursor:pointer;transition:all .15s;width:100%;margin-bottom:7px;font-family:inherit;color:${C.t0};font-size:.87rem;}
.lt-vi.bad{border-color:rgba(251,113,133,.35);background:rgba(251,113,133,.07);}
.lt-vi.good{border-color:rgba(74,222,128,.3);background:rgba(74,222,128,.06);}
.lt-bkc{background:${C.bg3};border:1px solid ${C.bd};border-radius:10px;padding:12px 14px;margin-bottom:8px;display:flex;gap:12px;}
.lt-bksp{width:4px;border-radius:2px;flex-shrink:0;align-self:stretch;}
.lt-star{cursor:pointer;font-size:1rem;transition:transform .1s;}.lt-star:hover{transform:scale(1.2);}
.lt-gr{display:flex;align-items:flex-start;gap:8px;padding:8px 0;border-bottom:1px solid ${C.bd};}
.lt-gr:last-child{border-bottom:none;}
.lt-gc{width:18px;height:18px;border-radius:5px;border:1.5px solid ${C.bd};cursor:pointer;flex-shrink:0;display:flex;align-items:center;justify-content:center;margin-top:1px;transition:all .15s;font-size:.7rem;}
.lt-gc.on{background:${C.acc};border-color:${C.acc};color:#000;}
.lt-sch{display:grid;grid-template-columns:46px repeat(7,1fr);gap:1px;background:${C.bd};border-radius:10px;overflow:hidden;font-size:.68rem;}
.lt-sh{background:${C.bg3};padding:6px 3px;font-weight:700;text-align:center;color:${C.t2};}
.lt-st{background:${C.bg2};padding:4px 5px;font-size:.62rem;color:${C.t2};text-align:right;}
.lt-sc{background:${C.bg2};padding:2px;min-height:24px;cursor:pointer;}.lt-sc:hover{background:${C.bg3};}
.lt-sb3{border-radius:3px;padding:2px 4px;font-size:.63rem;cursor:pointer;width:100%;text-align:left;border:none;color:#000;font-weight:700;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;display:block;font-family:inherit;}
.lt-tr{display:flex;align-items:center;gap:8px;padding:8px 0;border-bottom:1px solid ${C.bd};}
.lt-tr:last-child{border-bottom:none;}
.lt-tc{width:17px;height:17px;border-radius:4px;border:1.5px solid ${C.bd};cursor:pointer;flex-shrink:0;display:flex;align-items:center;justify-content:center;font-size:.68rem;transition:all .15s;}
.lt-tc.on{background:${C.acc};border-color:${C.acc};color:#000;}
.lt-di{padding:7px 9px;cursor:pointer;border-radius:8px;transition:background .1s;margin-bottom:2px;}
.lt-di:hover{background:${C.bg4};}
.lt-di.on{background:${C.bg3};border-left:2px solid ${C.acc};padding-left:7px;}
.lt-add{display:flex;align-items:center;gap:6px;background:transparent;border:1.5px dashed ${C.bd};border-radius:9px;padding:8px 13px;cursor:pointer;color:${C.t2};font-size:.82rem;width:100%;margin-top:8px;font-family:inherit;transition:all .15s;box-sizing:border-box;}
.lt-add:hover{border-color:${C.acc};color:${C.acc};background:${C.accG2};}
.lt-cdot{width:15px;height:15px;border-radius:50%;flex-shrink:0;cursor:pointer;border:2px solid transparent;transition:border-color .15s;}
.lt-cdot:hover{border-color:${C.t0};}
.lt-cpr{display:flex;gap:5px;flex-wrap:wrap;padding:4px 0 7px 21px;}
.lt-csw{width:17px;height:17px;border-radius:50%;cursor:pointer;border:2.5px solid transparent;transition:transform .1s;}
.lt-csw:hover{transform:scale(1.2);}
.lt-csw.sel{border-color:${C.t0};transform:scale(1.15);}
.lt-stb{background:${C.bg3};border:1px solid ${C.bd};border-radius:10px;padding:12px 14px;margin-bottom:8px;}
.lt-gym{display:grid;grid-template-columns:1fr 68px 80px 28px;gap:5px;align-items:center;background:${C.bg3};border:1px solid ${C.bd};border-radius:9px;padding:8px 10px;margin-bottom:5px;}
.lt-tp{background:${C.bg3};border:1px solid ${C.bdL};border-radius:8px;padding:7px 11px;font-size:.74rem;font-family:sans-serif;color:${C.t0};pointer-events:none;z-index:9999;display:none;position:fixed;box-shadow:0 8px 24px rgba(0,0,0,.5);}
.lt-pill{background:rgba(74,222,128,.15);color:${C.acc};border:1px solid rgba(74,222,128,.3);border-radius:20px;padding:2px 9px;font-size:.67rem;margin-left:6px;vertical-align:middle;font-family:sans-serif;}
.lt-wid{background:${C.bg2};border:1px solid ${C.bd};border-radius:14px;padding:16px 18px;overflow:hidden;}
.lt-wtit{font-size:.66rem;text-transform:uppercase;letter-spacing:.12em;color:${C.t2};margin-bottom:10px;font-weight:700;}
.lt-qh{display:flex;align-items:center;gap:8px;padding:7px 0;border-bottom:1px solid ${C.bd};font-size:.84rem;}
.lt-qh:last-child{border-bottom:none;}
.lt-qc{width:20px;height:20px;border-radius:6px;border:1.5px solid ${C.bd};cursor:pointer;flex-shrink:0;display:flex;align-items:center;justify-content:center;font-size:.75rem;transition:all .15s;}
.lt-qc.on{color:#000;}
.lt-cw{display:grid;grid-template-columns:repeat(7,1fr);gap:4px;}
.lt-cd{border-radius:8px;padding:6px 3px;text-align:center;cursor:pointer;border:1px solid ${C.bd};background:${C.bg3};transition:all .15s;}
.lt-cd:hover,.lt-cd.td{border-color:${C.acc};}
.lt-cd.td{background:${C.accG};}
.lt-cdn{font-size:.59rem;color:${C.t2};text-transform:capitalize;margin-bottom:2px;}
.lt-cdd{font-size:.84rem;font-weight:700;color:${C.t0};}
.lt-cdm{font-size:.72rem;margin-top:2px;}
`;

// ═══ HEATMAP ══════════════════════════════════════════════════════════════════
function heatSVG(map,year,colorFn){
  const isLeap=(year%4===0&&year%100!==0)||year%400===0;
  const total=isLeap?366:365;
  const sd=new Date(`${year}-01-01T12:00:00`).getDay();
  const weeks=[];let week=[];
  for(let i=0;i<sd;i++)week.push(null);
  for(let d=0;d<total;d++){const dt=new Date(`${year}-01-01T12:00:00`);dt.setDate(dt.getDate()+d);const ds=dt.toISOString().split("T")[0];week.push({date:ds,val:map[ds]||0});if(week.length===7){weeks.push(week);week=[];}}
  if(week.length){while(week.length<7)week.push(null);weeks.push(week);}
  const cs=12,gap=2,lp=22,tp=18;
  const W=weeks.length*(cs+gap)+lp,H=7*(cs+gap)+tp+6;
  const mN=["Ene","Feb","Mar","Abr","May","Jun","Jul","Ago","Sep","Oct","Nov","Dic"],dN=["D","L","M","X","J","V","S"];
  let cells="",mTxt="",lastM=-1;
  const dTxt=[1,3,5].map(di=>`<text x="${lp-3}" y="${di*(cs+gap)+tp+cs-1}" font-size="7" fill="${C.t2}" font-family="sans-serif" text-anchor="end">${dN[di]}</text>`).join("");
  weeks.forEach((wk,wi)=>wk.forEach((cell,di)=>{if(!cell)return;const x=wi*(cs+gap)+lp,y=di*(cs+gap)+tp;const m=T.mo(cell.date);if(m!==lastM){mTxt+=`<text x="${x}" y="${tp-5}" font-size="8" fill="${C.t2}" font-family="sans-serif">${mN[m]}</text>`;lastM=m;}cells+=`<rect x="${x}" y="${y}" width="${cs}" height="${cs}" rx="2" fill="${colorFn(cell.val)}" data-date="${cell.date}" data-val="${cell.val}" class="lt-hmc"/>"`;}));
  return`<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg" style="overflow:visible;display:block">${mTxt}${dTxt}${cells}</svg>`;
}

// ═══ LINE CHART ═══════════════════════════════════════════════════════════════
function lineChart(entries,field,color){
  const d30=[];for(let i=29;i>=0;i--)d30.push(T.off(T.today(),-i));
  const vals=d30.map(d=>{const e=entries.find(x=>x.date===d);return e?(e[field]||0):0;});
  const W=380,H=82,px=8,py=8;
  const maxV=field==="sleep"?Math.max(10,...vals.filter(v=>v>0),1):5;
  const pts=vals.map((v,i)=>({x:px+(i/29)*(W-px*2),y:v>0?H-py-((v/maxV)*(H-py*2)):null,v}));
  const vp=pts.filter(p=>p.y!==null);
  if(vp.length<2)return`<svg width="100%" viewBox="0 0 ${W} ${H}"><text x="${W/2}" y="${H/2}" text-anchor="middle" font-size="10" fill="${C.t2}" font-family="sans-serif">Sin datos aún</text></svg>`;
  let path="",seg=false,area=[];
  pts.forEach(p=>{if(p.y!==null){if(!seg){path+=`M${p.x.toFixed(1)} ${p.y.toFixed(1)} `;seg=true;}else path+=`L${p.x.toFixed(1)} ${p.y.toFixed(1)} `;area.push(p);}else seg=false;});
  const aD=area.length>1?`M${area[0].x.toFixed(1)} ${H-py} `+area.map(p=>`L${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ")+` L${area[area.length-1].x.toFixed(1)} ${H-py} Z`:"";
  const grid=[1,2,3,4,5].filter(v=>v<=maxV).map(v=>{const y=H-py-((v/maxV)*(H-py*2));return`<line x1="${px}" y1="${y.toFixed(1)}" x2="${W-px}" y2="${y.toFixed(1)}" stroke="${C.bd}" stroke-width="0.5"/>`;}).join("");
  const uid=field+color.replace("#","");
  return`<svg width="100%" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="none" style="display:block"><defs><linearGradient id="lg${uid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${color}" stop-opacity="0.3"/><stop offset="100%" stop-color="${color}" stop-opacity="0"/></linearGradient></defs>${grid}<path d="${aD}" fill="url(#lg${uid})"/><path d="${path}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>${vp.map(p=>`<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="2.5" fill="${color}"/>`).join("")}</svg>`;
}

// ═══ NAV ══════════════════════════════════════════════════════════════════════
const NAV=[
  {id:"home",icon:"⬡",label:"Dashboard"},
  {id:"tracker",icon:"📅",label:"Hoy"},
  {id:"diary",icon:"📓",label:"Diario"},
  {id:"feedback",icon:"💬",label:"Feedback"},
  {id:"study",icon:"📚",label:"Estudio"},
  {id:"gym",icon:"🏋️",label:"Gym"},
  {id:"vices",icon:"🚫",label:"Vicios"},
  {id:"books",icon:"📖",label:"Libros"},
  {id:"goals",icon:"🎯",label:"Metas"},
  {id:"schedule",icon:"🗓️",label:"Horario"},
  null,
  {id:"stats",icon:"📈",label:"Estadísticas"},
  {id:"habits",icon:"✅",label:"Hábitos"},
];

// ═══ PAGE: HOME ═══════════════════════════════════════════════════════════════
function pgHome(date,entry,allEntries,gymH,viceH,goalsD,settings){
  const e=entry||{habits:{}};
  const tod=T.today(),isT=date===tod;
  const streak=T.streak(allEntries),gymStrk=T.gymS(gymH);
  const totalG=(goalsD&&goalsD.goals||[]).length,doneG=(goalsD&&goalsD.goals||[]).filter(x=>x.done).length;
  const mE=["","😞","😕","😐","😊","🤩"],mL=["","Mal","Regular","Ok","Bien","Excelente"];
  const wk=T.wk(tod);
  const wdays=[];for(let i=0;i<7;i++){const d=T.off(wk,i),de=allEntries.find(x=>x.date===d);wdays.push(`<div class="lt-cd ${d===tod?"td":""}" data-date="${d}"><div class="lt-cdn">${T.fmtS(d)}</div><div class="lt-cdd">${new Date(d+"T12:00:00").getDate()}</div><div class="lt-cdm">${de&&de.mood?mE[de.mood]:"·"}</div></div>`);}
  const qh=settings.habits.map(h=>{const done=e.habits&&e.habits[h.name];return`<div class="lt-qh"><div class="lt-qc ${done?"on":""}" data-habit="${h.name}" style="${done?`background:${h.color};border-color:${h.color};color:#000`:"border-color:${h.color}40"}">${done?"✓":""}</div><div style="flex:1">${h.name}</div><div style="font-size:.67rem;color:${C.t2}">🔥${T.hStreak(allEntries,h.name)}d</div></div>`;}).join("");
  const last14=[];for(let i=13;i>=0;i--)last14.push(T.off(tod,-i));
  const bars=last14.map(d=>{const en=allEntries.find(x=>x.date===d);const h=en&&en.mood?Math.round((en.mood/5)*46):0;return`<div class="lt-bc"><div class="lt-bf" style="height:${Math.max(h,2)}px;background:${en&&en.mood?`linear-gradient(to top,${C.accD},${C.acc})`:C.bg4};opacity:${en?1:.4}"></div></div>`;}).join("");
  const vstat=settings.vices.map(v=>{const s=T.viceS(viceH,v.name);return`<div style="display:flex;align-items:center;justify-content:space-between;padding:6px 0;border-bottom:1px solid ${C.bd}"><div style="display:flex;align-items:center;gap:7px;font-size:.83rem"><div style="width:7px;height:7px;border-radius:50%;background:${v.color}"></div>${v.name}</div><div style="font-size:.77rem;color:${C.acc};font-weight:700">${s}d limpio</div></div>`;}).join("");
  const pending=(goalsD&&goalsD.goals||[]).filter(g=>!g.done).slice(0,4);
  const gItems=pending.length?pending.map((g,i)=>`<div style="display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid ${C.bd}"><div class="lt-qc hg-chk" data-gi="${i}" style="flex-shrink:0"></div><div style="font-size:.82rem;flex:1">${g.text||"Sin título"}</div><div style="font-size:.67rem;background:${C.bg4};padding:2px 7px;border-radius:5px;color:${C.t2}">${g.plazo||""}</div></div>`).join(""):`<div style="font-size:.81rem;color:${C.t2};padding:8px 0">Sin metas pendientes 🎯</div>`;
  const hmMap={};allEntries.forEach(e=>{if(T.yr(e.date)===parseInt(tod.split("-")[0]))hmMap[e.date]=e.mood||0;});
  const hm=heatSVG(hmMap,parseInt(tod.split("-")[0]),moodC);
  return`
<div class="lt-pg">
  <div class="lt-ph">
    <div class="lt-pt">Buenos días ☀️</div>
    <div class="lt-ps" style="text-transform:capitalize">${T.fmtL(date)}${isT?` <span class="lt-pill">HOY</span>`:""}</div>
  </div>
  <div class="lt-stats">
    <div class="lt-sv" style="border-top:2px solid ${C.acc}"><div class="lt-svv">🔥${streak}</div><div class="lt-svl">Racha días</div></div>
    <div class="lt-sv"><div class="lt-svv">${allEntries.length}</div><div class="lt-svl">Entradas</div></div>
    <div class="lt-sv"><div class="lt-svv">${T.avg(allEntries,"mood")}</div><div class="lt-svl">Ánimo prom.</div></div>
    <div class="lt-sv"><div class="lt-svv">🏋️${gymStrk}</div><div class="lt-svl">Racha gym</div></div>
    <div class="lt-sv"><div class="lt-svv" style="color:${C.blue}">${doneG}/${totalG}</div><div class="lt-svl">Metas</div></div>
  </div>
  <div class="lt-g2" style="margin-bottom:12px">
    <div class="lt-wid"><div class="lt-wtit">Esta semana</div><div class="lt-cw" id="hcal">${wdays.join("")}</div></div>
    <div class="lt-wid"><div class="lt-wtit">Ánimo — 14 días</div><div class="lt-bars" style="height:50px">${bars}</div><div style="display:flex;justify-content:space-between;margin-top:7px;font-size:.73rem;color:${C.t2}"><span>Hoy: ${e.mood?mE[e.mood]+" "+mL[e.mood]:"Sin registrar"}</span><span>Prom: ${T.avg(allEntries,"mood")}/5</span></div></div>
  </div>
  <div class="lt-g3" style="margin-bottom:12px">
    <div class="lt-wid"><div class="lt-wtit">Hábitos de hoy</div><div id="hqh">${qh}</div></div>
    <div class="lt-wid"><div class="lt-wtit">Métricas de hoy</div><div style="display:flex;flex-direction:column;gap:9px">
      ${[["💤 Sueño",e.sleep?e.sleep+"h":"—",C.t0],["💧 Agua",e.water?e.water+" vasos":"—",C.t0],["⚡ Energía",["—","🪫","😴","⚡","🔋","🚀"][e.energy||0],C.t0],["🏃 Ejercicio",e.exercise?"✅ Sí":"❌ No",e.exercise?C.acc:C.t2],["😊 Ánimo",e.mood?mE[e.mood]+" "+mL[e.mood]:"—",C.t0]].map(([l,v,col])=>`<div style="display:flex;justify-content:space-between"><span style="font-size:.81rem;color:${C.t1}">${l}</span><span style="font-size:.85rem;font-weight:700;color:${col}">${v}</span></div>`).join("")}
    </div></div>
    <div class="lt-wid"><div class="lt-wtit">Vicios</div>${vstat||`<div style="font-size:.8rem;color:${C.t2}">Sin vicios configurados</div>`}</div>
  </div>
  <div class="lt-g2" style="margin-bottom:12px">
    <div class="lt-wid"><div class="lt-wtit">Metas pendientes <span style="font-size:.77rem;color:${C.t1};text-transform:none;letter-spacing:0">${doneG}/${totalG}</span></div>
      <div class="lt-prog" style="margin-bottom:11px"><div class="lt-pf" style="width:${totalG?Math.round(doneG/totalG*100):0}%;background:${C.acc}"></div></div>
      ${gItems}
    </div>
    <div class="lt-wid"><div class="lt-wtit">Heatmap ánimo ${T.today().split("-")[0]}</div><div class="lt-hmscroll">${hm}</div><div class="lt-hmleg"><span>Sin datos</span>${["#1e4a1e","#28703a","#34a84e","#4ade80"].map(col=>`<div style="width:9px;height:9px;border-radius:2px;background:${col}"></div>`).join("")}<span>Excelente · clic = ir al día</span></div></div>
  </div>
  <div class="lt-wid"><div class="lt-wtit">Acciones rápidas</div>
    <div style="display:flex;gap:8px;flex-wrap:wrap">
      <button class="lt-btn lt-bta qnav" data-tab="tracker">📅 Registrar hoy</button>
      <button class="lt-btn qnav" data-tab="diary">📓 Diario</button>
      <button class="lt-btn qnav" data-tab="gym">🏋️ Gym</button>
      <button class="lt-btn qnav" data-tab="study">📚 Estudio</button>
      <button class="lt-btn qnav" data-tab="feedback">💬 Feedback</button>
      <button class="lt-btn qnav" data-tab="goals">🎯 Metas</button>
    </div>
  </div>
</div><div id="lt-tp" class="lt-tp"></div>`;
}

// ═══ PAGE: TRACKER ════════════════════════════════════════════════════════════
function pgTracker(date,entry,allEntries,settings){
  const e=entry||{habits:{}},isT=date===T.today();
  const mE=["","😞","😕","😐","😊","🤩"],mL=["","Mal","Regular","Ok","Bien","Excelente"],eE=["","🪫","😴","⚡","🔋","🚀"];
  const mBtns=[1,2,3,4,5].map(v=>`<button class="lt-em ${e.mood===v?"on":""}" data-mv="${v}" title="${mL[v]}">${mE[v]}</button>`).join("");
  const eBtns=[1,2,3,4,5].map(v=>`<button class="lt-em ${e.energy===v?"on":""}" data-ev="${v}">${eE[v]}</button>`).join("");
  const wBtns=[0,2,4,6,8].map(v=>`<button class="lt-wb ${e.water===v?"on":""}" data-wv="${v}">${v===0?"—":v+" 💧"}</button>`).join("");
  const hRows=settings.habits.map(h=>{const done=e.habits&&e.habits[h.name];return`<div class="lt-hi ${done?"on":""}" data-habit="${h.name}" style="${done?`border-color:${h.color}40;background:${h.color}0a`:""}"><div style="width:8px;height:8px;border-radius:50%;background:${h.color};flex-shrink:0"></div><span style="flex:1;font-size:.87rem">${h.name}</span><span style="font-size:.88rem;color:${done?h.color:C.t2}">${done?"✓":"○"}</span></div>`;}).join("");
  const last7=[];for(let i=6;i>=0;i--){const d=T.off(date,-i);last7.push(allEntries.find(x=>x.date===d)||null);}
  const bars=last7.map(d=>{const h=d?Math.round((d.mood/5)*52):0;return`<div class="lt-bc"><div class="lt-bf" style="height:${Math.max(h,3)}px;background:${d&&d.mood?`linear-gradient(to top,${C.accD},${C.acc})`:C.bg4};opacity:${d?1:.3}"></div><span class="lt-bl">${d?T.fmtS(d.date):"·"}</span></div>`;}).join("");
  return`
<div class="lt-pg">
  <div class="lt-ph"><div style="display:flex;align-items:center;justify-content:space-between">
    <div><div class="lt-pt">Registro del día</div><div class="lt-ps" style="text-transform:capitalize">${T.fmtL(date)}${isT?` <span class="lt-pill">HOY</span>`:""}</div></div>
    <div style="display:flex;gap:5px"><button class="lt-arr" id="tp">◀</button><button class="lt-arr" id="tn">▶</button><button class="lt-btn lt-btsm" id="tt">Hoy</button></div>
  </div></div>
  <div class="lt-stats">
    <div class="lt-sv"><div class="lt-svv">🔥${T.streak(allEntries)}</div><div class="lt-svl">Racha</div></div>
    <div class="lt-sv"><div class="lt-svv">${allEntries.length}</div><div class="lt-svl">Entradas</div></div>
    <div class="lt-sv"><div class="lt-svv">${T.avg(allEntries,"mood")}</div><div class="lt-svl">Ánimo prom.</div></div>
    <div class="lt-sv"><div class="lt-svv">${T.avg(allEntries,"sleep")}</div><div class="lt-svl">Sueño prom.</div></div>
  </div>
  <div class="lt-g2">
    <div style="display:flex;flex-direction:column;gap:11px">
      <div class="lt-card"><div class="lt-ct">¿Cómo te sientes?</div><div style="display:flex;gap:6px">${mBtns}</div></div>
      <div class="lt-card"><div class="lt-ct">Energía</div><div style="display:flex;gap:6px">${eBtns}</div></div>
      <div class="lt-card"><div class="lt-ct">Sueño & Agua</div>
        <div style="display:flex;align-items:center;gap:14px;margin-bottom:10px"><input class="lt-inp lt-inp-n" type="number" id="tsl" min="0" max="24" step="0.5" value="${e.sleep||""}" placeholder="7.5"/><span style="font-size:.81rem;color:${C.t1}">horas de sueño</span></div>
        <div style="display:flex;gap:5px;flex-wrap:wrap">${wBtns}</div>
      </div>
      <div class="lt-card"><div class="lt-ct">Ejercicio</div><button class="lt-xt ${e.exercise?"on":""}" id="tex"><span style="font-size:1.25rem">${e.exercise?"✅":"🏃"}</span><span>${e.exercise?"¡Completado!":"Marcar ejercicio"}</span></button></div>
    </div>
    <div style="display:flex;flex-direction:column;gap:11px">
      <div class="lt-card"><div class="lt-ct">Hábitos del día</div>${hRows}</div>
      <div class="lt-card"><div class="lt-ct">Ánimo — 7 días</div><div class="lt-bars">${bars}</div></div>
    </div>
  </div>
  <div style="display:flex;flex-direction:column;gap:11px;margin-top:11px">
    <div class="lt-card"><div class="lt-ct">Gratitud ✨</div><textarea class="lt-ta" id="tg" placeholder="Hoy agradezco...">${e.gratitude||""}</textarea></div>
    <div class="lt-card"><div class="lt-ct">Mejor momento 🌟</div><textarea class="lt-ta" id="th" placeholder="El mejor momento fue...">${e.highlight||""}</textarea></div>
    <div class="lt-card"><div class="lt-ct">Notas 📝</div><textarea class="lt-ta" id="tn2" placeholder="Cualquier cosa..." style="min-height:78px">${e.note||""}</textarea></div>
  </div>
  <div style="margin-top:13px"><button class="lt-btn lt-btp" id="texp" style="width:100%">📄 Exportar a nota de Obsidian</button></div>
</div>`;
}

// ═══ PAGE: STATS ══════════════════════════════════════════════════════════════
function pgStats(allEntries,settings,year){
  const yO=[year-1,year,year+1].map(y=>`<option value="${y}" ${y===year?"selected":""}>${y}</option>`).join("");
  const hmMap={};allEntries.forEach(e=>{if(T.yr(e.date)===year)hmMap[e.date]=e.mood||0;});
  const hCards=settings.habits.map(h=>{const s=T.hStreak(allEntries,h.name),r=T.hRate(allEntries,h.name),tot=allEntries.filter(e=>e.habits&&e.habits[h.name]).length;return`<div class="lt-csm"><div style="display:flex;align-items:center;gap:6px;margin-bottom:6px"><div style="width:8px;height:8px;border-radius:50%;background:${h.color}"></div><span style="font-size:.86rem;font-weight:700">${h.name}</span></div><div style="font-size:.74rem;color:${C.t1};margin-bottom:3px">🔥${s}d · ${tot}× · ${r}%</div><div class="lt-prog"><div class="lt-pf" style="width:${r}%;background:${h.color}"></div></div></div>`;}).join("");
  return`
<div class="lt-pg">
  <div class="lt-ph"><div class="lt-pt">Estadísticas</div><div class="lt-ps">Visualiza tu progreso a lo largo del tiempo</div></div>
  <div class="lt-card" style="margin-bottom:12px">
    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:13px"><div class="lt-ct" style="margin:0">Mapa de ánimo anual</div><select class="lt-sel" id="ysel">${yO}</select></div>
    <div class="lt-hmscroll">${heatSVG(hmMap,year,moodC)}</div>
    <div class="lt-hmleg"><span>Sin datos</span>${["#1e4a1e","#28703a","#34a84e","#4ade80"].map(col=>`<div style="width:9px;height:9px;border-radius:2px;background:${col}"></div>`).join("")}<span>Excelente · clic en celda = ir al día</span></div>
  </div>
  <div class="lt-g3" style="margin-bottom:12px">
    <div class="lt-card"><div class="lt-ct">Ánimo — 30d</div>${lineChart(allEntries,"mood",C.acc)}</div>
    <div class="lt-card"><div class="lt-ct">Energía — 30d</div>${lineChart(allEntries,"energy",C.blue)}</div>
    <div class="lt-card"><div class="lt-ct">Sueño — 30d</div>${lineChart(allEntries,"sleep",C.pur)}</div>
  </div>
  <div class="lt-card"><div class="lt-ct">Hábitos</div><div class="lt-g2">${hCards}</div></div>
  <div id="lt-tp" class="lt-tp"></div>
</div>`;
}

// ═══ PAGE: HABITS MANAGER ═════════════════════════════════════════════════════
function pgHabits(habits,vices){
  const hR=habits.map((h,i)=>`<div style="display:flex;align-items:center;gap:8px;padding:8px 0;border-bottom:1px solid ${C.bd}"><div class="lt-cdot" style="background:${h.color}" data-hi="${i}"></div><input class="lt-inp" value="${h.name}" data-hi="${i}" placeholder="Nombre" style="flex:1"/><button style="background:none;border:none;color:${C.t2};cursor:pointer;font-size:.9rem;padding:2px 5px" data-hdel="${i}">✕</button></div><div class="lt-cpr" id="hcp${i}" style="display:none">${PAL.map(col=>`<div class="lt-csw ${col===h.color?"sel":""}" data-hc="${col}" data-hi="${i}" style="background:${col}"></div>`).join("")}</div>`).join("");
  const vR=vices.map((v,i)=>`<div style="display:flex;align-items:center;gap:8px;padding:8px 0;border-bottom:1px solid ${C.bd}"><div class="lt-cdot" style="background:${v.color}" data-vi="${i}"></div><input class="lt-inp" value="${v.name}" data-vi="${i}" placeholder="Nombre" style="flex:1"/><button style="background:none;border:none;color:${C.t2};cursor:pointer;font-size:.9rem;padding:2px 5px" data-vdel="${i}">✕</button></div><div class="lt-cpr" id="vcp${i}" style="display:none">${PAL.map(col=>`<div class="lt-csw ${col===v.color?"sel":""}" data-vc="${col}" data-vi="${i}" style="background:${col}"></div>`).join("")}</div>`).join("");
  return`
<div class="lt-pg">
  <div class="lt-ph"><div class="lt-pt">Gestión de hábitos</div><div class="lt-ps">Personaliza hábitos y vicios a rastrear</div></div>
  <div class="lt-g2">
    <div class="lt-card"><div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:13px"><div class="lt-ct" style="margin:0">✅ Hábitos</div><button class="lt-btn lt-btp lt-btsm" id="hsave">💾 Guardar todo</button></div><div id="hlist">${hR}</div><button class="lt-add" id="hadd">＋ Agregar hábito</button></div>
    <div class="lt-card"><div class="lt-ct">🚫 Vicios</div><div id="vlist">${vR}</div><button class="lt-add" id="vadd">＋ Agregar vicio</button></div>
  </div>
  <div class="lt-card" style="margin-top:12px"><p style="font-size:.81rem;color:${C.t1};margin:0;line-height:1.6">💡 Clic en el círculo de color para cambiarlo. "Guardar todo" aplica ambos al instante.</p></div>
</div>`;
}

// ═══ PAGE: DIARY ══════════════════════════════════════════════════════════════
function pgDiary(date,entry,allEntries){
  const e=entry||{},isT=date===T.today();
  const recent=allEntries.filter(x=>x.diary&&x.diary.trim()).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,15);
  const sb=recent.map(x=>`<div class="lt-di ${x.date===date?"on":""}" data-date="${x.date}"><div style="font-size:.7rem;color:${x.date===date?C.acc:C.t2};text-transform:capitalize;margin-bottom:2px">${T.fmtL(x.date)}</div><div style="font-size:.79rem;color:${C.t1};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${(x.diary||"").slice(0,58)}…</div></div>`).join("");
  return`
<div class="lt-pg" style="padding-top:20px">
  <div style="display:grid;grid-template-columns:210px 1fr;gap:15px;align-items:start">
    <div><div class="lt-ct" style="padding:0 4px">Entradas</div><div style="background:${C.bg2};border:1px solid ${C.bd};border-radius:12px;padding:10px;max-height:calc(100vh - 140px);overflow-y:auto">${sb||`<div style="font-size:.8rem;color:${C.t2};padding:8px">Sin entradas aún</div>`}</div></div>
    <div>
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:13px">
        <div><h2 style="margin:0;font-size:1.2rem;font-weight:700;text-transform:capitalize">${T.fmtL(date)}${isT?` <span class="lt-pill">HOY</span>`:""}</h2><div style="font-size:.71rem;color:${C.t2};margin-top:2px">${date}</div></div>
        <div style="display:flex;gap:5px;align-items:center"><button class="lt-arr" id="dp">◀</button><button class="lt-arr" id="dn">▶</button><button class="lt-btn lt-bta lt-btsm" id="dsave">💾 Guardar</button></div>
      </div>
      <textarea class="lt-da" id="dtxt" placeholder="Escribe tu diario del día…&#10;&#10;¿Qué pasó hoy? ¿Cómo te sentiste? ¿Qué aprendiste?">${e.diary||""}</textarea>
      <div style="margin-top:9px"><button class="lt-btn lt-btsm" id="dexp">📄 Exportar a nota .md</button></div>
    </div>
  </div>
</div>`;
}

// ═══ PAGE: FEEDBACK ═══════════════════════════════════════════════════════════
function pgFeedback(date,fb,allFb){
  const f=fb||{},wk=T.wk(date),wF=allFb.find(x=>x.weekKey===wk)||{weekKey:wk};
  const sRow=(lbl,fld,col)=>{const v=f[fld]||0;return`<div style="margin-bottom:11px"><div style="font-size:.78rem;color:${C.t1};margin-bottom:5px;font-weight:500">${lbl}</div><div class="lt-scr">${[1,2,3,4,5,6,7,8,9,10].map(n=>`<button class="lt-sb2 ${v===n?"on":""}" data-fd="${fld}" data-val="${n}" style="${v===n?`background:${col};border-color:${col}`:""}"}>${n}</button>`).join("")}</div></div>`;};
  const wRow=(lbl,fld,col)=>{const v=wF[fld]||0;return`<div style="margin-bottom:11px"><div style="font-size:.78rem;color:${C.t1};margin-bottom:5px;font-weight:500">${lbl}</div><div class="lt-scr">${[1,2,3,4,5,6,7,8,9,10].map(n=>`<button class="lt-sb2 ${v===n?"on":""}" data-wf="${fld}" data-val="${n}" style="${v===n?`background:${col};border-color:${col}`:""}"}>${n}</button>`).join("")}</div></div>`;};
  return`
<div class="lt-pg">
  <div class="lt-ph"><div style="display:flex;align-items:center;justify-content:space-between"><div><div class="lt-pt">Feedback</div><div class="lt-ps">Reflexión diaria y semanal</div></div><div style="display:flex;gap:4px"><button class="lt-arr" id="fbp">◀</button><button class="lt-arr" id="fbn">▶</button></div></div></div>
  <div class="lt-g2">
    <div class="lt-card">
      <div class="lt-ct">💬 Diario — ${T.fmtL(date)}${date===T.today()?` <span class="lt-pill">HOY</span>`:""}</div>
      ${sRow("Productividad","productivity",C.acc)}
      ${sRow("Bienestar general","wellbeing",C.blue)}
      ${sRow("Enfoque","focus",C.yel)}
      ${sRow("Satisfacción personal","satisfaction",C.pur)}
      <div style="font-size:.78rem;color:${C.t1};margin:10px 0 5px;font-weight:500">🎯 Objetivo de mañana</div>
      <textarea class="lt-ta" id="fbgt" placeholder="¿Cuál es tu objetivo principal para mañana?">${f.goalTomorrow||""}</textarea>
      <div style="font-size:.78rem;color:${C.t1};margin:10px 0 5px;font-weight:500">💬 Reflexión</div>
      <textarea class="lt-ta" id="fbrf" placeholder="¿Qué salió bien? ¿Qué mejorarías?">${f.reflection||""}</textarea>
      <button class="lt-btn lt-btp" id="fbsave" style="margin-top:11px;width:100%">💾 Guardar feedback diario</button>
    </div>
    <div>
      <div class="lt-card" style="margin-bottom:11px">
        <div class="lt-ct">📅 Semanal — semana del ${wk}</div>
        ${wRow("Semana productiva","weekProductivity",C.acc)}
        ${wRow("Progreso hacia metas","weekGoalProgress",C.blue)}
        ${wRow("Equilibrio vida-trabajo","weekBalance","#e879f9")}
        <div style="font-size:.78rem;color:${C.t1};margin:10px 0 5px;font-weight:500">🏆 Logro de la semana</div>
        <textarea class="lt-ta" id="fbww" placeholder="¿Cuál fue tu mayor logro esta semana?">${wF.weekWin||""}</textarea>
        <div style="font-size:.78rem;color:${C.t1};margin:10px 0 5px;font-weight:500">🎯 Objetivo próxima semana</div>
        <textarea class="lt-ta" id="fbwg" placeholder="Meta para la próxima semana…">${wF.weekGoal||""}</textarea>
        <button class="lt-btn lt-btp" id="fbwsave" style="margin-top:11px;width:100%">💾 Guardar feedback semanal</button>
      </div>
      <div class="lt-card"><div class="lt-ct">Historial semanal</div>${allFb.slice(-5).reverse().map(wf=>`<div style="display:flex;justify-content:space-between;padding:5px 0;border-bottom:1px solid ${C.bd};font-size:.79rem"><span style="color:${C.t2}">${wf.weekKey}</span><span>Prod: <b style="color:${C.acc}">${wf.weekProductivity||"—"}</b> · Meta: <b style="color:${C.blue}">${wf.weekGoalProgress||"—"}</b></span></div>`).join("")||`<div style="font-size:.79rem;color:${C.t2}">Sin historial aún</div>`}</div>
    </div>
  </div>
</div>`;
}

// ═══ PAGE: STUDY ══════════════════════════════════════════════════════════════
function pgStudy(date,sd,settings){
  const s=sd||{sessions:{},notes:{},reflection:""};
  const aC={"Trading":C.ora,"Universidad":C.blue,"English":C.acc,"Python":C.yel};
  const aI={"Trading":"📈","Universidad":"🎓","English":"🇺🇸","Python":"🐍"};
  const total=settings.studyAreas.reduce((acc,a)=>acc+(parseFloat(s.sessions&&s.sessions[a])||0),0);
  const rows=settings.studyAreas.map(a=>{const col=aC[a]||C.acc;return`<div class="lt-stb" style="border-left:3px solid ${col}"><div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:7px"><div style="font-size:.88rem;font-weight:700;display:flex;align-items:center;gap:6px"><span>${aI[a]||"📚"}</span><span style="color:${col}">${a}</span></div><div style="display:flex;align-items:center;gap:5px"><input class="lt-inp lt-inp-n" type="number" data-area="${a}" min="0" max="480" step="5" value="${s.sessions&&s.sessions[a]||0}" placeholder="0"/><span style="font-size:.73rem;color:${C.t2}">min</span></div></div><textarea class="lt-ta" data-an="${a}" placeholder="¿Qué estudiaste hoy de ${a}?" style="min-height:46px;font-size:.81rem">${s.notes&&s.notes[a]||""}</textarea></div>`;}).join("");
  return`
<div class="lt-pg">
  <div class="lt-ph"><div style="display:flex;align-items:center;justify-content:space-between"><div><div class="lt-pt">Estudio</div><div class="lt-ps" style="text-transform:capitalize">${T.fmtL(date)}${date===T.today()?` <span class="lt-pill">HOY</span>`:""}</div></div><div style="display:flex;gap:5px"><button class="lt-arr" id="stp">◀</button><button class="lt-arr" id="stn">▶</button><button class="lt-btn lt-btp lt-btsm" id="stsave">💾 Guardar</button></div></div></div>
  <div class="lt-stats"><div class="lt-sv"><div class="lt-svv">📚${total}m</div><div class="lt-svl">Total hoy</div></div>${settings.studyAreas.map(a=>`<div class="lt-sv"><div class="lt-svv" style="font-size:.95rem;color:${aC[a]||C.acc}">${s.sessions&&s.sessions[a]||0}m</div><div class="lt-svl">${a}</div></div>`).join("")}</div>
  <div style="display:flex;flex-direction:column;gap:9px">${rows}</div>
  <div class="lt-card" style="margin-top:11px"><div class="lt-ct">Reflexión</div><textarea class="lt-ta" id="stref" placeholder="¿Qué aprendiste hoy? ¿Qué quieres profundizar mañana?">${s.reflection||""}</textarea></div>
</div>`;
}

// ═══ PAGE: GYM ════════════════════════════════════════════════════════════════
function pgGym(date,gd,gymH,settings){
  const g=gd||{exercises:[],notes:""};
  const allEx=[...DEF_EX,...(settings.customExercises||[])];
  const hmMap={};gymH.forEach(e=>{hmMap[e.date]=(e.exercises&&e.exercises.length)||0;});
  const year=parseInt(T.today().split("-")[0]);
  const hm=heatSVG(hmMap,year,v=>heatC(v,5,C.ora));
  const exRows=(g.exercises||[]).map((ex,i)=>`<div class="lt-gym"><select class="lt-sel" data-ei="${i}" data-prop="name" style="width:100%;font-size:.81rem">${allEx.map(e=>`<option ${e===ex.name?"selected":""}>${e}</option>`).join("")}</select><input class="lt-inp" type="number" data-ei="${i}" data-prop="weight" value="${ex.weight||""}" placeholder="kg" min="0" step="0.5" style="text-align:center"/><input class="lt-inp" type="text" data-ei="${i}" data-prop="sets" value="${ex.sets||""}" placeholder="3×10"/><button style="background:none;border:none;color:${C.t2};cursor:pointer;font-size:.88rem" class="gdel" data-ei="${i}">✕</button></div>`).join("");
  return`
<div class="lt-pg">
  <div class="lt-ph"><div style="display:flex;align-items:center;justify-content:space-between"><div><div class="lt-pt">Gym</div><div class="lt-ps" style="text-transform:capitalize">${T.fmtL(date)}${date===T.today()?` <span class="lt-pill">HOY</span>`:""}</div></div><div style="display:flex;gap:5px"><button class="lt-arr" id="gmp">◀</button><button class="lt-arr" id="gmn">▶</button><button class="lt-btn lt-btp lt-btsm" id="gmsave">💾 Guardar</button></div></div></div>
  <div class="lt-stats"><div class="lt-sv"><div class="lt-svv">🔥${T.gymS(gymH)}</div><div class="lt-svl">Racha Gym</div></div><div class="lt-sv"><div class="lt-svv">${gymH.length}</div><div class="lt-svl">Sesiones</div></div><div class="lt-sv"><div class="lt-svv">${(g.exercises||[]).length}</div><div class="lt-svl">Hoy</div></div></div>
  <div class="lt-card" style="margin-bottom:11px">
    <div style="display:grid;grid-template-columns:1fr 68px 80px 28px;gap:5px;margin-bottom:7px"><span style="font-size:.65rem;font-weight:700;color:${C.t2};text-transform:uppercase">Ejercicio</span><span style="font-size:.65rem;font-weight:700;color:${C.t2};text-transform:uppercase">KG</span><span style="font-size:.65rem;font-weight:700;color:${C.t2};text-transform:uppercase">Reps×Series</span><span></span></div>
    <div id="gex">${exRows}</div>
    <button class="lt-add" id="gadd">＋ Agregar ejercicio</button>
  </div>
  <div class="lt-card" style="margin-bottom:11px"><div class="lt-ct">Notas de la sesión</div><textarea class="lt-ta" id="gnotes" placeholder="PRs, observaciones...">${g.notes||""}</textarea></div>
  <div class="lt-card"><div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:11px"><div class="lt-ct" style="margin:0">Heatmap anual</div></div><div class="lt-hmscroll">${hm}</div><div class="lt-hmleg"><span>Sin sesión</span>${[.15,.35,.55,.78,.93].map(a=>`<div style="width:9px;height:9px;border-radius:2px;background:${hex2rgba(C.ora,a)}"></div>`).join("")}<span>+ ejercicios</span></div></div>
</div>`;
}

// ═══ PAGE: VICES ══════════════════════════════════════════════════════════════
function pgVices(date,vd,viceH,settings){
  const v=vd||{vices:{},reflection:""};
  const year=parseInt(T.today().split("-")[0]);
  const cards=settings.vices.map(vc=>{
    const rel=v.vices&&v.vices[vc.name],s=T.viceS(viceH,vc.name),tot=viceH.filter(e=>e.vices&&e.vices[vc.name]).length;
    const hmMap={};viceH.forEach(e=>{if(e.vices&&e.vices[vc.name])hmMap[e.date]=1;});
    const hm=heatSVG(hmMap,year,val=>val?hex2rgba(vc.color,.7):C.bg3);
    return`<div class="lt-card"><div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:11px"><div style="display:flex;align-items:center;gap:8px"><div style="width:9px;height:9px;border-radius:50%;background:${vc.color}"></div><span style="font-size:.94rem;font-weight:700">${vc.name}</span></div><div style="font-size:.79rem;color:${C.t1}">🧘 <b style="color:${C.acc}">${s}d</b> limpio · <b style="color:${C.red}">${tot}</b> recaídas</div></div><button class="lt-vi ${rel?"bad":"good"}" data-vice="${vc.name}"><span style="font-size:1.2rem">${rel?"❌":"✅"}</span><span>${rel?`Recaída registrada`:`Limpio — sin ${vc.name.toLowerCase()}`}</span></button><div class="lt-hmscroll" style="margin-top:9px">${hm}</div></div>`;
  }).join("");
  return`
<div class="lt-pg">
  <div class="lt-ph"><div style="display:flex;align-items:center;justify-content:space-between"><div><div class="lt-pt">Vicios</div><div class="lt-ps" style="text-transform:capitalize">${T.fmtL(date)}${date===T.today()?` <span class="lt-pill">HOY</span>`:""}</div></div><div style="display:flex;gap:5px"><button class="lt-arr" id="vcp">◀</button><button class="lt-arr" id="vcn">▶</button><button class="lt-btn lt-btp lt-btsm" id="vcsave">💾 Guardar</button></div></div></div>
  ${cards}
  <div class="lt-card" style="margin-top:11px"><div class="lt-ct">Reflexión</div><textarea class="lt-ta" id="vcref" placeholder="¿Cómo te sentiste hoy?">${v.reflection||""}</textarea></div>
</div>`;
}

// ═══ PAGE: BOOKS ══════════════════════════════════════════════════════════════
function pgBooks(bd){
  const b=bd||{books:[],podcasts:[]};
  const sC={"Leyendo":C.blue,"Completado":C.acc,"Pausado":C.yel,"Quiero leer":C.pur};
  const bCards=(b.books||[]).map((bk,i)=>`<div class="lt-bkc"><div class="lt-bksp" style="background:${sC[bk.status]||"#666"}"></div><div style="flex:1"><div style="display:flex;align-items:flex-start;justify-content:space-between;gap:8px;margin-bottom:5px"><div><div style="font-size:.9rem;font-weight:700">${bk.title||"Sin título"}</div><div style="font-size:.75rem;color:${C.t1};margin-top:1px">${bk.author||""}</div></div><div style="display:flex;gap:4px;align-items:center;flex-shrink:0"><select class="lt-sel" data-bi="${i}" data-prop="status" style="font-size:.71rem">${Object.keys(sC).map(s=>`<option ${bk.status===s?"selected":""}>${s}</option>`).join("")}</select><button style="background:none;border:none;color:${C.t2};cursor:pointer;font-size:.9rem" class="bdel" data-bi="${i}">✕</button></div></div><div style="display:flex;gap:3px;margin-bottom:5px">${[1,2,3,4,5].map(n=>`<span class="lt-star" data-bi="${i}" data-r="${n}" style="color:${n<=(bk.rating||0)?C.yel:C.bg4}">${n<=(bk.rating||0)?"★":"☆"}</span>`).join("")}</div>${bk.status==="Leyendo"?`<input class="lt-inp" data-bi="${i}" data-prop="progress" value="${bk.progress||""}" placeholder="Progreso (pág 120/350)" style="margin-bottom:5px;font-size:.77rem;width:100%"/>`:""}<textarea class="lt-ta" data-bi="${i}" data-prop="notes" placeholder="Notas…" style="min-height:42px;font-size:.78rem">${bk.notes||""}</textarea></div></div>`).join("");
  const pRows=(b.podcasts||[]).map((p,i)=>`<div style="display:flex;gap:9px;padding:7px 0;border-bottom:1px solid ${C.bd};align-items:flex-start"><span style="font-size:1rem;margin-top:3px">🎙️</span><div style="flex:1;display:flex;flex-direction:column;gap:4px"><input class="lt-inp" data-pi="${i}" data-prop="title" value="${p.title||""}" placeholder="Nombre del podcast" style="font-size:.84rem"/><input class="lt-inp" data-pi="${i}" data-prop="episode" value="${p.episode||""}" placeholder="Episodio o tema" style="font-size:.79rem"/></div><button style="background:none;border:none;color:${C.t2};cursor:pointer;font-size:.9rem;margin-top:4px" class="pdel" data-pi="${i}">✕</button></div>`).join("");
  return`
<div class="lt-pg">
  <div class="lt-ph"><div class="lt-pt">Libros & Podcasts</div><div class="lt-ps">Tu biblioteca personal</div></div>
  <div class="lt-g2">
    <div><div class="lt-card"><div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:11px"><div class="lt-ct" style="margin:0">📚 Libros</div><button class="lt-btn lt-btp lt-btsm" id="bksave">💾 Guardar</button></div>${bCards||`<div style="font-size:.82rem;color:${C.t2};padding:8px">Sin libros aún</div>`}<button class="lt-add" id="badd">＋ Agregar libro</button></div></div>
    <div>
      <div class="lt-card" style="margin-bottom:11px"><div class="lt-ct">🎙️ Podcasts</div>${pRows||`<div style="font-size:.82rem;color:${C.t2};padding:4px">Sin podcasts aún</div>`}<button class="lt-add" id="padd">＋ Agregar podcast</button></div>
      <div class="lt-card"><div class="lt-ct">Resumen</div>${[["Total",( b.books||[]).length,C.t0],["Completados",(b.books||[]).filter(x=>x.status==="Completado").length,C.acc],["Leyendo",(b.books||[]).filter(x=>x.status==="Leyendo").length,C.blue],["Podcasts",(b.podcasts||[]).length,C.t0]].map(([l,v,col])=>`<div style="display:flex;justify-content:space-between;padding:5px 0;border-bottom:1px solid ${C.bd};font-size:.82rem"><span style="color:${C.t1}">${l}</span><strong style="color:${col}">${v}</strong></div>`).join("")}</div>
    </div>
  </div>
</div>`;
}

// ═══ PAGE: GOALS ══════════════════════════════════════════════════════════════
function pgGoals(gd){
  const g=gd||{goals:[]};
  const areas=["Salud","Finanzas","Carrera","Personal","Estudios","Relaciones"];
  const plazos=["Corto plazo","Mediano plazo","Largo plazo"];
  const pC={"Corto plazo":C.acc,"Mediano plazo":C.yel,"Largo plazo":C.ora};
  const aC={"Salud":C.acc,"Finanzas":C.ora,"Carrera":C.blue,"Personal":C.pur,"Estudios":C.yel,"Relaciones":"#34d399"};
  const done=(g.goals||[]).filter(x=>x.done).length,total=(g.goals||[]).length;
  const secs=plazos.map(p=>`<div class="lt-card" style="margin-bottom:11px"><div style="display:flex;align-items:center;gap:8px;margin-bottom:13px"><div style="width:9px;height:9px;border-radius:50%;background:${pC[p]}"></div><div class="lt-ct" style="margin:0">${p}</div></div><div class="lt-g2">${areas.map(a=>{const ag=(g.goals||[]).map((gl,idx)=>({...gl,idx})).filter(gl=>gl.plazo===p&&gl.area===a);return`<div><div style="font-size:.69rem;font-weight:700;color:${aC[a]};text-transform:uppercase;letter-spacing:.08em;margin-bottom:5px">${a}</div>${ag.map(gl=>`<div class="lt-gr"><div class="lt-gc ${gl.done?"on":""}" data-gi="${gl.idx}">${gl.done?"✓":""}</div><input class="lt-inp" data-gi="${gl.idx}" value="${gl.text||""}" placeholder="Meta…" style="flex:1;font-size:.82rem"/><button style="background:none;border:none;color:${C.t2};cursor:pointer;font-size:.88rem" class="gdel2" data-gi="${gl.idx}">✕</button></div>`).join("")}<button class="lt-add gadd" data-pl="${p}" data-ar="${a}" style="padding:4px 8px;font-size:.73rem;margin-top:2px">+ Meta</button></div>`;}).join("")}</div></div>`).join("");
  return`
<div class="lt-pg">
  <div class="lt-ph"><div style="display:flex;align-items:center;justify-content:space-between"><div><div class="lt-pt">Metas</div><div class="lt-ps">Por plazo y área de vida</div></div><button class="lt-btn lt-btp lt-btsm" id="gsave">💾 Guardar metas</button></div></div>
  <div class="lt-stats"><div class="lt-sv"><div class="lt-svv">${total}</div><div class="lt-svl">Total</div></div><div class="lt-sv"><div class="lt-svv" style="color:${C.acc}">${done}</div><div class="lt-svl">Completadas</div></div><div class="lt-sv"><div class="lt-svv" style="color:${C.ora}">${total-done}</div><div class="lt-svl">En progreso</div></div><div class="lt-sv"><div class="lt-svv">${total>0?Math.round(done/total*100):0}%</div><div class="lt-svl">Progreso</div></div></div>
  ${secs}
</div>`;
}

// ═══ PAGE: SCHEDULE ═══════════════════════════════════════════════════════════
function pgSchedule(sd,planDate,pd){
  const sch=sd||{blocks:[]},p=pd||{tasks:[],intention:""};
  const days=["Lun","Mar","Mié","Jue","Vie","Sáb","Dom"];
  const hours=["06:00","07:00","08:00","09:00","10:00","11:00","12:00","13:00","14:00","15:00","16:00","17:00","18:00","19:00","20:00","21:00","22:00","23:00"];
  const bC=["#4ade80","#60a5fa","#f97316","#facc15","#e879f9","#34d399","#a78bfa"];
  let grid=`<div class="lt-sh">Hora</div>${days.map(d=>`<div class="lt-sh">${d}</div>`).join("")}`;
  hours.forEach(h=>{grid+=`<div class="lt-st">${h}</div>`;days.forEach(d=>{const bl=sch.blocks.find(b=>b.day===d&&b.hour===h);grid+=`<div class="lt-sc" data-day="${d}" data-hour="${h}">${bl?`<button class="lt-sb3 sdel" data-day="${d}" data-hour="${h}" style="background:${bC[bl.colorIdx||0]}">${bl.label}</button>`:""}</div>`;});});
  const tRows=(p.tasks||[]).map((t,i)=>`<div class="lt-tr"><div class="lt-tc ${t.done?"on":""}" data-ti="${i}">${t.done?"✓":""}</div><input class="lt-inp" data-ti="${i}" value="${t.text||""}" placeholder="Tarea…" style="flex:1;font-size:.84rem"/><select class="lt-sel" data-ti="${i}" data-prop="priority" style="width:70px;font-size:.73rem"><option ${t.priority==="Alta"?"selected":""}>Alta</option><option ${(!t.priority||t.priority==="Media")?"selected":""}>Media</option><option ${t.priority==="Baja"?"selected":""}>Baja</option></select><button style="background:none;border:none;color:${C.t2};cursor:pointer;font-size:.88rem" class="tdel" data-ti="${i}">✕</button></div>`).join("");
  const isT=planDate===T.today();
  return`
<div class="lt-pg">
  <div class="lt-ph"><div class="lt-pt">Horario</div><div class="lt-ps">Horario semanal fijo + planner diario</div></div>
  <div class="lt-g2">
    <div><div class="lt-card"><div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px"><div class="lt-ct" style="margin:0">📅 Planner — ${T.fmtL(planDate)}${isT?` <span class="lt-pill">HOY</span>`:""}</div><div style="display:flex;gap:4px"><button class="lt-arr" id="plp">◀</button><button class="lt-arr" id="pln">▶</button><button class="lt-btn lt-btp lt-btsm" id="plsave">💾</button></div></div>${tRows||`<div style="font-size:.81rem;color:${C.t2}">Sin tareas</div>`}<button class="lt-add" id="tladd">＋ Agregar tarea</button><div class="lt-ct" style="margin-top:11px">Intención del día</div><textarea class="lt-ta" id="plint" placeholder="¿Cuál es tu intención principal de hoy?" style="min-height:48px">${p.intention||""}</textarea></div></div>
    <div><div class="lt-card"><div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px"><div class="lt-ct" style="margin:0">🗓️ Horario semanal</div><button class="lt-btn lt-btp lt-btsm" id="schsave">💾 Guardar</button></div><div style="font-size:.72rem;color:${C.t2};margin-bottom:7px">Clic en slot vacío para agregar · Clic en bloque para eliminar</div><div style="overflow-x:auto"><div class="lt-sch">${grid}</div></div><div style="margin-top:9px;display:flex;gap:5px;align-items:center;flex-wrap:wrap">${bC.map((col,i)=>`<div class="scc" style="width:13px;height:13px;border-radius:3px;background:${col};cursor:pointer;border:2px solid transparent" data-ci="${i}"></div>`).join("")}<input class="lt-inp" id="schl" placeholder="Nombre del bloque" style="flex:1;max-width:165px;font-size:.8rem;margin-left:4px"/></div></div></div>
  </div>
</div>`;
}

// ═══ VIEW ══════════════════════════════════════════════════════════════════════
const VIEW_TYPE="life-tracker-v4";

class LTView extends ItemView {
  constructor(leaf,plugin){super(leaf);this.plugin=plugin;this.date=T.today();this.tab="home";this.yr=parseInt(T.today().split("-")[0]);this._hd=null;}
  getViewType(){return VIEW_TYPE;}
  getDisplayText(){return"Life Tracker";}
  getIcon(){return"activity";}
  async onOpen(){await this.render();}

  async render(){
    const c=this.containerEl.children[1];
    c.empty();
    c.style.cssText=`overflow:hidden;height:100%;padding:0;background:${C.bg1};`;
    const sty=document.createElement("style");sty.textContent=CSS;c.appendChild(sty);

    const entry=await this.plugin.rE(this.date);
    const all=await this.plugin.rAll();
    const cfg=this.plugin.settings;

    // Shell
    const shell=document.createElement("div");shell.className="lt-shell";

    // Sidebar
    const sb=document.createElement("div");sb.className="lt-sb";
    const logo=document.createElement("div");logo.className="lt-logo";logo.textContent="◎";sb.appendChild(logo);
    NAV.forEach(item=>{
      if(!item){const sp=document.createElement("div");sp.className="lt-sp";sb.appendChild(sp);return;}
      const btn=document.createElement("div");
      btn.className=`lt-ni ${this.tab===item.id?"on":""}`;
      btn.innerHTML=`${item.icon}<span class="lt-tip2">${item.label}</span>`;
      btn.addEventListener("click",()=>{this.tab=item.id;this._hd=null;this.render();});
      sb.appendChild(btn);
    });
    shell.appendChild(sb);

    // Main
    const main=document.createElement("div");main.className="lt-main";
    const page=document.createElement("div");

    if(this.tab==="home"){
      const gh=await this.plugin.rAllGym();const vh=await this.plugin.rAllVice();const gd=await this.plugin.rGoals();
      page.innerHTML=pgHome(this.date,entry,all,gh,vh,gd,cfg);
      this.bHome(page,entry,all);
    } else if(this.tab==="tracker"){page.innerHTML=pgTracker(this.date,entry,all,cfg);this.bTracker(page,entry);}
    else if(this.tab==="stats"){page.innerHTML=pgStats(all,cfg,this.yr);this.bStats(page);}
    else if(this.tab==="habits"){
      if(!this._hd)this._hd={h:JSON.parse(JSON.stringify(cfg.habits)),v:JSON.parse(JSON.stringify(cfg.vices))};
      page.innerHTML=pgHabits(this._hd.h,this._hd.v);this.bHabits(page);
    } else if(this.tab==="diary"){page.innerHTML=pgDiary(this.date,entry,all);this.bDiary(page,entry);}
    else if(this.tab==="feedback"){const fb=await this.plugin.rFb(this.date);const aFb=await this.plugin.rAllWkFb();page.innerHTML=pgFeedback(this.date,fb,aFb);this.bFeedback(page,fb,aFb);}
    else if(this.tab==="study"){const sd=await this.plugin.rStudy(this.date);page.innerHTML=pgStudy(this.date,sd,cfg);this.bStudy(page,sd);}
    else if(this.tab==="gym"){const gd=await this.plugin.rGym(this.date);const gh=await this.plugin.rAllGym();page.innerHTML=pgGym(this.date,gd,gh,cfg);this.bGym(page,gd);}
    else if(this.tab==="vices"){const vd=await this.plugin.rVice(this.date);const vh=await this.plugin.rAllVice();page.innerHTML=pgVices(this.date,vd,vh,cfg);this.bVices(page,vd);}
    else if(this.tab==="books"){const bd=await this.plugin.rBooks();page.innerHTML=pgBooks(bd);this.bBooks(page,bd);}
    else if(this.tab==="goals"){const gd=await this.plugin.rGoals();page.innerHTML=pgGoals(gd);this.bGoals(page,gd);}
    else if(this.tab==="schedule"){const sch=await this.plugin.rSch();const pld=await this.plugin.rPlan(this.date);page.innerHTML=pgSchedule(sch,this.date,pld);this.bSch(page,sch,pld);}

    main.appendChild(page);shell.appendChild(main);c.appendChild(shell);
  }

  // HOME
  bHome(page,entry,all){
    page.querySelectorAll(".lt-qc[data-habit]").forEach(chk=>chk.addEventListener("click",async()=>{const h={...(entry&&entry.habits||{})};h[chk.dataset.habit]=!h[chk.dataset.habit];await this.plugin.sF(this.date,"habits",h);await this.render();}));
    page.querySelectorAll(".lt-cd[data-date]").forEach(d=>d.addEventListener("click",()=>{this.date=d.dataset.date;this.tab="tracker";this.render();}));
    page.querySelectorAll(".lt-hmc").forEach(cell=>cell.addEventListener("click",()=>{this.date=cell.dataset.date;this.tab="tracker";this.render();}));
    page.querySelectorAll(".qnav[data-tab]").forEach(btn=>btn.addEventListener("click",()=>{this.tab=btn.dataset.tab;this.render();}));
  }

  // TRACKER
  bTracker(page,entry){
    page.querySelector("#tp")?.addEventListener("click",async()=>{this.date=T.off(this.date,-1);await this.render();});
    page.querySelector("#tn")?.addEventListener("click",async()=>{this.date=T.off(this.date,1);await this.render();});
    page.querySelector("#tt")?.addEventListener("click",async()=>{this.date=T.today();await this.render();});
    page.querySelectorAll(".lt-em[data-mv]").forEach(b=>b.addEventListener("click",async()=>{await this.plugin.sF(this.date,"mood",+b.dataset.mv);await this.render();}));
    page.querySelectorAll(".lt-em[data-ev]").forEach(b=>b.addEventListener("click",async()=>{await this.plugin.sF(this.date,"energy",+b.dataset.ev);await this.render();}));
    const sl=page.querySelector("#tsl");sl?.addEventListener("change",async()=>await this.plugin.sF(this.date,"sleep",parseFloat(sl.value)||0));
    page.querySelectorAll(".lt-wb").forEach(b=>b.addEventListener("click",async()=>{await this.plugin.sF(this.date,"water",+b.dataset.wv);await this.render();}));
    page.querySelector("#tex")?.addEventListener("click",async()=>{await this.plugin.sF(this.date,"exercise",!(entry&&entry.exercise||false));await this.render();});
    page.querySelectorAll(".lt-hi[data-habit]").forEach(b=>b.addEventListener("click",async()=>{const h={...(entry&&entry.habits||{})};h[b.dataset.habit]=!h[b.dataset.habit];await this.plugin.sF(this.date,"habits",h);await this.render();}));
    [["#tg","gratitude"],["#th","highlight"],["#tn2","note"]].forEach(([id,f])=>{const el=page.querySelector(id);el?.addEventListener("blur",async()=>await this.plugin.sF(this.date,f,el.value));});
    page.querySelector("#texp")?.addEventListener("click",async()=>await this.plugin.expNote(this.date));
  }

  // STATS
  bStats(page){
    const tip=page.querySelector("#lt-tp");
    page.querySelectorAll(".lt-hmc").forEach(cell=>{
      cell.addEventListener("mouseenter",()=>{if(!tip)return;const mL=["Sin datos","😞","😕","😐","😊","🤩"];tip.innerHTML=`<strong>${T.fmtL(cell.dataset.date)}</strong><br>${mL[+cell.dataset.val]||"Sin datos"}`;tip.style.display="block";});
      cell.addEventListener("mousemove",ev=>{if(!tip)return;tip.style.left=(ev.clientX+14)+"px";tip.style.top=(ev.clientY-38)+"px";});
      cell.addEventListener("mouseleave",()=>{if(tip)tip.style.display="none";});
      cell.addEventListener("click",()=>{this.date=cell.dataset.date;this.tab="tracker";this.render();});
    });
    page.querySelector("#ysel")?.addEventListener("change",e=>{this.yr=+e.target.value;this.render();});
  }

  // HABITS
  bHabits(page){
    const d=this._hd;
    page.querySelectorAll(".lt-cdot[data-hi]").forEach(dot=>dot.addEventListener("click",()=>{const p=page.querySelector(`#hcp${dot.dataset.hi}`);if(p)p.style.display=p.style.display==="none"?"flex":"none";}));
    page.querySelectorAll(".lt-csw[data-hc]").forEach(sw=>sw.addEventListener("click",()=>{const i=+sw.dataset.hi;d.h[i].color=sw.dataset.hc;const dot=page.querySelector(`.lt-cdot[data-hi="${i}"]`);if(dot)dot.style.background=sw.dataset.hc;page.querySelectorAll(`.lt-csw[data-hi="${i}"]`).forEach(s=>s.classList.toggle("sel",s.dataset.hc===sw.dataset.hc));}));
    page.querySelectorAll(".lt-inp[data-hi]").forEach(inp=>inp.addEventListener("input",()=>{d.h[+inp.dataset.hi].name=inp.value;}));
    page.querySelectorAll("[data-hdel]").forEach(btn=>btn.addEventListener("click",async()=>{d.h.splice(+btn.dataset.hdel,1);await this.render();}));
    page.querySelector("#hadd")?.addEventListener("click",async()=>{d.h.push({name:"Nuevo hábito",color:PAL[d.h.length%PAL.length]});await this.render();});
    page.querySelectorAll(".lt-cdot[data-vi]").forEach(dot=>dot.addEventListener("click",()=>{const p=page.querySelector(`#vcp${dot.dataset.vi}`);if(p)p.style.display=p.style.display==="none"?"flex":"none";}));
    page.querySelectorAll(".lt-csw[data-vc]").forEach(sw=>sw.addEventListener("click",()=>{const i=+sw.dataset.vi;d.v[i].color=sw.dataset.vc;const dot=page.querySelector(`.lt-cdot[data-vi="${i}"]`);if(dot)dot.style.background=sw.dataset.vc;page.querySelectorAll(`.lt-csw[data-vi="${i}"]`).forEach(s=>s.classList.toggle("sel",s.dataset.vc===sw.dataset.vc));}));
    page.querySelectorAll(".lt-inp[data-vi]").forEach(inp=>inp.addEventListener("input",()=>{d.v[+inp.dataset.vi].name=inp.value;}));
    page.querySelectorAll("[data-vdel]").forEach(btn=>btn.addEventListener("click",async()=>{d.v.splice(+btn.dataset.vdel,1);await this.render();}));
    page.querySelector("#vadd")?.addEventListener("click",async()=>{d.v.push({name:"Nuevo vicio",color:C.red});await this.render();});
    page.querySelector("#hsave")?.addEventListener("click",async()=>{this.plugin.settings.habits=JSON.parse(JSON.stringify(d.h));this.plugin.settings.vices=JSON.parse(JSON.stringify(d.v));await this.plugin.saveSettings();this._hd=null;new Notice("✅ Guardado");await this.render();});
  }

  // DIARY
  bDiary(page,entry){
    page.querySelector("#dp")?.addEventListener("click",async()=>{this.date=T.off(this.date,-1);await this.render();});
    page.querySelector("#dn")?.addEventListener("click",async()=>{this.date=T.off(this.date,1);await this.render();});
    page.querySelectorAll(".lt-di").forEach(item=>item.addEventListener("click",async()=>{this.date=item.dataset.date;await this.render();}));
    const de=page.querySelector("#dtxt");
    page.querySelector("#dsave")?.addEventListener("click",async()=>{if(de){await this.plugin.sF(this.date,"diary",de.value);new Notice("📓 Guardado");await this.render();}});
    de?.addEventListener("blur",async()=>{if(de)await this.plugin.sF(this.date,"diary",de.value);});
    page.querySelector("#dexp")?.addEventListener("click",async()=>{if(de)await this.plugin.sF(this.date,"diary",de.value);await this.plugin.expDiary(this.date);});
  }

  // FEEDBACK
  bFeedback(page,fbData,allFb){
    const data=fbData?{...fbData}:{};const wk=T.wk(this.date);const wD={...(allFb.find(x=>x.weekKey===wk)||{weekKey:wk})};
    page.querySelector("#fbp")?.addEventListener("click",async()=>{this.date=T.off(this.date,-1);await this.render();});
    page.querySelector("#fbn")?.addEventListener("click",async()=>{this.date=T.off(this.date,1);await this.render();});
    page.querySelectorAll(".lt-sb2[data-fd]").forEach(b=>b.addEventListener("click",()=>{data[b.dataset.fd]=+b.dataset.val;page.querySelectorAll(`.lt-sb2[data-fd="${b.dataset.fd}"]`).forEach(x=>{x.classList.toggle("on",+x.dataset.val===+b.dataset.val);x.style.background=+x.dataset.val===+b.dataset.val?C.acc:"";x.style.borderColor=+x.dataset.val===+b.dataset.val?C.acc:"";}); }));
    page.querySelectorAll(".lt-sb2[data-wf]").forEach(b=>b.addEventListener("click",()=>{wD[b.dataset.wf]=+b.dataset.val;page.querySelectorAll(`.lt-sb2[data-wf="${b.dataset.wf}"]`).forEach(x=>{x.classList.toggle("on",+x.dataset.val===+b.dataset.val);x.style.background=+x.dataset.val===+b.dataset.val?C.blue:"";x.style.borderColor=+x.dataset.val===+b.dataset.val?C.blue:"";}); }));
    page.querySelector("#fbsave")?.addEventListener("click",async()=>{const g=page.querySelector("#fbgt"),r=page.querySelector("#fbrf");if(g)data.goalTomorrow=g.value;if(r)data.reflection=r.value;await this.plugin.sFb(this.date,data);new Notice("💬 Feedback guardado");});
    page.querySelector("#fbwsave")?.addEventListener("click",async()=>{const w=page.querySelector("#fbww"),g=page.querySelector("#fbwg");if(w)wD.weekWin=w.value;if(g)wD.weekGoal=g.value;await this.plugin.sWkFb(wk,wD);new Notice("📅 Feedback semanal guardado");});
  }

  // STUDY
  bStudy(page,sd){
    const data=sd?JSON.parse(JSON.stringify(sd)):{sessions:{},notes:{},reflection:""};
    page.querySelector("#stp")?.addEventListener("click",async()=>{this.date=T.off(this.date,-1);await this.render();});
    page.querySelector("#stn")?.addEventListener("click",async()=>{this.date=T.off(this.date,1);await this.render();});
    page.querySelector("#stsave")?.addEventListener("click",async()=>{
      page.querySelectorAll(".lt-inp[data-area]").forEach(inp=>{if(!data.sessions)data.sessions={};data.sessions[inp.dataset.area]=+inp.value||0;});
      page.querySelectorAll(".lt-ta[data-an]").forEach(ta=>{if(!data.notes)data.notes={};data.notes[ta.dataset.an]=ta.value;});
      const r=page.querySelector("#stref");if(r)data.reflection=r.value;
      await this.plugin.sStudy(this.date,data);new Notice("📚 Guardado");await this.render();
    });
  }

  // GYM
  bGym(page,gymData){
    const data=gymData?JSON.parse(JSON.stringify(gymData)):{exercises:[],notes:""};
    const sync=()=>{if(!data.exercises)data.exercises=[];page.querySelectorAll("#gex .lt-sel[data-prop='name']").forEach(s=>{if(data.exercises[+s.dataset.ei])data.exercises[+s.dataset.ei].name=s.value;});page.querySelectorAll("#gex input[data-prop='weight']").forEach(i=>{if(data.exercises[+i.dataset.ei])data.exercises[+i.dataset.ei].weight=i.value;});page.querySelectorAll("#gex input[data-prop='sets']").forEach(i=>{if(data.exercises[+i.dataset.ei])data.exercises[+i.dataset.ei].sets=i.value;});};
    page.querySelector("#gmp")?.addEventListener("click",async()=>{this.date=T.off(this.date,-1);await this.render();});
    page.querySelector("#gmn")?.addEventListener("click",async()=>{this.date=T.off(this.date,1);await this.render();});
    page.querySelector("#gadd")?.addEventListener("click",async()=>{sync();if(!data.exercises)data.exercises=[];data.exercises.push({name:DEF_EX[0],weight:"",sets:""});await this.plugin.sGym(this.date,data);await this.render();});
    page.querySelectorAll(".gdel").forEach(btn=>btn.addEventListener("click",async()=>{sync();data.exercises.splice(+btn.dataset.ei,1);await this.plugin.sGym(this.date,data);await this.render();}));
    page.querySelector("#gmsave")?.addEventListener("click",async()=>{sync();const n=page.querySelector("#gnotes");if(n)data.notes=n.value;await this.plugin.sGym(this.date,data);new Notice("🏋️ Guardado");await this.render();});
  }

  // VICES
  bVices(page,vd){
    const data=vd?JSON.parse(JSON.stringify(vd)):{vices:{},reflection:""};
    page.querySelector("#vcp")?.addEventListener("click",async()=>{this.date=T.off(this.date,-1);await this.render();});
    page.querySelector("#vcn")?.addEventListener("click",async()=>{this.date=T.off(this.date,1);await this.render();});
    page.querySelectorAll(".lt-vi[data-vice]").forEach(btn=>btn.addEventListener("click",async()=>{if(!data.vices)data.vices={};data.vices[btn.dataset.vice]=!data.vices[btn.dataset.vice];await this.plugin.sVice(this.date,data);await this.render();}));
    page.querySelector("#vcsave")?.addEventListener("click",async()=>{const r=page.querySelector("#vcref");if(r)data.reflection=r.value;await this.plugin.sVice(this.date,data);new Notice("🚫 Guardado");await this.render();});
  }

  // BOOKS
  bBooks(page,bd){
    const data=bd?JSON.parse(JSON.stringify(bd)):{books:[],podcasts:[]};
    const sync=()=>{
      page.querySelectorAll("[data-bi][data-prop='status']").forEach(s=>{if(data.books[+s.dataset.bi])data.books[+s.dataset.bi].status=s.value;});
      page.querySelectorAll("[data-bi][data-prop='notes']").forEach(ta=>{if(data.books[+ta.dataset.bi])data.books[+ta.dataset.bi].notes=ta.value;});
      page.querySelectorAll("[data-bi][data-prop='progress']").forEach(inp=>{if(data.books[+inp.dataset.bi])data.books[+inp.dataset.bi].progress=inp.value;});
      page.querySelectorAll("[data-pi][data-prop='title']").forEach(inp=>{if(data.podcasts[+inp.dataset.pi])data.podcasts[+inp.dataset.pi].title=inp.value;});
      page.querySelectorAll("[data-pi][data-prop='episode']").forEach(inp=>{if(data.podcasts[+inp.dataset.pi])data.podcasts[+inp.dataset.pi].episode=inp.value;});
    };
    page.querySelectorAll(".lt-star").forEach(star=>star.addEventListener("click",async()=>{sync();if(data.books[+star.dataset.bi])data.books[+star.dataset.bi].rating=+star.dataset.r;await this.plugin.sBooks(data);await this.render();}));
    page.querySelectorAll(".bdel").forEach(btn=>btn.addEventListener("click",async()=>{sync();data.books.splice(+btn.dataset.bi,1);await this.plugin.sBooks(data);await this.render();}));
    page.querySelectorAll(".pdel").forEach(btn=>btn.addEventListener("click",async()=>{sync();data.podcasts.splice(+btn.dataset.pi,1);await this.plugin.sBooks(data);await this.render();}));
    page.querySelector("#badd")?.addEventListener("click",async()=>{sync();data.books.push({title:"",author:"",status:"Quiero leer",rating:0,notes:""});await this.plugin.sBooks(data);await this.render();});
    page.querySelector("#padd")?.addEventListener("click",async()=>{sync();data.podcasts.push({title:"",episode:""});await this.plugin.sBooks(data);await this.render();});
    page.querySelector("#bksave")?.addEventListener("click",async()=>{sync();await this.plugin.sBooks(data);new Notice("📚 Guardado");});
  }

  // GOALS
  bGoals(page,gd){
    const data=gd?JSON.parse(JSON.stringify(gd)):{goals:[]};
    page.querySelectorAll(".lt-gc").forEach(chk=>chk.addEventListener("click",async()=>{if(data.goals[+chk.dataset.gi])data.goals[+chk.dataset.gi].done=!data.goals[+chk.dataset.gi].done;await this.plugin.sGoals(data);await this.render();}));
    page.querySelectorAll(".gdel2").forEach(btn=>btn.addEventListener("click",async()=>{data.goals.splice(+btn.dataset.gi,1);await this.plugin.sGoals(data);await this.render();}));
    page.querySelectorAll(".gadd").forEach(btn=>btn.addEventListener("click",async()=>{data.goals.push({text:"",plazo:btn.dataset.pl,area:btn.dataset.ar,done:false});await this.plugin.sGoals(data);await this.render();}));
    page.querySelector("#gsave")?.addEventListener("click",async()=>{page.querySelectorAll(".lt-inp[data-gi]").forEach(inp=>{if(data.goals[+inp.dataset.gi])data.goals[+inp.dataset.gi].text=inp.value;});await this.plugin.sGoals(data);new Notice("🎯 Metas guardadas");});
  }

  // SCHEDULE
  bSch(page,schData,planData){
    const sch=schData?JSON.parse(JSON.stringify(schData)):{blocks:[]};
    const plan=planData?JSON.parse(JSON.stringify(planData)):{tasks:[],intention:""};
    const bC=["#4ade80","#60a5fa","#f97316","#facc15","#e879f9","#34d399","#a78bfa"];
    let ci=0;
    page.querySelectorAll(".scc").forEach(b=>{b.addEventListener("click",()=>{ci=+b.dataset.ci;page.querySelectorAll(".scc").forEach(x=>x.style.outline=+x.dataset.ci===ci?"2px solid #fff":"none");});});
    page.querySelectorAll(".lt-sc").forEach(cell=>cell.addEventListener("click",async()=>{const{day,hour}=cell.dataset;const li=page.querySelector("#schl");const label=li&&li.value?li.value:hour;const ei=sch.blocks.findIndex(b=>b.day===day&&b.hour===hour);if(ei>=0)sch.blocks.splice(ei,1);else sch.blocks.push({day,hour,label,colorIdx:ci});await this.plugin.sSch(sch);await this.render();}));
    page.querySelectorAll(".sdel").forEach(btn=>btn.addEventListener("click",async ev=>{ev.stopPropagation();sch.blocks=sch.blocks.filter(b=>!(b.day===btn.dataset.day&&b.hour===btn.dataset.hour));await this.plugin.sSch(sch);await this.render();}));
    page.querySelector("#schsave")?.addEventListener("click",async()=>{await this.plugin.sSch(sch);new Notice("🗓️ Guardado");});
    page.querySelector("#plp")?.addEventListener("click",async()=>{this.date=T.off(this.date,-1);await this.render();});
    page.querySelector("#pln")?.addEventListener("click",async()=>{this.date=T.off(this.date,1);await this.render();});
    page.querySelectorAll(".lt-tc").forEach(chk=>chk.addEventListener("click",async()=>{if(plan.tasks[+chk.dataset.ti])plan.tasks[+chk.dataset.ti].done=!plan.tasks[+chk.dataset.ti].done;await this.plugin.sPlan(this.date,plan);await this.render();}));
    page.querySelectorAll(".tdel").forEach(btn=>btn.addEventListener("click",async()=>{plan.tasks.splice(+btn.dataset.ti,1);await this.plugin.sPlan(this.date,plan);await this.render();}));
    page.querySelector("#tladd")?.addEventListener("click",async()=>{plan.tasks.push({text:"",done:false,priority:"Media"});await this.plugin.sPlan(this.date,plan);await this.render();});
    page.querySelector("#plsave")?.addEventListener("click",async()=>{page.querySelectorAll(".lt-tr .lt-inp[data-ti]").forEach(inp=>{if(plan.tasks[+inp.dataset.ti])plan.tasks[+inp.dataset.ti].text=inp.value;});const int=page.querySelector("#plint");if(int)plan.intention=int.value;await this.plugin.sPlan(this.date,plan);new Notice("✅ Planner guardado");});
  }
}

// ═══ PLUGIN ════════════════════════════════════════════════════════════════════
class LifeTrackerPlugin extends Plugin {
  async onload(){
    await this.loadSettings();
    this.registerView(VIEW_TYPE,leaf=>new LTView(leaf,this));
    this.addRibbonIcon("activity","Life Tracker",()=>this.open());
    this.addCommand({id:"open-lt",name:"Abrir Life Tracker",callback:()=>this.open()});
    ["home","tracker","diary","gym","goals","feedback","study","schedule","vices","books","stats"].forEach(tab=>
      this.addCommand({id:`lt-${tab}`,name:`Life Tracker: ${tab}`,callback:()=>this.goTab(tab)})
    );
    this.addSettingTab(new LTSettings(this.app,this));
  }
  async onunload(){this.app.workspace.detachLeavesOfType(VIEW_TYPE);}
  async open(){const{workspace}=this.app;let leaf=workspace.getLeavesOfType(VIEW_TYPE)[0];if(!leaf){leaf=workspace.getLeaf("tab");await leaf.setViewState({type:VIEW_TYPE,active:true});}workspace.revealLeaf(leaf);}
  async goTab(tab){await this.open();const v=this.app.workspace.getLeavesOfType(VIEW_TYPE);if(v[0]&&v[0].view){v[0].view.tab=tab;v[0].view.render();}}

  // IO
  fp(n){return`${this.settings.dataFolder}/${n}`;}
  async ef(){if(!this.app.vault.getAbstractFileByPath(this.settings.dataFolder))await this.app.vault.createFolder(this.settings.dataFolder);}
  async rJ(path){const f=this.app.vault.getAbstractFileByPath(path);if(!f||!(f instanceof TFile))return null;try{return JSON.parse(await this.app.vault.read(f));}catch{return null;}}
  async wJ(path,data){await this.ef();const c=JSON.stringify(data,null,2);const ex=this.app.vault.getAbstractFileByPath(path);if(ex instanceof TFile)await this.app.vault.modify(ex,c);else await this.app.vault.create(path,c);}

  // Daily
  async rE(date){return this.rJ(this.fp(`${date}.json`));}
  async rAll(){const files=this.app.vault.getFiles().filter(f=>f.path.startsWith(this.settings.dataFolder+"/")&&f.extension==="json"&&/^\d{4}-\d{2}-\d{2}$/.test(f.basename));const r=[];for(const f of files){try{r.push(JSON.parse(await this.app.vault.read(f)));}catch{}}return r;}
  async sF(date,field,value){const e=(await this.rE(date))||{date,habits:{}};e[field]=value;await this.wJ(this.fp(`${date}.json`),e);}

  // Modules
  async rFb(d){return this.rJ(this.fp(`fb-${d}.json`));}
  async sFb(d,data){await this.wJ(this.fp(`fb-${d}.json`),data);}
  async rAllWkFb(){const files=this.app.vault.getFiles().filter(f=>f.path.startsWith(this.settings.dataFolder+"/wkfb-"));const r=[];for(const f of files){try{r.push(JSON.parse(await this.app.vault.read(f)));}catch{}}return r.sort((a,b)=>(a.weekKey||"").localeCompare(b.weekKey||""));}
  async sWkFb(wk,data){await this.wJ(this.fp(`wkfb-${wk}.json`),data);}
  async rStudy(d){return this.rJ(this.fp(`study-${d}.json`));}
  async sStudy(d,data){await this.wJ(this.fp(`study-${d}.json`),data);}
  async rGym(d){return this.rJ(this.fp(`gym-${d}.json`));}
  async sGym(d,data){await this.wJ(this.fp(`gym-${d}.json`),{...data,date:d});}
  async rAllGym(){const files=this.app.vault.getFiles().filter(f=>f.path.startsWith(this.settings.dataFolder+"/gym-")&&f.extension==="json");const r=[];for(const f of files){try{r.push(JSON.parse(await this.app.vault.read(f)));}catch{}}return r;}
  async rVice(d){return this.rJ(this.fp(`vice-${d}.json`));}
  async sVice(d,data){await this.wJ(this.fp(`vice-${d}.json`),{...data,date:d});}
  async rAllVice(){const files=this.app.vault.getFiles().filter(f=>f.path.startsWith(this.settings.dataFolder+"/vice-")&&f.extension==="json");const r=[];for(const f of files){try{r.push(JSON.parse(await this.app.vault.read(f)));}catch{}}return r;}
  async rBooks(){return this.rJ(this.fp("books.json"));}
  async sBooks(data){await this.wJ(this.fp("books.json"),data);}
  async rGoals(){return this.rJ(this.fp("goals.json"));}
  async sGoals(data){await this.wJ(this.fp("goals.json"),data);}
  async rSch(){return this.rJ(this.fp("schedule.json"));}
  async sSch(data){await this.wJ(this.fp("schedule.json"),data);}
  async rPlan(d){return this.rJ(this.fp(`plan-${d}.json`));}
  async sPlan(d,data){await this.wJ(this.fp(`plan-${d}.json`),data);}

  // Export
  async expNote(date){
    const e=await this.rE(date);if(!e){new Notice("Sin datos.");return;}
    const mL=["","😞","😕","😐","😊","🤩"],eL=["","🪫","😴","⚡","🔋","🚀"];
    const hLines=Object.entries(e.habits||{}).map(([h,d])=>`- [${d?"x":" "}] ${h}`).join("\n");
    const md=`# 📅 Life Log — ${T.fmtL(date)}\n\n| Campo | Valor |\n|-------|-------|\n| 😊 Ánimo | ${mL[e.mood]||"—"} |\n| ⚡ Energía | ${eL[e.energy]||"—"} |\n| 💤 Sueño | ${e.sleep?e.sleep+"h":"—"} |\n| 💧 Agua | ${e.water?e.water+" vasos":"—"} |\n| 🏃 Ejercicio | ${e.exercise?"✅":"❌"} |\n\n## Hábitos\n${hLines}\n\n## Gratitud\n${e.gratitude||"—"}\n\n## Highlight\n${e.highlight||"—"}\n\n## Notas\n${e.note||"—"}\n${e.diary?`\n## Diario\n${e.diary}\n`:""}\n---\n_Life Tracker v4 · ${new Date().toLocaleString("es-MX")}_\n`;
    await this._open(this.fp(`log-${date}.md`),md);new Notice("✅ Exportado");
  }
  async expDiary(date){
    const e=await this.rE(date);if(!e?.diary?.trim()){new Notice("Sin diario para este día.");return;}
    await this._open(this.fp(`diario-${date}.md`),`# 📓 Diario — ${T.fmtL(date)}\n\n${e.diary}\n\n---\n_Life Tracker v4 · ${new Date().toLocaleString("es-MX")}_\n`);
    new Notice("✅ Diario exportado");
  }
  async _open(path,content){
    await this.ef();const ex=this.app.vault.getAbstractFileByPath(path);let file;
    if(ex instanceof TFile){await this.app.vault.modify(ex,content);file=ex;}else{file=await this.app.vault.create(path,content);}
    await this.app.workspace.getLeaf(true).openFile(file);
  }

  async loadSettings(){this.settings=Object.assign({},DEF,await this.loadData());}
  async saveSettings(){await this.saveData(this.settings);}
}

// ═══ SETTINGS ══════════════════════════════════════════════════════════════════
class LTSettings extends PluginSettingTab {
  constructor(app,plugin){super(app,plugin);this.plugin=plugin;}
  display(){
    const{containerEl}=this;containerEl.empty();
    containerEl.createEl("h2",{text:"Life Tracker v4 — Ajustes"});
    new Setting(containerEl).setName("Carpeta de datos").setDesc("Donde se guardan todos los archivos.").addText(t=>t.setPlaceholder("LifeTracker").setValue(this.plugin.settings.dataFolder).onChange(async v=>{this.plugin.settings.dataFolder=v||"LifeTracker";await this.plugin.saveSettings();}));
    new Setting(containerEl).setName("Áreas de estudio").setDesc("Separadas por coma. Ej: Trading, Universidad, English, Python").addText(t=>t.setValue(this.plugin.settings.studyAreas.join(", ")).onChange(async v=>{this.plugin.settings.studyAreas=v.split(",").map(x=>x.trim()).filter(Boolean);await this.plugin.saveSettings();}));
    containerEl.createEl("p",{text:"Hábitos, vicios y colores: pestaña ✅ dentro del plugin.",attr:{style:"color:#888;font-size:.84rem;margin-top:12px"}});
  }
}

module.exports=LifeTrackerPlugin;
