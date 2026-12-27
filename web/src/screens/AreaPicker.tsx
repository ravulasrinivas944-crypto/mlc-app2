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
      <div className="band band--over">
        <header className="greet">
          <p>Namaste {app.name} 🙏</p>
          <h1>Where are you working?</h1>
          <p style={{ marginTop: 8 }}>You will see only this area's voters. You can change it any time from Home.</p>
        </header>
      </div>
      {AREAS.map((a) => (
        <button key={a.id} className={'area-card' + (app.area === a.id ? ' is-on' : '')} onClick={() => { app.setArea(a.id); nav.tab('home'); onDone?.(); }}>
          <Icon n={a.unit === 'Ward' ? 'house' : 'village'} s={30} w={1.9} />
          <span className="area-card__text">
            <b>{a.name}</b>
            <small>{a.unit === 'Ward' ? '48 wards + Mixed Data' : `${a.units.length - 1} villages + Other villages`}{ready ? ` · ${fmt(count[a.id] || 0)} voters` : ''}</small>
          </span>
          {app.area === a.id ? <Icon n="check" s={24} w={3} /> : <Icon n="fwd" s={20} />}
        </button>
      ))}
    </div>
  );
}
