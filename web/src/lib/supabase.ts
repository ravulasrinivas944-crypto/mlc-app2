import { createClient } from '@supabase/supabase-js';

// Public (publishable) project values; access is controlled by Supabase Row Level Security.
export const SUPA_URL = 'https://ggpxcjwuitnxvfamsust.supabase.co';
export const SUPA_KEY = 'sb_publishable_rK92QsuiM39eFrP4ZjeI3w_n2rP8z_F';

export const sb = createClient(SUPA_URL, SUPA_KEY, { realtime: { params: { eventsPerSecond: 20 } } });
