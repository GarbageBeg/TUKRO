import type { AddonRecord, MarkdownTemplateDef } from '../types/settings';

const STATS_WIDGET_HTML = `<!doctype html>
<html><head><meta charset="utf-8"><style>
body{margin:0;padding:12px;font-family:system-ui,-apple-system,sans-serif;background:transparent;color:inherit}
.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.card{border:1px solid rgba(128,128,128,.28);border-radius:10px;padding:10px;text-align:center}
.num{font-size:20px;font-weight:700;font-variant-numeric:tabular-nums}
.lbl{font-size:11px;opacity:.7;margin-top:2px}
.meta{margin-top:10px;font-size:12px;opacity:.75;display:flex;justify-content:space-between}
</style></head><body>
<div class="grid">
  <div class="card"><div class="num" id="words">0</div><div class="lbl">Words</div></div>
  <div class="card"><div class="num" id="chars">0</div><div class="lbl">Chars</div></div>
  <div class="card"><div class="num" id="read">1m</div><div class="lbl">Read time</div></div>
</div>
<div class="meta"><span id="paras">0 paragraphs</span><span id="tasks">0 tasks</span></div>
<script>
function update(text){
  const clean=(text||'').trim();
  const words=clean?clean.split(/\\s+/).length:0;
  const chars=(text||'').length;
  const mins=Math.max(1,Math.ceil(words/200));
  const paras=clean?clean.split(/\\n\\s*\\n/).filter(Boolean).length:0;
  const done=(text.match(/^\\s*[-*]\\s\\[[xX]\\]\\s/gm)||[]).length;
  const open=(text.match(/^\\s*[-*]\\s\\[ \\]\\s/gm)||[]).length;
  document.getElementById('words').textContent=words;
  document.getElementById('chars').textContent=chars;
  document.getElementById('read').textContent=mins+'m';
  document.getElementById('paras').textContent=paras+' paragraph'+(paras===1?'':'s');
  document.getElementById('tasks').textContent=(done+open)+' task'+(done+open===1?'':'s')+(done?' ('+done+' done)':'');
}
window.addEventListener('message',e=>{
  const d=e.data||{};
  if(d.type==='nx:note') update(d.text||'');
  if(d.type==='nx:theme') document.body.style.color=d.textColor||'inherit';
});
parent.postMessage({type:'nx:requestNote'},'*');
</script></body></html>`;

const FOCUS_TIMER_HTML = `<!doctype html>
<html><head><meta charset="utf-8"><style>
body{margin:0;padding:12px;font-family:system-ui,-apple-system,sans-serif;background:transparent;color:inherit;text-align:center}
.time{font-size:34px;font-weight:700;font-variant-numeric:tabular-nums;letter-spacing:.02em;margin:6px 0 12px}
.row{display:flex;gap:8px;justify-content:center;flex-wrap:wrap}
button{min-height:40px;padding:0 14px;border-radius:10px;border:1px solid rgba(128,128,128,.35);background:transparent;color:inherit;font-size:13px;font-weight:600;cursor:pointer}
button.primary{background:#2c4a3e;color:#fff;border-color:#2c4a3e}
</style></head><body>
<div class="time" id="display">25:00</div>
<div class="row">
  <button class="primary" id="toggle">Start</button>
  <button id="reset">Reset</button>
  <button id="preset">5 min</button>
</div>
<script>
let secs=25*60, total=25*60, timer=null;
const disp=document.getElementById('display');
const tog=document.getElementById('toggle');
const pre=document.getElementById('preset');
function render(){
  const m=String(Math.floor(secs/60)).padStart(2,'0');
  const s=String(secs%60).padStart(2,'0');
  disp.textContent=m+':'+s;
}
tog.onclick=()=>{
  if(timer){clearInterval(timer);timer=null;tog.textContent='Start';return;}
  tog.textContent='Pause';
  timer=setInterval(()=>{
    if(secs>0){secs--;render();}
    else{clearInterval(timer);timer=null;tog.textContent='Done';}
  },1000);
};
document.getElementById('reset').onclick=()=>{clearInterval(timer);timer=null;secs=total;tog.textContent='Start';render();};
pre.onclick=()=>{clearInterval(timer);timer=null;total=total===25*60?5*60:25*60;secs=total;tog.textContent='Start';pre.textContent=total===25*60?'5 min':'25 min';render();};
window.addEventListener('message',e=>{
  const d=e.data||{};
  if(d.type==='nx:theme'){
    document.body.style.color=d.textColor||'inherit';
    if(d.accent){tog.style.background=d.accent;tog.style.borderColor=d.accent;}
  }
});
render();
</script></body></html>`;

