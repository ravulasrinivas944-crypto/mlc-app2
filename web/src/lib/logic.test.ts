import { describe, expect, it } from 'vitest';
import { groupFamilies, houseKey } from './families';
import { searchList } from './search';
import { fillMessage, fromRow, SAMPLE, toRow, unknownKeys, validPhone } from './text';
import type { Member } from './types';

const uuid = (n: number) => `8260c795-e2e6-4145-9fdb-${String(n).padStart(12, '0')}`;
const M = (n: number, name: string, rel: string, house: string, extra: Partial<Member> = {}): Member => ({
  ...fromRow({ id: uuid(n), ward: '3', name, rel_type: 'F', rel_name: rel, house, street: 'Panagal', phone: '98480000' + String(n).padStart(2, '0') }), ...extra,
});
const L = [M(1, 'RAVULA SRINIVAS REDDY', 'RAVULA RAMI REDDY', '7-1-1'), M(2, 'Sreenivas Ravula', 'Venkat', '7-1-2'), M(3, 'Kodadala Srinivas', 'Ravula Narsimha', '7-1-3'),
  M(4, 'LAKSHMI GUNDEBOINA', 'Yadaiah', '7-1-4'), M(5, 'Laxmi Gunde Boina', 'Ramulu', '7-1-4', { status: 'not_registered' })];
const names = (q: string) => searchList(L, q).map((m) => m.name);

describe('search', () => {
  it('matches words in any order', () => expect(names('srinivas reddy ravula')).toEqual(['RAVULA SRINIVAS REDDY']));
  it('tolerates common spellings', () => {
    expect(names('Shrinivas')).toHaveLength(3);
    expect(names('Reddi Srinivas')).toEqual(['RAVULA SRINIVAS REDDY']);
    expect(names('laxmi')).toEqual(['Laxmi Gunde Boina', 'LAKSHMI GUNDEBOINA']);
  });
  it('matches names with or without spaces', () => expect(names('gundeboina')).toHaveLength(2));
  it('matches house numbers exactly', () => expect(names('7-1-3')).toEqual(['Kodadala Srinivas']));
  it('combines status and name', () => expect(names('not registered laxmi')).toEqual(['Laxmi Gunde Boina']));
  it('ranks name matches above relation matches', () => expect(names('ravula')[2]).toBe('Kodadala Srinivas'));
});

describe('families', () => {
  it('groups by ward and house number, ignoring H.No prefixes', () => {
    expect(houseKey({ ward: '3', house: 'H No 7-1-4' })).toBe(houseKey({ ward: '3', house: '7-1-4' }));
    const g = groupFamilies(L);
    expect(g.map((x) => x.members.length)).toEqual([1, 1, 1, 2]);
  });
});

describe('rows and messages', () => {
  it('keeps UUID ids as text', () => { const m = fromRow({ id: uuid(9), ward: '1', name: 'A' }); expect(m.id).toBe(uuid(9)); expect(toRow({ id: m.id }).id).toBe(uuid(9)); });
  it('only writes the fields given', () => expect(toRow({ status: 'registered' })).toEqual({ status: 'registered' }));
  it('fills placeholders', () => expect(fillMessage('Namaste {name} of {ward}', SAMPLE)).toBe('Namaste Ravi Kumar of Ward 12'));
  it('finds unknown placeholders', () => expect(unknownKeys('{name} {boothh}')).toEqual(['boothh']));
  it('validates Indian mobiles', () => { expect(validPhone('+91 98480 12345')).toBe(true); expect(validPhone('12345')).toBe(false); });
});
