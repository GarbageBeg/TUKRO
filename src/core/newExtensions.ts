import type { AddonRecord } from '../types/settings';

const COLOR_STUDIO_HTML = `<!doctype html>
<html><head><meta charset="utf-8"><style>
*{box-sizing:border-box}
body{margin:0;padding:12px;font-family:system-ui,-apple-system,sans-serif;background:transparent;color:inherit;display:flex;flex-direction:column;gap:9px}
.swatches{display:grid;grid-template-columns:repeat(6,1fr);gap:6px}
.sw{height:30px;border-radius:8px;border:2px solid rgba(128,128,128,.22);cursor:pointer;padding:0}
.sw.active{outline:2px solid currentColor;outline-offset:1px}
.row{display:flex;gap:6px;align-items:center}
input[type=text]{flex:1;min-width:0;min-height:40px;border:1px solid rgba(128,128,128,.35);border-radius:9px;padding:0 10px;background:rgba(128,128,128,.07);color:inherit;font:13px system-ui,sans-serif;outline:none}
input[type=color]{width:40px;height:40px;border:1px solid rgba(128,128,128,.3);border-radius:8px;padding:2px;background:transparent;cursor:pointer}
.preview{min-height:38px;border:1px dashed rgba(128,128,128,.3);border-radius:8px;padding:8px 10px;font-size:14px;font-weight:600;display:flex;align-items:center;justify-content:space-between;gap:8px}
.btn{min-height:40px;padding:0 12px;border-radius:9px;border:1px solid rgba(128,128,128,.32);background:#2c4a3e;color:#fff;font:600 12px system-ui,sans-serif;cursor:pointer;white-space:nowrap}
label{display:flex;align-items:center;gap:5px;font-size:11px;opacity:.82;cursor:pointer;white-space:nowrap}
.code{font:11px ui-monospace,monospace;opacity:.68}
</style></head><body>
<div class="swatches" id="swatches"></div>
<div class="row">
  <input id="picker" type="color" value="#c0392b" aria-label="Custom color picker">
  <input id="hex" type="text" value="#c0392b" maxlength="7" aria-label="Hex color code" style="max-width:96px;font-family:ui-monospace,monospace">
  <label><input id="hl" type="checkbox">Highlight</label>
</div>
<input id="txt" type="text" value="Important highlight" placeholder="Text to color…" aria-label="Text to color">
<div class="preview"><span id="prev">Important highlight</span><span class="code" id="syn">#c0392b(...)</span></div>
<div class="row" style="justify-content:space-between">
  <span class="code" id="status">Inserts live colored text</span>
  <button id="insBtn" class="btn" type="button">Insert colored text</button>
</div>
<script>
const PALETTE=['#c0392b','#d97706','#9a6b16','#15803d','#0f766e','#1d4ed8','#4338ca','#6d28d9','#be185d','#be123c','#7c4a2d','#475569'];
const swEl=document.getElementById('swatches');
const picker=document.getElementById('picker');
const hexEl=document.getElementById('hex');
const txtEl=document.getElementById('txt');
const hlEl=document.getElementById('hl');
const prev=document.getElementById('prev');
const syn=document.getElementById('syn');
const insBtn=document.getElementById('insBtn');
const statusEl=document.getElementById('status');
let cur='#c0392b';
function validHex(v){return /^#[0-9a-fA-F]{6}$/.test(v);}
function render(){
  if(validHex(cur)){picker.value=cur;hexEl.value=cur;}
  const val=txtEl.value.trim()||'Colored text';
  prev.textContent=val;
  prev.style.color=cur;
  prev.style.background=hlEl.checked?'rgba(250,204,21,0.35)':'transparent';
  prev.style.padding=hlEl.checked?'2px 6px':'0';
  prev.style.borderRadius='4px';
  syn.textContent=cur+'(...)';
  Array.from(swEl.children).forEach(b=>b.classList.toggle('active',b.dataset.c===cur.toLowerCase()));
}
PALETTE.forEach(c=>{
  const b=document.createElement('button');
  b.type='button';b.className='sw';b.dataset.c=c;b.style.background=c;
  b.setAttribute('aria-label','Choose color '+c);
  b.onclick=()=>{cur=c;render();};
  swEl.appendChild(b);
});
picker.oninput=()=>{cur=picker.value.toLowerCase();render();};
hexEl.oninput=()=>{const v=hexEl.value.trim();if(validHex(v)){cur=v.toLowerCase();render();}};
txtEl.oninput=render;
hlEl.onchange=render;
insBtn.onclick=()=>{
  const raw=(txtEl.value.trim()||'Colored text').replace(/[()]/g,'');
  const wrapped=hlEl.checked?'=='+cur+'('+raw+')==':cur+'('+raw+')';
  parent.postMessage({type:'nx:insertText',text:wrapped},'*');
  statusEl.textContent='Inserted!';
  setTimeout(()=>{statusEl.textContent='Inserts live colored text';},1200);
};
window.addEventListener('message',e=>{
  const d=e.data||{};
  if(d.type==='nx:theme'){
    document.body.style.color=d.textColor||'inherit';
    if(d.accent) insBtn.style.background=d.accent;
  }
});
render();
</script></body></html>`;