const SCRATCHPAD_HTML = `<!doctype html>
<html><head><meta charset="utf-8"><style>
body{margin:0;padding:12px;font-family:system-ui,-apple-system,sans-serif;background:transparent;color:inherit}
textarea{width:100%;height:110px;box-sizing:border-box;border:1px solid rgba(128,128,128,.3);border-radius:10px;padding:10px;background:rgba(128,128,128,.06);color:inherit;font:13px/1.5 system-ui,sans-serif;resize:none;outline:none}
.row{display:flex;justify-content:space-between;align-items:center;margin-top:8px;gap:8px}
.msg{font-size:11px;opacity:.7}
button{min-height:38px;padding:0 12px;border-radius:8px;border:1px solid rgba(128,128,128,.35);background:transparent;color:inherit;font-size:12px;font-weight:600;cursor:pointer}
</style></head><body>
<textarea id="pad" placeholder="Temporary scratchpad saved privately for this widget…"></textarea>
<div class="row"><span class="msg" id="status">Saved locally</span><button id="insert">Insert into note</button></div>
<script>
const pad=document.getElementById('pad');
const status=document.getElementById('status');
let t=null;
pad.oninput=()=>{
  status.textContent='Saving…';
  clearTimeout(t);
  t=setTimeout(()=>{
    parent.postMessage({type:'nx:storageSet',key:'scratch',value:pad.value},'*');
    status.textContent='Saved locally';
  },400);
};
document.getElementById('insert').onclick=()=>{
  if(pad.value.trim()) parent.postMessage({type:'nx:insertText',text:pad.value},'*');
};
window.addEventListener('message',e=>{
  const d=e.data||{};
  if(d.type==='nx:storageValue' && d.key==='scratch' && typeof d.value==='string') pad.value=d.value;
  if(d.type==='nx:theme') document.body.style.color=d.textColor||'inherit';
});
parent.postMessage({type:'nx:storageGet',key:'scratch'},'*');
</script></body></html>`;

export const BUILTIN_MARKDOWN_TEMPLATES: MarkdownTemplateDef[] = [
  {
    id: 'tpl-meeting',
    name: 'Meeting Notes',
    description: 'Agenda, decisions, and action checklist',
    content: `## Meeting Notes\n\n- **Date:** \n- **Attendees:** \n\n### Agenda\n- \n\n### Key Decisions\n> \n\n### Action Items\n- [ ] \n- [ ] `,
  },
  {
    id: 'tpl-weekly',
    name: 'Weekly Review',
    description: 'Wins, lessons, and priorities for next week',
    content: `## Weekly Review\n\n### Wins\n- \n\n### What I Learned\n- \n\n### Next Week Priorities\n- [ ] \n- [ ] \n- [ ] `,
  },
  {
    id: 'tpl-book',
    name: 'Book Notes',
    description: 'Summary, favorite quote, and takeaways',
    content: `## Book Notes\n\n- **Title:** \n- **Author:** \n\n### Core Idea\n\n\n### Favorite Quote\n> \n\n### Takeaways\n1. \n2. `,
  },
];

