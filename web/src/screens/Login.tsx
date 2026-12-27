import { useState } from 'react';
import { sb } from '../lib/supabase';
import { isNetworkError } from '../sync/merge';
import { Monuments } from '../ui/Splash';

export function Login() {
  const [email, setEmail] = useState(''); const [pw, setPw] = useState('');
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  async function go(e?: React.FormEvent) {
    e?.preventDefault();
    if (!email.trim() || !pw) { setErr('Enter your email and password.'); return; }
    setBusy(true); setErr('');
    const { error } = await sb.auth.signInWithPassword({ email: email.trim(), password: pw });
    setBusy(false);
    if (error) setErr(isNetworkError(error) ? 'No internet connection. Try again when you have signal.' : 'Wrong email or password.');
  }
  return (
    <div className="login-screen">
      <div className="splash__mesh" aria-hidden="true" />
      <div className="splash__grain" aria-hidden="true" />
      <Monuments labels={false} />
      <div className="login-hero">
        <img src="./brand/leader.webp" alt="" width={96} height={96} />
        <h1>MLC Connect</h1>
        <p>Shri Kancharla Bhupal Reddy · Ex MLA, Nalgonda</p>
      </div>
      <form className="login stack" style={{ gap: 16 }} onSubmit={go}>
        <div>
          <h2 className="h1" style={{ fontSize: 24 }}>Welcome back</h2>
          <p className="muted" style={{ margin: '4px 0 0' }}>Sign in with your team email and password.</p>
        </div>
        <label className="field"><span className="field__label">Email</span><input className="input" type="email" autoComplete="username" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@gmail.com" /></label>
        <label className="field"><span className="field__label">Password</span><input className="input" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} /></label>
        {err && <p className="field__error" role="alert" style={{ margin: 0 }}>{err}</p>}
        <button className="btn btn--primary btn--lg btn--block" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        <p className="faint" style={{ margin: 0, textAlign: 'center' }}>Your Call/SMS/WhatsApp taps are visible to your team and the admin. Passwords and message text are never recorded.</p>
      </form>
    </div>
  );
}
