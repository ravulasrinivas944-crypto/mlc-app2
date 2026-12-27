import { useRef, useState } from 'react';
import { readPhoto } from '../app/contact';
import { useApp } from '../app/context';
import { fillMessage, KEYS, SAMPLE, unknownKeys } from '../lib/text';
import { useFeedback } from '../ui/feedback';
import { Icon } from '../ui/Icon';

export function Messages() {
  const app = useApp();
  return (
    <div className="stack">
      <MessageCard title="Thank-you message" desc="For registered voters and voters whose status is unknown." text={app.common} save={app.setCommon}
        photo={app.photo} setPhoto={app.setPhoto} placeholder="e.g. Namaste {name} garu, thank you for registering…" />
      <MessageCard title="“Please register” message" desc="For voters marked Not registered."
        text={app.register} save={app.setRegister} photo={app.regPhoto} setPhoto={app.setRegPhoto} placeholder="e.g. Namaste {name} garu, your name is not in the new voter list…" />
    </div>
  );
}

function MessageCard({ title, desc, text, save, photo, setPhoto, placeholder }: { title: string; desc: string; text: string; save: (t: string) => void; photo: string; setPhoto: (d: string) => void; placeholder: string }) {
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
      <div><h3 className="h3">{title}</h3><p className="muted" style={{ marginTop: 2 }}>{desc}</p></div>
      {editing ? (
        <>
          <textarea ref={ta} className="input" value={draft} placeholder={placeholder} onChange={(e) => setDraft(e.target.value)} aria-label={title} />
          <div><p className="muted" style={{ marginBottom: 8 }}>Tap to add the voter's own details:</p><div className="row">{KEYS.map((k) => <button key={k} className="token" onClick={() => insert(k)}>{'{' + k + '}'}</button>)}</div></div>
          {unk.length > 0 && <p className="field__error" style={{ margin: 0 }}>Unknown placeholder{unk.length > 1 ? 's' : ''}: {unk.map((u) => '{' + u + '}').join(', ')}. They will be sent as typed.</p>}
          <div className="row" style={{ flexWrap: 'nowrap' }}>
            {text && <button className="btn btn--secondary" style={{ flex: 1 }} onClick={() => { setDraft(text); setEditing(false); }}>Cancel</button>}
            <button className="btn btn--primary" style={{ flex: 1 }} onClick={() => { save(draft.trim() ? draft : ''); setEditing(!draft.trim()); }}>Save message</button>
          </div>
        </>
      ) : (
        <>
          <div className="preview">
            <span className="preview__who">What {SAMPLE.name} will see in WhatsApp</span>
            <div className="preview__bubble">{photo && <img src={photo} alt="Photo sent with this message" />}<div className="preview__text">{fillMessage(text, SAMPLE)}</div></div>
          </div>
          <div className="row" style={{ flexWrap: 'nowrap' }}>
            <button className="btn btn--secondary" style={{ flex: 1 }} onClick={() => { setDraft(text); setEditing(true); }}><Icon n="edit" s={18} />Edit</button>
            <button className="btn btn--danger" style={{ flex: 1 }} onClick={async () => { if (await fb.confirm({ title: 'Clear this message?', body: 'Chats will open without any text until you write a new one.', ok: 'Clear', danger: true })) { save(''); setDraft(''); setEditing(true); } }}><Icon n="trash" s={18} />Clear</button>
          </div>
        </>
      )}
      <div className="row" style={{ borderTop: '1px solid var(--border)', paddingTop: 14 }}>
        {editing && photo && <img className="thumb" src={photo} alt="Photo sent with this message" />}
        <label className="btn btn--secondary" style={{ flex: 1 }}><Icon n="image" s={19} />{photo ? 'Change photo' : 'Add photo'}<input type="file" accept="image/*" hidden onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} /></label>
        {photo && <button className="btn btn--danger" onClick={() => setPhoto('')}>Remove photo</button>}
      </div>
    </section>
  );
}