const HABIT_TRACKER_HTML = `<!doctype html>
<html><head><meta charset="utf-8"><style>
*{box-sizing:border-box}
body{margin:0;padding:12px;font-family:system-ui,-apple-system,sans-serif;background:transparent;color:inherit;display:flex;flex-direction:column;gap:8px;height:100vh;overflow:hidden}
.row{display:flex;gap:6px}
input[type=text]{flex:1;min-width:0;min-height:40px;border:1px solid rgba(128,128,128,.35);border-radius:9px;padding:0 10px;background:rgba(128,128,128,.07);color:inherit;font:13px system-ui,sans-serif;outline:none}
button{min-height:38px;padding:0 11px;border-radius:8px;border:1px solid rgba(128,128,128,.3);background:transparent;color:inherit;font:600 12px system-ui,sans-serif;cursor:pointer;white-space:nowrap}
button.pri{background:#2c4a3e;color:#fff;border-color:#2c4a3e}
.list{flex:1;overflow-y:auto;display:flex;flex-direction:column;gap:5px}
.item{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 8px;border:1px solid rgba(128,128,128,.22);border-radius:9px;background:rgba(128,128,128,.04)}
.lbl{display:flex;align-items:center;gap:8px;flex:1;min-width:0;cursor:pointer;font-size:13px}
.lbl input{width:17px;height:17px;accent-color:#2c4a3e;cursor:pointer}
.streak{font-size:11px;opacity:.7;font-variant-numeric:tabular-nums;white-space:nowrap}
.empty{font-size:12px;opacity:.6;text-align:center;padding:12px 0}
</style></head><body>
<div class="row">
  <input id="inp" type="text" placeholder="Add daily habit…" aria-label="New habit">
  <button id="addBtn" class="pri" type="button">Add</button>
</div>
<div class="list" id="list"></div>
<div class="row" style="justify-content:space-between;align-items:center">
  <span class="streak" id="summary">0/0 done today</span>
  <button id="insBtn" type="button">Insert summary</button>
</div>
<script>
const inp=document.getElementById('inp');
const listEl=document.getElementById('list');
const addBtn=document.getElementById('addBtn');
const insBtn=document.getElementById('insBtn');
const sumEl=document.getElementById('summary');
let accent='#2c4a3e';
let habits=[];
function today(){const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
function yesterday(){const d=new Date(Date.now()-86400000);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
function save(){parent.postMessage({type:'nx:storageSet',key:'habits-v1',value:JSON.stringify(habits)},'*');}
function render(){
  const t=today();
  listEl.textContent='';
  let done=0;
  if(!habits.length){
    const e=document.createElement('div');e.className='empty';e.textContent='Add your first daily habit above.';listEl.appendChild(e);
  }
  habits.forEach((h,idx)=>{
    const checked=h.lastDate===t;
    if(checked) done++;
    const row=document.createElement('div');row.className='item';
    const lbl=document.createElement('label');lbl.className='lbl';
    const chk=document.createElement('input');chk.type='checkbox';chk.checked=checked;chk.style.accentColor=accent;
    chk.onchange=()=>{
      if(chk.checked){
        h.streak=h.lastDate===yesterday()?(h.streak||0)+1:1;
        h.lastDate=t;
      } else {
        h.streak=Math.max(0,(h.streak||1)-1);
        h.lastDate='';
      }
      save();render();
    };
    const span=document.createElement('span');span.textContent=h.name;span.style.overflow='hidden';span.style.textOverflow='ellipsis';span.style.whiteSpace='nowrap';
    lbl.appendChild(chk);lbl.appendChild(span);
    const st=document.createElement('span');st.className='streak';st.textContent=(h.streak||0)+'d';
    const del=document.createElement('button');del.type='button';del.textContent='×';del.setAttribute('aria-label','Remove habit');del.style.minHeight='30px';del.style.padding='0 8px';
    del.onclick=()=>{habits.splice(idx,1);save();render();};
    row.appendChild(lbl);row.appendChild(st);row.appendChild(del);
    listEl.appendChild(row);
  });
  sumEl.textContent=done+'/'+habits.length+' done today';
}
function add(){
  const name=inp.value.trim();if(!name)return;
  habits.push({name:name.slice(0,60),streak:0,lastDate:''});
  inp.value='';save();render();
}
addBtn.onclick=add;
inp.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();add();}};
insBtn.onclick=()=>{
  const t=today();
  const lines=['### Habit Check-in ('+t+')'];
  habits.forEach(h=>lines.push('- ['+(h.lastDate===t?'x':' ')+'] '+h.name+' ('+(h.streak||0)+'d streak)'));
  if(!habits.length) lines.push('- [ ] Add a habit');
  parent.postMessage({type:'nx:insertText',text:lines.join('\\n')},'*');
};
window.addEventListener('message',e=>{
  const d=e.data||{};
  if(d.type==='nx:theme'){document.body.style.color=d.textColor||'inherit';if(d.accent){accent=d.accent;addBtn.style.background=accent;addBtn.style.borderColor=accent;render();}}
  if(d.type==='nx:storageValue' && d.key==='habits-v1' && typeof d.value==='string'){
    try{const p=JSON.parse(d.value);if(Array.isArray(p)){habits=p;render();}}catch{}
  }
});
render();
parent.postMessage({type:'nx:storageGet',key:'habits-v1'},'*');
</script></body></html>`;

