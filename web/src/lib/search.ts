import type { Member } from './types';
import { RELS, STATUS, wardLabel } from './text';

/* Every typed word must appear somewhere, in any order: "Srinivas Ravula" finds "Ravula Srinivas Reddy".
   Spelling-tolerant for common Telugu name spellings: Sreenivas/Srinivas/Shrinivas, Reddy/Reddi, Lakshmi/Laxmi. */
export const norm = (s: string) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const SPELL: [RegExp, string][] = [
  [/ksh|ks/g, 'x'], [/ee|ii|ie/g, 'i'], [/oo|uu|ou/g, 'u'], [/aa/g, 'a'], [/([tdbkgpcsj])h/g, '$1'], [/w/g, 'v'], [/z/g, 'j'],
  [/q/g, 'k'], [/ck/g, 'k'], [/([a-z])\1+/g, '$1'], [/y\b/g, 'i'],
];
export const sound = (s: string) => SPELL.reduce((x, [r, v]) => x.replace(r, v), norm(s));

interface Hay { name: string; sName: string; all: string; sAll: string }
const cache = new WeakMap<Member, Hay>();
function hay(m: Member): Hay {
  let h = cache.get(m);
  if (h) return h;
  const name = norm(m.name);
  const rest = norm([
    m.relType, RELS[m.relType], m.relName, m.house, m.street, m.phone, m.village, m.review ? 'review ' + m.review : '',
    m.status ? STATUS[m.status].label : '', wardLabel(m.ward), m.ward === 'mixed' ? '' : 'ward' + m.ward,
    m.psNo ? 'ps ' + m.psNo + ' ps' + m.psNo + ' booth ' + m.psNo : '', m.serial ? 'sl ' + m.serial + ' serial ' + m.serial : '', m.psName,
  ].join(' '));
  const sName = sound(m.name), all = name + ' ' + rest;
  h = { name, sName, all: all + ' ' + name.replace(/ /g, ''), sAll: sound(all) + ' ' + sName.replace(/ /g, '') };
  cache.set(m, h);
  return h;
}

/** Returns null for an empty query; otherwise a scorer: lower is better, -1 = no match. */
export function searcher(q: string): ((m: Member) => number) | null {
  const words = norm(q).split(' ').filter(Boolean);
  if (!words.length) return null;
  const sw = words.map(sound), full = words.join(' '), sfull = sw.join(' ');
  const raw = String(q).toLowerCase().replace(/\s+/g, '');
  if (/\d/.test(raw) && /[-/]/.test(raw)) return (m) => (String(m.house || '').toLowerCase().replace(/\s+/g, '').includes(raw) ? 0 : -1);
  return (m) => {
    const h = hay(m);
    for (let i = 0; i < words.length; i++) if (!h.all.includes(words[i]) && !h.sAll.includes(sw[i])) return -1;
    if (h.name === full || h.name.startsWith(full)) return 0;
    const inName = words.every((w, i) => h.name.includes(w) || h.sName.includes(sw[i]));
    if (inName) return h.sName.startsWith(sfull) ? 1 : 2;
    return words.some((w, i) => h.name.includes(w) || h.sName.includes(sw[i])) ? 3 : 4;
  };
}

/** Matching members, best name matches first, keeping the original order inside each group. */
export function searchList(list: Member[], q: string): Member[] {
  const f = searcher(q);
  if (!f) return list;
  const out: [number, number, Member][] = [];
  list.forEach((m, i) => { const s = f(m); if (s >= 0) out.push([s, i, m]); });
  out.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  return out.map((x) => x[2]);
}
