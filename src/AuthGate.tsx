import { useEffect, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { ArrowUpRight, ShieldCheck } from 'lucide-react'
import { isSupabaseConfigured, supabase } from './lib/supabase'
import { WorkspaceApp } from './App'

export default function AuthGate() {
  const [session, setSession] = useState<Session | null>(null)
  const [role, setRole] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [signup, setSignup] = useState(false)

  useEffect(() => {
    if (!supabase) { setLoading(false); return }
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, next) => setSession(next))
    return () => subscription.unsubscribe()
  }, [])

  useEffect(() => {
    let alive = true
    async function verifyRole() {
      if (!supabase || !session) { setRole(''); setLoading(false); return }
      setLoading(true)
      const { data, error: roleError } = await supabase.from('user_roles').select('role').eq('user_id', session.user.id)
      if (!alive) return
      if (roleError) setError('Could not verify account permissions. Please refresh and try again.')
      const roles = (data ?? []).map(row => row.role)
      setRole(roles.includes('super_admin') ? 'super_admin' : roles.includes('admin') ? 'admin' : roles.includes('creator') ? 'creator' : 'customer')
      setLoading(false)
    }
    void verifyRole()
    return () => { alive = false }
  }, [session])

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!supabase) return
    setBusy(true); setError(''); setMessage('')
    const result = signup
      ? await supabase.auth.signUp({ email: email.trim(), password, options: { data: { display_name: name.trim() } } })
      : await supabase.auth.signInWithPassword({ email: email.trim(), password })
    setBusy(false)
    if (result.error) setError(result.error.message)
    else if (signup && !result.data.session) setMessage('Check your inbox to confirm your email, then sign in.')
    else setMessage('Signed in. Verifying your workspace…')
  }

  async function signOut() {
    if (supabase) await supabase.auth.signOut()
    window.history.replaceState({}, '', '/login')
    setSession(null)
  }

  if (!isSupabaseConfigured) return <AuthFrame><AuthCard><Brand/><h1>Supabase configuration needed</h1><p>Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in your deployment environment.</p></AuthCard></AuthFrame>
  if (loading) return <AuthFrame><AuthCard><Brand/><div className="auth-spinner"/><p>Verifying secure workspace access…</p></AuthCard></AuthFrame>
  if (!session) return <AuthFrame><AuthCard>
    <Brand/><div className="eyebrow">ALPHENTRA ACCOUNT</div><h1>{signup ? 'Create your account' : 'Welcome back'}</h1>
    <p>Sign in to access your MT5 automation workspace.</p>
    <form className="auth-form" onSubmit={submit}>
      {signup && <label>Full name<input value={name} onChange={e=>setName(e.target.value)} required/></label>}
      <label>Email address<input type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} required/></label>
      <label>Password<input type="password" autoComplete={signup?'new-password':'current-password'} minLength={8} value={password} onChange={e=>setPassword(e.target.value)} required/></label>
      {error && <div className="auth-error">{error}</div>}{message && <div className="auth-notice">{message}</div>}
      <button className="button button-primary auth-submit" disabled={busy}>{busy?'Please wait…':signup?'Create account':'Sign in'} <ArrowUpRight size={16}/></button>
    </form>
    <div className="auth-switch">{signup?'Already registered?':'New to Alphentra?'} <button onClick={()=>{setSignup(!signup);setError('');setMessage('')}}>{signup?'Sign in':'Create account'}</button></div>
    <div className="auth-security"><ShieldCheck size={15}/> Supabase authenticated · protected database access</div>
  </AuthCard></AuthFrame>

  const wantsAdmin = window.location.pathname.startsWith('/admin')
  const isAdmin = role === 'admin' || role === 'super_admin'
  if (wantsAdmin && !isAdmin) return <AuthFrame><AuthCard><Brand/><h1>Admin access required</h1><p>This account does not have administrator permissions.</p><button className="button button-primary auth-submit" onClick={()=>{window.history.replaceState({},'','/app');window.location.reload()}}>Go to customer workspace</button><button className="auth-text-button" onClick={signOut}>Sign out</button></AuthCard></AuthFrame>
  const initialArea = wantsAdmin ? 'admin' : 'customer'
  return <WorkspaceApp initialArea={initialArea} canAccessAdmin={isAdmin} onSignOut={signOut}/>
}

function Brand(){return <div className="auth-brand"><div className="brand-mark">A</div><div className="brand-copy"><strong>ALPHENTRA</strong><span>TRADE BEYOND LIMITS.</span></div></div>}
function AuthFrame({children}:{children:ReactNode}){return <main className="auth-shell">{children}<footer>ALPHENTRA 2.0 · MT5 AUTOMATION ECOSYSTEM</footer></main>}
function AuthCard({children}:{children:React.ReactNode}){return <section className="auth-card">{children}</section>}