const DATE_FORMATTER_HTML = `<!doctype html>
<html><head><meta charset="utf-8"><style>
*{box-sizing:border-box}
body{margin:0;padding:12px;font-family:system-ui,-apple-system,sans-serif;background:transparent;color:inherit;display:flex;flex-direction:column;gap:8px}
.top{display:flex;gap:6px;align-items:center}
input[type=date]{flex:1;min-height:38px;border:1px solid rgba(128,128,128,.35);border-radius:8px;padding:0 10px;background:rgba(128,128,128,.07);color:inherit;font:12px system-ui,sans-serif}
.rows{display:flex;flex-direction:column;gap:5px}
.row{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 8px;border:1px solid rgba(128,128,128,.22);border-radius:8px;background:rgba(128,128,128,.04)}
.val{font:600 12px ui-monospace,monospace;font-variant-numeric:tabular-nums;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.lbl{font-size:10px;opacity:.65}
button{min-height:32px;padding:0 9px;border-radius:7px;border:1px solid rgba(128,128,128,.3);background:transparent;color:inherit;font:600 11px system-ui,sans-serif;cursor:pointer;white-space:nowrap}
</style></head><body>
<div class="top">
  <input id="dt" type="date" aria-label="Pick date">
  <button id="nowBtn" type="button">Today</button>
</div>
<div class="rows" id="rows"></div>
<script>
const dtEl=document.getElementById('dt');
const rowsEl=document.getElementById('rows');
function pad(n){return String(n).padStart(2,'0');}
function isoOf(d){return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());}
function weekOf(d){
  const t=new Date(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate()));
  const day=t.getUTCDay()||7;t.setUTCDate(t.getUTCDate()+4-day);
  const y=new Date(Date.UTC(t.getUTCFullYear(),0,1));
  return Math.ceil((((t-y)/86400000)+1)/7);
}
function render(){
  const now=new Date();
  const base=dtEl.value?new Date(dtEl.value+'T'+pad(now.getHours())+':'+pad(now.getMinutes())+':'+pad(now.getSeconds())):now;
  const iso=isoOf(base);
  const longStr=base.toLocaleDateString(undefined,{weekday:'long',year:'numeric',month:'long',day:'numeric'});
  const time24=pad(base.getHours())+':'+pad(base.getMinutes());
  const items=[
    ['ISO date',iso],
    ['Journal header','## '+longStr],
    ['Date & time',iso+' '+time24],
    ['Week number','W'+pad(weekOf(base))+' · '+base.getFullYear()],
    ['Unix timestamp',String(Math.floor(base.getTime()/1000))]
  ];
  rowsEl.textContent='';
  items.forEach(([k,v])=>{
    const r=document.createElement('div');r.className='row';
    const left=document.createElement('div');left.style.minWidth='0';
    const l=document.createElement('div');l.className='lbl';l.textContent=k;
    const val=document.createElement('div');val.className='val';val.textContent=v;
    left.appendChild(l);left.appendChild(val);
    const ins=document.createElement('button');ins.type='button';ins.textContent='Insert';
    ins.onclick=()=>parent.postMessage({type:'nx:insertText',text:v},'*');
    r.appendChild(left);r.appendChild(ins);
    rowsEl.appendChild(r);
  });
}
dtEl.value=isoOf(new Date());
dtEl.onchange=render;
document.getElementById('nowBtn').onclick=()=>{dtEl.value=isoOf(new Date());render();};
window.addEventListener('message',e=>{if(e.data&&e.data.type==='nx:theme')document.body.style.color=e.data.textColor||'inherit';});
render();
</script></body></html>`;

