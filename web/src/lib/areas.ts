/* Areas: each team works one area. Nalgonda Town is split into wards (1–48 + Mixed Data), Thipparthy Mandal into
   villages. A member's area follows from its ward value (a ward number, "mixed", or a village name). */
import { WARDS } from './text';

export type AreaId = 'nalgonda' | 'thipparthy';
export interface Area { id: AreaId; name: string; short: string; unit: 'Ward' | 'Village'; units: string[] }

/** Thipparthy villages as tiles (spelling variants merged; places with 1–2 voters grouped in "Other villages"). */
export const THIPPARTHY_VILLAGES: string[] = ["A Duppalapally", "Alligudem", "Anishetti Duppalapally", "Anthaiah Gudem", "Aregudem", "Bandlavarigudem", "Chinnai Gudem", "Gaddikondaram", "Gangannapalem", "Godavari Gudem", "Indloor", "Jangareddy Gudem", "Kankanalapally", "Kashivari Gudem", "Kesharajupally", "Korivanigudem", "Laxmipuram", "Malle Pallivari Gudem", "Mamidala", "Mandalapuram", "Marrigudem", "Nalgonda", "Pajjur", "Rajupeta", "Ramalingala Gudem", "Rayinigudem", "Sarvaram", "Silarmiyagudem", "Somorigudem", "Sydibavi Gudem", "Thanedarpally", "Thippalammagudem", "Thipparthy", "Venkatadripalem", "Yapalagudem", "Yellammagudem", "Yerragaddala Gudem", "Other villages"];

export const AREAS: Area[] = [
  { id: 'nalgonda', name: 'Nalgonda Town', short: 'Nalgonda', unit: 'Ward', units: WARDS.concat('mixed') },
  { id: 'thipparthy', name: 'Thipparthy Mandal', short: 'Thipparthy', unit: 'Village', units: THIPPARTHY_VILLAGES },
];
const byUnit = new Map<string, AreaId>(AREAS.flatMap((a) => a.units.map((u) => [u, a.id] as [string, AreaId])));
/** Ward numbers and "mixed" are Nalgonda; any other name is a village of Thipparthy. */
export const areaOf = (ward: string): AreaId => byUnit.get(ward) || (ward === '' || /^\d+$/.test(ward) ? 'nalgonda' : 'thipparthy');
export const areaById = (id: string): Area => AREAS.find((a) => a.id === id) || AREAS[0];
