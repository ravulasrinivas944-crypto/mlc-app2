import { useEffect, useLayoutEffect, useRef, useState, type TouchEvent } from 'react';
import { useContact } from './app/contact';
import { useApp, useAreaData, useData } from './app/context';
import { areaById } from './lib/areas';
import { AreaPicker } from './screens/AreaPicker';
import { fmt, initials, wardLabel } from './lib/text';
import { nav, useNav, type Tab } from './nav/nav';
import { MemberDetail } from './screens/MemberDetail';
import { MemberForm } from './screens/MemberForm';
import { MemberList } from './screens/MemberList';
import { MlaBooth, MlaHome } from './screens/Mla';
import { Home } from './screens/Home';
import { Login } from './screens/Login';
import { Messages } from './screens/Messages';
import { Reports } from './screens/Reports';
import { Settings } from './screens/Settings';
import { TeamAdmin } from './screens/TeamAdmin';
import { store } from './sync/store';
import { useFeedback } from './ui/feedback';
import { Icon, type IconName } from './ui/Icon';
import { Splash } from './ui/Splash';

type Cap = { Plugins?: { App?: { addListener: (e: string, f: () => void) => Promise<{ remove: () => void }> | { remove: () => void }; exitApp?: () => void } } };

export function App() {
  const app = useApp(), data = useData(), adata = useAreaData(), route = useNav(), fb = useFeedback();
  const area = areaById(app.area);
  const contact = useContact();
  const [filter, setFilter] = useState('all');
  const searchRef = useRef<HTMLInputElement>(null);
  const page = useRef<HTMLElement>(null);

  const header = useRef<HTMLElement>(null);
  useEffect(() => { store.onError = (t) => fb.toast(t, true); }, [fb]);

  // Splash: at least 1.7s on launch, until we know who is signed in and their data is loaded (max 5s; skeletons after that)
  const [splash, setSplash] = useState<'on' | 'leaving' | 'off'>('on');
  const t0 = useRef(Date.now());
  const ready = app.session === null || (!!app.session && data.phase === 'ready');
  useEffect(() => {
    if (splash !== 'on') return;
    if (import.meta.env.MODE === 'demo' && location.search.includes('splash')) return; // demo only: keep the splash up for review
    const leave = () => { setSplash('leaving'); setTimeout(() => setSplash('off'), 560); };
    const min = Math.max(0, 1700 - (Date.now() - t0.current));
    const t = setTimeout(leave, ready ? min : Math.max(min, 5000));
    return () => clearTimeout(t);
  }, [ready, splash]);

  // Header gets a hairline once the page scrolls
  useEffect(() => {
    const on = () => header.current?.classList.toggle('is-scrolled', window.scrollY > 4);
    on(); window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  });
  useLayoutEffect(() => { const y = nav.takeScroll(); if (y != null) window.scrollTo(0, y); });

  // Android back button and back gesture (Capacitor App plugin)
  useEffect(() => {
    const A = (window as unknown as { Capacitor?: Cap }).Capacitor?.Plugins?.App;
    if (!A) return;
    let h: { remove: () => void } | null = null, gone = false;
    Promise.resolve(A.addListener('backButton', () => nav.androidBack(() => A.exitApp?.(), () => fb.toast('Press back again to exit')))).then((x) => { if (gone) x.remove(); else h = x; });
    return () => { gone = true; h?.remove(); };
  }, [fb]);

  // Swipe from the left edge = back; on a member page, swipe left/right = next/previous member
  const sw = useRef<{ x: number; y: number; t: number; edge: boolean; dx: number; lock: '' | 'x' | 'y' } | null>(null);
  const onStart = (e: TouchEvent) => { const t = e.touches[0]; sw.current = e.touches.length === 1 ? { x: t.clientX, y: t.clientY, t: Date.now(), edge: t.clientX < 30 && route.screen !== 'home', dx: 0, lock: '' } : null; };
  const onMove = (e: TouchEvent) => {
    const s = sw.current, el = page.current; if (!s || !el) return;
    const t = e.touches[0], dx = t.clientX - s.x, dy = t.clientY - s.y;
    if (!s.lock && (Math.abs(dx) > 12 || Math.abs(dy) > 12)) s.lock = Math.abs(dx) > Math.abs(dy) * 1.4 ? 'x' : 'y';
    if (s.lock !== 'x') return;
    s.dx = dx; el.style.transition = 'none';
    if (s.edge) { if (dx > 0) { el.style.transform = `translateX(${dx}px)`; el.style.opacity = String(1 - Math.min(dx / 700, 0.35)); } }
    else if (route.screen === 'detail') el.style.transform = `translateX(${dx * 0.4}px)`;
  };
  const onEnd = () => {
    const s = sw.current, el = page.current; sw.current = null; if (!s || !el || s.lock !== 'x') return;
    const fast = Math.abs(s.dx) / Math.max(1, Date.now() - s.t) > 0.5;
    const reset = () => { el.style.transition = 'transform .2s, opacity .2s'; el.style.transform = ''; el.style.opacity = ''; };
    if (s.edge) { if (s.dx > 110 || (fast && s.dx > 50)) { el.style.transition = 'transform .15s, opacity .15s'; el.style.transform = 'translateX(60%)'; el.style.opacity = '0'; setTimeout(() => nav.back(), 130); } else reset(); return; }
    if (route.screen === 'detail' && (Math.abs(s.dx) > 80 || (fast && Math.abs(s.dx) > 45))) {
      const i = route.navIds.indexOf(route.sel), id = s.dx < 0 ? route.navIds[i + 1] : route.navIds[i - 1];
      if (i >= 0 && id) { nav.step(id, s.dx < 0 ? 'next' : 'prev'); return; }
    }
    reset();
  };

  const splashEl = splash !== 'off' ? <Splash leaving={splash === 'leaving'} /> : null;
  if (app.session === undefined) return splashEl || <div className="center-screen" />;
  if (!app.session) return <>{<Login />}{splashEl}</>;
  // after login: pick the area first (saved on the phone; can be changed later from Home or Settings)
  if (!app.area) return <div className="app app--no-nav app--first"><main className="page"><AreaPicker /></main>{splashEl}</div>;

  const member = route.screen === 'detail' ? data.byId.get(route.sel) : undefined;
  const ids = route.navIds, at = route.screen === 'detail' ? ids.indexOf(route.sel) : -1;
  const titles: Record<string, [string, string]> = {
    home: ['MLC Connect', ''], ward: [wardLabel(route.ward), fmt(adata.members.filter((m) => m.ward === route.ward).length) + ' members'],
    all: ['All members', fmt(adata.members.length) + ' members · ' + area.short], detail: [at >= 0 && ids.length > 1 ? `${fmt(at + 1)} of ${fmt(ids.length)}` : 'Member', member ? wardLabel(member.ward) : ''],
    form: [route.edit ? 'Edit member' : 'Add member', ''], messages: ['Messages', ''], settings: ['Settings', ''], reports: ['Reports', area.short], team: ['Team members', ''], area: ['Change area', ''],
    mla: ['MLA voters', ''], mlapart: ['Booth ' + route.ward, 'MLA voters'],
  };
  const [title, sub] = titles[route.screen];
  const more = app.isViewer ? null : route.screen === 'detail' && member ? () => fb.sheet([
    { icon: 'edit', label: 'Edit member', onClick: () => nav.go('form', { sel: member.id, edit: true }) },
    ...(app.isAdmin ? [{ icon: 'trash' as IconName, label: 'Delete member', danger: true, onClick: async () => { if (await fb.confirm({ title: `Delete ${member.name}?`, body: 'This removes the member for the whole team.', ok: 'Delete', danger: true })) { store.deleteMember(member.id); store.log('member_delete', 1, { member_id: member.id, ward: member.ward }); nav.back(); } } }] : []),
  ], member.name) : route.screen === 'ward' ? () => fb.sheet([{ icon: 'plus', label: 'Add member to ' + wardLabel(route.ward), onClick: () => nav.go('form', { ward: route.ward }) }]) : null;

  let body;
  switch (route.screen) {
    case 'home': body = <Home setFilter={setFilter} searchRef={searchRef} />; break;
    case 'ward': body = <MemberList key={'w' + route.ward} ward={route.ward} filter={filter} setFilter={setFilter} c={contact} />; break;
    case 'all': body = <MemberList key="all" ward="" filter={filter} setFilter={setFilter} c={contact} />; break;
    case 'detail': body = <MemberDetail id={route.sel} c={contact} />; break;
    case 'form': body = app.isViewer ? null : <MemberForm key={route.sel || 'new'} editId={route.edit ? route.sel : ''} ward={route.ward} />; break;
    case 'messages': body = app.isViewer ? null : <Messages />; break;
    case 'reports': body = app.isAdmin ? <Reports /> : null; break;
    case 'team': body = app.isAdmin ? <TeamAdmin /> : null; break;
    case 'mla': body = app.isViewer ? null : <MlaHome />; break;
    case 'mlapart': body = app.isViewer ? null : <MlaBooth key={route.ward} part={Number(route.ward)} />; break;
    case 'area': body = <AreaPicker />; break;
    default: body = <Settings />;
  }
  const tabs: [Tab, IconName, string][] = [['home', 'home', 'Home'], ['all', 'users', 'Members'], ...(app.isViewer ? [] : [['messages', 'msg', 'Messages'] as [Tab, IconName, string]]), ['settings', 'gear', 'Settings']];
  const NavBtn = ([t, i, l]: [Tab, IconName, string]) => (
    <button key={t} className="nav__btn" aria-current={route.tab === t ? 'page' : undefined} onClick={() => nav.tab(t)}><span className="nav__pill"><Icon n={i} s={24} w={route.tab === t && i === 'gear' ? 1 : 2} solid={route.tab === t} /></span>{l}</button>
  );

  return (
    <div className={'app' + (app.isViewer ? ' is-viewer' : '') + (['detail', 'form', 'mla', 'mlapart'].includes(route.screen) ? ' app--no-nav' : '')}>
      <header ref={header} className="header">
        <div className="header__bar">
          {route.screen === 'home' && route.depth === 0
            ? <div className="brandmark"><span className="brandmark__logo">MLC</span>Connect</div>
            : <><button className="icon-btn icon-btn--soft" aria-label="Back" onClick={() => nav.back()}><Icon n="arrow" s={23} w={2.4} /></button>
              <div className="header__title"><b>{title}</b>{sub && <small>{sub}</small>}</div></>}
          {(data.pending > 0 || !data.online) && <span className={'sync-pill' + (data.online ? '' : ' sync-pill--off')} title="Changes are saved on this phone and sent when online"><Icon n={data.online ? 'cloud' : 'cloudOff'} s={14} />{data.online ? `Sending ${data.pending}` : data.pending ? `${data.pending} waiting` : 'Offline'}</span>}
          {at >= 0 && ids.length > 1 && <>
            <button className="icon-btn icon-btn--soft" aria-label="Previous member" disabled={at === 0} onClick={() => nav.step(ids[at - 1], 'prev')}><Icon n="back" s={21} w={2.4} /></button>
            <button className="icon-btn icon-btn--soft" aria-label="Next member" disabled={at === ids.length - 1} onClick={() => nav.step(ids[at + 1], 'next')}><Icon n="fwd" s={21} w={2.4} /></button>
          </>}
          {more && <button className="icon-btn icon-btn--soft" aria-label="More options" onClick={more}><Icon n="more" s={21} w={2.6} /></button>}
          {route.screen === 'home' && route.depth === 0 && <button className="me" aria-label="Settings" onClick={() => nav.tab('settings')}>{initials(app.name)}</button>}
        </div>
      </header>
      {app.isViewer && <div className="banner banner--view" role="note"><Icon n="eye" s={16} />View-only · phone numbers hidden · nothing can be changed</div>}
      {data.message && <div className="banner" role="status"><Icon n="cloudOff" s={16} />{data.message}</div>}
      <main ref={page} key={route.screen + route.ward + route.sel} className={'page' + (route.anim ? ' anim-' + route.anim : '')} onTouchStart={onStart} onTouchMove={onMove} onTouchEnd={onEnd} onTouchCancel={onEnd}>{body}</main>
      <nav className="nav" aria-label="Main">
        {tabs.slice(0, 2).map(NavBtn)}
        <button className="nav__add" aria-label="Add new member" onClick={() => nav.go('form', { ward: route.screen === 'ward' ? route.ward : '' })}><Icon n="plus" s={26} w={2.4} /></button>
        {tabs.slice(2).map(NavBtn)}
      </nav>
      {splashEl}
    </div>
  );
}