const KANBAN_BOARD_HTML = `<!doctype html>
<html><head><meta charset="utf-8"><style>
*{box-sizing:border-box}
body{margin:0;padding:10px;font-family:system-ui,-apple-system,sans-serif;background:transparent;color:inherit;display:flex;flex-direction:column;gap:8px;height:100vh;overflow:hidden}
.top{display:flex;gap:6px}
input{flex:1;min-width:0;min-height:38px;border:1px solid rgba(128,128,128,.35);border-radius:8px;padding:0 10px;background:rgba(128,128,128,.07);color:inherit;font:12px system-ui,sans-serif;outline:none}
button{min-height:34px;padding:0 9px;border-radius:7px;border:1px solid rgba(128,128,128,.3);background:transparent;color:inherit;font:600 11px system-ui,sans-serif;cursor:pointer;white-space:nowrap}
button.pri{background:#2c4a3e;border-color:#2c4a3e;color:#fff}
.cols{flex:1;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;overflow-y:auto}
.col{border:1px solid rgba(128,128,128,.24);border-radius:9px;padding:6px;display:flex;flex-direction:column;gap:5px;background:rgba(128,128,128,.03);min-height:110px}
.col h4{margin:0 0 2px;font-size:11px;opacity:.8;display:flex;justify-content:space-between;font-variant-numeric:tabular-nums}
.card{border:1px solid rgba(128,128,128,.24);border-radius:7px;padding:5px 6px;font-size:11px;background:rgba(128,128,128,.07);display:flex;flex-direction:column;gap:4px;word-break:break-word}
.acts{display:flex;justify-content:flex-end;gap:3px}
.mini{min-height:24px;padding:0 5px;font-size:10px}
</style></head><body>
<div class="top">
  <input id="inp" type="text" placeholder="Add task card…" aria-label="New task">
  <button id="addBtn" class="pri" type="button">Add</button>
  <button id="expBtn" type="button" title="Insert Markdown checklist into note">Export</button>
</div>
<div class="cols" id="cols"></div>
<script>
const COLS=['todo','doing','done'];
const LABELS={todo:'To Do',doing:'Doing',done:'Done'};
const inp=document.getElementById('inp');
const addBtn=document.getElementById('addBtn');
const colsEl=document.getElementById('cols');
let cards=[];
function save(){parent.postMessage({type:'nx:storageSet',key:'kanban-v1',value:JSON.stringify(cards)},'*');}
function render(){
  colsEl.textContent='';
  COLS.forEach((cid,ci)=>{
    const col=document.createElement('div');col.className='col';
    const items=cards.filter(c=>c.col===cid);
    const h=document.createElement('h4');h.textContent=LABELS[cid]+' ('+items.length+')';col.appendChild(h);
    items.forEach(c=>{
      const card=document.createElement('div');card.className='card';
      const t=document.createElement('div');t.textContent=c.text;card.appendChild(t);
      const acts=document.createElement('div');acts.className='acts';
      if(ci>0){const l=document.createElement('button');l.type='button';l.className='mini';l.textContent='←';l.onclick=()=>{c.col=COLS[ci-1];save();render();};acts.appendChild(l);}
      if(ci<2){const r=document.createElement('button');r.type='button';r.className='mini';r.textContent='→';r.onclick=()=>{c.col=COLS[ci+1];save();render();};acts.appendChild(r);}
      const d=document.createElement('button');d.type='button';d.className='mini';d.textContent='×';d.onclick=()=>{cards=cards.filter(x=>x!==c);save();render();};acts.appendChild(d);
      card.appendChild(acts);col.appendChild(card);
    });
    colsEl.appendChild(col);
  });
}
function add(){const txt=inp.value.trim();if(!txt)return;cards.push({text:txt.slice(0,80),col:'todo'});inp.value='';save();render();}
addBtn.onclick=add;
inp.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();add();}};
document.getElementById('expBtn').onclick=()=>{
  const out=['### Kanban Summary'];
  COLS.forEach(cid=>{
    const items=cards.filter(c=>c.col===cid);
    if(items.length){
      out.push('**'+LABELS[cid]+'**');
      items.forEach(c=>out.push('- ['+(cid==='done'?'x':' ')+'] '+c.text));
    }
  });
  parent.postMessage({type:'nx:insertText',text:out.join('\\n')},'*');
};
window.addEventListener('message',e=>{
  const d=e.data||{};
  if(d.type==='nx:theme'){document.body.style.color=d.textColor||'inherit';if(d.accent){addBtn.style.background=d.accent;addBtn.style.borderColor=d.accent;}}
  if(d.type==='nx:storageValue' && d.key==='kanban-v1' && typeof d.value==='string'){
    try{const p=JSON.parse(d.value);if(Array.isArray(p)){cards=p;render();}}catch{}
  }
});
render();
parent.postMessage({type:'nx:storageGet',key:'kanban-v1'},'*');
</script></body></html>`;

