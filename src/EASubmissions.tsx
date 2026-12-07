import { useCallback,useEffect,useState } from 'react'
import { ClipboardList,Plus,RefreshCw,X,SlidersHorizontal,BarChart3,ShieldCheck,Monitor,FileCode2,Eye } from 'lucide-react'
import { supabase } from './lib/supabase'
import EASubmissionForm from './EASubmissionForm'

type Details = Record<string,unknown>
type Submission={id:string;name:string;version:string;category:string;developer:string;status:string;summary:string;created_at:string;submission_details:Details}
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
 const [selected,setSelected]=useState<Submission|null>(null)
 const load=useCallback(async()=>{if(!supabase)return;setLoading(true);setError('');const {data,error}=await supabase.from('ea_submissions').select('id,name,version,category,developer,status,summary,created_at,submission_details').order('created_at',{ascending:false});if(error)setError(error.message);else setRows((data??[]) as Submission[]);setLoading(false)},[])
 useEffect(()=>{void load()},[load])
 if(creating)return <div className="ea-submissions"><button className="ea-secondary" onClick={()=>setCreating(false)}>← Back to submissions</button><EASubmissionForm userId={userId} kind="official" onDone={()=>{setCreating(false);void load()}}/></div>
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
 return <div className="ea-submissions">
  <div className="ea-toolbar"><div><h2>Technical EA submissions</h2><p>Technical specifications and review records for Alphentra Expert Advisors.</p></div><button className="ea-primary" onClick={()=>setCreating(true)}><Plus size={15}/> New EA submission</button></div>
  {error&&<div className="auth-error">{error}</div>}
  <div className="ea-submission-actions"><span>{rows.length} submission{rows.length===1?'':'s'}</span><button className="ea-secondary" onClick={()=>void load()}><RefreshCw size={14}/> Refresh</button></div>
  {loading?<div className="ea-empty">Loading technical submissions…</div>:rows.length===0?<div className="ea-empty"><ClipboardList/><b>No technical submissions yet</b><p>Start by providing the EA source files. Technical details, strategy, risk and compatibility will be documented here.</p><button className="ea-primary" onClick={()=>setCreating(true)}>Create first submission</button></div>:<div className="ea-submission-list">{rows.map(row=>{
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
    <div className="ea-sub-card-metrics"><div><span>VERSION</span><b>{row.version}</b></div><div><span>BACKTEST</span><b>{verificationLabel(String(performance.verification_status??performance.backtesting_report_status??'not_provided'))}</b></div></div>
    <div className="ea-sub-card-footer"><span>{new Date(row.created_at).toLocaleDateString()}</span><button onClick={()=>setSelected(row)}><Eye size={14}/> View Strategy</button></div>
   </article>
  })}</div>}
  <p className="ea-footnote">Technical submissions are private to administrators. Performance metrics are shown only when supported by supplied evidence. Approval, pricing and publication remain separate steps.</p>
  {selected&&<div className="ea-tech-overlay" role="dialog" aria-modal="true" aria-label={selected.name+' technical details'} onMouseDown={e=>{if(e.target===e.currentTarget)setSelected(null)}}>
   <div className="ea-tech-modal"><header className="ea-tech-modal-head"><div><h2>{selected.name}</h2><p>{selected.summary}</p><div className="ea-tech-badges"><span className={'ea-status ea-status-'+selected.status}>{selected.status.replace('_',' ')}</span><span>{selected.category}</span><span>Version {selected.version}</span></div></div><button aria-label="Close technical details" onClick={()=>setSelected(null)}><X size={18}/></button></header>
    <div className="ea-tech-modal-body">
     <section className="ea-tech-section"><h3><SlidersHorizontal size={15}/> Strategy overview</h3><div className="ea-tech-summary">{textValue(strategy.strategy_approach??basic.engine_description??selected.category)}. {selected.summary}</div><ValueGrid data={{'Trade direction':strategy.direction??'Not specified','Entry':strategy.entry_rules??'Not provided','Exit':strategy.exit_rules??'Not provided'}}/></section>
     <section className="ea-tech-section"><h3><BarChart3 size={15}/> Performance snapshot</h3><div className="ea-tech-metric-grid">{[['Return',testing.total_return??testing.return],['Max drawdown',testing.max_drawdown??testing.drawdown],['Win rate',testing.win_rate],['Sharpe',testing.sharpe_ratio??testing.sharpe]].map(([name,value])=><div key={String(name)}><span>{name}</span><strong>{value===undefined?'Not available':textValue(value)}</strong></div>)}</div><p className="ea-tech-disclaimer">{verification==='not_provided'?'Backtesting evidence not supplied. Performance has not been verified.':'Evidence status: '+verificationLabel(verification)+'. Metrics are shown only when supported by submitted evidence.'}</p></section>
     <section className="ea-tech-section"><h3><ShieldCheck size={15}/> Risk & markets</h3><ValueGrid data={{'Position sizing':risk.position_sizing??(risk.fixed_lot_mode_default?'Fixed lot '+textValue(risk.fixed_lot_default):'Risk-based sizing'),'Risk per trade':risk.risk_per_trade??(risk.risk_percent_mode_default?textValue(risk.risk_percent_configured_when_enabled)+'%':'Not configured as active'),'Daily loss limit':risk.daily_loss_limit??(risk.daily_equity_loss_limit_percent===undefined?'Not specified':textValue(risk.daily_equity_loss_limit_percent)+'%'),'Max spread':risk.max_spread??(risk.maximum_spread_points===undefined?'Not specified':textValue(risk.maximum_spread_points)+' points'),'Markets':risk.markets??((selected.submission_details.markets_and_instruments??{}) as Details).market_categories_inferred_from_default_symbols??'See submitted configuration','Symbols':risk.symbols??((selected.submission_details.markets_and_instruments??{}) as Details).default_scanner_symbols??'Not specified'}}/></section>
     <section className="ea-tech-section"><h3><Monitor size={15}/> MT5 execution</h3><ValueGrid data={{'Platform':execution.platform??'MetaTrader 5','Language':execution.language??'MQL5','Execution':execution.execution_method??strategy.order_execution??'See source configuration','Compatibility checks':execution.compatibility??execution.installation_requirements??'Not verified'}}/></section>
     <section className="ea-tech-section"><h3><FileCode2 size={15}/> Submitted files</h3><ValueGrid data={{'MQ5 source':files.mq5??'Not supplied','EX5 compiled file':files.ex5??'Not supplied','Reports':files.reports??[],'Secure upload status':files.upload_status??details.file_upload_status??'Not uploaded'}}/></section>
     <section className="ea-tech-section"><h3><ShieldCheck size={15}/> Technical review</h3><ValueGrid data={{'Review status':technical.status??details.review_status??selected.status,'Publication readiness':technical.publication_readiness??'Pending technical review','Outstanding checks':technical.notes??technical.review_items??'Pending review'}}/></section>
    </div>
    <footer className="ea-tech-modal-footer"><span>Technical specification · {selected.developer||'Developer not specified'} · Created {new Date(selected.created_at).toLocaleDateString()}</span><button className="ea-secondary" onClick={()=>setSelected(null)}>Close</button></footer>
   </div>
  </div>}
 </div>
}
function verificationLabel(value:string){return value.replace(/_/g,' ').replace(/\b\w/g,c=>c.toUpperCase())}
