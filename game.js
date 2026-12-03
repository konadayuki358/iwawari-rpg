import { newGame, settle, maxHp, numberText, durationText, makeCode, readCode } from './js/engine.js';
import { LocalSave, withSession } from './js/storage.js';
import { StoneSound } from './js/sound.js';
import { clearEffects, fist, shatter } from './js/effects.js';

const $ = id => document.getElementById(id);
const shell = $('shell'), game = $('game'), sleepScreen = $('sleep'), cover = $('modal-cover');
const training = $('training'), idle = $('idle'), front = document.querySelector('.golem');
const queue = document.querySelector('.queue'), arm = document.querySelector('.hero .arm');
const audio = new StoneSound(), saves = new LocalSave();
const firstSounds = new Map();
const tabs = {training:$('tab-training'),idle:$('tab-idle')};
const labels = ['累計タップ回数','攻撃力','与えたダメージ','砕いたゴーレムの数'];
const ASLEEP_AFTER = 180000, AUTOSAVE = 5000;
let state = null, active = false, sleeping = false, session = null;
let clockAt, clockMono, lastInput, lastSave, timer, paintFrame, warningTimer;
let importState, awayResult, writeFailed = false, volatile = false;
const dialogs = [];
const mono = () => Math.floor(performance.now());

function statGroup(el) {
  const fields = labels.map(label => {
    const cell = document.createElement('div'), name = document.createElement('span'), value = document.createElement('strong');
    cell.className = 'stat'; name.textContent = label; value.className = 'stat-value';
    cell.append(name,value); el.append(cell);
    return value;
  });
  return {el,fields};
}
const idleStats = statGroup($('idle-stats')), sleepStats = statGroup($('sleep-stats'));

