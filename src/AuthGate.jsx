import React, { useEffect, useState } from 'react';
import { db } from './db.js';

export default function AuthGate({ children }) {
  const [session, setSession] = useState(undefined);
  const [profileState, setProfileState] = useState(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!db) return;
    const { data: { subscription } } = db.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
    });
    return () => subscription.unsubscribe();
  }, []);

  const userId = session?.user?.id;
  useEffect(() => {
    if (!db || !userId) return;
    let cancelled = false;
    setProfileState(null);
    async function load() {
      try {
        const { data, error } = await db.from('staff_profiles')
          .select('id,name,role,active,teacher_id').eq('id', userId).maybeSingle();
        if (cancelled) return;
        if (error) throw error;
        setProfileState({ userId, profile: data, error: '' });
      } catch (err) {
        if (!cancelled) setProfileState({ userId, profile: null, error: err.message });
      }
    }
    load();
    return () => { cancelled = true; };
  }, [userId]);

  async function login(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const { error } = await db.auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw error;
      setPassword('');
    } catch (err) {
      setError(err.message || 'Không thể đăng nhập.');
    } finally { setBusy(false); }
  }

  async function logout() {
    setError('');
    const { error } = await db.auth.signOut();
    if (error) setError(error.message);
    else { setProfileState(null); setPassword(''); }
  }

  const screen = content => (
    <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 20 }}>
      <section className="panel" style={{ width: 'min(100%, 420px)' }}>
        <h1>Việt Hưng</h1>{content}
        {error && <p role="alert" style={{ color: '#b91c1c' }}>{error}</p>}
      </section>
    </main>
  );
  const field = { width: '100%', padding: 12, border: '1px solid #cbd5e1', borderRadius: 8 };
  const button = { padding: 12, border: 0, borderRadius: 8, background: '#142e36', color: 'white', cursor: 'pointer' };

  if (!db) return screen(<p>Chưa cấu hình Supabase trong .env.local.</p>);
  if (session === undefined) return screen(<p>Đang kiểm tra phiên đăng nhập...</p>);
  if (!session) return screen(
    <form onSubmit={login} style={{ display: 'grid', gap: 12 }}>
      <p>Đăng nhập hệ thống quản lý đào tạo</p>
      <label htmlFor="login-email">Email</label>
      <input id="login-email" style={field} type="email" autoComplete="username" required value={email} onChange={e => setEmail(e.target.value)} />
      <label htmlFor="login-password">Mật khẩu</label>
      <input id="login-password" style={field} type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} />
      <button style={button} disabled={busy} type="submit">{busy ? 'Đang đăng nhập...' : 'Đăng nhập'}</button>
    </form>
  );
  if (profileState?.userId !== userId) return screen(<p>Đang kiểm tra quyền truy cập...</p>);
  const profile = profileState.profile;
  if (!profile?.active || !['admin','ktv','teacher'].includes(profile.role)) return screen(<>
    <p>{profileState.error || 'Tài khoản chưa được cấp quyền hoặc đã bị vô hiệu hóa.'}</p>
    <button style={button} onClick={logout}>Đăng xuất</button>
  </>);
  return children(profile, logout, error);
}
