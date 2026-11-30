import { useRef, useState } from 'react';
import { readPhoto } from '../app/contact';
import { useApp } from '../app/context';
import { fillMessage, KEYS, SAMPLE, unknownKeys } from '../lib/text';
import { useFeedback } from '../ui/feedback';
import { Icon, type IconName } from '../ui/Icon';

export function Messages() {
  const app = useApp();
  return (
    <div className="stack" style={{ gap: 16 }}>
      <MessageCard icon="msg" title="Thank-you message" desc="Sent to everyone who is not marked Not registered." text={app.common} save={app.setCommon}
        photo={app.photo} setPhoto={app.setPhoto} placeholder="e.g. Namaste {name} garu, thank you for registering…" />
      <MessageCard icon="alert" title="“Please register” message" desc="Sent automatically to members marked Not registered, with its own photo." warn
        text={app.register} save={app.setRegister} photo={app.regPhoto} setPhoto={app.setRegPhoto} placeholder="e.g. Namaste {name} garu, your name is not in the new voter list…" />
    </div>
  );
}

function MessageCard({ icon, title, desc, text, save, photo, setPhoto, placeholder, warn }: { icon: IconName; title: string; desc: string; text: string; save: (t: string) => void; photo: string; setPhoto: (d: string) => void; placeholder: string; warn?: boolean }) {
  const fb = useFeedback();
  const [editing, setEditing] = useState(!text);
  const [draft, setDraft] = useState(text);
  const ta = useRef<HTMLTextAreaElement>(null);
  const unk = unknownKeys(draft);
  const insert = (k: string) => {
    const el = ta.current, tag = '{' + k + '}';
    if (!el) { setDraft(draft + tag); return; }
    const a = el.selectionStart, b = el.selectionEnd;
    setDraft(draft.slice(0, a) + tag + draft.slice(b));
    setTimeout(() => { el.focus(); el.selectionStart = el.selectionEnd = a + tag.length; }, 0);
  };
  const pick = async (f?: File) => { if (f) { try { setPhoto(await readPhoto(f)); } catch { fb.toast('Could not read that photo.', true); } } };

  return (
    <section className="card stack">
      <div className="row" style={{ flexWrap: 'nowrap', alignItems: 'flex-start' }}>
        <span className="nudge__icon"><Icon n={icon} s={20} /></span>
        <span><h3 className="h3">{title}</h3><span className="muted">{desc}</span></span>
      </div>
      {editing ? (
        <>
          <textarea ref={ta} className="input" value={draft} placeholder={placeholder} onChange={(e) => setDraft(e.target.value)} aria-label={title} />
          <div className="row">{KEYS.map((k) => <button key={k} className="token" onClick={() => insert(k)}>{'{' + k + '}'}</button>)}</div>
          {unk.length > 0 && <p className="field__error" style={{ margin: 0 }}>Unknown placeholder{unk.length > 1 ? 's' : ''}: {unk.map((u) => '{' + u + '}').join(', ')}. They will be sent as typed.</p>}
          <div className="row" style={{ flexWrap: 'nowrap' }}>
            {text && <button className="btn btn--secondary" style={{ flex: 1 }} onClick={() => { setDraft(text); setEditing(false); }}>Cancel</button>}
            <button className={'btn ' + (warn ? 'btn--warn' : 'btn--primary')} style={{ flex: 1 }} onClick={() => { save(draft.trim() ? draft : ''); setEditing(!draft.trim()); }}>Save</button>
          </div>
        </>
      ) : (
        <>
          <div className={'preview' + (warn ? ' preview--warn' : '')}>
            <span className="faint" style={{ display: 'block', marginBottom: 8, fontWeight: 600 }}>PREVIEW · HOW {SAMPLE.name.toUpperCase()} WILL SEE IT</span>
            {photo && <img src={photo} alt="Photo sent with this message" />}
            <div className="preview__text">{fillMessage(text, SAMPLE)}</div>
          </div>
          <div className="row" style={{ flexWrap: 'nowrap' }}>
            <button className="btn btn--secondary" style={{ flex: 1 }} onClick={() => { setDraft(text); setEditing(true); }}><Icon n="edit" s={16} />Edit</button>
            <button className="btn btn--danger" style={{ flex: 1 }} onClick={async () => { if (await fb.confirm({ title: 'Clear this message?', body: 'Chats will open without any text until you write a new one.', ok: 'Clear', danger: true })) { save(''); setDraft(''); setEditing(true); } }}><Icon n="trash" s={16} />Clear</button>
          </div>
        </>
      )}
      <div className="row" style={{ borderTop: '1px solid var(--border)', paddingTop: 12 }}>
        {editing && photo && <img className="thumb" src={photo} alt="Photo sent with this message" />}
        <label className="btn btn--secondary" style={{ flex: 1 }}><Icon n="image" s={16} />{photo ? 'Change photo' : 'Add photo'}<input type="file" accept="image/*" hidden onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} /></label>
        {photo && <button className="btn btn--danger" onClick={() => setPhoto('')}>Remove photo</button>}
      </div>
    </section>
  );
}
