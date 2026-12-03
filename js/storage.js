import { deserialize, serialize } from './engine.js';

// Pages projects on the same github.io origin must never share saves, locks, or backups.
const path = new URL('../', import.meta.url).pathname;
const key = 'iwawari-rpg:' + path + ':save';
const previous = key + ':previous';

export class LocalSave {
  constructor() {
    this.lastGood = null;
    this.protected = false;
  }
  read() {
    this.protected = false;
    let raw;
    try {
      raw = localStorage.getItem(key);
      if (raw) {
        try {
          const state = deserialize(raw);
          this.lastGood = raw;
          return {state};
        } catch {
          let format;
          try { format = JSON.parse(raw)?.version; } catch {}
          if (format !== undefined && format !== 1) {
            this.protected = true;
            return {warning:'新しい形式のセーブがあります。ゲームを更新して開いてください。'};
          }
        }
      }
      const fallback = localStorage.getItem(previous);
      if (fallback) {
        const state = deserialize(fallback);
        this.lastGood = fallback;
        return {state,warning:'ひとつ前の自動セーブから再開しました。'};
      }
      if (!raw) return {};
    } catch {
      if (raw === undefined) return {warning:'端末の保存領域を利用できません。引き継ぎコードで記録を保管してください。'};
    }
    this.protected = true;
    return {warning:'記録を読み込めません。引き継ぎコードから復元できます。'};
  }
  write(state, explicit = false) {
    if (this.protected && !explicit) return false;
    const raw = serialize(state);
    // Each key is replaced atomically. The primary record always wins on the next load.
    try {
      if (this.lastGood && this.lastGood !== raw) localStorage.setItem(previous, this.lastGood);
    } catch { /* The primary write may still fit when the backup does not. */ }
    try {
      localStorage.setItem(key,raw);
      this.lastGood = raw;
      this.protected = false;
      return true;
    } catch { return false; }
  }
}

const lockName = key + ':player';
const sleep = ms => new Promise(resolve => setTimeout(resolve,ms));
const ownerId = globalThis.crypto?.randomUUID?.() ?? String(Math.random());

// Older browsers without Web Locks use an IndexedDB read-write transaction to elect
// one writer. An interrupted session expires; each new foreground owner rereads the save.
async function leaseDatabase() {
  return new Promise((resolve,reject) => {
    const open = indexedDB.open('iwawari-player-locks',1);
    open.onupgradeneeded = () => open.result.createObjectStore('leases');
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
}

function lease(db, release = false) {
  return new Promise((resolve,reject) => {
    const tx = db.transaction('leases','readwrite');
    const table = tx.objectStore('leases');
    const req = table.get(lockName);
    let held = false;
    req.onsuccess = () => {
      const old = req.result, now = Date.now();
      if (release) { if (old?.owner === ownerId) table.delete(lockName); return; }
      if (!old || old.owner === ownerId || old.until <= now || old.until > now + 15000) {
        table.put({owner:ownerId,until:now+10000}, lockName);
        held = true;
      }
    };
    tx.oncomplete = () => resolve(held);
    tx.onabort = () => reject(tx.error || Error('lease aborted'));
  });
}

export async function withSession(signal, run, lost) {
  if (navigator.locks?.request) {
    return navigator.locks.request(lockName, { mode:'exclusive', signal }, async () => {
      if (!signal.aborted) await run();
    });
  }
  let db;
  try { db = await leaseDatabase(); } catch {
    // A storage-restricted window can still export the current in-memory game.
    if (!signal.aborted) await run(true);
    return;
  }
  let timer;
  try {
    while (!signal.aborted && !await lease(db)) await sleep(300);
    if (signal.aborted) return;
    timer = setInterval(() => { lease(db).then(held => { if (!held) lost(); }).catch(lost); },2000);
    await run();
  } finally {
    clearInterval(timer);
    await lease(db,true).catch(() => {});
    db.close();
  }
}
