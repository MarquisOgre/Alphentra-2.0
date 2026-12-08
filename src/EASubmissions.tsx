import { useCallback,useEffect,useState } from 'react'
import { ClipboardList,Plus,RefreshCw,X,SlidersHorizontal,BarChart3,ShieldCheck,Monitor,FileCode2,Eye } from 'lucide-react'
import { supabase } from './lib/supabase'
import EASubmissionForm from './EASubmissionForm'

type Details = Record<string,unknown>
type Submission={id:string;name:string;slug:string;version:string;category:string;developer:string;status:string;summary:string;created_at:string;updated_at:string;submission_details:Details;monthly_price:number|null;annual_price:number|null;pricing_currency:string;review_notes:string;published_at:string|null}
const textValue=(value:unknown):string=>{
 if(value===null||value===undefined||value==='')return 'Not provided'
 if(typeof value==='boolean')return value?'Enabled':'Disabled'
 if(Array.isArray(value))return value.map(item=>typeof item==='object'?JSON.stringify(item):String(item)).join(' · ')
 if(typeof value==='object')return Object.entries(value as Details).map(([k,v])=>`${label(k)}: ${textValue(v)}`).join(' · ')
 return String(value)
}
const label=(key:string)=>key.replace(/_/g,' ').replace(/\b\w/g,c=>c.toUpperCase())
function ValueGrid({data}:{data:Details}) {
 return <div className="ea-tech-grid">{Object.entries(data).map(([key,value])=><div className="ea-tech-field" key={key}><span>{label(key)}</span><strong>{textValue(value)}</strong></div>)}</div>
}
export default function EASubmissions({userId}:{userId:string}){
 const [rows,setRows]=useState<Submission[]>([])
 const [loading,setLoading]=useState(true)
 const [error,setError]=useState('')
 const [creating,setCreating]=useState(false)
 const [editing,setEditing]=useState<Submission|null>(null)
 const [filter,setFilter]=useState('all')
 const [search,setSearch]=useState('')
 const [actionBusy,setActionBusy]=useState('')
 const [reviewNotes,setReviewNotes]=useState<Record<string,string>>({})
 const [selected,setSelected]=useState<Submission|null>(null)
 const load=useCallback(async()=>{if(!supabase)return;setLoading(true);setError('');const {data,error}=await supabase.from('ea_submissions').select('id,name,slug,version,category,developer,status,summary,created_at,updated_at,submission_details,monthly_price,annual_price,pricing_currency,review_notes,published_at').order('created_at',{ascending:false});if(error)setError(error.message);else setRows((data??[]) as Submission[]);setLoading(false)},[])
 useEffect(()=>{void load()},[load])
 if(creating)return <div className="ea-submissions"><button className="ea-secondary" onClick={()=>{setCreating(false);setEditing(null)}}>← Back to Official EAs</button><EASubmissionForm userId={userId} kind="official" submissionId={editing?.id} onDone={()=>{setCreating(false);setEditing(null);void load()}}/></div>
 const details=selected?.submission_details??{}
 const presentation=(details.presentation??{}) as Details
 const basic=(details.basic_information??{}) as Details
 const strategy=(presentation.strategy_overview??details.strategy_logic??{}) as Details
 const risk=(presentation.risk_and_markets??details.risk_management??{}) as Details
 const testing=(presentation.performance_snapshot??details.testing_and_performance??{}) as Details
 const execution=(presentation.mt5_execution??details.execution_and_compatibility??{}) as Details
 const technical=(presentation.technical_review??details.technical_review??{}) as Details
 const files=(presentation.ea_files??details.file_names??{}) as Details
 const verification=String(testing.verification_status??testing.backtesting_report_status??'not_provided')
 async function updateStatus(row:Submission,status:string,notes=''){
  if(!supabase)return
  setActionBusy(row.id);setError('')
  const patch:Record<string,unknown>={status}
  if(notes.trim())patch.review_notes=notes.trim()
  if(['approved','rejected','published'].includes(status)){patch.reviewed_by=userId;patch.reviewed_at=new Date().toISOString()}
  if(status==='published')patch.published_at=new Date().toISOString()
  if(status==='draft')patch.published_at=null
  const {error}=await supabase.from('ea_submissions').update(patch).eq('id',row.id)
  setActionBusy('')
  if(error){setError(error.message);return}
  await load()
 }
 const filteredRows=rows.filter(row=>(filter==='all'||row.status===filter)&&(row.name+' '+row.developer+' '+row.category).toLowerCase().includes(search.toLowerCase()))
 return <div className="ea-submissions">
  <div className="ea-toolbar"><div><h2>Official EA management</h2><p>One record from draft and technical review through approval, pricing and publication.</p></div><button className="ea-primary" onClick={()=>{setEditing(null);setCreating(true)}}><Plus size={15}/> New Official EA</button></div>
  {error&&<div className="auth-error">{error}</div>}
  <div className="ea-submission-actions"><span>{rows.length} official EA record{rows.length===1?'':'s'}</span><button className="ea-secondary" onClick={()=>void load()}><RefreshCw size={14}/> Refresh</button></div><div className="ea-filters"><div className="user-search"><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search name, developer or category"/></div><div className="ea-status-filters">{['all','draft','submitted','in_review','approved','published','rejected','archived'].map(status=><button key={status} className={filter===status?'active':''} onClick={()=>setFilter(status)}>{status.replace('_',' ')}</button>)}</div></div>
  {loading?<div className="ea-empty">Loading technical submissions…</div>:rows.length===0?<div className="ea-empty"><ClipboardList/><b>No Official EAs yet</b><p>Create one record for each Alphentra EA. It will remain in this workspace through review and publication.</p><button className="ea-primary" onClick={()=>setCreating(true)}>Create first Official EA</button></div>:filteredRows.length===0?<div className="ea-empty">No records match this filter.</div>:<div className="ea-submission-list">{filteredRows.map(row=>{
   const rowDetails=row.submission_details??{}
   const rowBasic=(rowDetails.basic_information??{}) as Details
   const rowPresentation=(rowDetails.presentation??{}) as Details
   const performance=(rowPresentation.performance_snapshot??rowDetails.testing_and_performance??{}) as Details
   const returnValue=performance.total_return??performance.return
   const hasVerifiedReturn=returnValue!==undefined&&performance.performance_claims_permitted===true
   return <article className="ea-submission-card" key={row.id}>
    <div className="ea-sub-card-head"><span className="ea-sub-card-icon"><ClipboardList size={19}/></span><div className="ea-sub-card-badges"><span className={'ea-status ea-status-'+row.status}>{row.status.replace('_',' ')}</span><span className="ea-sub-category">{row.category}</span></div><span className="ea-sub-performance">{hasVerifiedReturn?textValue(returnValue):'Performance not verified'}</span></div>
    <h3>{row.name}</h3><p className="ea-sub-summary">{row.summary}</p>
    <div className="ea-sub-byline">Created by {row.developer||textValue(rowBasic.developer)} · v{row.version}</div>
    <div className="ea-sub-card-metrics"><div><span>VERSION</span><b>{row.version}</b></div><div><span>BACKTEST</span><b>{verificationLabel(String(performance.verification_status??performance.backtesting_report_status??'not_provided'))}</b></div><div><span>MONTHLY</span><b>{row.monthly_price==null?'Not set':new Intl.NumberFormat('en-US',{style:'currency',currency:row.pricing_currency}).format(row.monthly_price)}</b></div><div><span>ANNUAL</span><b>{row.annual_price==null?'Not set':new Intl.NumberFormat('en-US',{style:'currency',currency:row.pricing_currency}).format(row.annual_price)}</b></div></div>
    <div className="ea-sub-card-footer"><span>{new Date(row.created_at).toLocaleDateString()}</span><button onClick={()=>setSelected(row)}><Eye size={14}/> View Strategy</button></div>{['submitted','in_review'].includes(row.status)&&<textarea className="ea-review-notes" rows={2} value={reviewNotes[row.id]??row.review_notes??''} onChange={e=>setReviewNotes(v=>({...v,[row.id]:e.target.value}))} placeholder="Technical review notes / rejection reason"/>}<div className="ea-card-actions">{(row.status==="draft"||row.status==="rejected")&&<button onClick={()=>{setEditing(row);setCreating(true)}}>Edit record</button>}{(row.status==="draft"||row.status==="rejected")&&<button disabled={actionBusy===row.id} onClick={()=>void updateStatus(row,"submitted")}>Submit for review</button>}{row.status==="submitted"&&<button disabled={actionBusy===row.id} onClick={()=>void updateStatus(row,"in_review")}>Start review</button>}{row.status==="in_review"&&<><button disabled={actionBusy===row.id} onClick={()=>void updateStatus(row,"approved",reviewNotes[row.id]??'')}>Approve</button><button disabled={actionBusy===row.id} onClick={()=>void updateStatus(row,"rejected",reviewNotes[row.id]??'')}>Reject</button></>}{row.status==="approved"&&<button disabled={actionBusy===row.id} onClick={()=>void updateStatus(row,"published")}>Publish</button>}{row.status==="published"&&<button disabled={actionBusy===row.id} onClick={()=>void updateStatus(row,"archived")}>Archive</button>}</div>
   </article>
  })}</div>}
  <p className="ea-footnote">Official EA specifications, evidence, files and commercial details are maintained in one record. Only published records appear in the customer catalogue. Performance is displayed only when supported by supplied evidence.</p>
  {selected&&<div className="ea-tech-overlay" role="dialog" aria-modal="true" aria-label={selected.name+' technical details'} onMouseDown={e=>{if(e.target===e.currentTarget)setSelected(null)}}>
   <div className="ea-tech-modal"><header className="ea-tech-modal-head"><div><h2>{selected.name}</h2><p>{selected.summary}</p><div className="ea-tech-badges"><span className={'ea-status ea-status-'+selected.status}>{selected.status.replace('_',' ')}</span><span>{selected.category}</span><span>Version {selected.version}</span></div></div><button aria-label="Close technical details" onClick={()=>setSelected(null)}><X size={18}/></button></header>
    <div className="ea-tech-modal-body">
     <section className="ea-tech-section"><h3><SlidersHorizontal size={15}/> Strategy overview</h3><div className="ea-tech-summary">{textValue(strategy.strategy_approach??basic.engine_description??selected.category)}. {selected.summary}</div><ValueGrid data={{'Trade direction':strategy.direction??'Not specified','Entry':strategy.entry_rules??'Not provided','Exit':strategy.exit_rules??'Not provided'}}/></section>
     <section className="ea-tech-section"><h3><BarChart3 size={15}/> Performance snapshot</h3><div className="ea-tech-metric-grid">{[['Return',testing.total_return??testing.return],['Max drawdown',testing.max_drawdown??testing.drawdown],['Win rate',testing.win_rate],['Sharpe',testing.sharpe_ratio??testing.sharpe]].map(([name,value])=><div key={String(name)}><span>{String(name)}</span><strong>{value===undefined?'Not available':textValue(value)}</strong></div>)}</div><p className="ea-tech-disclaimer">{verification==='not_provided'?'Backtesting evidence not supplied. Performance has not been verified.':'Evidence status: '+verificationLabel(verification)+'. Metrics are shown only when supported by submitted evidence.'}</p></section>
     <section className="ea-tech-section"><h3><ShieldCheck size={15}/> Risk & markets</h3><ValueGrid data={{'Position sizing':risk.position_sizing??(risk.fixed_lot_mode_default?'Fixed lot '+textValue(risk.fixed_lot_default):'Risk-based sizing'),'Risk per trade':risk.risk_per_trade??(risk.risk_percent_mode_default?textValue(risk.risk_percent_configured_when_enabled)+'%':'Not configured as active'),'Daily loss limit':risk.daily_loss_limit??(risk.daily_equity_loss_limit_percent===undefined?'Not specified':textValue(risk.daily_equity_loss_limit_percent)+'%'),'Max spread':risk.max_spread??(risk.maximum_spread_points===undefined?'Not specified':textValue(risk.maximum_spread_points)+' points'),'Markets':risk.markets??((selected.submission_details.markets_and_instruments??{}) as Details).market_categories_inferred_from_default_symbols??'See submitted configuration','Symbols':risk.symbols??((selected.submission_details.markets_and_instruments??{}) as Details).default_scanner_symbols??'Not specified'}}/></section>
     <section className="ea-tech-section"><h3><Monitor size={15}/> MT5 execution</h3><ValueGrid data={{'Platform':execution.platform??'MetaTrader 5','Language':execution.language??'MQL5','Execution':execution.execution_method??strategy.order_execution??'See source configuration','Compatibility checks':execution.compatibility??execution.installation_requirements??'Not verified'}}/></section>
     <section className="ea-tech-section"><h3><FileCode2 size={15}/> Submitted files</h3><ValueGrid data={{'MQ5 source':files.mq5??'Not supplied','EX5 compiled file':files.ex5??'Not supplied','Reports':files.reports??[],'Secure upload status':files.upload_status??details.file_upload_status??'Not uploaded'}}/></section>
     <section className="ea-tech-section"><h3><ShieldCheck size={15}/> Technical review</h3><ValueGrid data={{'Review status':technical.status??details.review_status??selected.status,'Publication readiness':technical.publication_readiness??'Pending technical review','Developer notes':details.developer_notes??'Not provided','Administrator review notes':selected.review_notes||'No review notes','Outstanding checks':technical.notes??technical.review_items??'Pending review'}}/></section>
    </div>
    <footer className="ea-tech-modal-footer"><span>Technical specification · {selected.developer||'Developer not specified'} · Created {new Date(selected.created_at).toLocaleDateString()}</span><button className="ea-secondary" onClick={()=>setSelected(null)}>Close</button></footer>
   </div>
  </div>}
 </div>
}
function verificationLabel(value:string){return value.replace(/_/g,' ').replace(/\b\w/g,c=>c.toUpperCase())}
