import { useEffect, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { ArrowUpRight, ShieldCheck } from 'lucide-react'
import { isSupabaseConfigured, supabase } from './lib/supabase'
import { WorkspaceApp } from './App'

type AuthMode = 'signin' | 'signup' | 'forgot' | 'reset'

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
  const [mode, setMode] = useState<AuthMode>('signin')

  useEffect(() => {
    if (!supabase) { setLoading(false); return }
    let mounted = true
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, next) => {
      if (!mounted) return
      setSession(next)
      if (event === 'PASSWORD_RECOVERY') setMode('reset')
    })
    void supabase.auth.getSession().then(({ data }) => {
      if (mounted) setSession(data.session)
    })
    return () => { mounted = false; subscription.unsubscribe() }
  }, [])

  useEffect(() => {
    let alive = true
    async function verifyRole() {
      if (!supabase || !session) { setRole(''); setLoading(false); return }
      setLoading(true); setError('')
      const { data, error: roleError } = await supabase.from('user_roles').select('role').eq('user_id', session.user.id)
      if (!alive) return
      if (roleError) {
        setError('We could not verify your account permissions. Please retry.')
        setRole('unverified')
      } else {
        const roles = (data ?? []).map(row => row.role)
        setRole(roles.includes('super_admin') ? 'super_admin' : roles.includes('admin') ? 'admin' : roles.includes('creator') ? 'creator' : 'customer')
      }
      setLoading(false)
    }
    void verifyRole()
    return () => { alive = false }
  }, [session])

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!supabase) return
    setBusy(true); setError(''); setMessage('')
    try {
      if (mode === 'forgot') {
        const { error: requestError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: window.location.origin + '/reset-password',
        })
        if (requestError) throw requestError
        setMessage('If an account exists for this email, a password-reset link will be sent.')
      } else if (mode === 'reset') {
        const { error: updateError } = await supabase.auth.updateUser({ password })
        if (updateError) throw updateError
        setMessage('Your password has been updated. You can now continue to your workspace.')
        setMode('signin')
        await supabase.auth.signOut()
      } else if (mode === 'signup') {
        const { data, error: signupError } = await supabase.auth.signUp({
          email: email.trim(), password,
          options: { data: { display_name: name.trim() }, emailRedirectTo: window.location.origin + '/app' },
        })
        if (signupError) throw signupError
        if (!data.session) setMessage('Check your inbox to confirm your email, then sign in.')
        else setMessage('Account created. Preparing your workspace…')
      } else {
        const { error: signinError } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
        if (signinError) throw signinError
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  async function signOut() {
    if (supabase) await supabase.auth.signOut()
    setSession(null); setRole(''); setMode('signin')
    window.history.replaceState({}, '', '/login')
  }

  if (!isSupabaseConfigured) return <AuthFrame><AuthCard><Brand/><h1>Supabase configuration needed</h1><p>Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in your deployment environment.</p></AuthCard></AuthFrame>
  if (loading) return <AuthFrame><AuthCard><Brand/><div className="auth-spinner"/><p>Verifying secure workspace access…</p></AuthCard></AuthFrame>

  if (mode === 'reset') return <AuthFrame><AuthCard>
    <Brand/><div className="eyebrow">ACCOUNT SECURITY</div><h1>Set a new password</h1><p>Choose a new password for your Alphentra account.</p>
    <form className="auth-form" onSubmit={submit}>
      <label>New password<input type="password" autoComplete="new-password" minLength={8} value={password} onChange={e=>setPassword(e.target.value)} required/></label>
      {error && <div className="auth-error">{error}</div>}{message && <div className="auth-notice">{message}</div>}
      <button className="auth-submit" disabled={busy}>{busy?'Updating…':'Update password'} <ArrowUpRight size={16}/></button>
    </form>
  </AuthCard></AuthFrame>

  if (!session) return <AuthFrame><AuthCard>
    <Brand/><div className="eyebrow">ALPHENTRA ACCOUNT</div>
    <h1>{mode==='signup'?'Create your account':mode==='forgot'?'Reset your password':'Welcome back'}</h1>
    <p>{mode==='forgot'?'We will email you a secure link to reset your password.':'Sign in to access your MT5 automation workspace.'}</p>
    <form className="auth-form" onSubmit={submit}>
      {mode==='signup' && <label>Full name<input value={name} onChange={e=>setName(e.target.value)} autoComplete="name" required/></label>}
      <label>Email address<input type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} required/></label>
      {mode!=='forgot' && <label>Password<input type="password" autoComplete={mode==='signup'?'new-password':'current-password'} minLength={8} value={password} onChange={e=>setPassword(e.target.value)} required/></label>}
      {error && <div className="auth-error">{error}</div>}{message && <div className="auth-notice">{message}</div>}
      <button className="auth-submit" disabled={busy}>{busy?'Please wait…':mode==='signup'?'Create account':mode==='forgot'?'Send reset link':'Sign in'} <ArrowUpRight size={16}/></button>
    </form>
    <div className="auth-switch">
      {mode==='signin' && <><button onClick={()=>{setMode('forgot');setError('');setMessage('')}}>Forgot password?</button><br/></>}
      {mode==='forgot' ? 'Remember your password?' : mode==='signup' ? 'Already registered?' : 'New to Alphentra?'}
      <button onClick={()=>{setMode(mode==='signup'?'signin':'signup');setError('');setMessage('')}}>{mode==='signup'?'Sign in':mode==='forgot'?'Back to sign in':'Create account'}</button>
    </div>
    <div className="auth-security"><ShieldCheck size={15}/> Supabase authenticated · protected database access</div>
  </AuthCard></AuthFrame>

  const wantsAdmin = window.location.pathname.startsWith('/admin')
  const isAdmin = role === 'admin' || role === 'super_admin'
  if (role === 'unverified') return <AuthFrame><AuthCard><Brand/><h1>Access verification unavailable</h1><p>Your permissions could not be checked. No privileged workspace has been opened.</p><button className="auth-submit" onClick={()=>window.location.reload()}>Retry verification</button><button className="auth-text-button" onClick={signOut}>Sign out</button></AuthCard></AuthFrame>
  if (wantsAdmin && !isAdmin) return <AuthFrame><AuthCard><Brand/><h1>Admin access required</h1><p>This account does not have administrator permissions.</p><button className="auth-submit" onClick={()=>{window.history.replaceState({},'','/app');window.location.reload()}}>Go to customer workspace</button><button className="auth-text-button" onClick={signOut}>Sign out</button></AuthCard></AuthFrame>
  return <WorkspaceApp initialArea={wantsAdmin?'admin':'customer'} canAccessAdmin={isAdmin} userId={session.user.id} userEmail={session.user.email??''} isCreator={role==='creator'} onSignOut={signOut}/>
}

function Brand(){return <div className="auth-brand"><div className="brand-mark">A</div><div className="brand-copy"><strong>ALPHENTRA</strong><span>TRADE BEYOND LIMITS.</span></div></div>}
function AuthFrame({children}:{children:ReactNode}){return <main className="auth-shell">{children}<footer>ALPHENTRA 2.0 · MT5 AUTOMATION ECOSYSTEM</footer></main>}
function AuthCard({children}:{children:ReactNode}){return <section className="auth-card">{children}</section>}
