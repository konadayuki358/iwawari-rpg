// All combat quantities are integers. Elapsed milliseconds within one hit survive saves.
export const INTERVAL = 500;
export const VERSION = 1;
export const maxHp = kills => 100n + kills / 10n;
const ceilDiv = (a, b) => (a + b - 1n) / b;

export function newGame(now = Date.now()) {
  return { version: VERSION, taps: 1n, damage: 0n, kills: 0n, hp: 100n,
    at: now, remainder: 0, sound: false, volume: 50, tab: 'training' };
}

// Sum floor(k / power) for 0 <= k < end.
function floorPrefix(end, power) {
  const blocks = end / power;
  return power * blocks * (blocks - 1n) / 2n + blocks * (end % power);
}

// Number of hits for the first 'count' full-health golems at constant power.
function hitsPrefix(count, power) {
  const bands = count / 10n;
  const fullBands = bands + floorPrefix(99n + bands, power) - floorPrefix(99n, power);
  return 10n * fullBands + count % 10n * ceilDiv(100n + bands, power);
}

export function fight(state, hits) {
  if (hits <= 0n) return;
  const power = state.taps;
  state.damage += hits * power;
  const firstCost = ceilDiv(state.hp, power);
  if (hits < firstCost) {
    state.hp -= hits * power;
    return;
  }
  let left = hits - firstCost;
  state.kills += 1n;
  if (left && maxHp(state.kills + left - 1n) <= power) {
    state.kills += left;
    left = 0n;
  }
  if (left) {
    const budget = hitsPrefix(state.kills, power) + left;
    let low = state.kills;
    let high = low + left + 1n;
    while (high - low > 1n) {
      const middle = (high + low) / 2n;
      if (hitsPrefix(middle, power) <= budget) low = middle;
      else high = middle;
    }
    state.kills = low;
    left = budget - hitsPrefix(low, power);
  }
  state.hp = maxHp(state.kills) - left * power;
}

export function settle(state, now) {
  const end = Math.max(state.at, Math.trunc(now));
  const elapsed = end - state.at;
  const total = BigInt(elapsed) + BigInt(state.remainder);
  const hits = total / 500n;
  const oldKills = state.kills;
  fight(state, hits);
  state.remainder = Number(total % 500n);
  state.at = end;
  return { elapsed, hits, damage: hits * state.taps, kills: state.kills - oldKills };
}

export function serialize(state) {
  return JSON.stringify(state, (_key, value) => typeof value === 'bigint' ? value.toString() : value);
}

function natural(value) {
  if (typeof value !== 'string' || !/^(0|[1-9]\d*)$/.test(value)) throw Error('数値の形式が正しくありません。');
  return BigInt(value);
}

// Add migrations here when changing the schema. Keep the storage key stable across releases.
export function deserialize(raw) {
  const obj = JSON.parse(raw);
  if (!obj || Array.isArray(obj) || typeof obj !== 'object') throw Error('セーブの形式が正しくありません。');
  if (obj.version !== VERSION) throw Error('このセーブ形式には対応していません。');
  const { version, at, remainder, sound, volume, tab } = obj;
  if (!Number.isSafeInteger(at) || at < 0 ||
      !Number.isInteger(remainder) || remainder < 0 || remainder >= INTERVAL ||
      typeof sound !== 'boolean' || !Number.isInteger(volume) || volume < 0 || volume > 100 ||
      !['training', 'idle'].includes(tab)) throw Error('セーブの設定値が正しくありません。');
  const taps = natural(obj.taps), damage = natural(obj.damage), kills = natural(obj.kills), hp = natural(obj.hp);
  if (taps < 1n || hp < 1n || hp > maxHp(kills)) throw Error('戦闘データが正しくありません。');
  return { version, taps, damage, kills, hp, at, remainder, sound, volume, tab };
}

const checksumTable = Uint32Array.from({ length: 256 }, (_, byte) => {
  let value = byte;
  for (let i = 0; i < 8; i++) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  return value >>> 0;
});

function checksum(ascii) {
  let crc = -1;
  for (let i = 0; i < ascii.length; i++) crc = checksumTable[(crc ^ ascii.charCodeAt(i)) & 255] ^ (crc >>> 8);
  return ((crc ^ -1) >>> 0).toString(16).padStart(8, '0');
}

export function makeCode(state) {
  const payload = btoa(serialize(state)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
  return 'IWA1.' + payload + '.' + checksum(payload);
}

export function readCode(input) {
  const code = input.replace(/\s/g, '');
  const match = /^IWA1\.([a-zA-Z0-9_-]+)\.([0-9a-fA-F]{8})$/.exec(code);
  if (!match || checksum(match[1]) !== match[2].toLowerCase()) throw Error('コードが正しくありません。全文をコピーして、もう一度入力してください。');
  return deserialize(atob(match[1].replaceAll('-', '+').replaceAll('_', '/')));
}

const nums = new Intl.NumberFormat('ja-JP');
export const numberText = n => nums.format(n);
export function durationText(ms) {
  const seconds = Math.floor(ms / 1000);
  const pad = n => String(n).padStart(2, '0');
  return numberText(Math.floor(seconds / 3600)) + '時間' + pad(Math.floor(seconds / 60) % 60) + '分' + pad(seconds % 60) + '秒';
}
