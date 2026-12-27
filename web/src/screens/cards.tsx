import { memo, type MouseEvent } from 'react';
import { firstName, relText, tenDigits, validPhone } from '../lib/text';
import type { Member, TeamContact } from '../lib/types';
import { nav } from '../nav/nav';
import { Icon, WhatsAppIcon } from '../ui/Icon';
import { Avatar, StatusBadge, TeamLine, WardBadge } from '../ui/parts';

export interface ContactApi {
  links: (m: Member) => { wa: string; sms: string; tel: string } | null;
  whatsapp: (e: MouseEvent, m: Member) => void;
  sms: (m: Member) => void;
  call: (m: Member) => void;
}

/** WhatsApp / SMS / Call. `big` is the bar at the bottom of the member page, where Call has its name written out. */
export function Actions({ m, c, big }: { m: Member; c: ContactApi; big?: boolean }) {
  const l = c.links(m), lg = big ? ' btn--lg' : '';
  if (!l) return <button className={'btn btn--tonal grow' + lg} onClick={() => nav.go('form', { sel: m.id, edit: true })}><Icon n="plus" s={19} w={2.4} />Add phone number</button>;
  return (
    <>
      <a className={'btn btn--whatsapp grow' + lg} href={l.wa} target="_blank" rel="noopener" onClick={(e) => c.whatsapp(e, m)}>
        <WhatsAppIcon s={big ? 23 : 21} /><span className="btn__text">{m.status === 'not_registered' ? 'Ask to register' : 'WhatsApp'}</span></a>
      {!big && <a className="btn btn--secondary btn--icon" href={l.sms} aria-label="SMS" onClick={() => c.sms(m)}><Icon n="sms" s={21} /></a>}
      <a className={'btn ' + (big ? 'btn--primary' + lg : 'btn--tonal btn--icon')} href={l.tel} aria-label="Call" onClick={() => c.call(m)}><Icon n="phone" s={21} />{big && <span className="btn__text btn__text--opt">Call</span>}</a>
      {big && <a className="btn btn--secondary btn--lg btn--icon" href={l.sms} aria-label="SMS" onClick={() => c.sms(m)}><Icon n="sms" s={22} /></a>}
    </>
  );
}

export const MemberCard = memo(function MemberCard({ m, team, me, showWard, onOpen, c }: { m: Member; team: TeamContact[]; me: string; showWard?: boolean; onOpen: (m: Member) => void; c: ContactApi }) {
  const rel = relText(m);
  return (
    <article className="member">
      <button className="member__main" onClick={() => onOpen(m)}>
        <Avatar name={m.name} status={m.status} />
        <span className="member__info">
          <span className="member__name">{m.name}</span>
          {rel && <span className="member__meta">{rel}</span>}
          {(m.house || m.street) && <span className="member__meta">{[m.house, m.street].filter(Boolean).join(' · ')}</span>}
          {(m.status || showWard || m.review || m.psNo || m.serial) && (
            <span className="member__tags">
              <StatusBadge s={m.status} />
              {showWard && <WardBadge w={m.ward} />}
              {(m.psNo || m.serial) && <span className="badge">{[m.psNo && 'PS ' + m.psNo, m.serial && 'Sl ' + m.serial].filter(Boolean).join(' · ')}</span>}
              {m.review && <span className="badge badge--review">To check</span>}
            </span>
          )}
          <TeamLine list={team} me={me} />
        </span>
      </button>
      <div className="member__actions"><Actions m={m} c={c} /></div>
    </article>
  );
});

export function FamilyCard({ members, teamFor, me, onOpen, onCall, onSpoke }: { members: Member[]; teamFor: (m: Member) => TeamContact[]; me: string; onOpen: (m: Member) => void; onCall: (m: Member) => void; onSpoke: (list: Member[]) => void }) {
  const head = members[0];
  const nNot = members.filter((x) => x.status === 'not_registered').length, nReg = members.filter((x) => x.status === 'registered').length;
  const best = members.find((x) => validPhone(x.phone));
  const pending = members.filter((x) => !teamFor(x).length);
  return (
    <article className="card">
      <div className="family__head">
        <span className="family__icon"><Icon n="house" s={26} /></span>
        <span style={{ flex: 1, minWidth: 0 }}><b>{head.house ? 'H.No. ' + head.house : head.name}</b><span className="muted" style={{ display: 'block' }}>{head.street}</span></span>
        <span className="badge">{members.length} {members.length > 1 ? 'votes' : 'vote'}</span>
      </div>
      {(nNot > 0 || nReg > 0) && <div className="row" style={{ marginTop: 10 }}>
        {nNot > 0 && <span className="badge badge--not_registered"><i className="badge__dot" />{nNot} not registered</span>}
        {nReg > 0 && <span className="badge badge--registered"><i className="badge__dot" />{nReg} registered</span>}
      </div>}
      {members.map((x) => (
        <button key={x.id} className="family__row" onClick={() => onOpen(x)}>
          <Avatar name={x.name} size="sm" status={x.status} />
          <span style={{ flex: 1, minWidth: 0 }}><b style={{ display: 'block' }}>{x.name}</b><span className="muted family__rel">{relText(x)}</span><StatusBadge s={x.status} /><TeamLine list={teamFor(x)} me={me} /></span>
          <Icon n="fwd" s={18} />
        </button>
      ))}
      <div className="row family-actions" style={{ marginTop: 12, flexWrap: 'nowrap' }}>
        {best ? <a className="btn btn--primary grow" href={`tel:${tenDigits(best.phone)}`} onClick={() => onCall(best)}><Icon n="phone" s={17} />Call {firstName(best.name)}</a>
          : <span className="muted" style={{ flex: 1 }}>No phone number in this family</span>}
        {pending.length > 0 && members.length > 1 && <button className="btn btn--secondary" onClick={() => onSpoke(pending)}><Icon n="check" s={18} w={2.6} />Spoke to all</button>}
      </div>
    </article>
  );
}
