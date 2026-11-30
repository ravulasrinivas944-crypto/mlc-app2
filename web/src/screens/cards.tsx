import { memo, type MouseEvent } from 'react';
import { firstName, relText, tenDigits, validPhone } from '../lib/text';
import type { Member, TeamContact } from '../lib/types';
import { Icon } from '../ui/Icon';
import { Avatar, StatusBadge, TeamLine, WardBadge } from '../ui/parts';

export interface ContactApi {
  links: (m: Member) => { wa: string; sms: string; tel: string } | null;
  whatsapp: (e: MouseEvent, m: Member) => void;
  sms: (m: Member) => void;
  call: (m: Member) => void;
}

export function Actions({ m, c, big }: { m: Member; c: ContactApi; big?: boolean }) {
  const l = c.links(m), ask = m.status === 'not_registered';
  const label = !l ? 'No phone' : ask ? 'Ask to register' : 'WhatsApp';
  return (
    <>
      <a className={'btn ' + (ask ? 'btn--warn' : 'btn--whatsapp') + (big ? ' btn--lg grow' : '')} href={l?.wa} target="_blank" rel="noopener" aria-disabled={!l}
        onClick={(e) => l && c.whatsapp(e, m)}><Icon n="msg" s={18} /><span className="btn__text">{label}</span></a>
      <a className={'btn btn--secondary' + (big ? ' btn--lg' : '')} href={l?.sms} aria-disabled={!l} aria-label="SMS" onClick={() => l && c.sms(m)}>
        <Icon n="sms" s={18} />{big && <span className="btn__text btn__text--opt">SMS</span>}</a>
      <a className={'btn btn--secondary' + (big ? ' btn--lg' : '')} href={l?.tel} aria-disabled={!l} aria-label="Call" onClick={() => l && c.call(m)}>
        <Icon n="phone" s={18} />{big && <span className="btn__text btn__text--opt">Call</span>}</a>
    </>
  );
}

export const MemberCard = memo(function MemberCard({ m, team, me, showWard, onOpen, c }: { m: Member; team: TeamContact[]; me: string; showWard?: boolean; onOpen: (m: Member) => void; c: ContactApi }) {
  const rel = relText(m);
  return (
    <article className={'member' + (m.status ? ' member--' + m.status : '')}>
      <button className="member__main" onClick={() => onOpen(m)}>
        <Avatar name={m.name} status={m.status} />
        <span className="member__info">
          <span className="member__name">{m.name}</span>
          {(rel || m.house) && <span className="member__meta">{[rel, m.house].filter(Boolean).join(' · ')}</span>}
          {m.street && <span className="member__meta"><Icon n="pin" s={13} />{m.street}</span>}
          <TeamLine list={team} me={me} />
          {(m.status || showWard || m.review || m.psNo) && (
            <span className="member__tags">
              <StatusBadge s={m.status} />
              {showWard && <WardBadge w={m.ward} />}
              {(m.psNo || m.serial) && <span className="badge">{[m.psNo && 'PS ' + m.psNo, m.serial && 'Sl ' + m.serial].filter(Boolean).join(' · ')}</span>}
              {m.review && <span className="badge badge--review">To check</span>}
            </span>
          )}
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
        <span className="family__icon"><Icon n="house" s={20} /></span>
        <span style={{ flex: 1, minWidth: 0 }}><b>{head.house ? 'H.No. ' + head.house : head.name}</b><span className="faint" style={{ display: 'block' }}>{head.street}</span></span>
        <span className="badge">{members.length} {members.length > 1 ? 'votes' : 'vote'}</span>
      </div>
      {(nNot > 0 || nReg > 0) && <div className="row" style={{ marginTop: 10 }}>
        {nNot > 0 && <span className="badge badge--not_registered"><i className="badge__dot" />{nNot} not registered</span>}
        {nReg > 0 && <span className="badge badge--registered"><i className="badge__dot" />{nReg} registered</span>}
      </div>}
      {members.map((x) => (
        <button key={x.id} className="family__row" onClick={() => onOpen(x)}>
          <Avatar name={x.name} size="sm" status={x.status} />
          <span style={{ flex: 1, minWidth: 0 }}><b style={{ display: 'block' }}>{x.name}</b><span className="faint">{relText(x)}</span><br /><TeamLine list={teamFor(x)} me={me} /></span>
          <StatusBadge s={x.status} /><Icon n="fwd" s={16} />
        </button>
      ))}
      <div className="row family-actions" style={{ marginTop: 12, flexWrap: 'nowrap' }}>
        {best ? <a className="btn btn--whatsapp grow" style={{ flex: 1 }} href={`tel:${tenDigits(best.phone)}`} onClick={() => onCall(best)}><Icon n="phone" s={17} />Call {firstName(best.name)}</a>
          : <span className="muted" style={{ flex: 1 }}>No phone number in this family</span>}
        {pending.length > 0 && members.length > 1 && <button className="btn btn--secondary" onClick={() => onSpoke(pending)}><Icon n="users" s={17} />Spoke to family</button>}
      </div>
    </article>
  );
}
