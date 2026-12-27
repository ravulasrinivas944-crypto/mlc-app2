import { useState } from 'react';
import { sb } from '../lib/supabase';
import { isNetworkError } from '../sync/merge';
import { Icon } from '../ui/Icon';
import { Monuments, Portrait } from '../ui/Splash';

export function Login() {
  const [email, setEmail] = useState(''); const [pw, setPw] = useState('');
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const [see, setSee] = useState(false);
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
      <Monuments />
      <div className="login-hero">
        <Portrait />
        <h1>MLC Connect</h1>
        <p>Shri Kancharla Bhupal Reddy<br />Ex MLA, Nalgonda</p>
      </div>
      <form className="login stack" style={{ gap: 16 }} onSubmit={go}>
        <div>
          <h2 className="h1">Sign in</h2>
          <p className="muted" style={{ margin: '4px 0 0' }}>Use the email and password your admin gave you.</p>
        </div>
        <label className="field"><span className="field__label">Email</span><input className="input" type="email" autoComplete="username" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@gmail.com" /></label>
        <div className="field"><label className="field__label" htmlFor="login-pw">Password</label>
          <div style={{ position: 'relative' }}><input id="login-pw" className="input" style={{ paddingRight: 54 }} type={see ? 'text' : 'password'} autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} /><button type="button" className="icon-btn search__btn" aria-label={see ? 'Hide password' : 'Show password'} aria-pressed={see} onClick={() => setSee(!see)}><Icon n={see ? 'eyeOff' : 'eye'} s={22} /></button></div>
        </div>
        {err && <p className="field__error" role="alert" style={{ margin: 0 }}>{err}</p>}
        <button className="btn btn--primary btn--lg btn--block" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        <p className="faint" style={{ margin: 0, textAlign: 'center' }}>Your team can see whom you called or messaged. Passwords and message text are never recorded.</p>
      </form>
    </div>
  );
}
