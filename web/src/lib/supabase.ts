import { createClient } from '@supabase/supabase-js';

// Public (publishable) project values; access is controlled by Supabase Row Level Security.
export const SUPA_URL = 'https://ggpxcjwuitnxvfamsust.supabase.co';
export const SUPA_KEY = 'sb_publishable_rK92QsuiM39eFrP4ZjeI3w_n2rP8z_F';
/** Where the library saves the login on the phone. This is its own default name, so an update signs nobody out. */
export const LOGIN_KEY = `sb-${new URL(SUPA_URL).hostname.split('.')[0]}-auth-token`;

/* While the login cannot be renewed (weak signal) the library would send requests without one. The server refuses those, and a
   refused edit is dropped. So they fail here, like any request without signal, and the edit is sent again later. */
const signedInOnly: typeof fetch = (input, init) =>
  String(input).includes('/rest/v1/') && new Headers(init?.headers).get('Authorization') === 'Bearer ' + SUPA_KEY
    ? Promise.reject(new TypeError('Failed to fetch (login not renewed yet)'))
    : fetch(input, init);

export const sb = createClient(SUPA_URL, SUPA_KEY, { auth: { storageKey: LOGIN_KEY }, global: { fetch: signedInOnly }, realtime: { params: { eventsPerSecond: 20 } } });
