export type Status = '' | 'registered' | 'not_registered';
export type ContactAction = 'whatsapp' | 'sms' | 'call';

/** A member as the app uses it (camelCase). Database rows are snake_case, see fromRow/toRow. */
export interface Member {
  id: string;
  ward: string;
  name: string;
  relType: string;
  relName: string;
  house: string;
  street: string;
  phone: string;
  village: string;
  age: string;
  review: string;
  status: Status;
  psNo: string;
  psName: string;
  serial: string;
  updatedAt: string;
}

export interface MemberRow {
  id: string;
  ward: string;
  name: string;
  rel_type?: string | null;
  rel_name?: string | null;
  house?: string | null;
  street?: string | null;
  phone?: string | null;
  village?: string | null;
  age?: string | number | null;
  review?: string | null;
  status?: string | null;
  ps_no?: string | null;
  ps_name?: string | null;
  serial_no?: string | null;
  updated_at?: string | null;
}

/** One contact made by someone in the team. */
export interface TeamContact {
  email: string;
  action: ContactAction;
  at: string;
  family?: boolean;
}

export interface ActivityRow {
  id?: number;
  user_email: string;
  action: string;
  record_count?: number;
  created_at: string;
  member_id?: string | null;
  ward?: string | null;
  detail?: string | null;
}
