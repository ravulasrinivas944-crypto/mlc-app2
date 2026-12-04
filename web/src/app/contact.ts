/* WhatsApp / SMS / Call. Not-registered members get the "please register" message and its photo. */
import type { MouseEvent } from 'react';
import { fillMessage, firstName, tenDigits, validPhone, waNumber } from '../lib/text';
import { useFeedback } from '../ui/feedback';
import type { Member } from '../lib/types';
import { store } from '../sync/store';
import { useApp } from './context';

interface WaShare { send: (o: { phone: string; text: string; image: string; mime: string }) => Promise<void> }
type Cap = { isNativePlatform?: () => boolean; Plugins?: { WaShare?: WaShare } };
const native = (): WaShare | null => {
  const c = (window as unknown as { Capacitor?: Cap }).Capacitor;
  return c && c.isNativePlatform && c.isNativePlatform() && c.Plugins && c.Plugins.WaShare ? c.Plugins.WaShare : null;
};

const RETURN_WINDOW_MS = 10 * 60 * 1000;
let pendingBack: (() => void) | null = null;

export function useContact() {
  const app = useApp(), fb = useFeedback();
  const textFor = (m: Member) => fillMessage(m.status === 'not_registered' ? app.register : app.common, m);
  const photoFor = (m: Member) => (m.status === 'not_registered' ? app.regPhoto : app.photo);
  const links = (m: Member) => {
    const body = encodeURIComponent(textFor(m));
    return validPhone(m.phone)
      ? { wa: `https://wa.me/${waNumber(m.phone)}?text=${body}`, sms: `sms:${tenDigits(m.phone)}?body=${body}`, tel: `tel:${tenDigits(m.phone)}` }
      : null;
  };

  /** Shares only the photo. WhatsApp has no official way to attach a photo to a given number, so this opens its
      "Send to" list, where the voter whose chat was just opened is at the top. */
  async function sendPhoto(m: Member, photo: string) {
    const nat = native();
    try {
      if (nat) { await nat.send({ phone: waNumber(m.phone), text: '', image: photo.split(',')[1] || '', mime: 'image/jpeg' }); return; }
      const b = await (await fetch(photo)).blob();
      const f = new File([b], 'photo.' + (b.type.split('/')[1] || 'jpg'), { type: b.type });
      if (navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f] }); return; }
      fb.toast('This phone cannot share photos from the browser. Use the app.', true);
    } catch (x) {
      if (String((x as Error)?.message || x).includes('WHATSAPP_NOT_INSTALLED')) fb.toast('WhatsApp is not installed on this phone.', true);
    }
  }

  /** "Please register": the photo and the message go together in one send. WhatsApp opens its "Send to" list
      with both attached and the person picks the voter there (only saved numbers are listed). If sharing
      fails, the voter's chat opens with the message only. */
  async function sendTogether(m: Member, photo: string) {
    const text = textFor(m), nat = native();
    fb.toast(`In WhatsApp, pick ${firstName(m.name)} (${tenDigits(m.phone)})`);
    try {
      if (nat) { await nat.send({ phone: waNumber(m.phone), text, image: photo.split(',')[1] || '', mime: 'image/jpeg' }); return; }
      const b = await (await fetch(photo)).blob();
      const f = new File([b], 'photo.' + (b.type.split('/')[1] || 'jpg'), { type: b.type });
      if (navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], text }); return; }
    } catch (x) {
      const msg = String((x as Error)?.message || x);
      if (msg.includes('WHATSAPP_NOT_INSTALLED')) { fb.toast('WhatsApp is not installed on this phone.', true); return; }
      if ((x as Error)?.name === 'AbortError') return; // closed the share list
    }
    const l = links(m); if (l) window.open(l.wa, '_blank', 'noopener');
  }

  /** WhatsApp button: the link (wa.me, WhatsApp's official way) opens this voter's chat with the message typed in.
      The thank-you photo is offered when the person comes back from WhatsApp (the register photo goes with its message). */
  function whatsapp(e: MouseEvent, m: Member) {
    store.recordContact('whatsapp', m);
    const photo = photoFor(m);
    if (!photo) return; // nothing else to do: the link itself opens the chat
    if (m.status === 'not_registered') { e.preventDefault(); void sendTogether(m, photo); return; }
    // Offer the photo only after a real trip to WhatsApp: the app must go to the background and come back
    // within 10 minutes. Only the latest tap counts, so quick double taps never stack up two offers.
    if (pendingBack) document.removeEventListener('visibilitychange', pendingBack);
    const since = Date.now();
    let left = false;
    const back = () => {
      if (document.visibilityState === 'hidden') { left = true; return; }
      if (!left) return;
      document.removeEventListener('visibilitychange', back);
      if (pendingBack === back) pendingBack = null;
      if (Date.now() - since > RETURN_WINDOW_MS) return;
      fb.sheet([{ icon: 'image', label: `Send the photo to ${firstName(m.name)}`, onClick: () => { void sendPhoto(m, photo); } }],
        'Message sent? Send the photo too');
    };
    pendingBack = back;
    document.addEventListener('visibilitychange', back);
    // a tap that never opened WhatsApp is forgotten after the window too
    setTimeout(() => { if (pendingBack === back && !left) { document.removeEventListener('visibilitychange', back); pendingBack = null; } }, RETURN_WINDOW_MS);
  }
  return { links, whatsapp, sms: (m: Member) => store.recordContact('sms', m), call: (m: Member) => store.recordContact('call', m) };
}

/** Resizes a picked image to max 1280px JPEG (keeps phone storage small). */
export function readPhoto(file: File): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => {
      const im = new Image();
      im.onload = () => {
        const k = Math.min(1, 1280 / Math.max(im.width, im.height));
        const c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
        c.getContext('2d')!.drawImage(im, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', 0.85));
      };
      im.onerror = () => res(String(r.result));
      im.src = String(r.result);
    };
    r.onerror = () => rej(r.error);
    r.readAsDataURL(file);
  });
}
