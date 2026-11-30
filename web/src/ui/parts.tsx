import { useEffect, useRef, useState, type ReactNode, type Ref } from 'react';
import { ago, initials, shortName, STATUS, wardLabel } from '../lib/text';
import type { Member, Status, TeamContact } from '../lib/types';
import { Icon, type IconName } from './Icon';

const AV = ['#7C3AED', '#DB2777', '#0E7490', '#C2410C', '#15803D', '#4F46E5', '#A21CAF', '#0F766E', '#B91C1C', '#1D4ED8'];
const avColor = (n: string) => { let h = 0; for (const c of n || '') h = (h * 31 + c.charCodeAt(0)) | 0; return AV[Math.abs(h) % AV.length]; };

export const Avatar = ({ name, size, status }: { name: string; size?: 'sm' | 'lg'; status?: Status }) => (
  <span className={'avatar' + (size ? ' avatar--' + size : '')} style={{ background: `linear-gradient(145deg, ${avColor(name)}, color-mix(in srgb, ${avColor(name)} 70%, #000))` }} aria-hidden="true">
    {initials(name)}{status && size !== 'lg' ? <i className={'avatar__status avatar__status--' + status} /> : null}
  </span>
);

/** Animates a number from its previous value (used for headline stats). */
export function useCountUp(value: number, ms = 900) {
  const [shown, setShown] = useState(value);
  const from = useRef(0);
  useEffect(() => {
    const start = performance.now(), a = from.current, b = value;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { setShown(b); from.current = b; return; }
    let raf = 0;
    const tick = (t: number) => { const k = Math.min(1, (t - start) / ms), e = 1 - Math.pow(1 - k, 3); setShown(Math.round(a + (b - a) * e)); if (k < 1) raf = requestAnimationFrame(tick); else from.current = b; };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, ms]);
  return shown;
}

/** Circular progress (0-100) with a label in the middle. */
export function Ring({ pct, label, size = 92 }: { pct: number; label: string; size?: number }) {
  const r = (size - 10) / 2, c = 2 * Math.PI * r;
  return (
    <div className="ring" style={{ width: size, height: size }} role="img" aria-label={`${pct}% ${label}`}>
      <svg width={size} height={size}>
        <defs><linearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor="#86efac" /><stop offset="100%" stopColor="#f6e2a8" /></linearGradient></defs>
        <circle className="ring__track" cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth="8" />
        <circle className="ring__bar" cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth="8" strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(100, Math.max(0, pct)) / 100)} />
      </svg>
      <span className="ring__label"><span><b>{pct}%</b><small>{label}</small></span></span>
    </div>
  );
}

export const StatusBadge = ({ s }: { s: Status }) =>
  s ? <span className={'badge badge--' + s}><i className="badge__dot" />{STATUS[s].label}</span> : null;

export const WardBadge = ({ w }: { w: string }) => <span className="badge badge--brand">{wardLabel(w)}</span>;

export const CONTACT_LABEL: Record<string, string> = { whatsapp: 'WhatsApp', sms: 'SMS', call: 'Call' };
export const CONTACT_ICON: Record<string, IconName> = { whatsapp: 'msg', sms: 'sms', call: 'phone' };
export const who = (email: string, me: string) => (email && me && email.toLowerCase() === me.toLowerCase() ? 'You' : shortName(email));

export function TeamLine({ list, me }: { list: TeamContact[]; me: string }) {
  if (!list.length) return null;
  const c = list[0], mine = who(c.email, me) === 'You';
  return (
    <span className={'team-line' + (mine ? ' team-line--me' : '')}>
      <Icon n={CONTACT_ICON[c.action] || 'phone'} s={13} w={2.4} />
      {who(c.email, me)} · {c.family ? 'via family' : CONTACT_LABEL[c.action]} · {ago(c.at)}{list.length > 1 ? ` · +${list.length - 1}` : ''}
    </span>
  );
}

export function SearchBox({ value, onChange, placeholder, inputRef, onMic }: { value: string; onChange: (v: string) => void; placeholder: string; inputRef?: Ref<HTMLInputElement>; onMic?: () => void }) {
  return (
    <div className="search">
      <span className="search__icon"><Icon n="search" s={19} /></span>
      <input ref={inputRef} className="input" type="search" value={value} placeholder={placeholder} aria-label={placeholder} onChange={(e) => onChange(e.target.value)} />
      {value ? <button className="icon-btn search__btn" aria-label="Clear search" onClick={() => onChange('')}><Icon n="x" s={18} /></button>
        : onMic ? <button className="icon-btn search__btn" aria-label="Voice search" onClick={onMic}><Icon n="mic" s={19} /></button> : null}
    </div>
  );
}

export const Skeleton = ({ h = 16, w = '100%', r }: { h?: number; w?: number | string; r?: number }) => <div className="skeleton" style={{ height: h, width: w, borderRadius: r }} />;

export function ListSkeleton({ n = 4 }: { n?: number }) {
  return (
    <div className="list" aria-busy="true" aria-label="Loading">
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="member" style={{ padding: 16 }}>
          <div className="row" style={{ alignItems: 'flex-start', flexWrap: 'nowrap' }}>
            <Skeleton h={44} w={44} r={22} />
            <div className="stack grow" style={{ gap: 8, flex: 1 }}><Skeleton h={18} w="60%" /><Skeleton h={13} w="85%" /><Skeleton h={13} w="40%" /></div>
          </div>
          <div className="row" style={{ marginTop: 14 }}><Skeleton h={44} w="60%" r={14} /><Skeleton h={44} w={44} r={14} /><Skeleton h={44} w={44} r={14} /></div>
        </div>
      ))}
    </div>
  );
}

export function Empty({ icon, title, children, action }: { icon: IconName; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty card">
      <span className="empty__icon"><Icon n={icon} s={28} /></span>
      <b>{title}</b>
      {children && <span className="muted">{children}</span>}
      {action}
    </div>
  );
}

export const memberRelLine = (m: Member, rel: string) => [rel, m.house].filter(Boolean).join(' · ');