function setText(el, value) { if (el.textContent !== value) el.textContent = value; }
function digits(el,n,name='--digits') {
  const s = String(Math.max(1,n));
  if (el.style.getPropertyValue(name) !== s) el.style.setProperty(name,s);
}
function paintStats(group) {
  const taps = numberText(state.taps);
  const values = [taps,taps,numberText(state.damage),numberText(state.kills)];
  const longest = Math.max(...values.map(v=>v.length));
  digits(group.el,longest);
  group.el.classList.toggle('many-digits',longest > 34);
  values.forEach((v,i) => setText(group.fields[i],v));
}
function paint() {
  if (!active) return;
  if (sleeping) { paintStats(sleepStats); return; }
  if (state.tab === 'training') {
    const power = numberText(state.taps);
    setText($('power-number'),power);
    digits($('power-number'),power.length);
    $('power-number').classList.toggle('many-digits',power.length > 34);
    return;
  }
  paintStats(idleStats);
  const total = maxHp(state.kills), hp = numberText(state.hp), maximum = numberText(total);
  setText($('enemy-hp'),hp); setText($('enemy-max'),maximum);
  digits(document.querySelector('.hp-text'),hp.length+maximum.length+3);
  const ratio = Number(state.hp * 10000n / total)/10000;
  $('hp-fill').style.transform = 'scaleX('+ratio+')';
  const meter = $('hp-fill').parentNode;
  meter.setAttribute('aria-valuenow', String(Math.round(ratio*100)));
  meter.setAttribute('aria-valuetext',hp + ' / ' + maximum);
  const stage = Number(4n*(total-state.hp)/total);
  const src = './art/golem-'+stage+'.png';
  if (front.getAttribute('src') !== src) front.setAttribute('src',src);
}
function paintSoon() {
  if (paintFrame) return;
  paintFrame = requestAnimationFrame(() => { paintFrame = 0; paint(); });
}
function paintSettings() {
  const toggle = $('sound-toggle');
  toggle.setAttribute('aria-checked',String(state.sound));
  toggle.querySelector('span').textContent = state.sound ? 'ON' : 'OFF';
  $('volume').value = state.volume;
  $('volume-read').textContent = state.volume+'%';
  audio.settings(state.sound,state.volume);
}
function displayTab(name) {
  state.tab = name;
  training.hidden = name !== 'training'; idle.hidden = name !== 'idle';
  for (const [key,button] of Object.entries(tabs)) {
    button.classList.toggle('is-current',key === name);
    if (key === name) button.setAttribute('aria-current','page');
    else button.removeAttribute('aria-current');
  }
  paint();
}
function notice(message) {
  const el = $('notice');
  el.textContent = message; el.hidden = false;
  clearTimeout(warningTimer);
  warningTimer = setTimeout(() => { el.hidden = true; },6500);
}
function currentDialog() { return dialogs.at(-1)?.panel; }
function syncLayers() {
  const current = currentDialog();
  for (const panel of cover.querySelectorAll('.panel')) panel.hidden = panel !== current;
  cover.hidden = !current || sleeping || !active;
  game.inert = !active || sleeping || Boolean(current);
  sleepScreen.hidden = !sleeping || !active;
  document.body.classList.toggle('asleep',sleeping && active);
}
function showDialog(id) {
  const panel = $(id);
  if (currentDialog() === panel) return;
  dialogs.push({panel,returnTo:document.activeElement});
  syncLayers();
  panel.focus({preventScroll:true});
}
function closeDialog(animate = true) {
  const entry = dialogs.pop();
  if (!entry) return;
  if (animate) {
    shatter(entry.panel,'panel');
    audio.play('ui');
  }
  if (entry.panel.id === 'result') awayResult = null;
  if (entry.panel.id === 'confirm') importState = null;
  syncLayers();
  if (entry.returnTo?.isConnected && !entry.returnTo.closest('[hidden]')) entry.returnTo.focus?.({preventScroll:true});
  else currentDialog()?.focus({preventScroll:true});
}
function clearDialogs() {
  dialogs.length = 0; awayResult = null; importState = null;
  syncLayers();
}
function offlineReport(outcome) {
  if (outcome.elapsed < 10000) return;
  if (awayResult && currentDialog() === $('result')) {
    awayResult.elapsed += outcome.elapsed;
    awayResult.damage += outcome.damage;
    awayResult.kills += outcome.kills;
  } else awayResult = {...outcome};
  const values = [durationText(awayResult.elapsed),'+'+numberText(awayResult.damage),'+'+numberText(awayResult.kills)];
  digits($('result-stats'),Math.max(...values.map(s=>s.length)), '--result-digits');
  ['result-time','result-damage','result-kills'].forEach((id,i) => setText($(id),values[i]));
  showDialog('result');
}
function resetClock() { clockAt = state.at; clockMono = mono(); }
function attackFeedback(result) {
  if (!result.hits || sleeping || document.hidden) return;
  audio.play('hit');
  if (result.kills) audio.play('golem');
  if (state.tab !== 'idle' || currentDialog() || !arm.animate) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  arm.animate([{transform:'rotate(12deg)'},{transform:'translateX(23%) rotate(-13deg)',offset:.36},{transform:'none'}],
    {duration:reduced?90:185,easing:'ease-out'});
  if (result.kills) {
    shatter(front,'golem');
    const gap = front.getBoundingClientRect().width;
    queue.animate([{transform:'translateX('+gap+'px)'},{transform:'none'}],{duration:reduced?100:210,easing:'ease-out'});
  } else {
    front.animate([{transform:'translateX(0)'},{transform:'translateX(4%) rotate(2deg)',offset:.3},{transform:'none'}],
      {duration:140,easing:'ease-out'});
  }
}
function advanceLive(feedback=true) {
  const t = mono();
  // While visible, a wall-clock rollback cannot stop combat. While away, the saved
  // high-water mark prevents replaying time that has already been accounted for.
  const next = Math.max(Date.now(), clockAt + t-clockMono);
  const result = settle(state,next);
  clockAt = state.at; clockMono = t;
  if (feedback) attackFeedback(result);
  return result;
}
function saveNow(explicit = false) {
  const success = !volatile && saves.write(state,explicit);
  if (!success && !writeFailed && !saves.protected) notice('自動セーブができません。引き継ぎコードで記録を保管してください。');
  writeFailed = !success;
  lastSave = mono();
  return success;
}
function enterSleep() {
  sleeping = true;
  clearDialogs();
  $('notice').hidden = true;
  clearEffects();
  for (const el of [front,arm,queue]) el.getAnimations?.().forEach(a => a.cancel());
  if (paintFrame) cancelAnimationFrame(paintFrame);
  paintFrame = 0;
  audio.silence(true);
  syncLayers();
  paint();
  sleepScreen.focus({preventScroll:true});
}
function wake() {
  shatter(sleepScreen,'screen');
  sleeping = false;
  syncLayers(); paint();
  audio.silence(false);
}
function schedule() {
  clearTimeout(timer);
  if (!active || document.hidden) return;
  const t = mono();
  const next = sleeping ? 1000 : Math.min(500-state.remainder,ASLEEP_AFTER-(t-lastInput));
  timer = setTimeout(step,Math.max(1,Math.min(next,AUTOSAVE-(t-lastSave))));
}
function step() {
  if (!active || document.hidden) return;
  const t = mono(), dueForSleep = !sleeping && t-lastInput >= ASLEEP_AFTER;
  const result = advanceLive(!dueForSleep);
  if (dueForSleep) enterSleep();
  else if ((sleeping || state.tab === 'idle') && result.hits) paint();
  if (t-lastSave >= AUTOSAVE) saveNow();
  schedule();
}

