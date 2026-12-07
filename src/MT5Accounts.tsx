import { useCallback, useEffect, useState } from 'react'
import { Activity, AlertCircle, ArrowUpRight, Monitor, RefreshCw, ShieldCheck, Wifi, WifiOff } from 'lucide-react'
import { supabase } from './lib/supabase'

type Terminal={id:string;bridge_id:string;terminal_name:string;broker_server:string|null;account_login_masked:string|null;account_currency:string|null;account_company:string|null;terminal_build:string|null;connection_status:'unknown'|'connected'|'disconnected';last_seen_at:string|null;discovered_at:string}
type Bridge={id:string;device_name:string;status:'offline'|'online'|'revoked';last_seen_at:string|null}
const recent=(value:string|null)=>!!value&&Date.now()-new Date(value).getTime()<90000
const shown=(value:string|null)=>value?.trim()||'Not reported'
const when=(value:string|null)=>value?new Date(value).toLocaleString():'Not reported'

export default function MT5Accounts({userId}:{userId:string}){
 const [terminals,setTerminals]=useState<Terminal[]>([])
 const [bridges,setBridges]=useState<Bridge[]>([])
 const [loading,setLoading]=useState(true)
 const [error,setError]=useState('')
 const [updated,setUpdated]=useState<string|null>(null)
 const load=useCallback(async()=>{
  if(!supabase){setError('Supabase is not configured.');setLoading(false);return}
  setLoading(true);setError('')
  const [t,b]=await Promise.all([
   supabase.from('mt5_terminals').select('id,bridge_id,terminal_name,broker_server,account_login_masked,account_currency,account_company,terminal_build,connection_status,last_seen_at,discovered_at').eq('user_id',userId).order('last_seen_at',{ascending:false}),
   supabase.from('mt5_bridges').select('id,device_name,status,last_seen_at').eq('user_id',userId).neq('status','revoked')
  ])
  if(t.error||b.error){setError(t.error?.message??b.error?.message??'Could not load MT5 account data.');setLoading(false);return}
  setTerminals((t.data??[]) as Terminal[]);setBridges((b.data??[]) as Bridge[])
  setUpdated(new Date().toISOString());setLoading(false)
 },[userId])
 useEffect(()=>{void load()},[load])
 const online=bridges.filter(b=>b.status==='online'&&recent(b.last_seen_at)).length
 const connected=terminals.filter(t=>t.connection_status==='connected'&&recent(t.last_seen_at)).length
 return <div className="mt5-accounts">
  <div className="mt5-account-toolbar"><div><h2>Connected trading accounts</h2><p>Account details are supplied by paired MT5 terminals. Credentials and trading passwords are never requested here.</p></div><button className="bridge-refresh" onClick={()=>void load()} disabled={loading}><RefreshCw size={14}/>{loading?'Refreshing…':'Refresh'}</button></div>
  <div className="mt5-account-stats">
   <article><span>REGISTERED TERMINALS</span><strong>{terminals.length}</strong></article>
   <article><span>CONNECTED NOW</span><strong>{connected}</strong></article>
   <article><span>BRIDGES ONLINE</span><strong>{online}</strong></article>
  </div>
  {error&&<div className="bridge-error"><AlertCircle size={15}/>{error}</div>}
  {!loading&&!error&&terminals.length===0&&<section className="mt5-accounts-empty"><div><Monitor size={25}/></div><h3>No MT5 accounts synced</h3><p>Pair Alphentra Bridge and connect a MetaTrader 5 terminal. Once the Bridge reports verified account metadata, your accounts will appear here.</p><button onClick={()=>window.dispatchEvent(new CustomEvent('alphentra:navigate',{detail:'Alphentra Bridge'}))}>Open Alphentra Bridge <ArrowUpRight size={14}/></button></section>}
  {terminals.length>0&&<div className="mt5-account-list">{terminals.map(t=>{const live=t.connection_status==='connected'&&recent(t.last_seen_at);return <article className="mt5-account-card" key={t.id}>
   <div className="mt5-account-card-head"><div className="mt5-account-icon"><Monitor size={17}/></div><div className="mt5-account-title"><h3>{t.terminal_name}</h3><span>{shown(t.account_company)}{t.broker_server?' · '+t.broker_server:''}</span></div><span className={live?'mt5-account-live':'mt5-account-offline'}>{live?<Wifi size={13}/>:<WifiOff size={13}/>} {live?'CONNECTED':'NOT CONNECTED'}</span></div>
   <div className="mt5-account-details"><div><small>ACCOUNT LOGIN</small><b>{shown(t.account_login_masked)}</b></div><div><small>CURRENCY</small><b>{shown(t.account_currency)}</b></div><div><small>TERMINAL BUILD</small><b>{shown(t.terminal_build)}</b></div><div><small>LAST UPDATE</small><b>{when(t.last_seen_at)}</b></div></div>
  </article>})}</div>}
  <div className="mt5-account-footnote"><ShieldCheck size={14}/><span>Read-only account directory. Alphentra does not store your MT5 password or broker credentials. Account connection and trade execution remain inside MetaTrader 5.</span></div>
  {updated&&<small className="mt5-account-updated">Last refreshed {when(updated)}</small>}
 </div>
}
