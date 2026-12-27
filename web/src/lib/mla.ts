/* MLA voters: the Assembly electoral roll (Nalgonda, AC 92), separate from the MLC members.
   With about 2.2 lakh voters it is never downloaded as a whole: the booth list and each opened booth are fetched
   and saved on the phone, so a booth that was opened once also works without signal. Searching everyone needs signal. */
import { idbGet, idbSet } from '../sync/idb';
import { parseCSV } from './csv';
import { sb } from './supabase';

export interface MlaPart { part_no: number; name: string; voters: number; male: number; female: number; phones?: number }
export interface MlaVoter { part_no: number; serial: number; name: string; rel_type: string; rel_name: string; house: string; age: number | null; gender: string; epic: string; phone?: string }

const COLS = 'part_no,serial,name,rel_type,rel_name,house,age,gender,epic,phone', PAGE = 1000;
/** The table does not exist yet (supabase/mla-voters.sql has not been run): same as an empty list. */
const notReady = (e: { code?: string; message?: string }) => e.code === '42P01' || e.code === 'PGRST205' || e.code === 'PGRST202' || /schema cache|does not exist/i.test(e.message || '');

/** Not waited for: showing the list must not depend on the phone's storage. */
async function save(key: string, value: unknown) {
  const { data } = await sb.auth.getSession();
  if (data.session) await idbSet(key, value); // nothing is written after logging out
}

export const savedParts = () => idbGet<MlaPart[]>('mla:parts');
export async function loadParts(): Promise<MlaPart[]> {
  const { data, error } = await sb.from('mla_parts').select('part_no,name,voters,male,female,phones').order('part_no').range(0, PAGE - 1);
  if (error) { if (notReady(error)) return []; throw error; }
  void save('mla:parts', data);
  return data as MlaPart[];
}

export const savedVoters = (part: number) => idbGet<MlaVoter[]>('mla:part:' + part);
export async function loadVoters(part: number): Promise<MlaVoter[]> {
  let all: MlaVoter[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await sb.from('mla_voters').select(COLS).eq('part_no', part).order('serial').range(from, from + PAGE - 1);
    if (error) throw error;
    all = all.concat(data as MlaVoter[]);
    if (!data || data.length < PAGE) break;
  }
  void save('mla:part:' + part, all);
  return all;
}

/** Saves a voter's phone number (ten digits, or '' to remove it) for the whole team. */
export async function setPhone(v: MlaVoter, phone: string) {
  const { error } = await sb.rpc('mla_set_phone', { p_part: v.part_no, p_serial: v.serial, p_phone: phone });
  if (error) throw error;
  const saved = await savedVoters(v.part_no);
  if (saved) await save('mla:part:' + v.part_no, saved.map((x) => (x.serial === v.serial ? { ...x, phone } : x)));
}

export const words = (q: string) => q.toLowerCase().split(/\s+/).filter(Boolean);
const textOf = (v: MlaVoter) => `${v.name} ${v.rel_name} ${v.house} ${v.epic}`.toLowerCase();
/** Every word must appear in the name, relation, house number or voter ID (or be the serial number). */
export const filterVoters = (list: MlaVoter[], q: string) => { const w = words(q); return w.length ? list.filter((v) => { const t = textOf(v); return w.every((x) => t.includes(x) || String(v.serial) === x); }) : list; };
/** A number is the booth number (2 finds 2, 20, 21 …), letters are the booth's name. */
export const filterParts = (list: MlaPart[], q: string) => { const w = words(q); return w.length ? list.filter((p) => w.every((x) => (/^\d+$/.test(x) ? String(p.part_no).startsWith(x) : p.name.toLowerCase().includes(x)))) : list; };

/** Booths in the whole constituency (final roll of 22-12-2026). */
export const ALL_BOOTHS = 292;
export const SEARCH_MIN = 3, SEARCH_MAX = 60;
/** Searches all booths on the server (at most SEARCH_MAX, see mla_search in supabase/mla-voters.sql). */
export async function searchVoters(q: string): Promise<MlaVoter[]> {
  const { data, error } = await sb.rpc('mla_search', { q });
  if (error) { if (notReady(error)) return []; throw error; }
  return data as MlaVoter[];
}

/** Voters with the same house number, in serial order (no house number = on their own). */
export function byHouse(list: MlaVoter[]): { house: string; voters: MlaVoter[] }[] {
  const out: { house: string; voters: MlaVoter[] }[] = [], at = new Map<string, { house: string; voters: MlaVoter[] }>();
  for (const v of list) {
    const k = v.house.toLowerCase().replace(/\s+/g, '');
    let g = k ? at.get(k) : undefined;
    if (!g) { g = { house: v.house, voters: [] }; out.push(g); if (k) at.set(k, g); }
    g.voters.push(v);
  }
  return out;
}

/* ---------- import (admin) ---------- */
export interface MlaImport { parts: MlaPart[]; voters: MlaVoter[]; bad: number; error?: string }
/** Reads the CSV: part_no, part_name, serial, name, rel_type, rel_name, house, age, gender, epic. The file must hold whole booths. */
export function readMlaCsv(text: string): MlaImport {
  const rows = parseCSV(text), head = (rows[0] || []).map((h) => h.trim().toLowerCase());
  const at = (k: string) => head.indexOf(k), out: MlaImport = { parts: [], voters: [], bad: 0 };
  const missing = ['part_no', 'serial', 'name'].filter((k) => at(k) < 0);
  if (missing.length) return { ...out, error: 'This is not an MLA voters file. Missing columns: ' + missing.join(', ') + '.' };
  const parts = new Map<number, MlaPart>(), seen = new Set<string>();
  for (const r of rows.slice(1)) {
    const get = (k: string) => (at(k) < 0 ? '' : (r[at(k)] || '').trim());
    const part_no = Number(get('part_no')), serial = Number(get('serial')), name = get('name'), key = part_no + '|' + serial;
    if (!Number.isInteger(part_no) || part_no < 1 || !Number.isInteger(serial) || serial < 1 || !name || seen.has(key)) { out.bad++; continue; }
    seen.add(key);
    const age = Number(get('age')), gender = get('gender').toUpperCase().slice(0, 1);
    out.voters.push({ part_no, serial, name, rel_type: get('rel_type').toUpperCase().slice(0, 1), rel_name: get('rel_name'), house: get('house'), age: age >= 18 && age < 130 ? age : null, gender, epic: get('epic').toUpperCase() });
    let p = parts.get(part_no); if (!p) parts.set(part_no, p = { part_no, name: get('part_name'), voters: 0, male: 0, female: 0 });
    p.voters++; if (gender === 'M') p.male++; else if (gender === 'F') p.female++;
  }
  out.parts = [...parts.values()].sort((a, b) => a.part_no - b.part_no);
  return out;
}
/** Sends the file in small batches. Running it again with the same file only repeats the same rows. */
export async function importMla(d: MlaImport, progress: (n: number) => void) {
  const put = async (table: string, rows: unknown[], onConflict: string) => { const { error } = await sb.from(table).upsert(rows as never, { onConflict }); if (error) throw notReady(error) ? new Error('The database is not ready yet: run supabase/mla-voters.sql first') : error; };
  await put('mla_parts', d.parts, 'part_no');
  for (let i = 0; i < d.voters.length; i += 500) { await put('mla_voters', d.voters.slice(i, i + 500), 'part_no,serial'); progress(Math.min(i + 500, d.voters.length)); }
}
