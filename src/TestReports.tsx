import { useCallback, useEffect, useMemo, useState } from 'react'
import { Activity, BarChart3, CalendarDays, Download, RefreshCw, ShieldCheck, TrendingDown, TrendingUp } from 'lucide-react'
import { supabase } from './lib/supabase'

type ResultRow={id:string;job_id:string;engine:string;verification_level:string;metrics:Record<string,unknown>;equity_curve:unknown[];report_path:string|null;started_at:string|null;completed_at:string|null;created_at:string}
type JobRow={id:string;title:string;symbol:string;timeframe:string;test_type:string;source_type:string;status:string;initial_deposit:number;deposit_currency:string;date_from:string|null;date_to:string|null}
type Report={result:ResultRow;job:JobRow}
const humanize=(key:string)=>key.replace(/([A-Z])/g,' $1').replace(/[_-]/g,' ').replace(/\b\w/g,c=>c.toUpperCase())
const formatMetric=(key:string,value:unknown)=>{
 if(value===null||value===undefined||typeof value==='object')return '—'
 if(typeof value==='number'){
  if(/percent|rate|drawdown|win.?rate|return/i.test(key))return value.toFixed(2)+'%'
  if(/profit|deposit|balance|equity|payoff|commission|swap/i.test(key))return value.toLocaleString('en-US',{maximumFractionDigits:2})
  return value.toLocaleString('en-US',{maximumFractionDigits:2})
 }
 return String(value)
}
const pickMetric=(metrics:Record<string,unknown>,keys:string[])=>{const key=Object.keys(metrics).find(k=>keys.includes(k.toLowerCase().replace(/[\s_-]/g,'')));return key?metrics[key]:null}
function EquityChart({curve}:{curve:unknown[]}){
 const points=curve.map((item,index)=>{
  if(typeof item==='number')return {x:index,y:item}
  if(item&&typeof item==='object'){const row=item as Record<string,unknown>;const value=Number(row.equity??row.balance??row.value??row.y);return Number.isFinite(value)?{x:index,y:value}:null}
  return null
 }).filter((p):p is {x:number;y:number}=>p!==null)
 if(points.length<2)return <div className="report-chart-empty">Equity curve will appear when the MT5 report supplies chart data.</div>
 const min=Math.min(...points.map(p=>p.y)),max=Math.max(...points.map(p=>p.y)),range=max-min||1
 const path=points.map((p,i)=>`${i?'L':'M'} ${(i/(points.length-1))*100} ${96-((p.y-min)/range)*88}`).join(' ')
 return <svg className="report-equity-chart" viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="Equity curve"><path d={path} fill="none" stroke="#28cbb8" strokeWidth="1.8" vectorEffect="non-scaling-stroke" strokeLinecap="round" strokeLinejoin="round"/><path d={path+' L 100 100 L 0 100 Z'} fill="#20cbb7" opacity=".08"/></svg>
}
export default function TestReports({userId}:{userId:string}){
 const [reports,setReports]=useState<Report[]>([])
 const [loading,setLoading]=useState(true)
 const [error,setError]=useState('')
 const [filter,setFilter]=useState('all')
 const [selectedId,setSelectedId]=useState<string|null>(null)
 const [search,setSearch]=useState('')
 const load=useCallback(async()=>{
  if(!supabase){setError('Supabase is not configured.');setLoading(false);return}
  setLoading(true);setError('')
  const resultResponse=await supabase.from('ea_test_results').select('id,job_id,engine,verification_level,metrics,equity_curve,report_path,started_at,completed_at,created_at').order('completed_at',{ascending:false}).limit(200)
  if(resultResponse.error){setError(resultResponse.error.message);setLoading(false);return}
  const rows=(resultResponse.data??[]) as ResultRow[]
  if(rows.length===0){setReports([]);setSelectedId(null);setLoading(false);return}
  const jobResponse=await supabase.from('ea_test_jobs').select('id,title,symbol,timeframe,test_type,source_type,status,initial_deposit,deposit_currency,date_from,date_to').eq('user_id',userId).in('id',rows.map(row=>row.job_id))
  if(jobResponse.error){setError(jobResponse.error.message);setLoading(false);return}
  const jobs=new Map(((jobResponse.data??[]) as JobRow[]).map(job=>[job.id,job]))
  const joined=rows.flatMap(result=>{const job=jobs.get(result.job_id);return job?[{result,job}]:[]})
  setReports(joined);setSelectedId(current=>current&&joined.some(row=>row.result.id===current)?current:joined[0]?.result.id??null)
  setLoading(false)
 },[userId])
 useEffect(()=>{void load()},[load])
 const visible=useMemo(()=>reports.filter(({result,job})=>(filter==='all'||result.verification_level===filter)&&(job.title+' '+job.symbol+' '+job.test_type).toLowerCase().includes(search.toLowerCase())),[reports,filter,search])
 const selected=visible.find(row=>row.result.id===selectedId)??visible[0]??null
 const completed=reports.filter(row=>row.result.completed_at).length
 const verified=reports.filter(row=>row.result.verification_level==='live_verified').length
 return <div className="test-reports">
  <div className="reports-intro"><div className="reports-intro-icon"><BarChart3 size={20}/></div><div><b>Verified MT5 performance reports</b><p>Only results received from MT5 testing or verified execution are shown. Draft test configurations without result data do not appear here.</p></div><button className="report-refresh" onClick={()=>void load()}><RefreshCw size={14}/> Refresh</button></div>
  <div className="report-summary"><div><span>REPORTS RECEIVED</span><b>{reports.length}</b><small>Stored MT5 result records</small></div><div><span>COMPLETED TESTS</span><b>{completed}</b><small>With completion timestamp</small></div><div><span>LIVE VERIFIED</span><b>{verified}</b><small>Verified live result records</small></div></div>
  <div className="report-browser"><div className="report-list-panel"><div className="report-list-heading"><h2>Test history</h2><span>{visible.length} reports</span></div><div className="report-filters"><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search title or symbol"/><select value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">All verification levels</option><option value="backtest">Backtest</option><option value="forward_test">Forward test</option><option value="demo">Demo</option><option value="live_verified">Live verified</option></select></div>
   {error&&<div className="testing-error">{error}</div>}
   {loading?<div className="report-list-empty">Loading MT5 reports…</div>:visible.length===0?<div className="report-list-empty"><BarChart3 size={24}/><b>No reports available</b><p>When Alphentra Bridge submits a real MT5 result, it will appear here. No sample or estimated performance is displayed.</p></div>:<div className="report-list">{visible.map(({result,job})=><button key={result.id} className={'report-list-item '+(selected?.result.id===result.id?'selected':'')} onClick={()=>setSelectedId(result.id)}><span className="report-list-symbol">{job.symbol.slice(0,6)}</span><span className="report-list-copy"><b>{job.title}</b><small>{job.symbol} · {job.timeframe} · {humanize(job.test_type)}</small><em>{humanize(result.verification_level)}</em></span><span className="report-list-date">{result.completed_at?new Date(result.completed_at).toLocaleDateString():'—'}</span></button>)}</div>}
  </div>
  <div className="report-detail-panel">{!selected?<div className="report-detail-empty"><Activity size={26}/><b>Select a report</b><p>Choose a completed MT5 report to inspect its metrics and equity curve.</p></div>:<><div className="report-detail-header"><div><span className="report-kicker">{humanize(selected.result.verification_level)}</span><h2>{selected.job.title}</h2><p>{selected.job.symbol} · {selected.job.timeframe} · {humanize(selected.job.test_type)}</p></div><span className="report-verified"><ShieldCheck size={14}/> MT5 result</span></div>
   <div className="report-meta"><span><CalendarDays size={13}/>{selected.job.date_from||'Start date not recorded'} → {selected.job.date_to||'End date not recorded'}</span><span>Initial deposit: {Number(selected.job.initial_deposit).toLocaleString('en-US',{style:'currency',currency:selected.job.deposit_currency,maximumFractionDigits:0})}</span><span>Engine: {humanize(selected.result.engine)}</span></div>
   <div className="report-metric-grid">{[
    ['Net Profit',pickMetric(selected.result.metrics,['netprofit','net_profit'])],
    ['Profit Factor',pickMetric(selected.result.metrics,['profitfactor','profit_factor'])],
    ['Max Drawdown',pickMetric(selected.result.metrics,['maxdrawdown','max_drawdown','drawdown'])],
    ['Win Rate',pickMetric(selected.result.metrics,['winrate','win_rate'])]
   ].map(([name,value])=><div className="report-metric" key={String(name)}><span>{String(name)}</span><b>{value===null?'—':formatMetric(String(name),value)}</b></div>)}</div>
   <div className="report-equity-panel"><div className="report-section-heading"><div><h3>Equity curve</h3><p>Values provided by the MT5 result payload.</p></div><TrendingUp size={17}/></div><EquityChart curve={selected.result.equity_curve}/></div>
   <div className="report-all-metrics"><h3>All supplied metrics</h3>{Object.entries(selected.result.metrics).filter(([,value])=>value===null||['string','number','boolean'].includes(typeof value)).length===0?<p>No scalar metrics were supplied with this result.</p>:<div>{Object.entries(selected.result.metrics).filter(([,value])=>value===null||['string','number','boolean'].includes(typeof value)).map(([key,value])=><span key={key}><small>{humanize(key)}</small><b>{formatMetric(key,value)}</b></span>)}</div>}</div>
   <div className="report-footer"><span>Completed {selected.result.completed_at?new Date(selected.result.completed_at).toLocaleString():'timestamp not supplied'} · Created {new Date(selected.result.created_at).toLocaleDateString()}</span>{selected.result.report_path?<span className="report-file-pending"><Download size={13}/> Report file stored; secure download link pending.</span>:null}</div>
  </>}</div></div>
  <div className="reports-disclaimer"><TrendingDown size={15}/><span>Performance values are displayed exactly as supplied by the stored MT5 result. A verification label describes the test source; it is not a guarantee of future performance.</span></div>
 </div>
}
