import { useEffect, useState, type FormEvent } from 'react'
import { FilePlus2, Package, Send, Save, RefreshCw } from 'lucide-react'
import { supabase } from './lib/supabase'

type Product={id:string;name:string;slug:string;summary:string;description:string;strategy_type:string;version:string;status:string;monthly_price:number|null;annual_price:number|null;pricing_currency:string;changelog:string;rejection_reason:string|null;updated_at:string}
const blank={name:'',summary:'',description:'',strategy_type:'Momentum',version:'1.0.0',monthly_price:'',annual_price:'',changelog:''}
export default function CreatorCentre({userId}:{userId:string}){
 const [items,setItems]=useState<Product[]>([])
 const [draft,setDraft]=useState(blank)
 const [editing,setEditing]=useState<string|null>(null)
 const [showForm,setShowForm]=useState(false)
 const [loading,setLoading]=useState(true)
 const [saving,setSaving]=useState(false)
 const [error,setError]=useState('')
 const [message,setMessage]=useState('')
 async function load(){
  if(!supabase)return
  setLoading(true)
  const {data,error}=await supabase.from('marketplace_products').select('id,name,slug,summary,description,strategy_type,version,status,monthly_price,annual_price,pricing_currency,changelog,rejection_reason,updated_at').eq('creator_id',userId).order('updated_at',{ascending:false})
  if(error)setError(error.message);else setItems((data??[]) as Product[])
  setLoading(false)
 }
 useEffect(()=>{void load()},[userId])
 function edit(p:Product){setEditing(p.id);setDraft({name:p.name,summary:p.summary,description:p.description,strategy_type:p.strategy_type,version:p.version,monthly_price:p.monthly_price===null?'':String(p.monthly_price),annual_price:p.annual_price===null?'':String(p.annual_price),changelog:p.changelog});setShowForm(true);setError('');setMessage('')}
 function reset(){setDraft(blank);setEditing(null);setShowForm(false)}
 async function save(e:FormEvent,submit=false){
  e.preventDefault();if(!supabase)return
  setSaving(true);setError('');setMessage('')
  const slug=draft.name.trim().toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')
  const values={name:draft.name.trim(),slug,summary:draft.summary.trim(),description:draft.description.trim(),strategy_type:draft.strategy_type,version:draft.version.trim(),monthly_price:draft.monthly_price===''?null:Number(draft.monthly_price),annual_price:draft.annual_price===''?null:Number(draft.annual_price),changelog:draft.changelog.trim(),...(submit?{status:'submitted'}:{})}
  let result
  if(editing)result=await supabase.from('marketplace_products').update(values).eq('id',editing).eq('creator_id',userId)
  else result=await supabase.from('marketplace_products').insert({...values,creator_id:userId,status:submit?'submitted':'draft'})
  setSaving(false)
  if(result.error){setError(result.error.code==='23505'?'That product URL name is already in use. Change the EA name.':result.error.message);return}
  setMessage(submit?'EA submitted for Alphentra review.':'Draft saved.')
  reset();await load()
 }
 const counts={draft:items.filter(x=>x.status==='draft'||x.status==='rejected').length,review:items.filter(x=>x.status==='submitted'||x.status==='in_review').length,published:items.filter(x=>x.status==='published').length}
 return <div className="creator-centre">
  <div className="ea-toolbar"><div><h2>Creator workspace</h2><p>Prepare, manage and submit your Expert Advisors to the Alphentra Marketplace.</p></div><button className="ea-primary" onClick={()=>{setDraft(blank);setEditing(null);setShowForm(v=>!v);setError('')}}><FilePlus2 size={14}/> {showForm?'Close form':'New EA listing'}</button></div>
  <div className="creator-metrics"><div><small>DRAFTS / NEEDS CHANGES</small><b>{counts.draft}</b></div><div><small>IN REVIEW</small><b>{counts.review}</b></div><div><small>PUBLISHED</small><b>{counts.published}</b></div></div>
  {error&&<div className="auth-error">{error}</div>}{message&&<div className="auth-notice">{message}</div>}
  {showForm&&<form className="ea-create-form" onSubmit={e=>void save(e,(e.nativeEvent as SubmitEvent).submitter instanceof HTMLElement && (e.nativeEvent as SubmitEvent).submitter.getAttribute("data-submit")==="review")}><div className="ea-form-heading"><div><b>{editing?'Edit EA listing':'Create marketplace EA listing'}</b><p>Save as a draft or submit it for Alphentra review. Package upload and protected EX5 delivery are a separate workflow.</p></div></div>
   <div className="ea-form-grid">
    <label>EA name<input required minLength={2} maxLength={100} value={draft.name} onChange={e=>setDraft(v=>({...v,name:e.target.value}))}/></label>
    <label>Strategy type<select value={draft.strategy_type} onChange={e=>setDraft(v=>({...v,strategy_type:e.target.value}))}>{['Momentum','Trend Following','Mean Reversion','Breakout','Scalping','Grid','Hedging','Other'].map(x=><option key={x}>{x}</option>)}</select></label>
    <label>Version<input required value={draft.version} onChange={e=>setDraft(v=>({...v,version:e.target.value}))}/></label>
    <label>Monthly subscription price (USD)<input type="number" min="0" step="0.01" value={draft.monthly_price} onChange={e=>setDraft(v=>({...v,monthly_price:e.target.value}))}/></label>
    <label>Annual subscription price (USD)<input type="number" min="0" step="0.01" value={draft.annual_price} onChange={e=>setDraft(v=>({...v,annual_price:e.target.value}))}/></label>
    <label className="ea-wide">Short summary<textarea required minLength={20} maxLength={300} rows={2} value={draft.summary} onChange={e=>setDraft(v=>({...v,summary:e.target.value}))}/></label>
    <label className="ea-wide">Full description<textarea rows={4} value={draft.description} onChange={e=>setDraft(v=>({...v,description:e.target.value}))}/></label>
    <label className="ea-wide">Version changelog<textarea rows={2} value={draft.changelog} onChange={e=>setDraft(v=>({...v,changelog:e.target.value}))}/></label>
   </div>
   <div className="review-actions"><button type="submit" disabled={saving}><Save size={14}/>{saving?'Saving…':'Save draft'}</button><button type="submit" data-submit="review" disabled={saving}><Send size={14}/> Submit for review</button></div>
  </form>}
  <div className="ea-toolbar creator-list-heading"><div><h2>Your marketplace products</h2><p>Only your own creator listings are shown here.</p></div><button className="ea-secondary" onClick={()=>void load()}><RefreshCw size={14}/> Refresh</button></div>
  {loading?<p>Loading your listings…</p>:items.length===0?<div className="ea-empty"><div className="empty-icon"><Package/></div><b>No EA listings yet</b><p>Create your first listing to begin the marketplace review process.</p></div>:<div className="ea-product-grid">{items.map(p=><article className="ea-product-card" key={p.id}><div className="ea-product-top"><span className="ea-product-icon"><Package/></span><span className={'ea-status ea-status-'+p.status}>{p.status.replace('_',' ')}</span></div><div className="ea-product-category">{p.strategy_type} · Version {p.version}</div><h3>{p.name}</h3><p>{p.summary}</p>{p.rejection_reason&&<p className="creator-rejection">Review feedback: {p.rejection_reason}</p>}<div className="ea-card-actions">{(p.status==='draft'||p.status==='rejected')&&<button onClick={()=>edit(p)}>Edit listing</button>}{p.status==='draft'&&<button onClick={async()=>{if(!supabase)return;const {error}=await supabase.from('marketplace_products').update({status:'submitted'}).eq('id',p.id).eq('creator_id',userId);if(error)setError(error.message);else{setMessage('EA submitted for review.');await load()}}}>Submit for review</button>}</div><small className="creator-updated">Updated {new Date(p.updated_at).toLocaleString()}</small></article>)}</div>}
  <p className="ea-footnote">Creators can edit drafts and rejected listings. Submitted and published listings are locked while under review or live. Pricing changes to published products require a review workflow.</p>
 </div>
}
