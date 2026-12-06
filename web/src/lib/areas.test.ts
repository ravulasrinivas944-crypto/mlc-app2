import { describe, expect, it } from 'vitest';
import { areaOf, THIPPARTHY_VILLAGES } from './areas';
import { wardLabel } from './text';

describe('areas', () => {
  it('puts ward numbers and Mixed Data in Nalgonda, village names in Thipparthy', () => {
    expect(areaOf('7')).toBe('nalgonda');
    expect(areaOf('mixed')).toBe('nalgonda');
    expect(areaOf('Pajjur')).toBe('thipparthy');
    expect(areaOf('Other villages')).toBe('thipparthy');
    expect(THIPPARTHY_VILLAGES[THIPPARTHY_VILLAGES.length - 1]).toBe('Other villages');
  });
  it('labels wards and villages', () => {
    expect(wardLabel('12')).toBe('Ward 12');
    expect(wardLabel('mixed')).toBe('Mixed Data');
    expect(wardLabel('Kesharajupally')).toBe('Kesharajupally');
  });
});
