import { useEffect, useState } from 'react'
import { Check, Package, RefreshCw, ShieldCheck, X } from 'lucide-react'
import { supabase } from './lib/supabase'

type AppRow={id:string;user_id:string;display_name:string;experience:string;portfolio_url:string|null;created_at:string}
type ProductRow={id:string;creator_id:string;name:string;summary:string;strategy_type:string;version:string;status:string;created_at:string}
export default function MarketplaceReview(){
 const [applications,setApplications]=useState<AppRow[]>([])
 const [products,setProducts]=useState<ProductRow[]>([])
 const [loading,setLoading]=useState(true)
 const [busy,setBusy]=useState('')
 const [notes,setNotes]=useState<Record<string,string>>({})
 const [error,setError]=useState('')
 const [message,setMessage]=useState('')
 async function load(){
  if(!supabase)return
  setLoading(true);setError('')
  const [a,p]=await Promise.all([
   supabase.from('creator_applications').select('id,user_id,display_name,experience,portfolio_url,created_at').eq('status','pending').order('created_at'),
   supabase.from('marketplace_products').select('id,creator_id,name,summary,strategy_type,version,status,created_at').in('status',['submitted','in_review']).order('created_at')
  ])
  if(a.error||p.error)setError(a.error?.message??p.error?.message??'Unable to load review queue.')
  setApplications((a.data??[]) as AppRow[]);setProducts((p.data??[]) as ProductRow[]);setLoading(false)
 }
 useEffect(()=>{void load()},[])
 async function act(payload:{action:string;applicationId?:string;productId?:string;decision:string;notes?:string}){
  if(!supabase)return
  setBusy(payload.applicationId??payload.productId??'');setError('');setMessage('')
  const {data:{session}}=await supabase.auth.getSession()
  const {data,error}=await supabase.functions.invoke('marketplace-admin',{body:payload,headers:session?{Authorization:'Bearer '+session.access_token}:{}})
  setBusy('')
  if(error||data?.error){setError(data?.error??error?.message??'Review action failed.');return}
  setMessage('Review action completed and recorded in the admin audit log.')
  await load()
 }
 return <div className="market-review">
  <div className="ea-toolbar"><div><h2>Marketplace governance</h2><p>Review creator applications and submitted third-party Expert Advisors.</p></div><button className="ea-secondary" onClick={()=>void load()}><RefreshCw size={14}/> Refresh</button></div>
  {error&&<div className="auth-error">{error}</div>}{message&&<div className="auth-notice">{message}</div>}
  <section className="review-section"><div className="review-heading"><UsersIcon/><div><h3>Creator applications</h3><p>{applications.length} pending review</p></div></div>
  {loading?<p>Loading review queue…</p>:applications.length===0?<div className="ea-empty compact">No creator applications are awaiting review.</div>:applications.map(a=><article className="review-card" key={a.id}><div className="review-card-top"><b>{a.display_name}</b><small>{new Date(a.created_at).toLocaleDateString()}</small></div><p>{a.experience}</p>{a.portfolio_url&&<a href={a.portfolio_url} target="_blank" rel="noreferrer">View portfolio</a>}<textarea rows={2} value={notes[a.id]??''} onChange={e=>setNotes(v=>({...v,[a.id]:e.target.value}))} placeholder="Optional review notes"/><div className="review-actions"><button disabled={busy===a.id} onClick={()=>void act({action:'review_creator',applicationId:a.id,decision:'approved',notes:notes[a.id]})}><Check size={14}/> Approve creator</button><button className="danger" disabled={busy===a.id} onClick={()=>void act({action:'review_creator',applicationId:a.id,decision:'rejected',notes:notes[a.id]})}><X size={14}/> Reject</button></div></article>)}
  </section>
  <section className="review-section"><div className="review-heading"><Package/><div><h3>EA product submissions</h3><p>{products.length} awaiting review</p></div></div>
  {loading?<p>Loading submissions…</p>:products.length===0?<div className="ea-empty compact">No marketplace EAs are awaiting review.</div>:products.map(p=><article className="review-card" key={p.id}><div className="review-card-top"><b>{p.name}</b><small>{p.strategy_type} · v{p.version}</small></div><p>{p.summary}</p><small>Creator ID: {p.creator_id}</small><textarea rows={2} value={notes[p.id]??''} onChange={e=>setNotes(v=>({...v,[p.id]:e.target.value}))} placeholder="Review notes or rejection reason"/><div className="review-actions"><button disabled={busy===p.id} onClick={()=>void act({action:'review_product',productId:p.id,decision:'published',notes:notes[p.id]})}><Check size={14}/> Publish</button><button className="danger" disabled={busy===p.id} onClick={()=>void act({action:'review_product',productId:p.id,decision:'rejected',notes:notes[p.id]})}><X size={14}/> Reject</button></div></article>)}
  </section>
  <p className="ea-footnote"><ShieldCheck size={13}/> Creator role grants and product moderation run through the authenticated Supabase Edge Function. Every decision is recorded in admin audit logs.</p>
 </div>
}
function UsersIcon(){return <ShieldCheck/>}