function begin(job, memoryOnly) {
  if (job !== session || document.hidden) return;
  volatile = Boolean(memoryOnly);
  const existing = (writeFailed || volatile) && state ? {state} : saves.read();
  state = existing.state || newGame();
  const absence = settle(state,Date.now());
  resetClock();
  active = true; sleeping = false;
  $('waiting').hidden = true;
  lastInput = mono();
  audio.silence(false);
  paintSettings(); displayTab(state.tab); syncLayers();
  saveNow();
  if (existing.warning) notice(existing.warning);
  if (existing.state) offlineReport(absence);
  schedule();
}
function acquire() {
  if (session || document.hidden) return;
  const job = {controller:new AbortController(),release:null};
  session = job; syncLayers();
  const showWaiting = setTimeout(() => { if (session === job && !active) $('waiting').hidden = false; },180);
  withSession(job.controller.signal, memoryOnly => new Promise(resolve => {
    job.release = resolve;
    if (session !== job || document.hidden) { resolve(); return; }
    begin(job,memoryOnly);
  }), () => {
    if (session === job) { pause(false); acquire(); }
  }).catch(err => {
    if (err.name !== 'AbortError' && session === job) {
      $('waiting').hidden = true;
      notice('記録を開けませんでした。画面を開き直してください。');
    }
  }).finally(() => { clearTimeout(showWaiting); if (session === job) session = null; });
}
function pause(persist=true) {
  if (!session) return;
  const job = session;
  if (active && persist) { advanceLive(false); saveNow(); }
  active = false; sleeping = false;
  clearTimeout(timer); cancelAnimationFrame(paintFrame); paintFrame = 0;
  clearEffects(); audio.silence(true);
  firstSounds.clear();
  job.controller.abort(); job.release?.();
  session = null; $('waiting').hidden = true; syncLayers();
}
document.addEventListener('visibilitychange',() => document.hidden ? pause() : acquire());
window.addEventListener('pagehide',() => pause());
window.addEventListener('pageshow',acquire);
document.addEventListener('freeze',() => pause());
document.addEventListener('resume',acquire);

