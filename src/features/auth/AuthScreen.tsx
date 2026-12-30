import { Stethoscope } from 'lucide-react';
import { useState } from 'react';
import { AppFooter } from '../../components/ui/AppFooter';
import type { Clinic, SignupForm } from '../../types';

export function AuthScreen({
  mode, setMode, clinics, error, onLogin, onSignup,
}: {
  mode: 'login' | 'signup';
  setMode: (m: 'login' | 'signup') => void;
  clinics: Clinic[];
  error: string;
  onLogin: (email: string, password: string) => void;
  onSignup: (form: SignupForm) => void;
}) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [signup, setSignup] = useState<SignupForm>({
    name: '', email: '', password: '', phone: '', title: 'Physiotherapist',
    clinicId: clinics[0]?.id ?? '',
  });

  return (
    <main className="auth-layout">
      <section className="auth-hero">
        <div className="brand large">
          <div className="brand-mark"><Stethoscope size={26} /></div>
          <div>
            <strong>PhysioCare Portal</strong>
            <span>Internal clinic management</span>
          </div>
        </div>
        <h1>One calm workspace for patients, therapies, and home visits.</h1>
        <div className="hero-stats">
          <span><strong>3</strong>clinics</span>
          <span><strong>Role-based</strong> access</span>
          <span><strong>Clinic + Home</strong> sessions</span>
        </div>
      </section>

      <section className="auth-panel">
        <div className="segmented">
          <button className={mode === 'login' ? 'active' : ''} onClick={() => setMode('login')}>Login</button>
          <button className={mode === 'signup' ? 'active' : ''} onClick={() => setMode('signup')}>Staff signup</button>
        </div>

        {mode === 'login' ? (
          <form onSubmit={(e) => { e.preventDefault(); onLogin(email, password); }} className="form-grid">
            <label>Email<input required type="email" value={email} autoComplete="username" onChange={(e) => setEmail(e.target.value)} /></label>
            <label>Password<input required type="password" value={password} autoComplete="current-password" onChange={(e) => setPassword(e.target.value)} /></label>
            <button className="primary-button" type="submit">Enter portal</button>
          </form>
        ) : (
          <form onSubmit={(e) => { e.preventDefault(); onSignup(signup); }} className="form-grid">
            <label>Full name<input required value={signup.name} onChange={(e) => setSignup({ ...signup, name: e.target.value })} /></label>
            <label>Email<input required type="email" value={signup.email} onChange={(e) => setSignup({ ...signup, email: e.target.value })} /></label>
            <label>Password<input required type="password" value={signup.password} onChange={(e) => setSignup({ ...signup, password: e.target.value })} /></label>
            <label>Phone<input required value={signup.phone} onChange={(e) => setSignup({ ...signup, phone: e.target.value })} /></label>
            <label>Title<input required value={signup.title} onChange={(e) => setSignup({ ...signup, title: e.target.value })} /></label>
            <label>
              Clinic
              <select required value={signup.clinicId} onChange={(e) => setSignup({ ...signup, clinicId: e.target.value })}>
                {clinics.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
            <button className="primary-button" type="submit">Create staff account</button>
          </form>
        )}
        {error && <div className="notice">{error}</div>}
      </section>
      <AppFooter onDark />
    </main>
  );
}
