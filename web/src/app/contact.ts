/* WhatsApp / SMS / Call. Not-registered members get the "please register" message and its photo. */
import type { MouseEvent } from 'react';
import { fillMessage, tenDigits, validPhone, waNumber } from '../lib/text';
import type { Member } from '../lib/types';
import { store } from '../sync/store';
import { useApp } from './context';

interface WaShare { send: (o: { phone: string; text: string; image: string; mime: string }) => Promise<void> }
type Cap = { isNativePlatform?: () => boolean; Plugins?: { WaShare?: WaShare } };
const native = (): WaShare | null => {
  const c = (window as unknown as { Capacitor?: Cap }).Capacitor;
  return c && c.isNativePlatform && c.isNativePlatform() && c.Plugins && c.Plugins.WaShare ? c.Plugins.WaShare : null;
};

export function useContact(toast: (t: string, error?: boolean) => void) {
  const app = useApp();
  const textFor = (m: Member) => fillMessage(m.status === 'not_registered' ? app.register : app.common, m);
  const photoFor = (m: Member) => (m.status === 'not_registered' ? app.regPhoto : app.photo);
  const links = (m: Member) => {
    const body = encodeURIComponent(textFor(m));
    return validPhone(m.phone)
      ? { wa: `https://wa.me/${waNumber(m.phone)}?text=${body}`, sms: `sms:${tenDigits(m.phone)}?body=${body}`, tel: `tel:${tenDigits(m.phone)}` }
      : null;
  };
  async function whatsapp(e: MouseEvent, m: Member) {
    store.recordContact('whatsapp', m);
    const text = textFor(m), photo = photoFor(m), url = `https://wa.me/${waNumber(m.phone)}?text=${encodeURIComponent(text)}`;
    const nat = native();
    if (nat) {
      e.preventDefault();
      try { await nat.send({ phone: waNumber(m.phone), text, image: photo ? photo.split(',')[1] : '', mime: 'image/jpeg' }); }
      catch (x) {
        if (String((x as Error)?.message || x).includes('WHATSAPP_NOT_INSTALLED')) { toast('WhatsApp is not installed on this phone.', true); return; }
        window.open(url, '_blank', 'noopener');
      }
      return;
    }
    if (!photo) return; // the link opens WhatsApp with the text
    e.preventDefault();
    try {
      const b = await (await fetch(photo)).blob();
      const f = new File([b], 'photo.' + (b.type.split('/')[1] || 'jpg'), { type: b.type });
      if (navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], text }); return; }
    } catch { /* fall back to text only */ }
    window.open(url, '_blank', 'noopener');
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
