import { useMemo, useState } from 'react';
import { useApp, useAreaData } from '../app/context';
import { groupFamilies } from '../lib/families';
import { searchList } from '../lib/search';
import { fmt, wardLabel } from '../lib/text';
import type { Member, TeamContact } from '../lib/types';
import { nav } from '../nav/nav';
import { store } from '../sync/store';
import { useFeedback } from '../ui/feedback';
import { Icon } from '../ui/Icon';
import { Empty, ListSkeleton, SearchBox } from '../ui/parts';
import { FamilyCard, MemberCard, type ContactApi } from './cards';

const PAGE = 120;
export const listIdsRef: { current: string[] } = { current: [] };
interface ListState { q: string; onlyNew: boolean; families: boolean; limit: number }
const memory: Record<string, ListState> = {};
/** Opens a list from Home with fresh filters. */
export const presetList = (key: string, p: Partial<ListState>) => { memory[key] = { q: '', onlyNew: false, families: false, limit: PAGE, ...p }; };

export function MemberList({ ward, filter, setFilter, c }: { ward: string; filter: string; setFilter: (f: string) => void; c: ContactApi }) {
  const data = useAreaData(), app = useApp(), fb = useFeedback();
  // remembered per list, so coming back from a member keeps the search, filters and scroll length
  const key = ward || 'all';
  const saved = (memory[key] ||= { q: '', onlyNew: false, families: false, limit: PAGE });
  const [q, setQ] = useState(saved.q);
  const [onlyNew, setOnlyNew] = useState(saved.onlyNew);
  const [families, setFamilies] = useState(saved.families);
  const [limit, setLimit] = useState(saved.limit);
  memory[key] = { q, onlyNew, families, limit };
  const teamFor = (m: Member): TeamContact[] => data.team[m.id] || [];

  const base = useMemo(() => (ward ? data.members.filter((m) => m.ward === ward) : data.members), [data.members, ward]);
  const found = useMemo(() => searchList(base, q), [base, q]);
  const counts = useMemo(() => { const n = { all: found.length, not_registered: 0, registered: 0, '': 0 } as Record<string, number>; for (const m of found) n[m.status]++; return n; }, [found]);
  const list = useMemo(() => {
    let l = filter === 'all' ? found : found.filter((m) => m.status === filter);
    if (onlyNew) l = l.filter((m) => !(data.team[m.id] || []).length);
    return l;
  }, [found, filter, onlyNew, data.team]);
  const groups = useMemo(() => (families ? groupFamilies(list) : []), [families, list]);
  listIdsRef.current = list.map((m) => m.id);

  const tabs: [string, string][] = [['all', 'All'], ['not_registered', 'Not registered'], ['registered', 'Registered'], ['', 'Unknown']];
  const shown = families ? groups.length : list.length;
  const open = (m: Member) => nav.openMember(m.id, listIdsRef.current);
  const spoke = (l: Member[]) => { l.forEach((x) => store.recordContact('call', x, { family: true })); fb.toast(`Marked ${l.length} family ${l.length > 1 ? 'members' : 'member'} as contacted.`); };

  return (
    <div className="stack" style={{ gap: 12 }}>
      <div className="band band--sticky"><SearchBox value={q} onChange={(v) => { setQ(v); setLimit(PAGE); }} placeholder={ward ? `Search in ${wardLabel(ward)}…` : 'Search all members…'} /></div>
      <div className="chips" role="group" aria-label="Filter by status">
        {tabs.filter(([k]) => k === 'all' || counts[k] > 0 || filter === k).map(([k, l]) => (
          <button key={k || 'unknown'} className={'chip chip--' + (k || 'unknown')} aria-pressed={filter === k} onClick={() => { setFilter(k); setLimit(PAGE); }}>{l}<b>{fmt(counts[k] || 0)}</b></button>
        ))}
      </div>
      <div className="row list-tools">
        <p role="status">{fmt(list.length)} {list.length === 1 ? 'member' : 'members'}{families ? ` · ${fmt(groups.length)} ${groups.length === 1 ? 'house' : 'houses'}` : ''}</p>
        <div className="row">
          <button className="chip chip--toggle" aria-pressed={onlyNew} onClick={() => { setOnlyNew(!onlyNew); setLimit(PAGE); }}>Not contacted</button>
          <button className="chip chip--toggle" aria-pressed={families} onClick={() => { setFamilies(!families); setLimit(PAGE); }}>Families</button>
        </div>
      </div>
      {data.phase !== 'ready' ? <ListSkeleton /> : !list.length ? (
        onlyNew ? <Empty icon="check" title="Everyone here has been contacted">Turn off “Not contacted” to see all members.</Empty>
          : ward && !base.length ? <Empty icon="users" title={`${wardLabel(ward)} has no members yet`} action={<button className="btn btn--primary viewer-hide" onClick={() => nav.go('form', { ward })}><Icon n="plus" s={18} />Add the first member</button>} />
          : <Empty icon="search" title="No members found">Try another word or clear the filters.</Empty>
      ) : families ? (
        <div className="list">{groups.slice(0, limit).map((g) => <FamilyCard key={g.key} members={g.members} teamFor={teamFor} me={app.email} onOpen={open} onCall={c.call} onSpoke={spoke} />)}</div>
      ) : (
        <div className="list">{list.slice(0, limit).map((m) => <MemberCard key={m.id} m={m} team={teamFor(m)} me={app.email} showWard={!ward} onOpen={open} c={c} />)}</div>
      )}
      {shown > limit && <button className="btn btn--secondary btn--block" onClick={() => setLimit(limit + PAGE)}>Show more ({fmt(shown - limit)} left)</button>}
    </div>
  );
}
