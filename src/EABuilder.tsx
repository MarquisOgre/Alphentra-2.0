import { useEffect, useState } from 'react'
import { Plus, Save, Trash2, WandSparkles, Workflow } from 'lucide-react'
import { supabase } from './lib/supabase'

type Condition={indicator:string;operator:string;value:string;timeframe:string}
type Risk={risk_mode:'percent'|'fixed_lot';risk_value:number;max_positions:number;stop_loss_points:number;take_profit_points:number;use_trailing_stop:boolean}
type Project={id:string;name:string;description:string;symbol:string;timeframe:string;strategy_type:string;entry_conditions:Condition[];exit_conditions:Condition[];risk_settings:Risk;status:string;updated_at:string}
const emptyCondition=():Condition=>({indicator:'EMA',operator:'crosses_above',value:'EMA 50',timeframe:'chart'})
const emptyRisk:Risk={risk_mode:'percent',risk_value:1,max_positions:1,stop_loss_points:300,take_profit_points:600,use_trailing_stop:false}
const blank={name:'',description:'',symbol:'EURUSD',timeframe:'H1',strategy_type:'Trend Following',entry_conditions:[emptyCondition()],exit_conditions:[{indicator:'RSI',operator:'greater_than',value:'70',timeframe:'chart'}],risk_settings:emptyRisk}
const timeframes=['M1','M5','M15','M30','H1','H4','D1','W1']
const indicators=['EMA','SMA','RSI','MACD','Bollinger Bands','ATR','Stochastic','Price Action']
const operators=[['crosses_above','Crosses above'],['crosses_below','Crosses below'],['greater_than','Greater than'],['less_than','Less than'],['equals','Equals']]
export default function EABuilder({userId}:{userId:string}){
 const [projects,setProjects]=useState<Project[]>([])
 const [draft,setDraft]=useState(blank)
 const [editing,setEditing]=useState<string|null>(null)
 const [showForm,setShowForm]=useState(false)
 const [loading,setLoading]=useState(true)
 const [saving,setSaving]=useState(false)
 const [error,setError]=useState('')
 const [message,setMessage]=useState('')
 async function load(){if(!supabase)return;setLoading(true);const {data,error}=await supabase.from('ea_builder_projects').select('*').eq('user_id',userId).order('updated_at',{ascending:false});if(error)setError(error.message);else setProjects((data??[]) as Project[]);setLoading(false)}
 useEffect(()=>{void load()},[userId])
 function patchCondition(group:'entry_conditions'|'exit_conditions',index:number,key:keyof Condition,value:string){setDraft(v=>({...v,[group]:v[group].map((c,i)=>i===index?{...c,[key]:value}:c)}))}
 function patchRisk<K extends keyof Risk>(key:K,value:Risk[K]){setDraft(v=>({...v,risk_settings:{...v.risk_settings,[key]:value}}))}
 function edit(p:Project){setEditing(p.id);setDraft({name:p.name,description:p.description,symbol:p.symbol,timeframe:p.timeframe,strategy_type:p.strategy_type,entry_conditions:p.entry_conditions??[],exit_conditions:p.exit_conditions??[],risk_settings:{...emptyRisk,...p.risk_settings}});setShowForm(true);setError('');setMessage('')}
 function reset(){setDraft(blank);setEditing(null);setShowForm(false)}
 async function save(status:'draft'|'ready_for_generation'='draft'){
  if(!supabase)return
  if(draft.name.trim().length<2){setError('Give your strategy a name of at least 2 characters.');return}
  if(!draft.entry_conditions.length){setError('Add at least one entry condition.');return}
  setSaving(true);setError('');setMessage('')
  const values={...draft,name:draft.name.trim(),description:draft.description.trim(),status}
  const result=editing?await supabase.from('ea_builder_projects').update(values).eq('id',editing).eq('user_id',userId):await supabase.from('ea_builder_projects').insert({...values,user_id:userId})
  setSaving(false)
  if(result.error){setError(result.error.message);return}
  setMessage(status==='draft'?'Strategy saved as a draft.':'Strategy specification marked ready for generation.')
  reset();await load()
 }
 async function remove(p:Project){if(!supabase||!window.confirm('Delete this EA Builder project? This cannot be undone.'))return;const {error}=await supabase.from('ea_builder_projects').delete().eq('id',p.id).eq('user_id',userId);if(error)setError(error.message);else{setMessage('Builder project deleted.');await load()}}
 function ConditionEditor({group,label}:{group:'entry_conditions'|'exit_conditions';label:string}){const conditions=draft[group];return <div className="builder-condition-group"><div className="builder-subhead"><b>{label}</b><button type="button" onClick={()=>setDraft(v=>({...v,[group]:[...v[group],emptyCondition()]}))}><Plus size={13}/> Add condition</button></div>{conditions.map((c,i)=><div className="builder-condition" key={i}><select aria-label="Indicator" value={c.indicator} onChange={e=>patchCondition(group,i,'indicator',e.target.value)}>{indicators.map(x=><option key={x}>{x}</option>)}</select><select aria-label="Operator" value={c.operator} onChange={e=>patchCondition(group,i,'operator',e.target.value)}>{operators.map(([v,l])=><option value={v} key={v}>{l}</option>)}</select><input aria-label="Comparison value" value={c.value} onChange={e=>patchCondition(group,i,'value',e.target.value)} placeholder="Value / period"/><button type="button" className="builder-remove" aria-label="Remove condition" onClick={()=>setDraft(v=>({...v,[group]:v[group].filter((_,j)=>j!==i)}))}><Trash2 size={14}/></button></div>)}</div>}
 return <div className="ea-builder">
  <div className="ea-toolbar"><div><h2>Visual strategy designer</h2><p>Configure entry rules, exit rules and risk controls for an MT5 Expert Advisor.</p></div><button className="ea-primary" onClick={()=>{reset();setShowForm(true)}}><Plus size={14}/> New strategy</button></div>
  {error&&<div className="auth-error">{error}</div>}{message&&<div className="auth-notice">{message}</div>}
  {showForm&&<div className="ea-create-form builder-form"><div className="ea-form-heading"><div><b>{editing?'Edit strategy specification':'Build a new strategy'}</b><p>This creates a saved strategy specification. MQL5 code generation, compilation and MT5 testing are separate steps.</p></div></div>
   <div className="ea-form-grid">
    <label>Strategy name<input required value={draft.name} onChange={e=>setDraft(v=>({...v,name:e.target.value}))} placeholder="e.g. EURUSD EMA Momentum"/></label>
    <label>Strategy type<select value={draft.strategy_type} onChange={e=>setDraft(v=>({...v,strategy_type:e.target.value}))}>{['Trend Following','Momentum','Breakout','Mean Reversion','Scalping','Other'].map(x=><option key={x}>{x}</option>)}</select></label>
    <label>Forex symbol<input value={draft.symbol} onChange={e=>setDraft(v=>({...v,symbol:e.target.value.toUpperCase()}))} placeholder="EURUSD"/></label>
    <label>Chart timeframe<select value={draft.timeframe} onChange={e=>setDraft(v=>({...v,timeframe:e.target.value}))}>{timeframes.map(x=><option key={x}>{x}</option>)}</select></label>
    <label className="ea-wide">Strategy description<textarea rows={2} value={draft.description} onChange={e=>setDraft(v=>({...v,description:e.target.value}))} placeholder="Describe how this strategy should behave."/></label>
   </div>
   <ConditionEditor group="entry_conditions" label="Entry conditions"/>
   <ConditionEditor group="exit_conditions" label="Exit conditions"/>
   <div className="builder-condition-group"><div className="builder-subhead"><b>Risk management</b></div><div className="ea-form-grid">
    <label>Position sizing<select value={draft.risk_settings.risk_mode} onChange={e=>patchRisk('risk_mode',e.target.value as Risk['risk_mode'])}><option value="percent">Risk percentage</option><option value="fixed_lot">Fixed lot size</option></select></label>
    <label>{draft.risk_settings.risk_mode==='percent'?'Risk per trade (%)':'Lot size'}<input type="number" min="0.01" step="0.01" value={draft.risk_settings.risk_value} onChange={e=>patchRisk('risk_value',Number(e.target.value))}/></label>
    <label>Maximum open positions<input type="number" min="1" max="100" value={draft.risk_settings.max_positions} onChange={e=>patchRisk('max_positions',Number(e.target.value))}/></label>
    <label>Stop loss (points)<input type="number" min="0" value={draft.risk_settings.stop_loss_points} onChange={e=>patchRisk('stop_loss_points',Number(e.target.value))}/></label>
    <label>Take profit (points)<input type="number" min="0" value={draft.risk_settings.take_profit_points} onChange={e=>patchRisk('take_profit_points',Number(e.target.value))}/></label>
    <label className="builder-check"><input type="checkbox" checked={draft.risk_settings.use_trailing_stop} onChange={e=>patchRisk('use_trailing_stop',e.target.checked)}/> Enable trailing stop</label>
   </div></div>
   <div className="review-actions"><button disabled={saving} onClick={()=>void save('draft')}><Save size={14}/> Save draft</button><button disabled={saving} onClick={()=>void save('ready_for_generation')}><WandSparkles size={14}/> Mark ready for generation</button><button className="ea-secondary" onClick={reset}>Cancel</button></div>
  </div>}
  <div className="ea-toolbar builder-list-heading"><div><h2>Your strategy projects</h2><p>Private to your account. You can reopen and continue editing saved specifications.</p></div></div>
  {loading?<p>Loading your strategies…</p>:projects.length===0?<div className="ea-empty"><div className="empty-icon"><Workflow/></div><b>No strategies created yet</b><p>Start with a symbol, timeframe, entry and exit rules, and risk controls.</p></div>:<div className="ea-product-grid">{projects.map(p=><article className="ea-product-card" key={p.id}><div className="ea-product-top"><span className="ea-product-icon"><Workflow/></span><span className={'ea-status '+(p.status==='ready_for_generation'?'ea-status-published':'')}>{p.status==='ready_for_generation'?'Ready for generation':p.status}</span></div><div className="ea-product-category">{p.symbol} · {p.timeframe} · {p.strategy_type}</div><h3>{p.name}</h3><p>{p.description||'No description added.'}</p><div className="ea-card-actions"><button onClick={()=>edit(p)}>Open builder</button><button onClick={()=>void remove(p)}>Delete</button></div><small className="creator-updated">Updated {new Date(p.updated_at).toLocaleString()}</small></article>)}</div>}
  <p className="ea-footnote">A saved specification is not a compiled EA and does not execute trades. Generated MQL5 must be reviewed, compiled in MetaEditor and tested in the MT5 Strategy Tester before use.</p>
 </div>
}
