import { useCallback,useEffect,useState,type FormEvent } from 'react'
import { UserRound,Mail,ShieldCheck,CalendarDays,Save,RefreshCw,LockKeyhole } from 'lucide-react'
import { supabase } from './lib/supabase'

type ProfileRecord={id:string;email:string;display_name:string|null;created_at:string}
export default function MyProfile({userId,userEmail}:{userId:string;userEmail:string}){
 const [profile,setProfile]=useState<ProfileRecord|null>(null)
 const [name,setName]=useState('')
 const [role,setRole]=useState('customer')
 const [loading,setLoading]=useState(true)
 const [busy,setBusy]=useState(false)
 const [error,setError]=useState('')
 const [message,setMessage]=useState('')
 const [password,setPassword]=useState('')
 const [confirmPassword,setConfirmPassword]=useState('')
 const [passwordBusy,setPasswordBusy]=useState(false)
 const [passwordMessage,setPasswordMessage]=useState('')
 const [passwordError,setPasswordError]=useState('')
 const load=useCallback(async()=>{
  if(!supabase)return
  setLoading(true);setError('')
  const [p,r]=await Promise.all([
   supabase.from('profiles').select('id,email,display_name,created_at').eq('id',userId).maybeSingle(),
   supabase.from('user_roles').select('role').eq('user_id',userId)
  ])
  if(p.error)setError(p.error.message)
  else if(p.data){setProfile(p.data as ProfileRecord);setName(p.data.display_name??'')}
  if(!r.error&&r.data?.length){const priority=['super_admin','admin','creator','customer'];const found=priority.find(x=>r.data.some((v:{role:string})=>v.role===x));if(found)setRole(found)}
  setLoading(false)
 },[userId])
 useEffect(()=>{void load()},[load])
 async function save(e:FormEvent){
  e.preventDefault();if(!supabase)return
  setBusy(true);setError('');setMessage('')
  const {error}=await supabase.from('profiles').update({display_name:name.trim(),updated_at:new Date().toISOString()}).eq('id',userId)
  setBusy(false)
  if(error)setError(error.message);else{setMessage('Your profile has been updated.');setProfile(p=>p?{...p,display_name:name.trim()}:p)}
 }
 async function updatePassword(e:FormEvent){
  e.preventDefault();if(!supabase)return
  setPasswordError('');setPasswordMessage('')
  if(password.length<8){setPasswordError('Use at least 8 characters for your new password.');return}
  if(password!==confirmPassword){setPasswordError('The passwords do not match.');return}
  setPasswordBusy(true)
  const {error}=await supabase.auth.updateUser({password})
  setPasswordBusy(false)
  if(error)setPasswordError(error.message);else{setPasswordMessage('Password updated successfully.');setPassword('');setConfirmPassword('')}
 }
 const initials=(name.trim()||userEmail.split('@')[0]||'A').split(/[\s._-]+/).filter(Boolean).slice(0,2).map(x=>x[0].toUpperCase()).join('')
 const joined=profile?.created_at?new Date(profile.created_at).toLocaleDateString(undefined,{day:'numeric',month:'long',year:'numeric'}):'—'
 return <div className="my-profile">
  <section className="profile-hero"><div className="profile-avatar">{initials||'A'}</div><div className="profile-hero-copy"><span className="profile-eyebrow">ALPHENTRA ACCOUNT</span><h2>{name.trim()||userEmail.split('@')[0]}</h2><p>{userEmail}</p></div><span className="profile-role"><ShieldCheck size={13}/>{role.replace('_',' ')}</span></section>
  {loading?<div className="profile-loading">Loading account details…</div>:<>
   {error&&<div className="auth-error">{error}</div>}
   <div className="profile-layout">
    <section className="profile-section"><div className="profile-section-title"><UserRound size={16}/><div><h3>Personal information</h3><p>Update the name shown across your Alphentra workspace.</p></div></div>
     <form className="profile-form profile-form-wide" onSubmit={save}>
      <label>Display name<input value={name} onChange={e=>setName(e.target.value)} maxLength={80} placeholder="Enter your name"/></label>
      <label>Email address<input value={profile?.email||userEmail} disabled/><small>Your sign-in email is managed by authentication settings.</small></label>
      {message&&<div className="auth-notice">{message}</div>}
      <button className="auth-submit" disabled={busy||name.trim()===(profile?.display_name??'') }><Save size={14}/>{busy?'Saving…':'Save changes'}</button>
     </form>
    </section>
    <section className="profile-section"><div className="profile-section-title"><ShieldCheck size={16}/><div><h3>Account information</h3><p>Your Alphentra account details.</p></div></div>
     <div className="profile-info-list"><div><span><ShieldCheck size={14}/> Account role</span><b>{role.replace('_',' ')}</b></div><div><span><CalendarDays size={14}/> Member since</span><b>{joined}</b></div><div><span><Mail size={14}/> Email</span><b className="profile-email-value">{userEmail}</b></div></div>
    </section>
    <section className="profile-section profile-security-section"><div className="profile-section-title"><LockKeyhole size={16}/><div><h3>Security</h3><p>Change the password used to sign in to Alphentra.</p></div></div>
     <form className="profile-form profile-form-wide" onSubmit={updatePassword}>
      <label>New password<input type="password" autoComplete="new-password" minLength={8} value={password} onChange={e=>setPassword(e.target.value)} placeholder="At least 8 characters"/></label>
      <label>Confirm new password<input type="password" autoComplete="new-password" minLength={8} value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)} placeholder="Enter the new password again"/></label>
      {passwordError&&<div className="auth-error">{passwordError}</div>}{passwordMessage&&<div className="auth-notice">{passwordMessage}</div>}
      <button className="auth-submit" disabled={passwordBusy||!password||!confirmPassword}>{passwordBusy?'Updating…':'Update password'}</button>
     </form>
     <p className="profile-security-note">Never share your password or verification codes. Alphentra support will never ask you for them.</p>
    </section>
   </div>
  </>}
 </div>
}
