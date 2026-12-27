import { describe, expect, it, vi } from 'vitest';
vi.mock('./supabase', () => ({ sb: {} }));
import { byHouse, filterParts, filterVoters, readMlaCsv } from './mla';

const csv = `part_no,part_name,serial,name,rel_type,rel_name,house,age,gender,epic
2,"High School, Room 1",1,Ravi Kumar,f,Ramulu,2-14/A,45,m,abc1234567
1,Panchayat Office,1,Lakshmi,H,Srinu,1-1,38,F,XYZ0000001
1,Panchayat Office,2,Srinu,F,Yadaiah,1 - 1,41,M,XYZ0000002
1,Panchayat Office,2,Srinu again,F,Yadaiah,1-1,41,M,XYZ0000002
1,Panchayat Office,,No Serial,F,Yadaiah,1-1,41,M,
1,Panchayat Office,3,Devi,F,Raju,,7,T,`;

describe('MLA voters file', () => {
  const d = readMlaCsv(csv);
  it('counts each booth and skips rows that cannot be read or are repeated', () => {
    expect(d.bad).toBe(2);
    expect(d.parts).toEqual([{ part_no: 1, name: 'Panchayat Office', voters: 3, male: 1, female: 1 }, { part_no: 2, name: 'High School, Room 1', voters: 1, male: 1, female: 0 }]);
    expect(d.voters[0]).toEqual({ part_no: 2, serial: 1, name: 'Ravi Kumar', rel_type: 'F', rel_name: 'Ramulu', house: '2-14/A', age: 45, gender: 'M', epic: 'ABC1234567' });
    expect(d.voters.find((v) => v.name === 'Devi')?.age).toBeNull(); // 7 is not a voter's age
  });
  it('refuses an MLC members file', () => expect(readMlaCsv('ward,name,phone\n1,Ravi,9').error).toMatch(/part_no, serial/));
  it('finds voters by any part of the details, and by serial number', () => {
    const names = (q: string) => filterVoters(d.voters, q).map((v) => v.name);
    expect(names('kumar ravi')).toEqual(['Ravi Kumar']);
    expect(names('xyz0000002')).toEqual(['Srinu']);
    expect(names('2-14')).toEqual(['Ravi Kumar']);
    expect(names('3')).toContain('Devi');
    expect(names('')).toHaveLength(4);
  });
  it('finds booths by number or name', () => {
    expect(filterParts(d.parts, '2').map((p) => p.part_no)).toEqual([2]);
    expect(filterParts(d.parts, '1').map((p) => p.part_no)).toEqual([1]); // not "Room 1"
    expect(filterParts(d.parts, 'panch').map((p) => p.part_no)).toEqual([1]);
  });
  it('puts one house together, and leaves people without a house number on their own', () => {
    const v = (serial: number, house: string) => ({ ...d.voters[0], serial, house });
    expect(byHouse([v(1, '1-1'), v(2, ''), v(3, '1 - 1'), v(4, '')]).map((g) => g.voters.map((x) => x.serial))).toEqual([[1, 3], [2], [4]]);
  });
});
