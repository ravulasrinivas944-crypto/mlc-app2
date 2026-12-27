/* Navigation: every screen is a browser history entry with a depth (Home = 0), so the phone's Back button,
   the back gesture, browser Back and the edge swipe all behave the same. Bottom tabs sit one step above Home. */
import { useSyncExternalStore } from 'react';

export type Screen = 'home' | 'ward' | 'all' | 'detail' | 'form' | 'messages' | 'settings' | 'reports' | 'team' | 'area' | 'mla' | 'mlapart';
export type Tab = 'home' | 'all' | 'messages' | 'settings' | 'reports' | 'team';
export type Anim = '' | 'fwd' | 'back' | 'next' | 'prev' | 'fade';
export interface Route { screen: Screen; ward: string; sel: string; edit: boolean; tab: Tab; depth: number }
interface NavState extends Route { anim: Anim; navIds: string[] }

const HOME: Route = { screen: 'home', ward: '', sel: '', edit: false, tab: 'home', depth: 0 };
type HistState = Route & { mlc2: true; scrollY?: number };

class Nav {
  state: NavState = { ...HOME, anim: '', navIds: [] };
  private listeners = new Set<() => void>();
  private pendingTab: Tab | null = null;
  private pendingScroll: number | null = null;
  private lastBack = 0;

  constructor() {
    if (typeof window === 'undefined') return;
    window.history.replaceState({ ...HOME, mlc2: true } as HistState, '');
    window.addEventListener('popstate', (e) => {
      const r = e.state as HistState | null;
      if (!r || !r.mlc2) return;
      this.pendingScroll = r.scrollY || 0;
      this.set({ ...r, anim: this.pendingTab ? 'fade' : 'back' });
      if (this.pendingTab && r.depth === 0) { const t = this.pendingTab; this.pendingTab = null; if (t !== 'home') this.go(t, {}, { tab: t, anim: 'fade' }); }
    });
  }
  subscribe = (fn: () => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };
  getSnapshot = () => this.state;
  private set(p: Partial<NavState>) { this.state = { ...this.state, ...p }; this.listeners.forEach((l) => l()); }

  /** Restores the scroll position after going back (call after render). */
  takeScroll() { const y = this.pendingScroll; this.pendingScroll = null; return y; }

  go(screen: Screen, opts: Partial<Pick<Route, 'ward' | 'sel' | 'edit'>> = {}, how: { replace?: boolean; tab?: Tab; anim?: Anim } = {}) {
    const cur = window.history.state as HistState;
    if (!how.replace) window.history.replaceState({ ...cur, scrollY: window.scrollY }, '');
    const depth = how.replace ? this.state.depth : this.state.depth + 1;
    const next: Route = { screen, ward: opts.ward ?? this.state.ward, sel: opts.sel ?? '', edit: opts.edit ?? false, tab: how.tab || this.state.tab, depth };
    if (how.replace) window.history.replaceState({ ...next, mlc2: true } as HistState, ''); else window.history.pushState({ ...next, mlc2: true } as HistState, '');
    this.pendingScroll = null;
    this.set({ ...next, anim: how.anim || 'fwd' });
    window.scrollTo(0, 0);
  }
  tab(t: Tab) {
    if (t === this.state.screen && this.state.depth <= 1) { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    if (this.state.depth === 0) { if (t !== 'home') this.go(t, { ward: '' }, { tab: t, anim: 'fade' }); return; }
    this.pendingTab = t;
    window.history.go(-this.state.depth);
  }
  back() {
    if (this.state.depth > 0) window.history.back();
    else if (this.state.screen !== 'home') this.go('home', { ward: '' }, { replace: true, tab: 'home', anim: 'back' });
  }
  openMember(id: string, listIds: string[]) {
    this.set({ navIds: listIds.includes(id) ? listIds : [id] });
    this.go('detail', { sel: id });
  }
  step(id: string, dir: 'next' | 'prev') { this.go('detail', { sel: id }, { replace: true, anim: dir }); }

  /** Android back button: close a dialog, go back, or (on Home) press twice to exit. */
  androidBack(exit: () => void, hint: () => void) {
    const close = (window as unknown as { __closeModal?: () => boolean }).__closeModal;
    if (close && close()) return;
    if (this.state.depth > 0 || this.state.screen !== 'home') { this.back(); return; }
    const now = Date.now();
    if (now - this.lastBack < 2000) exit(); else { this.lastBack = now; hint(); }
  }
}

export const nav = new Nav();
export const useNav = () => useSyncExternalStore(nav.subscribe, nav.getSnapshot);
