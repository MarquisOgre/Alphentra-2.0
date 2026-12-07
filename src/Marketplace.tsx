import { useEffect, useState, type FormEvent } from 'react'
import { Package, Search, ShieldCheck, Users } from 'lucide-react'
import { supabase } from './lib/supabase'

type Listing = { id:string; name:string; summary:string; strategy_type:string; version:string; monthly_price:number|null; annual_price:number|null; pricing_currency:string }
type Application = { id:string; display_name:string; status:'pending'|'approved'|'rejected'; review_notes:string|null }

export default function Marketplace({userId}:{userId:string}) {
 const [listings,setListings]=useState<Listing[]>([])
 const [application,setApplication]=useState<Application|null>(null)
 const [loading,setLoading]=useState(true)
 const [error,setError]=useState('')
 const [query,setQuery]=useState('')
 const [showForm,setShowForm]=useState(false)
 const [busy,setBusy]=useState(false)
 const [name,setName]=useState('')
 const [experience,setExperience]=useState('')
 const [portfolio,setPortfolio]=useState('')
 const [message,setMessage]=useState('')

 useEffect(()=>{
  if(!supabase)return
  let alive=true
  Promise.all([
   supabase.from('marketplace_products').select('id,name,summary,strategy_type,version,monthly_price,annual_price,pricing_currency').eq('status','published').order('published_at',{ascending:false}),
   supabase.from('creator_applications').select('id,display_name,status,review_notes').eq('user_id',userId).maybeSingle()
  ]).then(([products,app])=>{
   if(!alive)return
   if(products.error) setError(products.error.message)
   else setListings((products.data??[]) as Listing[])
   if(!app.error)setApplication(app.data as Application|null)
   setLoading(false)
  })
  return()=>{alive=false}
 },[userId])

 async function submitApplication(e:FormEvent){
  e.preventDefault()
  if(!supabase)return
  setBusy(true);setError('');setMessage('')
  const {data,error}=await supabase.from('creator_applications').insert({
   user_id:userId,display_name:name.trim(),experience:experience.trim(),
   portfolio_url:portfolio.trim()||null
  }).select('id,display_name,status,review_notes').single()
  setBusy(false)
  if(error){setError(error.code==='23505'?'You have already submitted a creator application.':error.message);return}
  setApplication(data as Application);setShowForm(false);setMessage('Creator application submitted. The Alphentra team will review it.')
 }

 const visible=listings.filter(item=>(item.name+' '+item.summary+' '+item.strategy_type).toLowerCase().includes(query.toLowerCase()))
 const money=(value:number|null,currency:string)=>value===null?'Not set':new Intl.NumberFormat('en-US',{style:'currency',currency}).format(value)
 return <div className="marketplace">
  <div className="ea-toolbar"><div><h2>Independent EA creators</h2><p>Discover Expert Advisors published by approved community developers.</p></div><button className="ea-primary" onClick={()=>setShowForm(v=>!v)}>{showForm?'Close':'Become a creator'}</button></div>
  {error&&<div className="auth-error">{error}</div>}{message&&<div className="auth-notice">{message}</div>}
  {application&&<div className="creator-status"><Users size={18}/><div><b>Creator application: {application.status.replace('_',' ')}</b><p>{application.status==='pending'?'Your application is awaiting review.':application.status==='approved'?'Your creator access has been approved.':'Your application was not approved.'} {application.review_notes??''}</p></div></div>}
  {showForm&&!application&&<form className="ea-create-form" onSubmit={submitApplication}><div className="ea-form-heading"><div><b>Apply to become an EA creator</b><p>Creator access is reviewed by Alphentra. Applying does not grant publishing permissions.</p></div></div><div className="ea-form-grid"><label>Creator / studio name<input required minLength={2} maxLength={80} value={name} onChange={e=>setName(e.target.value)} placeholder="Your studio name"/></label><label>Portfolio URL (optional)<input type="url" value={portfolio} onChange={e=>setPortfolio(e.target.value)} placeholder="https://"/></label><label className="ea-wide">Development experience<textarea required minLength={20} maxLength={2000} rows={4} value={experience} onChange={e=>setExperience(e.target.value)} placeholder="Describe your MT5 and MQL5 development experience, testing process and support approach."/></label></div><button className="ea-primary" disabled={busy}>{busy?'Submitting…':'Submit creator application'}</button></form>}
  <div className="ea-filters"><div className="user-search"><Search size={15}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search marketplace EAs"/></div><span className="marketplace-count">{visible.length} published listings</span></div>
  {loading?<div className="ea-empty">Loading marketplace…</div>:visible.length===0?<div className="ea-empty"><div className="empty-icon"><Package/></div><b>No marketplace EAs published yet</b><p>Approved creators will appear here after their Expert Advisors pass the Alphentra review process.</p></div>:<div className="ea-product-grid">{visible.map(item=><article className="ea-product-card" key={item.id}><div className="ea-product-top"><span className="ea-product-icon"><Package/></span><span className="ea-status ea-status-published">Published</span></div><div className="ea-product-category">{item.strategy_type} · Version {item.version}</div><h3>{item.name}</h3><p>{item.summary}</p><div className="ea-price-row"><div><small>MONTHLY</small><b>{money(item.monthly_price,item.pricing_currency)}</b></div><div><small>ANNUAL</small><b>{money(item.annual_price,item.pricing_currency)}</b></div></div></article>)}</div>}
  <p className="ea-footnote"><ShieldCheck size={13}/> Marketplace listings are reviewed before publication. Subscription checkout, protected EX5 delivery, licensing and creator payouts will be enabled in their dedicated workflows.</p>
 </div>
}