const SNIPPET_LIBRARY_HTML = `<!doctype html>
<html><head><meta charset="utf-8"><style>
*{box-sizing:border-box}
body{margin:0;padding:12px;font-family:system-ui,-apple-system,sans-serif;background:transparent;color:inherit;display:flex;flex-direction:column;gap:7px;height:100vh;overflow:hidden}
.row{display:flex;gap:6px}
input,textarea{width:100%;border:1px solid rgba(128,128,128,.35);border-radius:8px;padding:7px 9px;background:rgba(128,128,128,.07);color:inherit;font:12px system-ui,sans-serif;outline:none}
textarea{min-height:48px;resize:none}
button{min-height:36px;padding:0 10px;border-radius:8px;border:1px solid rgba(128,128,128,.3);background:transparent;color:inherit;font:600 11px system-ui,sans-serif;cursor:pointer;white-space:nowrap}
button.pri{background:#2c4a3e;border-color:#2c4a3e;color:#fff}
.list{flex:1;overflow-y:auto;display:flex;flex-direction:column;gap:5px}
.item{border:1px solid rgba(128,128,128,.22);border-radius:8px;padding:6px 8px;display:flex;align-items:center;justify-content:space-between;gap:8px;background:rgba(128,128,128,.04)}
.meta{min-width:0;flex:1}
.title{font-size:12px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.body{font-size:11px;opacity:.7;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.empty{font-size:11px;opacity:.6;text-align:center;padding:8px 0}
</style></head><body>
<input id="title" type="text" placeholder="Snippet title (e.g. Callout block)" aria-label="Snippet title">
<textarea id="body" placeholder="Snippet text or Markdown…" aria-label="Snippet content"></textarea>
<div class="row">
  <input id="search" type="text" placeholder="Filter snippets…" aria-label="Filter snippets">
  <button id="saveBtn" class="pri" type="button">Save snippet</button>
</div>
<div class="list" id="list"></div>
<script>
const titleEl=document.getElementById('title');
const bodyEl=document.getElementById('body');
const searchEl=document.getElementById('search');
const saveBtn=document.getElementById('saveBtn');
const listEl=document.getElementById('list');
let snippets=[
  {title:'Quick callout',body:':::note\\nKey takeaway here.\\n:::'},
  {title:'Daily agenda',body:'### Today\\n- [ ] Top priority\\n- [ ] Secondary task'}
];
function save(){parent.postMessage({type:'nx:storageSet',key:'snippets-v1',value:JSON.stringify(snippets)},'*');}
function render(){
  const q=searchEl.value.trim().toLowerCase();
  listEl.textContent='';
  const visible=snippets.filter(s=>!q||s.title.toLowerCase().includes(q)||s.body.toLowerCase().includes(q));
  if(!visible.length){const e=document.createElement('div');e.className='empty';e.textContent='No matching snippets.';listEl.appendChild(e);return;}
  visible.forEach(s=>{
    const row=document.createElement('div');row.className='item';
    const meta=document.createElement('div');meta.className='meta';
    const t=document.createElement('div');t.className='title';t.textContent=s.title;
    const b=document.createElement('div');b.className='body';b.textContent=s.body.replace(/\\n/g,' ');
    meta.appendChild(t);meta.appendChild(b);
    const ins=document.createElement('button');ins.type='button';ins.textContent='Insert';
    ins.onclick=()=>parent.postMessage({type:'nx:insertText',text:s.body},'*');
    const del=document.createElement('button');del.type='button';del.textContent='×';del.style.padding='0 7px';
    del.onclick=()=>{snippets=snippets.filter(x=>x!==s);save();render();};
    row.appendChild(meta);row.appendChild(ins);row.appendChild(del);
    listEl.appendChild(row);
  });
}
saveBtn.onclick=()=>{
  const t=titleEl.value.trim(),b=bodyEl.value;
  if(!t||!b.trim())return;
  snippets.unshift({title:t.slice(0,60),body:b.slice(0,4000)});
  titleEl.value='';bodyEl.value='';save();render();
};
searchEl.oninput=render;
window.addEventListener('message',e=>{
  const d=e.data||{};
  if(d.type==='nx:theme'){document.body.style.color=d.textColor||'inherit';if(d.accent){saveBtn.style.background=d.accent;saveBtn.style.borderColor=d.accent;}}
  if(d.type==='nx:storageValue' && d.key==='snippets-v1' && typeof d.value==='string'){
    try{const p=JSON.parse(d.value);if(Array.isArray(p)){snippets=p;render();}}catch{}
  }
});
render();
parent.postMessage({type:'nx:storageGet',key:'snippets-v1'},'*');
</script></body></html>`;

