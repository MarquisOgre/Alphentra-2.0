import { useEffect, useState } from 'react'
import { Bot, Copy, FilePlus2, RefreshCw, Sparkles, Trash2 } from 'lucide-react'
import { supabase } from './lib/supabase'
type Spec={summary:string;symbol:string;timeframe:string;strategy_type:string;entry_conditions:{indicator:string;operator:string;value:string;timeframe:string}[];exit_conditions:{indicator:string;operator:string;value:string;timeframe:string}[];risk_settings:Record<string,unknown>;assumptions:string[];clarification_questions:string[];safety_notes:string[]}
type Request={id:string;title:string;prompt:string;status:string;generated_spec:Spec|null;model_name:string|null;error_message:string|null;updated_at:string}
export default function AIEABuilder({userId}:{userId:string}){
 const [items,setItems]=useState<Request[]>([])
 const [title,setTitle]=useState('')
 const [prompt,setPrompt]=useState('')
 const [selected,setSelected]=useState<Request|null>(null)
 const [loading,setLoading]=useState(true)
 const [saving,setSaving]=useState(false)
 const [error,setError]=useState('')
 const [message,setMessage]=useState('')
 async function load(){if(!supabase)return;setLoading(true);const {data,error}=await supabase.from('ai_ea_requests').select('*').eq('user_id',userId).order('updated_at',{ascending:false});if(error)setError(error.message);else{setItems((data??[]) as Request[]);if(selected){const current=(data??[]).find(x=>x.id===selected.id) as Request|undefined;if(current)setSelected(current)}}setLoading(false)}
 useEffect(()=>{void load()},[userId])
 async function generate(){
  if(!supabase)return
  if(title.trim().length<2||prompt.trim().length<30){setError('Enter a title and describe your trading rules in at least 30 characters.');return}
  setSaving(true);setError('');setMessage('')
  const {data:{session}}=await supabase.auth.getSession()
  if(!session){setSaving(false);setError('Your session has expired. Please sign in again.');return}
  const {data:row,error:insertError}=await supabase.from('ai_ea_requests').insert({user_id:userId,title:title.trim(),prompt:prompt.trim(),status:'queued'}).select('*').single()
  if(insertError||!row){setSaving(false);setError(insertError?.message??'Could not save your AI request.');return}
  setSelected(row as Request)
  const {data,resultError}=await (async()=>{const r=await supabase.functions.invoke('ai-ea-builder',{body:{requestId:row.id,prompt:prompt.trim()},headers:{Authorization:'Bearer '+session.access_token}});return {data:r.data,resultError:r.error}})()
  if(resultError||data?.error){setError(data?.error??resultError?.message??'Generation failed. Your request has been saved.');await load();setSaving(false);return}
  setMessage('AI strategy specification generated. Review assumptions and clarification questions before proceeding.')
  setTitle('');setPrompt('');await load();setSaving(false)
 }
 async function remove(id:string){if(!supabase||!window.confirm('Delete this AI EA request?'))return;const {error}=await supabase.from('ai_ea_requests').delete().eq('id',id).eq('user_id',userId);if(error)setError(error.message);else{if(selected?.id===id)setSelected(null);await load()}}
 function copySpec(){if(selected?.generated_spec)void navigator.clipboard.writeText(JSON.stringify(selected.generated_spec,null,2)).then(()=>setMessage('Specification copied to clipboard.'))}
 const spec=selected?.generated_spec
 return <div className="ai-ea-builder">
  <div className="ea-toolbar"><div><h2>AI EA Builder</h2><p>Describe your Forex strategy in plain language and turn it into a structured MT5 EA specification.</p></div><span className="ai-builder-badge"><Sparkles size={13}/> AI assisted</span></div>
  {error&&<div className="auth-error">{error}</div>}{message&&<div className="auth-notice">{message}</div>}
  <div className="ai-builder-layout"><section className="ai-prompt-panel"><div className="ai-panel-title"><Bot/><div><b>Describe your strategy</b><p>Be specific about entry, exit, timeframe and risk rules.</p></div></div>
   <label>Strategy name<input value={title} onChange={e=>setTitle(e.target.value)} placeholder="e.g. EURUSD London Breakout"/></label>
   <label>Trading strategy description<textarea rows={12} maxLength={12000} value={prompt} onChange={e=>setPrompt(e.target.value)} placeholder="Example: Build an EURUSD H1 trend-following EA. Enter a buy when the 20 EMA crosses above the 50 EMA and RSI is above 55. Enter a sell on the opposite crossover with RSI below 45. Use 1% risk per trade, a 300-point stop loss, 600-point take profit, maximum one open position, and no martingale or grid. Describe when positions should close and whether to use a trailing stop."/></label>
   <div className="ai-prompt-footer"><small>{prompt.length}/12,000 characters · Minimum 30</small><button className="ea-primary" disabled={saving} onClick={()=>void generate()}><Sparkles size={14}/>{saving?'Generating…':'Generate EA specification'}</button></div>
   <p className="ea-footnote">Generation requires the administrator to configure the AI provider secret in Supabase. Your request is saved even if the provider is not configured.</p>
  </section>
  <section className="ai-result-panel"><div className="ai-panel-title"><FilePlus2/><div><b>Specification preview</b><p>Review the generated logic before MQL5 implementation.</p></div>{spec&&<button className="ea-secondary" onClick={copySpec}><Copy size={13}/> Copy JSON</button>}</div>
   {!spec?<div className="ea-empty"><div className="empty-icon"><Bot/></div><b>No generated specification selected</b><p>Submit a strategy description to see the structured EA requirements here.</p></div>:<div className="ai-spec-content"><div className="ai-spec-summary"><span>{spec.symbol} · {spec.timeframe}</span><span>{spec.strategy_type}</span><p>{spec.summary}</p></div>
    <h4>Entry conditions</h4>{spec.entry_conditions.map((c,i)=><div className="ai-rule" key={'e'+i}><b>{c.indicator}</b><span>{c.operator.replaceAll('_',' ')} {c.value}</span><small>{c.timeframe}</small></div>)}
    <h4>Exit conditions</h4>{spec.exit_conditions.map((c,i)=><div className="ai-rule" key={'x'+i}><b>{c.indicator}</b><span>{c.operator.replaceAll('_',' ')} {c.value}</span><small>{c.timeframe}</small></div>)}
    <h4>Risk settings</h4><pre>{JSON.stringify(spec.risk_settings,null,2)}</pre>
    {(['assumptions','clarification_questions','safety_notes'] as const).map(k=><div key={k}><h4>{k.replaceAll('_',' ')}</h4><ul>{spec[k].map((v,i)=><li key={i}>{v}</li>)}</ul></div>)}
    <small>Generated using {selected?.model_name??'AI provider'}. This is a specification only; it is not compiled, backtested or approved for live trading.</small>
   </div>}
  </section></div>
  <div className="ea-toolbar ai-history-heading"><div><h2>Your AI strategy requests</h2><p>Saved prompts and generated specifications.</p></div><button className="ea-secondary" onClick={()=>void load()}><RefreshCw size={13}/> Refresh</button></div>
  {loading?<p>Loading requests…</p>:items.length===0?<div className="ea-empty compact">No AI strategy requests yet.</div>:<div className="ai-request-list">{items.map(r=><article className={'ai-request-row '+(selected?.id===r.id?'selected':'')} key={r.id}><button className="ai-request-main" onClick={()=>setSelected(r)}><b>{r.title}</b><span className={'ea-status ea-status-'+r.status}>{r.status}</span><small>{new Date(r.updated_at).toLocaleString()}</small></button><button className="builder-remove" aria-label="Delete request" onClick={()=>void remove(r.id)}><Trash2 size={14}/></button></article>)}</div>}
 </div>
}
