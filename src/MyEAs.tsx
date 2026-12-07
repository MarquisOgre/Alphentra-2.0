import { useCallback,useEffect,useState } from 'react'
import { AlertCircle,Boxes,RefreshCw,ShieldCheck,Wifi,WifiOff } from 'lucide-react'
import { supabase } from './lib/supabase'
type Instance={id:string;terminal_path:string;chart_id:string;ea_name:string;symbol:string;timeframe:string;status:'running'|'stopped';last_seen_at:string}
const recent=(v:string)=>Date.now()-new Date(v).getTime()<60000
export default function MyEAs({userId}:{userId:string}){
 const [items,setItems]=useState<Instance[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[updated,setUpdated]=useState('')
 const load=useCallback(async()=>{if(!supabase){setError('Supabase is not configured.');setLoading(false);return}setLoading(true);setError('');const {data,error}=await supabase.from('mt5_ea_instances').select('id,terminal_path,chart_id,ea_name,symbol,timeframe,status,last_seen_at').eq('user_id',userId).order('last_seen_at',{ascending:false});if(error)setError(error.message);else{setItems((data??[]) as Instance[]);setUpdated(new Date().toISOString())}setLoading(false)},[userId])
 useEffect(()=>{void load()},[load])
 const running=items.filter(x=>x.status==='running'&&recent(x.last_seen_at)),stopped=items.filter(x=>!running.some(y=>y.id===x.id))
 return <div className="my-eas-page"><div className="my-eas-toolbar"><div><h2>Expert Advisor instances</h2><p>Live chart inventory reported by the Alphentra EA Monitor running inside each connected MT5 terminal.</p></div><button className="bridge-refresh" onClick={()=>void load()} disabled={loading}><RefreshCw size={14}/>{loading?'Refreshing…':'Refresh'}</button></div>
 <div className="my-eas-stats"><article><span>RUNNING NOW</span><strong>{running.length}</strong></article><article><span>STOPPED / STALE</span><strong>{stopped.length}</strong></article><article><span>KNOWN INSTANCES</span><strong>{items.length}</strong></article></div>
 {error&&<div className="bridge-error"><AlertCircle size={15}/>{error}</div>}
 {loading?<div className="ea-empty">Loading EA inventory…</div>:items.length===0?<div className="mt5-accounts-empty"><div><Boxes size={25}/></div><h3>No EA instances reported</h3><p>Install and compile AlphentraMonitor.mq5, allow the local Bridge URL in MT5 WebRequest settings, then attach the monitor to one chart in each terminal.</p><small>Only Expert Advisors actually detected on open charts will be listed.</small></div>:<div className="my-eas-list">{items.map(x=>{const live=x.status==='running'&&recent(x.last_seen_at);return <article key={x.id}><div className="my-ea-icon"><Boxes size={17}/></div><div className="my-ea-main"><b>{x.ea_name}</b><span>{x.symbol} · {x.timeframe}</span><small>{x.terminal_path}</small></div><span className={live?'mt5-account-live':'mt5-account-offline'}>{live?<Wifi size={13}/>:<WifiOff size={13}/>} {live?'RUNNING':'STOPPED / STALE'}</span></article>})}</div>}
 <div className="mt5-account-footnote"><ShieldCheck size={14}/><span>Read-only monitoring. Alphentra does not start, stop, attach or remove trading EAs. Status is based on the latest complete monitor report; records become stale when reports stop arriving.</span></div>{updated&&<small className="mt5-account-updated">Last refreshed {new Date(updated).toLocaleString()}</small>}
 </div>
}
