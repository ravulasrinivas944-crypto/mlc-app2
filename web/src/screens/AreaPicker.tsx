/* Shown right after login (and from "Change area"): the person picks the area they work on. */
import { useMemo } from 'react';
import { useApp, useData } from '../app/context';
import { AREAS, areaOf } from '../lib/areas';
import { fmt } from '../lib/text';
import { nav } from '../nav/nav';
import { Icon } from '../ui/Icon';

export function AreaPicker({ onDone }: { onDone?: () => void }) {
  const app = useApp(), data = useData();
  const count = useMemo(() => { const c: Record<string, number> = {}; for (const m of data.members) { const a = areaOf(m.ward); c[a] = (c[a] || 0) + 1; } return c; }, [data.members]);
  const ready = data.phase === 'ready';
  return (
    <div className="stack" style={{ gap: 14 }}>
      <header className="greet">
        <p>Namaste {app.name} 🙏</p>
        <h1>Choose your area</h1>
      </header>
      <p className="muted" style={{ margin: 0 }}>You will see only this area's voters. You can change it any time from Home.</p>
      {AREAS.map((a) => (
        <button key={a.id} className={'area-card' + (app.area === a.id ? ' is-on' : '')} onClick={() => { app.setArea(a.id); nav.tab('home'); onDone?.(); }}>
          <span className="area-card__icon"><Icon n={a.unit === 'Ward' ? 'house' : 'village'} s={24} /></span>
          <span className="area-card__text">
            <b>{a.name}</b>
            <small>{a.unit === 'Ward' ? '48 wards + Mixed Data' : `${a.units.length - 1} villages + Other villages`}{ready ? ` · ${fmt(count[a.id] || 0)} voters` : ''}</small>
          </span>
          {app.area === a.id ? <Icon n="check" s={20} /> : <Icon n="fwd" s={20} />}
        </button>
      ))}
    </div>
  );
}
