import { createContext, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { areaOf, type AreaId } from '../lib/areas';
import { ls } from '../lib/ls';
import { sb } from '../lib/supabase';
import { ADMIN_EMAIL, shortName } from '../lib/text';
import { logOut, savedLogin } from '../sync/login';
import { store } from '../sync/store';

export const useData = () => useSyncExternalStore(store.subscribe, store.getSnapshot);

/** The store's data with only the chosen area's members (the same list object until the data or area changes). */
let cache: { src: unknown; area: string; members: ReturnType<typeof store.getSnapshot>['members'] } | null = null;
export function useAreaData() {
  const data = useData(), { area } = useApp();
  if (!cache || cache.src !== data.members || cache.area !== area) cache = { src: data.members, area, members: data.members.filter((m) => areaOf(m.ward) === area) };
  return { ...data, members: cache.members };
}

interface AppCtx {
  session: Session | null | undefined;
  uid: string; email: string; name: string; isAdmin: boolean;
  /** view-only login: can browse, cannot change anything; phone numbers arrive masked */
  isViewer: boolean;
  /** the area this phone works on ('' until the person picks one after login) */
  area: AreaId | ''; setArea: (a: AreaId) => void;
  common: string; register: string; photo: string; regPhoto: string;
  setCommon: (t: string) => void; setRegister: (t: string) => void; setPhoto: (d: string) => void; setRegPhoto: (d: string) => void;
  logOut: () => Promise<void>;
}
const Ctx = createContext<AppCtx | null>(null);
export const useApp = () => { const c = useContext(Ctx); if (!c) throw new Error('AppProvider missing'); return c; };

export function AppProvider({ children }: { children: ReactNode }) {
  // the login saved on the phone opens the app at once; undefined = nothing saved, the library has not answered yet
  const [session, setSession] = useState<Session | null | undefined>(() => savedLogin() || undefined);
  const uid = session?.user.id || '', email = (session?.user.email || '').toLowerCase();
  const [common, setCommonS] = useState(''); const [register, setRegisterS] = useState('');
  const [photo, setPhotoS] = useState(() => ls.get('mlc_photo_v1') || '');
  const [regPhoto, setRegPhotoS] = useState(() => ls.get('mlc_photo_reg_v1') || '');
  const isViewer = useSyncExternalStore(store.subscribe, () => store.getSnapshot().viewer);
  const [area, setAreaS] = useState<AreaId | ''>(() => { const a = ls.get('mlc_area_v1'); return a === 'nalgonda' || a === 'thipparthy' ? a : ''; });

  // Supabase repeats SIGNED_IN whenever it re-checks the session (focus, token refresh), so a sign-in is
  // logged only on a real change from signed out to signed in, once the store knows the user.
  const knownUid = useRef<string | null | undefined>(undefined);
  const signInPending = useRef(false);
  useEffect(() => {
    // "No session" while a login is still saved only means it could not be renewed (no signal): stay signed in
    const apply = (s: Session | null) => { const now = s || savedLogin(); setSession(now); return now?.user.id || null; };
    sb.auth.getSession().then(({ data }) => apply(data.session)).catch(() => apply(null));
    const { data } = sb.auth.onAuthStateChange((ev, s) => {
      const id = apply(s);
      if (ev === 'SIGNED_IN' && id && knownUid.current === null) signInPending.current = true;
      knownUid.current = id;
      if (ev === 'TOKEN_REFRESHED') setTimeout(() => store.sync()); // the login works again: send and fetch what was waiting
    });
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!uid) { store.stop(); return; } // logged out, or the login was refused by the server
    let gone = false;
    store.start({ id: uid, email }).then(() => { if (signInPending.current) { signInPending.current = false; store.log('sign_in'); } });
    // Messages: phone copy first, then the saved copy from the server (same keys as the old app)
    const read = (k: string) => { try { const v = JSON.parse(ls.get(k) || 'null'); return v && typeof v.text === 'string' ? (v.saved === false ? '' : v.text) : null; } catch { return null; } };
    const c = read('mlc_msg_v2_' + uid); if (c !== null) setCommonS(c);
    const r = read('mlc_regmsg_v1_' + uid); if (r !== null) setRegisterS(r);
    sb.from('app_settings').select('key,value').in('key', ['common_message_' + uid, 'register_message_' + uid]).then(({ data }) => {
      if (gone) return; // another person is signed in by now
      for (const row of data || []) {
        const v = row.value as { text?: string; saved?: boolean } | null;
        if (!v || typeof v.text !== 'string') continue;
        const t = v.saved === false ? '' : v.text;
        if (row.key.startsWith('common_')) { setCommonS(t); ls.set('mlc_msg_v2_' + uid, JSON.stringify({ text: t, saved: !!t })); }
        else { setRegisterS(t); ls.set('mlc_regmsg_v1_' + uid, JSON.stringify({ text: t, saved: !!t })); }
      }
    });
    return () => { gone = true; };
  }, [uid, email]);

  const value = useMemo<AppCtx>(() => ({
    session, uid, email, isAdmin: email === ADMIN_EMAIL && !isViewer, isViewer,
    area, setArea: (a) => { setAreaS(a); ls.set('mlc_area_v1', a); },
    // name set by the admin in Team members; otherwise the first word of the email
    name: String(session?.user.user_metadata?.name || '').trim() || shortName(email).split(' ')[0],
    common, register, photo, regPhoto,
    setCommon: (t) => { setCommonS(t); const v = { text: t, saved: !!t }; ls.set('mlc_msg_v2_' + uid, JSON.stringify(v)); store.saveSetting('common_message_' + uid, v); },
    setRegister: (t) => { setRegisterS(t); const v = { text: t, saved: !!t }; ls.set('mlc_regmsg_v1_' + uid, JSON.stringify(v)); store.saveSetting('register_message_' + uid, v); },
    setPhoto: (d) => { setPhotoS(d); ls.set('mlc_photo_v1', d); },
    setRegPhoto: (d) => { setRegPhotoS(d); ls.set('mlc_photo_reg_v1', d); },
    logOut: async () => { await store.signOutAndForget(); await logOut(); knownUid.current = null; setSession(savedLogin()); },
  }), [session, uid, email, isViewer, area, common, register, photo, regPhoto]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
