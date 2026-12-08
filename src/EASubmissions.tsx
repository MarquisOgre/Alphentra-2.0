import { useCallback,useEffect,useMemo,useState } from 'react'
import { Archive,BarChart3,CheckCircle2,ClipboardList,Clock3,Eye,FileCode2,Monitor,Plus,RefreshCw,Search,ShieldCheck,SlidersHorizontal,X,XCircle,Send,UploadCloud } from 'lucide-react'
import { supabase } from './lib/supabase'
import EASubmissionForm from './EASubmissionForm'

type Details=Record<string,any>
type Submission={id:string;name:string;slug:string;version:string;category:string;developer:string;status:string;summary:string;created_at:string;updated_at:string;submission_details:Details;monthly_price:number|null;annual_price:number|null;pricing_currency:string;review_notes:string;published_at:string|null}
const label=(key:string)=>key.replace(/_/g,' ').replace(/\b\w/g,c=>c.toUpperCase())
const value=(v:unknown):string=>{if(v===null||v===undefined||v==='')return 'Not provided';if(typeof v==='boolean')return v?'Enabled':'Disabled';if(Array.isArray(v))return v.map(x=>typeof x==='object'?JSON.stringify(x):String(x)).join(' · ');if(typeof v==='object')return Object.entries(v as Details).map(([k,x])=>label(k)+': '+value(x)).join(' · ');return String(v)}
const statusLabel=(s:string)=>s.replace(/_/g,' ')
const verifyLabel=(s:string)=>s.replace(/_/g,' ').replace(/\b\w/g,c=>c.toUpperCase())
function ValueGrid({data}:{data:Details}){return <div className="ea-tech-grid">{Object.entries(data).map(([k,v])=><div className="ea-tech-field" key={k}><span>{label(k)}</span><strong>{value(v)}</strong></div>)}</div>}
function money(amount:number|null,currency:string){if(amount===null||amount===undefined)return 'Not set';try{return new Intl.NumberFormat('en-US',{style:'currency',currency:currency||'USD',maximumFractionDigits:2}).format(amount)}catch{return amount+' '+currency}}
const stages=['draft','submitted','in_review','approved','published']
export default function EASubmissions({userId}:{userId:string}){
 const [rows,setRows]=useState<Submission[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState('')
 const [creating,setCreating]=useState(false),[editing,setEditing]=useState<Submission|null>(null),[filter,setFilter]=useState('all'),[search,setSearch]=useState('')
 const [actionBusy,setActionBusy]=useState(''),[reviewNotes,setReviewNotes]=useState<Record<string,string>>({}),[selected,setSelected]=useState<Submission|null>(null)
 const load=useCallback(async()=>{if(!supabase)return;setLoading(true);setError('');const {data,error}=await supabase.from('ea_submissions').select('id,name,slug,version,category,developer,status,summary,created_at,updated_at,submission_details,monthly_price,annual_price,pricing_currency,review_notes,published_at').order('created_at',{ascending:false});if(error)setError(error.message);else setRows((data??[]) as Submission[]);setLoading(false)},[])
 useEffect(()=>{void load()},[load])
 const counts=useMemo(()=>rows.reduce((a,r)=>({...a,[r.status]:(a[r.status]??0)+1}),{} as Record<string,number>),[rows])
 const filtered=useMemo(()=>rows.filter(r=>(filter==='all'||r.status===filter)&&(r.name+' '+r.developer+' '+r.category+' '+r.summary).toLowerCase().includes(search.toLowerCase())),[rows,filter,search])
 async function updateStatus(row:Submission,status:string){
  if(!supabase)return
  const notes=(reviewNotes[row.id]??row.review_notes??'').trim()
  if(status==='rejected'&&!notes){setError('Add a clear rejection reason before rejecting this submission.');return}
  if(status==='published'&&row.status!=='approved'){setError('Only approved submissions can be published.');return}
  setActionBusy(row.id);setError('')
  const patch:Details={status,review_notes:notes||null}
  if(['approved','rejected'].includes(status)){patch.reviewed_by=userId;patch.reviewed_at=new Date().toISOString()}
  if(status==='published')patch.published_at=new Date().toISOString()
  if(status==='archived')patch.archived_at=new Date().toISOString()
  if(status==='draft')patch.published_at=null
  const {error}=await supabase.from('ea_submissions').update(patch).eq('id',row.id)
  setActionBusy('')
  if(error){setError(error.message);return}
  setSelected(current=>current?.id===row.id?{...current,...patch}:current)
  await load()
 }
 if(creating)return <div className="ea-submissions"><button className="ea-secondary ea-back" onClick={()=>{setCreating(false);setEditing(null)}}>← Back to Official EAs</button><EASubmissionForm userId={userId} kind="official" submissionId={editing?.id} onDone={()=>{setCreating(false);setEditing(null);void load()}}/></div>
 const detail=selected?.submission_details??{},presentation=detail.presentation??{}
 const strategy=presentation.strategy_overview??detail.strategy_logic??{},risk=presentation.risk_and_markets??detail.risk_management??{}
 const testing=presentation.performance_snapshot??detail.testing_and_performance??{},execution=presentation.mt5_execution??detail.execution_and_compatibility??{}
 const technical=presentation.technical_review??detail.technical_review??{},files=presentation.ea_files??detail.file_names??{}
 const verification=String(testing.verification_status??testing.backtesting_report_status??'not_provided')
 return <div className="ea-submissions ea-rich">
  <div className="ea-hero"><div><span className="ea-hero-kicker">ALPHENTRA · ADMIN WORKSPACE</span><h2>Official EA management</h2><p>Review technical submissions, record decisions and publish approved EAs to the official catalogue.</p></div><button className="ea-primary" onClick={()=>{setEditing(null);setCreating(true)}}><Plus size={16}/> New Official EA</button></div>
  <div className="ea-overview-grid">
   <div className="ea-overview-card"><span>Total submissions</span><strong>{rows.length}</strong><small><ClipboardList size={13}/> All EA records</small></div>
   <div className="ea-overview-card"><span>Awaiting review</span><strong>{(counts.submitted??0)+(counts.in_review??0)}</strong><small><Clock3 size={13}/> Submitted or in review</small></div>
   <div className="ea-overview-card"><span>Approved</span><strong>{counts.approved??0}</strong><small><CheckCircle2 size={13}/> Ready to publish</small></div>
   <div className="ea-overview-card"><span>Published</span><strong>{counts.published??0}</strong><small><UploadCloud size={13}/> Live catalogue records</small></div>
  </div>
  {error&&<div className="ea-rich-alert"><XCircle size={15}/>{error}<button onClick={()=>setError('')} aria-label="Dismiss error"><X size={14}/></button></div>}
  <div className="ea-list-toolbar"><div className="ea-searchbox"><Search size={15}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search EAs, developers or descriptions"/></div><button className="ea-secondary" onClick={()=>void load()} disabled={loading}><RefreshCw size={14}/> Refresh</button></div>
  <div className="ea-status-filters ea-rich-filters">{['all','draft','submitted','in_review','approved','published','rejected','archived'].map(s=><button key={s} className={filter===s?'active':''} onClick={()=>setFilter(s)}>{s==='all'?'All submissions':statusLabel(s)} <b>{s==='all'?rows.length:counts[s]??0}</b></button>)}</div>
  {loading?<div className="ea-rich-empty"><RefreshCw size={22}/><b>Loading submissions</b><span>Retrieving official EA records…</span></div>:filtered.length===0?<div className="ea-rich-empty"><ClipboardList size={25}/><b>{rows.length?'No matching submissions':'Your official EA workspace is ready'}</b><span>{rows.length?'Try another search or status filter.':'Create an official EA record to begin the review and publishing workflow.'}</span>{!rows.length&&<button className="ea-primary" onClick={()=>setCreating(true)}><Plus size={15}/> Create first EA</button>}</div>:<div className="ea-rich-list">{filtered.map(row=>{
   const d=row.submission_details??{},p=d.presentation??{},perf=p.performance_snapshot??d.testing_and_performance??{}
   const verified=perf.performance_claims_permitted===true
   const stage=stages.indexOf(row.status)
   return <article className="ea-rich-card" key={row.id}>
    <div className="ea-rich-card-top"><div className="ea-rich-icon"><FileCode2 size={20}/></div><div className="ea-rich-title"><div className="ea-rich-badges"><span className={'ea-status ea-status-'+row.status}>{statusLabel(row.status)}</span><span className="ea-sub-category">{row.category}</span></div><h3>{row.name}</h3><p>{row.summary}</p></div><button className="ea-view-button" onClick={()=>setSelected(row)}><Eye size={15}/> View Strategy</button></div>
    <div className="ea-lifecycle">{stages.map((s,i)=><div key={s} className={'ea-lifecycle-step '+(stage>=i?'complete':'')}><i>{stage>i?<CheckCircle2 size={12}/>:i+1}</i><span>{statusLabel(s)}</span></div>)}</div>
    <div className="ea-rich-metrics"><div><span>DEVELOPER</span><b>{row.developer||'Not specified'}</b></div><div><span>VERSION</span><b>{row.version}</b></div><div><span>TEST EVIDENCE</span><b>{verifyLabel(String(perf.verification_status??perf.backtesting_report_status??'not_provided'))}</b></div><div><span>PERFORMANCE</span><b>{verified?(perf.total_return??perf.return??'Evidence supplied'):'Not verified'}</b></div><div><span>MONTHLY</span><b>{money(row.monthly_price,row.pricing_currency)}</b></div><div><span>ANNUAL</span><b>{money(row.annual_price,row.pricing_currency)}</b></div></div>
    {['submitted','in_review'].includes(row.status)&&<label className="ea-review-field">Technical review notes<textarea rows={2} value={reviewNotes[row.id]??row.review_notes??''} onChange={e=>setReviewNotes(v=>({...v,[row.id]:e.target.value}))} placeholder="Record findings, required changes or approval notes…"/></label>}
    <div className="ea-rich-card-footer"><span>Updated {new Date(row.updated_at||row.created_at).toLocaleDateString()}</span><div className="ea-rich-actions">
     {(row.status==='draft'||row.status==='rejected')&&<><button className="ea-action-muted" onClick={()=>{setEditing(row);setCreating(true)}}>Edit record</button><button className="ea-action-primary" disabled={actionBusy===row.id} onClick={()=>void updateStatus(row,'submitted')}><Send size={13}/> Submit for review</button></>}
     {row.status==='submitted'&&<button className="ea-action-primary" disabled={actionBusy===row.id} onClick={()=>void updateStatus(row,'in_review')}><Eye size={13}/> Start review</button>}
     {row.status==='in_review'&&<><button className="ea-action-success" disabled={actionBusy===row.id} onClick={()=>void updateStatus(row,'approved')}><CheckCircle2 size={13}/> Approve</button><button className="ea-action-danger" disabled={actionBusy===row.id} onClick={()=>void updateStatus(row,'rejected')}><XCircle size={13}/> Reject</button></>}
     {row.status==='approved'&&<button className="ea-action-publish" disabled={actionBusy===row.id} onClick={()=>void updateStatus(row,'published')}><UploadCloud size={13}/> Publish to catalogue</button>}
     {row.status==='published'&&<button className="ea-action-muted" disabled={actionBusy===row.id} onClick={()=>void updateStatus(row,'archived')}><Archive size={13}/> Archive</button>}
    </div></div>
   </article>
  })}</div>}
  <div className="ea-rich-footnote"><ShieldCheck size={15}/><span>Publication is restricted to approved records. Performance claims remain clearly marked unless supported by submitted verification evidence.</span></div>
  {selected&&<div className="ea-tech-overlay" role="dialog" aria-modal="true" aria-label={selected.name+' technical details'} onMouseDown={e=>{if(e.target===e.currentTarget)setSelected(null)}}><div className="ea-tech-modal ea-rich-modal">
   <header className="ea-tech-modal-head"><div><span className="ea-hero-kicker">TECHNICAL SUBMISSION · {selected.slug}</span><h2>{selected.name}</h2><p>{selected.summary}</p><div className="ea-tech-badges"><span className={'ea-status ea-status-'+selected.status}>{statusLabel(selected.status)}</span><span>{selected.category}</span><span>Version {selected.version}</span></div></div><button aria-label="Close technical details" onClick={()=>setSelected(null)}><X size={18}/></button></header>
   <div className="ea-tech-modal-body">
    <section className="ea-tech-section"><h3><SlidersHorizontal size={15}/> Strategy overview</h3><div className="ea-tech-summary">{value(strategy.approach??strategy.strategy_approach??detail.basic_information?.engine_description??selected.category)}</div><ValueGrid data={{'Trade direction':strategy.direction??'Not specified','Entry rules':strategy.entry??strategy.entry_rules??'Not provided','Exit rules':strategy.exit??strategy.exit_rules??'Not provided'}}/></section>
    <section className="ea-tech-section"><h3><BarChart3 size={15}/> Performance snapshot</h3><div className="ea-tech-metric-grid">{[['Return',testing.total_return??testing.return],['Max drawdown',testing.max_drawdown??testing.drawdown],['Win rate',testing.win_rate],['Sharpe ratio',testing.sharpe_ratio??testing.sharpe]].map(([n,v])=><div key={String(n)}><span>{String(n)}</span><strong>{v===undefined?'Not available':value(v)}</strong></div>)}</div><p className="ea-tech-disclaimer">{verification==='not_provided'?'No backtesting evidence supplied. Performance has not been verified.':'Evidence status: '+verifyLabel(verification)+'. Figures are presented as submitted and are not independently guaranteed.'}</p></section>
    <section className="ea-tech-section"><h3><ShieldCheck size={15}/> Risk & markets</h3><ValueGrid data={{'Position sizing':risk.position_sizing??'Not provided','Risk per trade':risk.risk_per_trade??'Not provided','Daily loss limit':risk.daily_loss_limit??risk.daily_equity_loss_limit_percent??'Not provided','Maximum spread':risk.max_spread??risk.maximum_spread_points??'Not provided','Markets':risk.markets??detail.markets_and_instruments?.market_categories_inferred_from_default_symbols??'Not provided','Symbols':risk.symbols??detail.markets_and_instruments?.default_scanner_symbols??'Not provided'}}/></section>
    <section className="ea-tech-section"><h3><Monitor size={15}/> MT5 execution</h3><ValueGrid data={{'Platform':execution.platform??'MetaTrader 5','Language':execution.language??'MQL5','Execution method':execution.execution_method??strategy.order_execution??'Not provided','Compatibility':execution.compatibility??execution.installation_requirements??'Not provided'}}/></section>
    <section className="ea-tech-section"><h3><FileCode2 size={15}/> Submitted files</h3><ValueGrid data={{'MQ5 source':files.mq5??'Not supplied','EX5 compiled file':files.ex5??'Not supplied','Reports':files.reports??[],'Upload status':files.upload_status??detail.file_upload_status??'Not uploaded'}}/></section>
    <section className="ea-tech-section"><h3><ShieldCheck size={15}/> Review & publication</h3><ValueGrid data={{'Review status':technical.status??selected.status,'Publication readiness':technical.publication_readiness??(selected.status==='approved'?'Approved · ready to publish':'Pending review'),'Developer notes':detail.developer_notes??'Not provided','Administrator notes':selected.review_notes||'No review notes','Outstanding checks':technical.notes??technical.review_items??'Not provided','Published at':selected.published_at?new Date(selected.published_at).toLocaleString():'Not published'}}/></section>
   </div><footer className="ea-tech-modal-footer"><span>{selected.developer||'Developer not specified'} · Created {new Date(selected.created_at).toLocaleDateString()}</span><button className="ea-secondary" onClick={()=>setSelected(null)}>Close details</button></footer>
  </div></div>}
 </div>
}
