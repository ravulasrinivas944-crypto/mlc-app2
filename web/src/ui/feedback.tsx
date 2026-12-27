/* App-styled confirm / prompt dialogs, action sheets and toasts (replacing the browser's pop-up boxes). */
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Icon, type IconName } from './Icon';

type Confirm = { kind: 'confirm'; title: string; body?: string; ok: string; danger?: boolean; resolve: (v: boolean) => void };
type Prompt = { kind: 'prompt'; title: string; body?: string; label: string; value: string; ok: string; tel?: boolean; resolve: (v: string | null) => void };
export type SheetItem = { icon: IconName; label: string; onClick: () => void; danger?: boolean };
type Sheet = { kind: 'sheet'; title?: string; items: SheetItem[]; resolve: () => void };
type Modal = Confirm | Prompt | Sheet;
type Toast = { text: string; error?: boolean; id: number };

interface Feedback {
  confirm: (o: { title: string; body?: string; ok?: string; danger?: boolean }) => Promise<boolean>;
  prompt: (o: { title: string; body?: string; label: string; value?: string; ok?: string; tel?: boolean }) => Promise<string | null>;
  sheet: (items: SheetItem[], title?: string) => void;
  toast: (text: string, error?: boolean) => void;
}
const Ctx = createContext<Feedback | null>(null);
export const useFeedback = () => { const c = useContext(Ctx); if (!c) throw new Error('FeedbackProvider missing'); return c; };

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [modal, setModal] = useState<Modal | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const [text, setText] = useState('');
  const input = useRef<HTMLInputElement>(null);

  const api: Feedback = {
    confirm: useCallback((o) => new Promise<boolean>((resolve) => setModal({ kind: 'confirm', ok: o.ok || 'OK', ...o, resolve })), []),
    prompt: useCallback((o) => new Promise<string | null>((resolve) => { setText(o.value || ''); setModal({ kind: 'prompt', ok: o.ok || 'Save', value: o.value || '', ...o, resolve }); }), []),
    sheet: useCallback((items, title) => setModal({ kind: 'sheet', items, title, resolve: () => {} }), []),
    toast: useCallback((t, error) => setToast({ text: t, error, id: Date.now() }), []),
  };
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), toast.error ? 7000 : 3500); return () => clearTimeout(t); }, [toast]);
  useEffect(() => { if (modal?.kind === 'prompt') setTimeout(() => input.current?.select(), 50); }, [modal]);
  useEffect(() => {
    if (!modal) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey);
  });
  (window as unknown as { __closeModal?: () => boolean }).__closeModal = () => { if (!modal) return false; close(); return true; };

  function close() {
    if (!modal) return;
    if (modal.kind === 'confirm') modal.resolve(false); else if (modal.kind === 'prompt') modal.resolve(null); else modal.resolve();
    setModal(null);
  }
  function done(v?: boolean) {
    if (!modal) return;
    if (modal.kind === 'confirm') modal.resolve(!!v); else if (modal.kind === 'prompt') modal.resolve(text); else modal.resolve();
    setModal(null);
  }

  return (
    <Ctx.Provider value={api}>
      {children}
      {modal && (
        <div className="scrim" onClick={close}>
          <div className="sheet" role="dialog" aria-modal="true" aria-label={modal.title || 'Options'} onClick={(e) => e.stopPropagation()}>
            <div className="sheet__grip" />
            {modal.kind === 'sheet' ? (
              <>
                {modal.title && <p className="sheet__title">{modal.title}</p>}
                {modal.items.map((it) => (
                  <button key={it.label} className={'sheet__item' + (it.danger ? ' sheet__item--danger' : '')} onClick={() => { setModal(null); it.onClick(); }}>
                    <Icon n={it.icon} s={20} />{it.label}
                  </button>
                ))}
              </>
            ) : (
              <>
                <p className="sheet__title">{modal.title}</p>
                {modal.body && <p className="sheet__body">{modal.body}</p>}
                {modal.kind === 'prompt' && (
                  <label className="field"><span className="field__label">{modal.label}</span>
                    <input ref={input} className="input" {...(modal.tel ? { type: 'tel', inputMode: 'numeric' as const, maxLength: 16 } : {})} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') done(); }} />
                  </label>
                )}
                <div className="sheet__actions">
                  <button className="btn btn--secondary" onClick={close}>Cancel</button>
                  <button className={'btn ' + (modal.kind === 'confirm' && modal.danger ? 'btn--danger' : 'btn--primary')} onClick={() => done(true)}>{modal.ok}</button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
      {toast && <div key={toast.id} className={'toast' + (toast.error ? ' toast--error' : '')} role="status" onClick={() => setToast(null)}>{toast.text}</div>}
    </Ctx.Provider>
  );
}