export const PREBUILT_EXTENSIONS: AddonRecord[] = [
  {
    id: 'builtin-word-stats',
    name: 'Word & Reading Stats',
    version: 1,
    description: 'Live word count, character count, reading time, and task progress for the open note.',
    author: 'NOTESxFAST',
    builtIn: true,
    kind: 'widget',
    enabled: false,
    installedAt: 0,
    requestedPermissions: ['note:read'],
    approvedPermissions: [],
    widgetTitle: 'Word & Reading Stats',
    widgetHeight: 140,
    widgetHtml: STATS_WIDGET_HTML,
    counts: { themes: 0, posterTemplates: 0, quotes: 0, fonts: 0, toolbarLayouts: 0, widgets: 1 },
  },
  {
    id: 'builtin-focus-timer',
    name: 'Focus Timer',
    version: 1,
    description: 'Minimal offline 25 / 5 minute Pomodoro timer widget right inside any note.',
    author: 'NOTESxFAST',
    builtIn: true,
    kind: 'widget',
    enabled: false,
    installedAt: 0,
    requestedPermissions: [],
    approvedPermissions: [],
    widgetTitle: 'Focus Timer',
    widgetHeight: 132,
    widgetHtml: FOCUS_TIMER_HTML,
    counts: { themes: 0, posterTemplates: 0, quotes: 0, fonts: 0, toolbarLayouts: 0, widgets: 1 },
  },
  {
    id: 'builtin-scratchpad',
    name: 'Quick Scratchpad',
    version: 1,
    description: 'Private mini scratchpad with one-tap insert into the active note.',
    author: 'NOTESxFAST',
    builtIn: true,
    kind: 'widget',
    enabled: false,
    installedAt: 0,
    requestedPermissions: ['storage:widget', 'note:insert'],
    approvedPermissions: [],
    widgetTitle: 'Quick Scratchpad',
    widgetHeight: 185,
    widgetHtml: SCRATCHPAD_HTML,
    counts: { themes: 0, posterTemplates: 0, quotes: 0, fonts: 0, toolbarLayouts: 0, widgets: 1 },
  },
  {
    id: 'builtin-markdown-templates',
    name: 'Markdown Template Pack',
    version: 1,
    description: 'Adds Meeting Notes, Weekly Review, and Book Notes templates to your note toolbar.',
    author: 'NOTESxFAST',
    builtIn: true,
    kind: 'data',
    enabled: true,
    installedAt: 0,
    requestedPermissions: [],
    approvedPermissions: [],
    markdownTemplates: BUILTIN_MARKDOWN_TEMPLATES,
    counts: {
      themes: 0,
      posterTemplates: 0,
      quotes: 0,
      fonts: 0,
      toolbarLayouts: 0,
      markdownTemplates: BUILTIN_MARKDOWN_TEMPLATES.length,
    },
  },
];

export const STARTER_EXTENSION_EXAMPLE_JSON = JSON.stringify(
  {
    format: 'notesxfast-addon',
    version: 1,
    id: 'my-hello-widget',
    name: 'My Greeting Widget',
    description: 'Counts characters and inserts a timestamped line into the active note.',
    author: 'You',
    kind: 'widget',
    permissions: ['note:read', 'note:insert', 'storage:widget'],
    widget: {
      title: 'Greeting Helper',
      height: 150,
      html: `<!doctype html>
<html><body style="font-family:system-ui;padding:12px;margin:0;color:inherit">
  <div id="info" style="font-size:13px;margin-bottom:10px">Ready!</div>
  <button id="btn" style="padding:8px 14px;border-radius:8px;border:1px solid #888;background:transparent;color:inherit;cursor:pointer">
    Insert timestamp
  </button>
  <script>
    window.addEventListener('message', (e) => {
      if (e.data && e.data.type === 'nx:note') {
        document.getElementById('info').textContent = 'Note length: ' + (e.data.text || '').length + ' chars';
      }
      if (e.data && e.data.type === 'nx:theme') {
        document.body.style.color = e.data.textColor || 'inherit';
      }
    });
    document.getElementById('btn').onclick = () => {
      parent.postMessage({ type: 'nx:insertText', text: '**Updated:** ' + new Date().toLocaleString() }, '*');
    };
    parent.postMessage({ type: 'nx:requestNote' }, '*');
  </script>
</body></html>`,
    },
  },
  null,
  2,
);