const UNIT_CONVERTER_HTML = `<!doctype html>
<html><head><meta charset="utf-8"><style>
*{box-sizing:border-box}
body{margin:0;padding:12px;font-family:system-ui,-apple-system,sans-serif;background:transparent;color:inherit;display:flex;flex-direction:column;gap:8px}
.row{display:flex;gap:6px;align-items:center}
select,input{min-height:38px;border:1px solid rgba(128,128,128,.35);border-radius:8px;padding:0 8px;background:rgba(128,128,128,.07);color:inherit;font:12px system-ui,sans-serif;outline:none}
.grow{flex:1;min-width:0}
.out{padding:9px 10px;border:1px solid rgba(128,128,128,.25);border-radius:9px;background:rgba(128,128,128,.05);display:flex;justify-content:space-between;align-items:center;gap:8px;font-variant-numeric:tabular-nums}
.big{font-size:17px;font-weight:700;word-break:break-all}
.hint{font-size:10px;opacity:.68}
button{min-height:36px;padding:0 11px;border-radius:8px;border:1px solid rgba(128,128,128,.3);background:#2c4a3e;color:#fff;font:600 12px system-ui,sans-serif;cursor:pointer;white-space:nowrap}
button.ghost{background:transparent;color:inherit}
</style></head><body>
<div class="row">
  <select id="cat" class="grow" aria-label="Category">
    <option value="length">Length</option>
    <option value="weight">Weight</option>
    <option value="temp">Temperature</option>
    <option value="data">Data</option>
    <option value="currency">Currency (offline rates)</option>
  </select>
  <button id="swapBtn" class="ghost" type="button">Swap</button>
</div>
<div class="row">
  <input id="val" class="grow" type="number" step="any" value="1" aria-label="Value to convert" style="font-variant-numeric:tabular-nums">
  <select id="from" aria-label="From unit"></select>
  <span>→</span>
  <select id="to" aria-label="To unit"></select>
</div>
<div class="out">
  <div style="min-width:0">
    <div class="hint" id="lbl">Converted value</div>
    <div class="big" id="res">0</div>
  </div>
  <button id="insBtn" type="button">Insert</button>
</div>
<div class="row" id="rateRow" style="display:none">
  <span class="hint">1 USD =</span>
  <input id="rateVal" type="number" step="any" style="width:92px" aria-label="Custom rate per USD">
  <span class="hint" id="rateUnit">EUR</span>
  <button id="saveRateBtn" class="ghost" type="button">Save rate</button>
</div>
<script>
const LINEAR={
  length:{m:1,km:1000,cm:0.01,mm:0.001,mi:1609.344,yd:0.9144,ft:0.3048,in:0.0254},
  weight:{kg:1,g:0.001,mg:0.000001,lb:0.45359237,oz:0.0283495231},
  data:{B:1,KB:1024,MB:1048576,GB:1073741824,TB:1099511627776}
};
let rates={USD:1,EUR:0.92,GBP:0.79,INR:84,JPY:152,CAD:1.39};
const catEl=document.getElementById('cat');
const valEl=document.getElementById('val');
const fromEl=document.getElementById('from');
const toEl=document.getElementById('to');
const resEl=document.getElementById('res');
const lblEl=document.getElementById('lbl');
const insBtn=document.getElementById('insBtn');
const rateRow=document.getElementById('rateRow');
const rateVal=document.getElementById('rateVal');
const rateUnit=document.getElementById('rateUnit');
function unitsFor(cat){return cat==='temp'?['C','F','K']:cat==='currency'?Object.keys(rates):Object.keys(LINEAR[cat]);}
function populate(){
  const us=unitsFor(catEl.value);
  fromEl.textContent='';toEl.textContent='';
  us.forEach(u=>{const o1=document.createElement('option');o1.value=u;o1.textContent=u;fromEl.appendChild(o1);const o2=document.createElement('option');o2.value=u;o2.textContent=u;toEl.appendChild(o2);});
  toEl.value=us[1]||us[0];
  rateRow.style.display=catEl.value==='currency'?'flex':'none';
  calc();
}
function convertTemp(v,f,t){
  let c=f==='C'?v:f==='F'?(v-32)*5/9:v-273.15;
  return t==='C'?c:t==='F'?c*9/5+32:c+273.15;
}
function calc(){
  const v=parseFloat(valEl.value);
  const f=fromEl.value,t=toEl.value,cat=catEl.value;
  if(Number.isNaN(v)){resEl.textContent='—';return;}
  let out=0;
  if(cat==='temp') out=convertTemp(v,f,t);
  else if(cat==='currency'){out=(v/(rates[f]||1))*(rates[t]||1);rateUnit.textContent=t;rateVal.value=rates[t];}
  else out=(v*LINEAR[cat][f])/LINEAR[cat][t];
  const fmt=Number(out.toPrecision(8)).toLocaleString('en-US',{maximumFractionDigits:6});
  resEl.textContent=fmt+' '+t;
  lblEl.textContent=v+' '+f+' =';
}
catEl.onchange=populate;valEl.oninput=calc;fromEl.onchange=calc;toEl.onchange=calc;
document.getElementById('swapBtn').onclick=()=>{const a=fromEl.value;fromEl.value=toEl.value;toEl.value=a;calc();};
document.getElementById('saveRateBtn').onclick=()=>{
  const k=toEl.value,rv=parseFloat(rateVal.value);
  if(k!=='USD' && rv>0){rates[k]=rv;parent.postMessage({type:'nx:storageSet',key:'fx-rates-v1',value:JSON.stringify(rates)},'*');calc();}
};
insBtn.onclick=()=>{parent.postMessage({type:'nx:insertText',text:lblEl.textContent+' '+resEl.textContent},'*');};
window.addEventListener('message',e=>{
  const d=e.data||{};
  if(d.type==='nx:theme'){document.body.style.color=d.textColor||'inherit';if(d.accent)insBtn.style.background=d.accent;}
  if(d.type==='nx:storageValue' && d.key==='fx-rates-v1' && typeof d.value==='string'){
    try{const p=JSON.parse(d.value);if(p&&typeof p==='object'){rates={...rates,...p,USD:1};calc();}}catch{}
  }
});
populate();
parent.postMessage({type:'nx:storageGet',key:'fx-rates-v1'},'*');
</script></body></html>`;