function isTransfer(el) {
  return currentDialog()?.hasAttribute('data-transfer') || el.closest?.('[data-transfer]');
}
function tapSound(event, name) {
  const unlocked = audio.unlock();
  if (!state.sound || !state.volume) return;
  if (audio.context?.state === 'running' && audio.buffers.has(name)) {
    audio.play(name);
  } else if (event.pointerType === 'mouse') {
    const start = performance.now();
    unlocked.then(() => { if (active && performance.now()-start < 300) audio.play(name); });
  } else {
    // On touch screens the browser can unlock audio only when the finger is lifted.
    firstSounds.set(event.pointerId, name);
  }
}
document.addEventListener('pointerdown', event => {
  if (!active || document.hidden || !shell.contains(event.target) || event.button !== 0) return;
  lastInput = mono();
  if (isTransfer(event.target) && !sleeping) return;
  advanceLive();
  state.taps += 1n;
  if (sleeping) {
    event.preventDefault(); event.stopPropagation();
    wake(); tapSound(event,'wake'); schedule(); return;
  }
  if (!currentDialog() && training.contains(event.target)) {
    fist(event.clientX,event.clientY);
    tapSound(event,'hit');
  } else audio.unlock();
  paintSoon();
}, {capture:true,passive:false});
document.addEventListener('pointerup', event => {
  const name = firstSounds.get(event.pointerId);
  firstSounds.delete(event.pointerId);
  if (!active || sleeping || event.pointerType === 'mouse' || (!shell.contains(event.target) && !name)) return;
  const start = performance.now();
  audio.unlock().then(() => { if (name && active && performance.now()-start < 300) audio.play(name); });
}, true);
document.addEventListener('pointercancel', event => firstSounds.delete(event.pointerId), true);
document.addEventListener('contextmenu', e => { if (shell.contains(e.target) && !isTransfer(e.target)) e.preventDefault(); });
document.addEventListener('dragstart', e => { if (shell.contains(e.target) && !isTransfer(e.target)) e.preventDefault(); });
document.addEventListener('keydown', e => {
  if (!active) return;
  lastInput = mono();
  if (sleeping && (e.key === 'Enter' || e.key === ' ')) {
    e.preventDefault();
    wake();
    audio.unlock().then(() => audio.play('wake'));
    schedule();
    return;
  }
  const dialog = currentDialog();
  if (!dialog || sleeping) return;
  if (e.key === 'Escape') { e.preventDefault(); closeDialog(); }
  if (e.key === 'Tab') {
    const items = [...dialog.querySelectorAll('button,input,textarea')].filter(el => !el.disabled && el.getClientRects().length);
    if (!items.length) return;
    const target = e.shiftKey ? items.at(-1) : items[0];
    if (document.activeElement === dialog && e.shiftKey || document.activeElement === (e.shiftKey?items[0]:items.at(-1))) {
      e.preventDefault(); target.focus();
    }
  }
});
for (const [name,button] of Object.entries(tabs)) button.addEventListener('click',() => {
  if (!active || sleeping || currentDialog()) return;
  shatter(button); audio.play('ui'); displayTab(name);
});
$('options-open').addEventListener('click',() => {
  if (!active || sleeping || currentDialog()) return;
  shatter($('options-open')); audio.play('ui'); showDialog('options');
});
cover.addEventListener('click', e => {
  if (e.target === cover || e.target.closest('[data-back]')) closeDialog();
});
$('sound-toggle').addEventListener('click',() => {
  state.sound = !state.sound; paintSettings();
  if (state.sound) audio.unlock().then(() => audio.play('ui'));
});
$('volume').addEventListener('input',e => {
  lastInput = mono(); state.volume = Number(e.target.value); paintSettings();
});
$('volume').addEventListener('change',() => audio.play('hit'));
$('transfer-open').addEventListener('click',() => { $('code-message').textContent = ''; showDialog('transfer'); });
function codeMessage(message,error=false) {
  const el = $('code-message'); el.textContent = message; el.classList.toggle('error',error);
}
$('issue').addEventListener('click',() => {
  advanceLive(false); saveNow();
  $('output-code').value = makeCode(state); $('issued').hidden = false;
  codeMessage('発行しました。全文をコピーして保管してください。');
});
$('copy').addEventListener('click',async () => {
  const box = $('output-code');
  try {
    await navigator.clipboard.writeText(box.value);
    codeMessage('コピーしました。');
  } catch {
    box.focus(); box.select(); box.setSelectionRange(0,box.value.length);
    let copied = false; try { copied = document.execCommand('copy'); } catch {}
    codeMessage(copied ? 'コピーしました。' : 'コードを選択しました。端末のコピー操作で保存してください。');
  }
});
$('input-code').addEventListener('input',() => { lastInput = mono(); codeMessage(''); });
$('review').addEventListener('click',() => {
  try {
    importState = readCode($('input-code').value);
    const power = numberText(importState.taps), kills = numberText(importState.kills);
    $('import-power').textContent = power; $('import-kills').textContent = kills;
    digits($('confirm'),Math.max(power.length,kills.length),'--result-digits');
    showDialog('confirm');
  } catch (e) { codeMessage(e.message,true); }
});
$('restore').addEventListener('click',() => {
  if (!importState) return;
  const newState = importState;
  const absence = settle(newState,Date.now());
  state = newState; resetClock(); lastInput = mono();
  const saved = saveNow(true);
  clearDialogs(); clearEffects(); paintSettings(); displayTab(state.tab);
  $('input-code').value = ''; $('output-code').value = ''; $('issued').hidden = true;
  offlineReport(absence); schedule();
  notice(saved ? '記録を復元しました。' : '記録を復元しました。端末に保存できないため、コードを保管してください。');
});

async function prepareOffline() {
  const status = $('pwa-status');
  if (!('serviceWorker' in navigator)) { status.textContent = 'オフラインの準備にはHTTPSで開いてください。'; return; }
  try {
    const reg = await navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'});
    const ready = () => { status.textContent = reg.waiting && reg.active ? '更新あり · 次の起動で適用' : 'オフライン準備完了'; };
    const watch = worker => worker?.addEventListener('statechange',() => {
      if (worker.state === 'installed' && reg.active) ready();
      if (worker.state === 'redundant' && !reg.active) status.textContent = 'オフライン準備に失敗しました。オンラインで開き直してください。';
    });
    watch(reg.installing);
    reg.addEventListener('updatefound',() => watch(reg.installing));
    await navigator.serviceWorker.ready;
    ready();
  } catch { status.textContent = 'オフライン準備に失敗しました。オンラインで開き直してください。'; }
}
game.inert = true;
acquire();
prepareOffline();
