import { useCallback, useEffect, useState } from 'react'
import { Activity, CalendarDays, ClipboardCheck, Clock3, Plus, RefreshCw, ShieldCheck } from 'lucide-react'
import { supabase } from './lib/supabase'

type TestJob = {
  id:string; title:string; source_type:string; test_type:string; symbol:string; timeframe:string;
  date_from:string|null; date_to:string|null; modelling_mode:string; initial_deposit:number;
  deposit_currency:string; status:string; created_at:string
}
type TestResult = { job_id:string; verification_level:string; metrics:Record<string,unknown>; completed_at:string|null }
const testTypes=[['historical','Historical backtest'],['real_ticks','Real tick backtest'],['visual','Visual backtest'],['optimization','Parameter optimization'],['walk_forward','Walk-forward analysis'],['robustness','Robustness test'],['monte_carlo','Monte Carlo analysis'],['multi_symbol','Multi-symbol test'],['multi_timeframe','Multi-timeframe test'],['forward','Forward test'],['demo','Demo-account test']]
const timeframes=['M1','M2','M3','M4','M5','M6','M10','M12','M15','M20','M30','H1','H2','H3','H4','H6','H8','H12','D1','W1','MN1']
const sources=[['official_ea','Official Alphentra EA'],['marketplace_ea','Marketplace EA'],['ea_builder','EA Builder project'],['ai_ea_builder','AI EA Builder project'],['external_ea','External MT5 EA']]
const label=(value:string)=>value.replaceAll('_',' ').replace(/\b\w/g,c=>c.toUpperCase())
export default function TestingCentre({userId}:{userId:string}){
 const [jobs,setJobs]=useState<TestJob[]>([])
 const [results,setResults]=useState<TestResult[]>([])
 const [loading,setLoading]=useState(true)
 const [error,setError]=useState('')
 const [message,setMessage]=useState('')
 const [showForm,setShowForm]=useState(false)
 const [saving,setSaving]=useState(false)
 const [draft,setDraft]=useState({title:'',source_type:'external_ea',test_type:'historical',symbol:'EURUSD',timeframe:'H1',date_from:'',date_to:'',modelling_mode:'every_tick',initial_deposit:'10000',deposit_currency:'USD',leverage:'1:100'})

 const load=useCallback(async()=>{
  if(!supabase){setLoading(false);setError('Supabase is not configured.');return}
  setLoading(true);setError('')
  const [jobResponse,resultResponse]=await Promise.all([
   supabase.from('ea_test_jobs').select('id,title,source_type,test_type,symbol,timeframe,date_from,date_to,modelling_mode,initial_deposit,deposit_currency,status,created_at').eq('user_id',userId).order('created_at',{ascending:false}).limit(100),
   supabase.from('ea_test_results').select('job_id,verification_level,metrics,completed_at')
  ])
  if(jobResponse.error){setError(jobResponse.error.message);setLoading(false);return}
  setJobs((jobResponse.data??[]) as TestJob[])
  if(!resultResponse.error)setResults((resultResponse.data??[]) as TestResult[])
  setLoading(false)
 },[userId])
 useEffect(()=>{void load()},[load])

 async function createJob(event:React.FormEvent<HTMLFormElement>){
  event.preventDefault();if(!supabase)return
  setSaving(true);setError('');setMessage('')
  const {error:insertError}=await supabase.from('ea_test_jobs').insert({
   user_id:userId,title:draft.title.trim(),source_type:draft.source_type,test_type:draft.test_type,
   symbol:draft.symbol.trim().toUpperCase(),timeframe:draft.timeframe,date_from:draft.date_from||null,
   date_to:draft.date_to||null,modelling_mode:draft.modelling_mode,initial_deposit:Number(draft.initial_deposit),
   deposit_currency:draft.deposit_currency,leverage:draft.leverage,status:'draft'
  })
  setSaving(false)
  if(insertError){setError(insertError.message);return}
  setMessage('Test configuration saved. It will remain a draft until Alphentra Bridge can submit it to the MT5 Strategy Tester.')
  setDraft({title:'',source_type:'external_ea',test_type:'historical',symbol:'EURUSD',timeframe:'H1',date_from:'',date_to:'',modelling_mode:'every_tick',initial_deposit:'10000',deposit_currency:'USD',leverage:'1:100'})
  setShowForm(false);await load()
 }
 const resultByJob=new Map(results.map(result=>[result.job_id,result]))
 return <div className="testing-centre">
  <div className="testing-notice"><div className="testing-notice-icon"><Activity size={19}/></div><div><b>MT5 Strategy Tester integration</b><p>Configure and save test jobs here. Execution is not yet connected: jobs are not run or simulated by this web app. Alphentra Bridge will submit them to the local MT5 Strategy Tester in a later integration.</p></div><span className="testing-connection">BRIDGE PENDING</span></div>
  <div className="testing-toolbar"><div><h2>EA test configurations</h2><p>Prepare historical, optimization, robustness and forward-testing workflows.</p></div><div className="testing-actions"><button className="testing-secondary" onClick={()=>void load()}><RefreshCw size={14}/> Refresh</button><button className="testing-primary" onClick={()=>setShowForm(v=>!v)}><Plus size={15}/> New test</button></div></div>
  {message&&<div className="testing-message">{message}</div>}{error&&<div className="testing-error">{error}</div>}
  {showForm&&<form className="testing-form" onSubmit={createJob}>
   <div className="testing-form-heading"><div><h3>New test configuration</h3><p>These settings are saved as a draft; no MT5 process is started.</p></div><span>DRAFT</span></div>
   <div className="testing-form-grid">
    <label className="testing-wide">Configuration name<input required minLength={2} maxLength={120} value={draft.title} onChange={e=>setDraft({...draft,title:e.target.value})} placeholder="e.g. EURUSD H1 baseline test"/></label>
    <label>EA source<select value={draft.source_type} onChange={e=>setDraft({...draft,source_type:e.target.value})}>{sources.map(([value,name])=><option value={value} key={value}>{name}</option>)}</select></label>
    <label>Test type<select value={draft.test_type} onChange={e=>setDraft({...draft,test_type:e.target.value})}>{testTypes.map(([value,name])=><option value={value} key={value}>{name}</option>)}</select></label>
    <label>Symbol<input required maxLength={32} value={draft.symbol} onChange={e=>setDraft({...draft,symbol:e.target.value.toUpperCase()})} placeholder="EURUSD"/></label>
    <label>Timeframe<select value={draft.timeframe} onChange={e=>setDraft({...draft,timeframe:e.target.value})}>{timeframes.map(value=><option key={value}>{value}</option>)}</select></label>
    <label>From date<input type="date" value={draft.date_from} max={draft.date_to||undefined} onChange={e=>setDraft({...draft,date_from:e.target.value})}/></label>
    <label>To date<input type="date" value={draft.date_to} min={draft.date_from||undefined} onChange={e=>setDraft({...draft,date_to:e.target.value})}/></label>
    <label>Modelling mode<select value={draft.modelling_mode} onChange={e=>setDraft({...draft,modelling_mode:e.target.value})}><option value="every_tick">Every tick (MT5 generated)</option><option value="real_ticks">Every tick based on real ticks</option><option value="1m_ohlc">1 minute OHLC</option><option value="open_prices">Open prices only</option></select></label>
    <label>Initial deposit<input type="number" min="1" step="0.01" required value={draft.initial_deposit} onChange={e=>setDraft({...draft,initial_deposit:e.target.value})}/></label>
    <label>Deposit currency<select value={draft.deposit_currency} onChange={e=>setDraft({...draft,deposit_currency:e.target.value})}>{['USD','EUR','GBP','JPY','AUD','CAD','CHF','NZD'].map(value=><option key={value}>{value}</option>)}</select></label>
    <label>Leverage<select value={draft.leverage} onChange={e=>setDraft({...draft,leverage:e.target.value})}>{['1:1','1:10','1:20','1:30','1:50','1:100','1:200','1:500','1:1000'].map(value=><option key={value}>{value}</option>)}</select></label>
   </div>
   <div className="testing-form-footer"><span>MT5 execution will be enabled after Bridge integration.</span><button className="testing-primary" disabled={saving}>{saving?'Saving…':'Save test draft'}</button></div>
  </form>}
  <div className="testing-list-heading"><h3>Saved tests</h3><span>{jobs.length} configuration{jobs.length===1?'':'s'}</span></div>
  {loading?<div className="testing-empty">Loading your test configurations…</div>:jobs.length===0?<div className="testing-empty"><div><ClipboardCheck size={24}/></div><b>No test configurations yet</b><p>Create a test configuration to prepare an MT5 Strategy Tester run. Verified results will appear here after Bridge execution is implemented.</p><button className="testing-primary" onClick={()=>setShowForm(true)}>Create first test</button></div>:<div className="testing-job-list">{jobs.map(job=>{const result=resultByJob.get(job.id);return <article className="testing-job" key={job.id}><div className="testing-job-icon"><ClipboardCheck size={18}/></div><div className="testing-job-main"><div className="testing-job-title">{job.title}<span className={'testing-status testing-status-'+job.status}>{label(job.status)}</span></div><p>{job.symbol} · {job.timeframe} · {label(job.test_type)} · {label(job.source_type)}</p><small><CalendarDays size={12}/> {job.date_from||'Start date not set'} → {job.date_to||'End date not set'} <Clock3 size={12}/> Created {new Date(job.created_at).toLocaleDateString()}</small></div><div className="testing-job-side"><b>{Number(job.initial_deposit).toLocaleString('en-US',{style:'currency',currency:job.deposit_currency,maximumFractionDigits:0})}</b><span>{job.modelling_mode==='real_ticks'?'Real ticks':label(job.modelling_mode)}</span>{result&&<em><ShieldCheck size={12}/> {label(result.verification_level)}</em>}</div></article>})}</div>}
  <div className="testing-footnote"><ShieldCheck size={15}/><span>Reports and performance metrics will only be displayed when received from an actual MT5 Strategy Tester, forward-test, demo or verified live execution. No sample results are generated.</span></div>
 </div>
}