export const ADDITIONAL_PREBUILT_EXTENSIONS: AddonRecord[] = [
  {
    id: 'builtin-color-studio',
    name: 'Color Text Studio',
    version: 1,
    description: 'Pick swatches or any custom hex color, preview live highlights, and insert colored text straight into notes.',
    author: 'NOTESxFAST',
    builtIn: true,
    kind: 'widget',
    enabled: false,
    installedAt: 0,
    requestedPermissions: ['note:insert'],
    approvedPermissions: [],
    widgetTitle: 'Color Text Studio',
    widgetHeight: 230,
    widgetHtml: COLOR_STUDIO_HTML,
    counts: { themes: 0, posterTemplates: 0, quotes: 0, fonts: 0, toolbarLayouts: 0, widgets: 1 },
  },
  {
    id: 'builtin-habit-tracker',
    name: 'Quick Habit & Checklist Tracker',
    version: 1,
    description: 'Track daily habits with private offline streaks and insert a Markdown check-in summary into any note.',
    author: 'NOTESxFAST',
    builtIn: true,
    kind: 'widget',
    enabled: false,
    installedAt: 0,
    requestedPermissions: ['storage:widget', 'note:insert'],
    approvedPermissions: [],
    widgetTitle: 'Habit Tracker',
    widgetHeight: 240,
    widgetHtml: HABIT_TRACKER_HTML,
    counts: { themes: 0, posterTemplates: 0, quotes: 0, fonts: 0, toolbarLayouts: 0, widgets: 1 },
  },
  {
    id: 'builtin-date-formatter',
    name: 'Date & Timestamp Formatter',
    version: 1,
    description: 'Generate ISO dates, journal headings, week numbers, and Unix timestamps with one-tap insertion.',
    author: 'NOTESxFAST',
    builtIn: true,
    kind: 'widget',
    enabled: false,
    installedAt: 0,
    requestedPermissions: ['note:insert'],
    approvedPermissions: [],
    widgetTitle: 'Date Formatter',
    widgetHeight: 290,
    widgetHtml: DATE_FORMATTER_HTML,
    counts: { themes: 0, posterTemplates: 0, quotes: 0, fonts: 0, toolbarLayouts: 0, widgets: 1 },
  },
  {
    id: 'builtin-kanban-board',
    name: 'Kanban Mini Task Board',
    version: 1,
    description: 'Compact To Do / Doing / Done board saved locally with one-tap Markdown checklist export.',
    author: 'NOTESxFAST',
    builtIn: true,
    kind: 'widget',
    enabled: false,
    installedAt: 0,
    requestedPermissions: ['storage:widget', 'note:insert'],
    approvedPermissions: [],
    widgetTitle: 'Kanban Board',
    widgetHeight: 270,
    widgetHtml: KANBAN_BOARD_HTML,
    counts: { themes: 0, posterTemplates: 0, quotes: 0, fonts: 0, toolbarLayouts: 0, widgets: 1 },
  },
  {
    id: 'builtin-snippet-library',
    name: 'Snippet & Boilerplate Library',
    version: 1,
    description: 'Save reusable text or Markdown snippets privately, search instantly, and insert into any note.',
    author: 'NOTESxFAST',
    builtIn: true,
    kind: 'widget',
    enabled: false,
    installedAt: 0,
    requestedPermissions: ['storage:widget', 'note:insert'],
    approvedPermissions: [],
    widgetTitle: 'Snippet Library',
    widgetHeight: 290,
    widgetHtml: SNIPPET_LIBRARY_HTML,
    counts: { themes: 0, posterTemplates: 0, quotes: 0, fonts: 0, toolbarLayouts: 0, widgets: 1 },
  },
  {
    id: 'builtin-unit-converter',
    name: 'Unit & Currency Offline Converter',
    version: 1,
    description: 'Convert length, weight, temperature, data sizes, and editable offline currency rates without internet.',
    author: 'NOTESxFAST',
    builtIn: true,
    kind: 'widget',
    enabled: false,
    installedAt: 0,
    requestedPermissions: ['storage:widget', 'note:insert'],
    approvedPermissions: [],
    widgetTitle: 'Unit & Currency',
    widgetHeight: 210,
    widgetHtml: UNIT_CONVERTER_HTML,
    counts: { themes: 0, posterTemplates: 0, quotes: 0, fonts: 0, toolbarLayouts: 0, widgets: 1 },
  },
];
