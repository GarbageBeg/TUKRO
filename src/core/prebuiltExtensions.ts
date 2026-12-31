import type { AddonRecord, MarkdownTemplateDef } from '../types/settings';
import { ADDITIONAL_PREBUILT_EXTENSIONS } from './newExtensions';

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

const QUICK_MATH_HTML = `<!doctype html>
<html><head><meta charset="utf-8"><style>
*{box-sizing:border-box}
body{margin:0;padding:12px;font-family:system-ui,-apple-system,sans-serif;background:transparent;color:inherit;display:flex;flex-direction:column;height:100vh;gap:8px;overflow:hidden}
.expr-wrap{display:flex;gap:6px;align-items:stretch}
.expr-input{flex:1;min-width:0;min-height:44px;border:1px solid rgba(128,128,128,.36);border-radius:10px;padding:0 12px;background:rgba(128,128,128,.07);color:inherit;font:600 16px/1.2 system-ui,-apple-system,sans-serif;font-variant-numeric:tabular-nums;outline:none}
.expr-input:focus{border-color:#2c4a3e}
.btn{min-height:42px;padding:0 12px;border-radius:10px;border:1px solid rgba(128,128,128,.34);background:rgba(128,128,128,.08);color:inherit;font:600 12px/1 system-ui,sans-serif;cursor:pointer;white-space:nowrap}
.btn.primary{background:#2c4a3e;border-color:#2c4a3e;color:#fff}
.answer-bar{min-height:36px;padding:6px 10px;border-radius:8px;border:1px solid rgba(128,128,128,.22);background:rgba(128,128,128,.05);display:flex;align-items:center;justify-content:space-between;gap:8px;font-variant-numeric:tabular-nums}
.ans-val{font-size:18px;font-weight:700;word-break:break-all}
.ans-hint{font-size:11px;opacity:.68}
.err{color:#dc2626;font-size:12px}
.ops{display:grid;grid-template-columns:repeat(6,1fr);gap:5px}
.ops button{min-height:36px;border-radius:8px;border:1px solid rgba(128,128,128,.26);background:rgba(128,128,128,.05);color:inherit;font:600 13px/1 system-ui,sans-serif;cursor:pointer}
.tape{flex:1;min-height:44px;overflow-y:auto;border-top:1px solid rgba(128,128,128,.2);padding-top:6px;display:flex;flex-direction:column;gap:4px}
.row{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:4px 6px;border-radius:6px;font-size:12px;font-variant-numeric:tabular-nums;background:rgba(128,128,128,.04)}
.row-text{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.row-actions{display:flex;gap:4px;flex-shrink:0}
.mini{min-height:28px;padding:0 8px;border-radius:6px;border:1px solid rgba(128,128,128,.28);background:transparent;color:inherit;font-size:11px;cursor:pointer}
.auto-toggle{display:flex;align-items:center;gap:6px;font-size:11px;opacity:.82;cursor:pointer;user-select:none}
.auto-toggle input{accent-color:#2c4a3e;width:14px;height:14px;cursor:pointer}
.empty{font-size:11px;opacity:.6;text-align:center;padding:8px 0}
</style></head><body>
<div class="expr-wrap">
  <input id="expr" class="expr-input" type="text" inputmode="text" placeholder="Type e.g. 107 × 89 =" autocomplete="off" aria-label="Math expression">
  <button id="saveBtn" class="btn primary" type="button" title="Save to tape">Save</button>
</div>
<div class="answer-bar" id="ansBar">
  <div style="min-width:0">
    <div class="ans-hint" id="ansLabel">Type = to auto-insert answer</div>
    <div class="ans-val" id="ansVal"></div>
  </div>
  <div style="display:flex;align-items:center;gap:8px;flex-shrink:0">
    <label class="auto-toggle" title="Automatically insert completed equation into the active note">
      <input id="autoInsertChk" type="checkbox" checked>
      <span>Auto-insert</span>
    </label>
    <button id="insertBtn" class="btn" type="button" disabled>Insert</button>
  </div>
</div>
<div class="ops">
  <button type="button" data-ins="+">+</button>
  <button type="button" data-ins=" − ">−</button>
  <button type="button" data-ins=" × ">×</button>
  <button type="button" data-ins=" ÷ ">÷</button>
  <button type="button" data-ins="^">^</button>
  <button type="button" data-ins="=">=</button>
  <button type="button" data-ins="(">(</button>
  <button type="button" data-ins=")">)</button>
  <button type="button" data-ins="sqrt(">√</button>
  <button type="button" data-ins="%">%</button>
  <button type="button" id="bkspBtn">⌫</button>
  <button type="button" id="clearExprBtn">C</button>
</div>
<div class="tape" id="tape"><div class="empty">No saved calculations yet.</div></div>
<script>
// Safe recursive-descent arithmetic evaluator (zero eval / zero Function constructor).
function tokenize(src){
  const s = String(src || '')
    .replace(/[×✕·]/g, '*')
    .replace(/÷/g, '/')
    .replace(/[−–—]/g, '-')
    .replace(/π/g, 'pi')
    .replace(/,/g, '');
  const tokens = [];
  let i = 0;
  while(i < s.length){
    const ch = s[i];
    if(/\\s/.test(ch)){ i++; continue; }
    if(/[0-9.]/.test(ch)){
      let num = '';
      let dots = 0;
      while(i < s.length && /[0-9.]/.test(s[i])){
        if(s[i] === '.'){ dots++; if(dots > 1) throw new Error('Invalid number'); }
        num += s[i++];
      }
      if(num === '.') throw new Error('Invalid number');
      tokens.push({ t: 'num', v: parseFloat(num) });
      continue;
    }
    if(/[a-zA-Z]/.test(ch)){
      let id = '';
      while(i < s.length && /[a-zA-Z]/.test(s[i])) id += s[i++].toLowerCase();
      tokens.push({ t: 'id', v: id });
      continue;
    }
    if('+-*/^()%'.includes(ch)){
      tokens.push({ t: 'op', v: ch });
      i++;
      continue;
    }
    throw new Error('Unsupported symbol: ' + ch);
  }
  return tokens;
}

const FNS = {
  sqrt: Math.sqrt,
  abs: Math.abs,
  round: Math.round,
  floor: Math.floor,
  ceil: Math.ceil,
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  log: Math.log10,
  ln: Math.log,
};

function evalMath(raw){
  const tokens = tokenize(raw);
  if(tokens.length === 0) return null;
  let pos = 0;
  const peek = () => tokens[pos];
  const take = () => tokens[pos++];

  function parseExpr(){
    let left = parseTerm();
    while(peek() && peek().t === 'op' && (peek().v === '+' || peek().v === '-')){
      const op = take().v;
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  function parseTerm(){
    let left = parsePower();
    while(peek()){
      const p = peek();
      if(p.t === 'op' && (p.v === '*' || p.v === '/')){
        const op = take().v;
        const right = parsePower();
        if(op === '/'){
          if(right === 0) throw new Error('Division by zero');
          left = left / right;
        } else {
          left = left * right;
        }
      } else if(p.t === 'op' && p.v === '(' || p.t === 'id'){
        left = left * parsePower();
      } else {
        break;
      }
    }
    return left;
  }

  function parsePower(){
    const base = parseUnary();
    if(peek() && peek().t === 'op' && peek().v === '^'){
      take();
      const exp = parsePower();
      return Math.pow(base, exp);
    }
    return base;
  }

  function parseUnary(){
    if(peek() && peek().t === 'op' && peek().v === '+'){ take(); return parseUnary(); }
    if(peek() && peek().t === 'op' && peek().v === '-'){ take(); return -parseUnary(); }
    return parsePostfix();
  }

  function parsePostfix(){
    let val = parsePrimary();
    while(peek() && peek().t === 'op' && peek().v === '%'){
      take();
      val = val / 100;
    }
    return val;
  }

  function parsePrimary(){
    const tok = peek();
    if(!tok) throw new Error('Incomplete expression');
    if(tok.t === 'num'){ take(); return tok.v; }
    if(tok.t === 'id'){
      take();
      if(tok.v === 'pi') return Math.PI;
      if(tok.v === 'e') return Math.E;
      if(Object.prototype.hasOwnProperty.call(FNS, tok.v)){
        if(!peek() || peek().t !== 'op' || peek().v !== '(') throw new Error('Expected ( after ' + tok.v);
        take();
        const arg = parseExpr();
        if(!peek() || peek().t !== 'op' || peek().v !== ')') throw new Error('Missing )');
        take();
        return FNS[tok.v](arg);
      }
      throw new Error('Unknown name: ' + tok.v);
    }
    if(tok.t === 'op' && tok.v === '('){
      take();
      const val = parseExpr();
      if(!peek() || peek().t !== 'op' || peek().v !== ')') throw new Error('Missing )');
      take();
      return val;
    }
    throw new Error('Unexpected token');
  }

  const res = parseExpr();
  if(pos < tokens.length) throw new Error('Invalid syntax');
  if(!Number.isFinite(res)) throw new Error('Result is not finite');
  return res;
}

function fmt(n){
  const clean = Number(n.toPrecision(12));
  return clean.toLocaleString('en-US', { maximumFractionDigits: 10 });
}

const exprInput = document.getElementById('expr');
const ansLabel = document.getElementById('ansLabel');
const ansVal = document.getElementById('ansVal');
const insertBtn = document.getElementById('insertBtn');
const saveBtn = document.getElementById('saveBtn');
const tapeEl = document.getElementById('tape');

const autoInsertChk = document.getElementById('autoInsertChk');
let accentColor = '#2c4a3e';
let lastFormatted = '';
let lastExprClean = '';
let lastInputLen = 0;
let lastAutoEntry = '';
let history = [];

function renderTape(){
  tapeEl.textContent = '';
  if(!history.length){
    const d = document.createElement('div');
    d.className = 'empty';
    d.textContent = 'No saved calculations yet.';
    tapeEl.appendChild(d);
    return;
  }
  history.slice(0, 20).forEach((item, idx) => {
    const row = document.createElement('div');
    row.className = 'row';
    const txt = document.createElement('span');
    txt.className = 'row-text';
    txt.textContent = item;
    const actions = document.createElement('div');
    actions.className = 'row-actions';
    const ins = document.createElement('button');
    ins.className = 'mini';
    ins.type = 'button';
    ins.textContent = 'Insert';
    ins.onclick = () => parent.postMessage({ type: 'nx:insertText', text: item }, '*');
    const del = document.createElement('button');
    del.className = 'mini';
    del.type = 'button';
    del.textContent = '×';
    del.setAttribute('aria-label', 'Delete calculation');
    del.onclick = () => {
      history.splice(idx, 1);
      persistTape();
      renderTape();
    };
    actions.appendChild(ins);
    actions.appendChild(del);
    row.appendChild(txt);
    row.appendChild(actions);
    tapeEl.appendChild(row);
  });
}

function persistTape(){
  parent.postMessage({ type: 'nx:storageSet', key: 'math-tape', value: JSON.stringify(history.slice(0, 30)) }, '*');
}

function pushTapeEntry(entry){
  if(history[0] !== entry){
    history.unshift(entry);
    history = history.slice(0, 30);
    persistTape();
    renderTape();
  }
}

function evaluateCurrent(allowAutoFill){
  const raw = exprInput.value;
  const grewByEq = allowAutoFill && raw.length >= lastInputLen && raw.trimEnd().endsWith('=');
  lastInputLen = raw.length;
  const trimmed = raw.trim();
  if(!trimmed){
    ansLabel.textContent = 'Type = to auto-insert answer';
    ansLabel.className = 'ans-hint';
    ansVal.textContent = '';
    insertBtn.disabled = true;
    lastFormatted = '';
    lastExprClean = '';
    lastAutoEntry = '';
    return;
  }
  const eqIdx = trimmed.indexOf('=');
  if(eqIdx === -1){
    ansLabel.textContent = 'Type = at the end to auto-insert answer';
    ansLabel.className = 'ans-hint';
    ansVal.textContent = '';
    insertBtn.disabled = true;
    lastFormatted = '';
    lastExprClean = '';
    lastAutoEntry = '';
    return;
  }
  const cleanExpr = trimmed.slice(0, eqIdx).trim();
  const afterEq = trimmed.slice(eqIdx + 1).trim();
  if(!cleanExpr){
    ansLabel.textContent = 'Enter an expression before =';
    ansLabel.className = 'err';
    ansVal.textContent = '';
    insertBtn.disabled = true;
    return;
  }
  // If user already has a solved answer after '=', keep it displayed without overwriting edits.
  if(afterEq && !grewByEq){
    try{
      const val = evalMath(cleanExpr);
      if(val !== null){
        const formatted = fmt(val);
        lastExprClean = cleanExpr;
        lastFormatted = formatted;
        ansLabel.textContent = cleanExpr + ' =';
        ansLabel.className = 'ans-hint';
        ansVal.textContent = formatted;
        insertBtn.disabled = false;
      }
    }catch{}
    return;
  }
  try{
    const val = evalMath(cleanExpr);
    if(val === null) return;
    const formatted = fmt(val);
    const entry = cleanExpr + ' = ' + formatted;
    lastExprClean = cleanExpr;
    lastFormatted = formatted;
    ansLabel.textContent = cleanExpr + ' =';
    ansLabel.className = 'ans-hint';
    ansVal.textContent = formatted;
    insertBtn.disabled = false;

    if(grewByEq){
      exprInput.value = entry;
      lastInputLen = entry.length;
      try { exprInput.setSelectionRange(entry.length, entry.length); } catch {}
      pushTapeEntry(entry);
      if(autoInsertChk.checked && lastAutoEntry !== entry){
        lastAutoEntry = entry;
        parent.postMessage({ type: 'nx:insertText', text: entry }, '*');
      }
    }
  }catch(err){
    lastFormatted = '';
    lastExprClean = '';
    ansLabel.textContent = err && err.message ? err.message : 'Invalid expression';
    ansLabel.className = 'err';
    ansVal.textContent = '';
    insertBtn.disabled = true;
  }
}

function commitToTape(){
  let raw = exprInput.value.trim();
  if(!raw) return;
  if(!raw.includes('=')){
    exprInput.value = raw + ' =';
    lastInputLen = raw.length;
  }
  evaluateCurrent(true);
  if(!lastFormatted || !lastExprClean) return;
  const entry = lastExprClean + ' = ' + lastFormatted;
  pushTapeEntry(entry);
}

exprInput.addEventListener('input', () => evaluateCurrent(true));
exprInput.addEventListener('keydown', (e) => {
  if(e.key === 'Enter'){
    e.preventDefault();
    commitToTape();
  }
});
saveBtn.addEventListener('click', commitToTape);
insertBtn.addEventListener('click', () => {
  if(!lastFormatted || !lastExprClean) return;
  parent.postMessage({ type: 'nx:insertText', text: lastExprClean + ' = ' + lastFormatted }, '*');
});

document.querySelectorAll('[data-ins]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const ins = btn.getAttribute('data-ins') || '';
    const start = exprInput.selectionStart ?? exprInput.value.length;
    const end = exprInput.selectionEnd ?? exprInput.value.length;
    const cur = exprInput.value;
    exprInput.value = cur.slice(0, start) + ins + cur.slice(end);
    const nextPos = start + ins.length;
    exprInput.focus();
    try { exprInput.setSelectionRange(nextPos, nextPos); } catch {}
    evaluateCurrent(ins.trim() === '=');
  });
});

document.getElementById('bkspBtn').addEventListener('click', () => {
  const cur = exprInput.value;
  exprInput.value = cur.slice(0, -1);
  exprInput.focus();
  evaluateCurrent(false);
});

document.getElementById('clearExprBtn').addEventListener('click', () => {
  exprInput.value = '';
  lastAutoEntry = '';
  lastInputLen = 0;
  exprInput.focus();
  evaluateCurrent(false);
});

window.addEventListener('message', (e) => {
  const d = e.data || {};
  if(d.type === 'nx:theme'){
    document.body.style.color = d.textColor || 'inherit';
    if(d.accent){
      accentColor = d.accent;
      saveBtn.style.background = accentColor;
      saveBtn.style.borderColor = accentColor;
      autoInsertChk.style.accentColor = accentColor;
    }
  }
  if(d.type === 'nx:storageValue' && d.key === 'math-tape' && typeof d.value === 'string'){
    try{
      const parsed = JSON.parse(d.value);
      if(Array.isArray(parsed)){
        history = parsed.filter((x) => typeof x === 'string').slice(0, 30);
        renderTape();
      }
    }catch{}
  }
});

parent.postMessage({ type: 'nx:storageGet', key: 'math-tape' }, '*');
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
    id: 'builtin-quick-math',
    name: 'Quick Math Pad',
    version: 1,
    description: 'Auto-evaluates expressions like 104 × 27 = the moment you add "=", saves a local tape, and inserts answers into notes.',
    author: 'NOTESxFAST',
    builtIn: true,
    kind: 'widget',
    enabled: false,
    installedAt: 0,
    requestedPermissions: ['storage:widget', 'note:insert'],
    approvedPermissions: [],
    widgetTitle: 'Quick Math Pad',
    widgetHeight: 320,
    widgetHtml: QUICK_MATH_HTML,
    counts: { themes: 0, posterTemplates: 0, quotes: 0, fonts: 0, toolbarLayouts: 0, widgets: 1 },
  },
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
  {
    id: 'music-lyrics-player',
    name: 'Music & Lyrics',
    version: 1,
    description:
      'Compact customizable player bar that docks above the on-screen keyboard, with synced LRC lyrics, tap-to-seek, Media Session controls, local playlists, and optional LRCLIB lookup.',
    author: 'NOTESxFAST',
    builtIn: true,
    kind: 'widget',
    enabled: false,
    installedAt: 0,
    requestedPermissions: ['audio:playback', 'storage:local'],
    approvedPermissions: [],
    widgetTitle: 'Music & Lyrics',
    widgetHeight: 168,
    counts: { themes: 0, posterTemplates: 0, quotes: 0, fonts: 0, toolbarLayouts: 0, widgets: 1 },
  },
  ...ADDITIONAL_PREBUILT_EXTENSIONS,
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
