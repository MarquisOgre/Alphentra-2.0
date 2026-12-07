import { useState,type FormEvent, type ReactNode } from 'react'
import { Save,UploadCloud } from 'lucide-react'
import { supabase } from './lib/supabase'
type Kind='official'|'marketplace'
type Props={userId:string;kind:Kind;onDone:()=>void}
type Fields={
 name:string;version:string;developer:string;category:string;summary:string;description:string;
 approach:string;direction:string;entry:string;exit:string;
 performanceStatus:string;returnValue:string;drawdown:string;winRate:string;sharpe:string;performanceNotes:string;
 markets:string;symbols:string;positionSizing:string;riskPerTrade:string;dailyLoss:string;maxSpread:string;
 platform:string;language:string;execution:string;compatibility:string;
 reviewStatus:string;reviewNotes:string
}
const blank:Fields={
 name:'',version:'1.0.0',developer:'',category:'Other',summary:'',description:'',
 approach:'',direction:'BUY and SELL',entry:'',exit:'',
 performanceStatus:'not_provided',returnValue:'',drawdown:'',winRate:'',sharpe:'',performanceNotes:'No verified testing evidence supplied.',
 markets:'Forex',symbols:'',positionSizing:'',riskPerTrade:'',dailyLoss:'',maxSpread:'',
 platform:'MetaTrader 5',language:'MQL5',execution:'',compatibility:'',
 reviewStatus:'pending',reviewNotes:''
}
const hft:Fields={...blank,name:'HFT CaR',version:'1.0',developer:'Alphentra AI',category:'Scalping',summary:'MT5 Expert Advisor using EMA/RSI signals and a CaR recovery engine with configurable pending-limit entries and equity protections.',description:'Source-derived technical submission. Review all configuration and risk details before publication.',approach:'EMA / RSI signal with CaR recovery engine',direction:'BUY and SELL',entry:'Bullish: EMA(8) > EMA(21) and RSI(14) < 70. Bearish: EMA(8) < EMA(21) and RSI(14) > 30. Optional odd/even calendar-day directional bias. Default pending Buy Limit/Sell Limit; market entry is configurable.',exit:'Take-profit uses configured distance and buffer. Recovery reverses direction after adverse movement and calculates a recovery target from accumulated debt. Pending orders expire after 12 signal-timeframe bars or cancel on signal reversal.',performanceStatus:'not_provided',performanceNotes:'No verified backtest or forward-test report was supplied.',markets:'Forex',symbols:'Uses the current chart symbol (_Symbol); no fixed symbol list in source.',positionSizing:'Initial lot 0.01; recovery multiplier 1.8; maximum recovery steps 7.',riskPerTrade:'Not specified as a percentage in source.',dailyLoss:'5% daily loss limit; 12% peak-equity drawdown limit.',maxSpread:'50 points',platform:'MetaTrader 5',language:'MQL5',execution:'Pending limit orders by default; optional market entry.',compatibility:'Attach to MT5 chart, enable Algo Trading. Signal timeframe default M1; configurable.',reviewStatus:'pending',reviewNotes:'Review recovery risk carefully; source does not set a fixed stop-loss.'}
export default function EASubmissionForm({userId,kind,onDone}:Props){
 const [v,setV]=useState<Fields>(blank),[busy,setBusy]=useState(false),[error,setError]=useState('')
 const [mq5,setMq5]=useState<File|null>(null),[ex5,setEx5]=useState<File|null>(null),[reports,setReports]=useState<File[]>([])
 const update=(key:keyof Fields,value:string)=>setV(old=>({...old,[key]:value}))
 const section=(title:string,children:ReactNode)=><section className="ea-submit-section"><h3>{title}</h3><div className="ea-form-grid">{children}</div></section>
 async function submit(e:FormEvent){e.preventDefault();if(!supabase)return;setBusy(true);setError('')
  const slug=v.name.trim().toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')
  const details={
   form_version:2,
   presentation:{
    strategy_overview:{approach:v.approach,direction:v.direction,entry:v.entry,exit:v.exit},
    performance_snapshot:{verification_status:v.performanceStatus,return:v.returnValue||null,max_drawdown:v.drawdown||null,win_rate:v.winRate||null,sharpe_ratio:v.sharpe||null,notes:v.performanceNotes},
    risk_and_markets:{markets:v.markets.split(',').map(x=>x.trim()).filter(Boolean),symbols:v.symbols,position_sizing:v.positionSizing,risk_per_trade:v.riskPerTrade,daily_loss_limit:v.dailyLoss,max_spread:v.maxSpread},
    mt5_execution:{platform:v.platform,language:v.language,execution_method:v.execution,compatibility:v.compatibility},
    ea_files:{mq5:mq5?.name??null,ex5:ex5?.name??null,reports:reports.map(x=>x.name),upload_status:'not_uploaded_secure_storage_pending'},
    technical_review:{status:v.reviewStatus,notes:v.reviewNotes}
   },
   file_names:{mq5:mq5?.name??null,ex5:ex5?.name??null,reports:reports.map(x=>x.name)},
   file_upload_status:'not_uploaded_secure_storage_pending',
   pricing:'not_part_of_technical_submission'
  }
  const values={name:v.name.trim(),slug,summary:v.summary.trim(),description:v.description.trim(),strategy_type:v.category,version:v.version.trim(),submission_details:details,status:'draft'}
  const result=kind==='official'
   ?await supabase.from('ea_submissions').insert({name:v.name.trim(),slug,summary:v.summary.trim(),description:v.description.trim(),category:v.category,developer:v.developer,version:v.version.trim(),submission_details:details,status:'draft',created_by:userId})
   :await supabase.from('marketplace_products').insert({...values,creator_id:userId})
  setBusy(false);if(result.error){setError(result.error.message);return}onDone()
 }
 return <form className="ea-standard-form" onSubmit={submit}>
  <div className="ea-form-heading"><div><b>Standard EA Submission</b><p>Complete the same six information groups used in View Strategy. Technical details can be extracted from the supplied EA files.</p></div><button type="button" className="ea-secondary" onClick={()=>setV(hft)}>Load HFT CaR example</button></div>
  {error&&<div className="auth-error">{error}</div>}
  {section('01 · EA Overview',<><label>EA name<input required minLength={2} maxLength={100} value={v.name} onChange={e=>update('name',e.target.value)}/></label><label>Version<input required value={v.version} onChange={e=>update('version',e.target.value)}/></label><label>Developer / studio<input value={v.developer} onChange={e=>update('developer',e.target.value)}/></label><label>Strategy category<select value={v.category} onChange={e=>update('category',e.target.value)}>{['Momentum','Trend Following','Mean Reversion','Breakout','Scalping','Grid','Hedging','Recovery','SMC','Other'].map(x=><option key={x}>{x}</option>)}</select></label><label className="ea-wide">Short description<input required minLength={10} maxLength={300} value={v.summary} onChange={e=>update('summary',e.target.value)}/></label><label className="ea-wide">Additional description<textarea rows={2} value={v.description} onChange={e=>update('description',e.target.value)}/></label></>)}
  {section('02 · Strategy Overview',<><label>Strategy approach<input value={v.approach} onChange={e=>update('approach',e.target.value)}/></label><label>Trade direction<select value={v.direction} onChange={e=>update('direction',e.target.value)}>{['BUY and SELL','BUY only','SELL only','Conditional / both'].map(x=><option key={x}>{x}</option>)}</select></label><label className="ea-wide">Entry summary<textarea required rows={3} value={v.entry} onChange={e=>update('entry',e.target.value)}/></label><label className="ea-wide">Exit summary<textarea rows={3} value={v.exit} onChange={e=>update('exit',e.target.value)}/></label></>)}
  {section('03 · Performance Snapshot',<><label>Verification status<select value={v.performanceStatus} onChange={e=>update('performanceStatus',e.target.value)}><option value="not_provided">Not provided</option><option value="backtested">Backtested</option><option value="forward_tested">Forward tested</option><option value="demo_verified">Demo verified</option><option value="live_verified">Live verified</option></select></label><label>Return<input value={v.returnValue} onChange={e=>update('returnValue',e.target.value)} placeholder="e.g. +12.4%"/></label><label>Maximum drawdown<input value={v.drawdown} onChange={e=>update('drawdown',e.target.value)} placeholder="e.g. 8.2%"/></label><label>Win rate<input value={v.winRate} onChange={e=>update('winRate',e.target.value)} placeholder="e.g. 61.4%"/></label><label>Sharpe ratio<input value={v.sharpe} onChange={e=>update('sharpe',e.target.value)} placeholder="e.g. 1.72"/></label><label className="ea-wide">Testing evidence and notes<textarea rows={2} value={v.performanceNotes} onChange={e=>update('performanceNotes',e.target.value)}/></label><div className="ea-wide ea-submit-note">Only enter performance figures supported by test evidence. Unverified metrics must remain blank.</div></>)}
  {section('04 · Risk & Markets',<><label>Supported markets<input value={v.markets} onChange={e=>update('markets',e.target.value)} placeholder="Forex, Metals"/></label><label>Symbols<input value={v.symbols} onChange={e=>update('symbols',e.target.value)}/></label><label className="ea-wide">Position sizing<input value={v.positionSizing} onChange={e=>update('positionSizing',e.target.value)}/></label><label>Risk per trade<input value={v.riskPerTrade} onChange={e=>update('riskPerTrade',e.target.value)}/></label><label>Daily loss limit<input value={v.dailyLoss} onChange={e=>update('dailyLoss',e.target.value)}/></label><label>Maximum spread<input value={v.maxSpread} onChange={e=>update('maxSpread',e.target.value)}/></label></>)}
  {section('05 · MT5 Execution',<><label>Platform<input value={v.platform} onChange={e=>update('platform',e.target.value)}/></label><label>Language<input value={v.language} onChange={e=>update('language',e.target.value)}/></label><label className="ea-wide">Execution method<textarea rows={2} value={v.execution} onChange={e=>update('execution',e.target.value)}/></label><label className="ea-wide">Compatibility & installation notes<textarea rows={2} value={v.compatibility} onChange={e=>update('compatibility',e.target.value)}/></label></>)}
  {section('06 · EA Files & Technical Review',<><label><UploadCloud size={13}/> MQL5 source (.mq5)<input type="file" accept=".mq5" onChange={e=>setMq5(e.target.files?.[0]??null)}/></label><label><UploadCloud size={13}/> Compiled EA (.ex5)<input type="file" accept=".ex5" onChange={e=>setEx5(e.target.files?.[0]??null)}/></label><label className="ea-wide">Supporting reports<input type="file" multiple accept=".pdf,.html,.htm,.csv,.png,.jpg,.jpeg" onChange={e=>setReports(Array.from(e.target.files??[]))}/></label><label>Technical review status<select value={v.reviewStatus} onChange={e=>update('reviewStatus',e.target.value)}><option value="pending">Pending review</option><option value="in_review">In review</option><option value="approved">Approved</option><option value="rejected">Rejected</option></select></label><label className="ea-wide">Technical notes / outstanding checks<textarea rows={2} value={v.reviewNotes} onChange={e=>update('reviewNotes',e.target.value)}/></label><div className="ea-wide ea-submit-note">Pricing is managed separately in Official EAs. File selections currently save filenames only; secure file upload will be enabled separately.</div></>)}
  <div className="review-actions"><button className="ea-primary" disabled={busy}><Save size={14}/>{busy?'Saving…':'Save technical submission as draft'}</button><button type="button" className="ea-secondary" onClick={onDone}>Cancel</button></div>
 </form>
}
