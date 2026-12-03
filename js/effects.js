const layer = document.getElementById('effects');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const piecesUnderway = new Map();

export function fist(x, y) {
  const mark = document.createElement('span');
  mark.className = 'fist-effect';
  mark.textContent = '👊';
  mark.style.left = x + 'px';
  mark.style.top = y + 'px';
  mark.addEventListener('animationend', () => mark.remove(), { once: true });
  layer.append(mark);
}

// Partition a rectangle into adjacent irregular polygons so the lettering falls with the stone.
function cutPolygon(polygon, a, b, c) {
  const out = [];
  for (let i = 0; i < polygon.length; i++) {
    const p = polygon[i], q = polygon[(i + 1) % polygon.length];
    const dp = a*p[0] + b*p[1] - c, dq = a*q[0] + b*q[1] - c;
    if (dp <= 0) out.push(p);
    if ((dp <= 0) !== (dq <= 0)) {
      const t = dp / (dp - dq);
      out.push([p[0] + (q[0]-p[0])*t, p[1] + (q[1]-p[1])*t]);
    }
  }
  return out;
}

function fracture(seeds) {
  return seeds.map(([x,y], i) => {
    let polygon = [[0,0],[1,0],[1,1],[0,1]];
    seeds.forEach(([u,v], j) => {
      if (i !== j) polygon = cutPolygon(polygon, u-x, v-y, (u*u+v*v-x*x-y*y)/2);
    });
    return { x, y, clip: 'polygon(' + polygon.map(p => p.map(n => (n*100).toFixed(2)+'%').join(' ')).join(',') + ')' };
  });
}

const small = fracture([[.13,.28],[.35,.16],[.65,.14],[.88,.32],[.12,.82],[.46,.66],[.65,.86],[.94,.88]]);
const large = fracture([[.08,.09],[.43,.12],[.73,.07],[.95,.21],[.21,.35],[.58,.33],[.76,.43],[.07,.61],[.38,.61],[.64,.68],[.94,.62],[.16,.9],[.51,.96],[.82,.91]]);

export function shatter(source, kind = 'button') {
  if (!source || !Element.prototype.animate) return;
  const rect = source.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  // A fresh face is immediately usable. Supersede only older visuals on that same control.
  piecesUnderway.get(source)?.remove();
  const group = document.createElement('div');
  group.className = 'shatter-layer';
  group.inert = true;
  piecesUnderway.set(source, group);
  const original = source.cloneNode(true);
  original.removeAttribute('id');
  original.querySelectorAll('[id]').forEach(el => el.removeAttribute('id'));
  original.classList.add('shard-copy');
  original.style.width = rect.width + 'px';
  original.style.height = rect.height + 'px';
  original.style.fontSize = getComputedStyle(source).fontSize;
  const big = kind === 'screen' || kind === 'panel';
  const parts = big ? large : small;
  const duration = reduced.matches ? 165 : big ? 490 : 315;
  for (const {x,y,clip} of parts) {
    const part = document.createElement('div');
    part.className = 'shard';
    Object.assign(part.style, {left:rect.left+'px', top:rect.top+'px', width:rect.width+'px',
      height:rect.height+'px', clipPath:clip, transformOrigin:(x*100)+'% '+(y*100)+'%'});
    part.append(original.cloneNode(true));
    group.append(part);
    const dx = (x-.5) * Math.min(120, rect.width*.75), fall = big ? Math.min(innerHeight*.88, rect.height+240) : 38+rect.height*.65;
    const rotate = (x-.49)*64 + (y-.45)*16;
    const scale = reduced.matches ? .18 : 1;
    part.animate([
      {transform:'none',opacity:1,offset:0},
      {transform:'translate('+dx*.26*scale+'px,'+(-10-y*8)*scale+'px) rotate('+rotate*.28*scale+'deg)',opacity:.96,offset:.23},
      {transform:'translate('+dx*scale+'px,'+fall*scale+'px) rotate('+rotate*scale+'deg)',opacity:0,offset:1}
    ],{duration:duration*(.88+y*.12),easing:'ease-in',fill:'forwards'});
  }
  layer.append(group);
  setTimeout(() => { group.remove(); if (piecesUnderway.get(source) === group) piecesUnderway.delete(source); }, duration+16);
}

export function clearEffects() {
  layer.replaceChildren();
  piecesUnderway.clear();
}
