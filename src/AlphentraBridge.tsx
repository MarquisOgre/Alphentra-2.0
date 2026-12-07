import { useCallback, useEffect, useState } from 'react'
import { Activity, AlertCircle, Monitor, RefreshCw, ShieldCheck, WifiOff, Database } from 'lucide-react'
import { supabase } from './lib/supabase'

type BridgeRow={id:string;device_name:string;bridge_version:string|null;platform:string;status:string;last_seen_at:string|null;paired_at:string;revoked_at:string|null}
type LocalTerminal={name:string;executable:string;source:string}
type LocalHealth={service:string;version:string;status:string;platform:string;mt5_discovery:string;timestamp:string;trading_enabled:boolean;paired:boolean}
type TerminalRow={id:string;bridge_id:string;terminal_name:string;broker_server:string|null;account_login_masked:string|null;account_currency:string|null;account_company:string|null;terminal_build:string|null;connection_status:string;last_seen_at:string|null}
function fresh(ts:string|null){return !!ts&&Date.now()-new Date(ts).getTime()<90_000}
function date(ts:string|null){return ts?new Date(ts).toLocaleString():'Not reported'}
export default function AlphentraBridge({userId}:{userId:string}){
 const [bridges,setBridges]=useState<BridgeRow[]>([]),[terminals,setTerminals]=useState<TerminalRow[]>([])
 const [loading,setLoading]=useState(true),[error,setError]=useState('')
 const [localHealth,setLocalHealth]=useState<LocalHealth|null>(null),[localTerminals,setLocalTerminals]=useState<LocalTerminal[]>([])
 const [localChecking,setLocalChecking]=useState(false),[localError,setLocalError]=useState('')
 const [pairing,setPairing]=useState(false),[pairMessage,setPairMessage]=useState('')
 const [syncing,setSyncing]=useState(false),[syncMessage,setSyncMessage]=useState('')
 const load=useCallback(async()=>{if(!supabase){setLoading(false);setError('Supabase is not configured.');return}setLoading(true);setError('')
  const b=await supabase.from('mt5_bridges').select('id,device_name,bridge_version,platform,status,last_seen_at,paired_at,revoked_at').eq('user_id',userId).order('paired_at',{ascending:false})
  if(b.error){setError(b.error.message);setLoading(false);return}
  const rows=(b.data??[]) as BridgeRow[];setBridges(rows)
  if(rows.length){const t=await supabase.from('mt5_terminals').select('id,bridge_id,terminal_name,broker_server,account_login_masked,account_currency,account_company,terminal_build,connection_status,last_seen_at').eq('user_id',userId).order('discovered_at',{ascending:false});if(t.error)setError(t.error.message);else setTerminals((t.data??[]) as TerminalRow[])}else setTerminals([])
  setLoading(false)
 },[userId])
 useEffect(()=>{void load()},[load])
 const checkLocalBridge=useCallback(async()=>{
  setLocalChecking(true);setLocalError('');setLocalHealth(null);setLocalTerminals([])
  const controller=new AbortController();const timeout=window.setTimeout(()=>controller.abort(),3500)
  try{
   const health=await fetch('http://127.0.0.1:8765/health',{signal:controller.signal,cache:'no-store'})
   if(!health.ok)throw new Error('Local Bridge returned HTTP '+health.status)
   const data=await health.json() as LocalHealth
   if(data.service!=='Alphentra Bridge')throw new Error('The local service did not identify itself as Alphentra Bridge.')
   setLocalHealth(data)
   const terminals=await fetch('http://127.0.0.1:8765/api/terminals',{signal:controller.signal,cache:'no-store'})
   if(!terminals.ok)throw new Error('Terminal discovery returned HTTP '+terminals.status)
   const terminalData=await terminals.json() as {terminals?:LocalTerminal[]}
   setLocalTerminals(terminalData.terminals??[])
  }catch(e){setLocalError(e instanceof Error?(e.name==='AbortError'?'Connection timed out. Check that start-bridge.bat is running.':e.message):'Could not reach the local Bridge.')}
  finally{window.clearTimeout(timeout);setLocalChecking(false)}
 },[])
 
 const pairThisPC=useCallback(async()=>{
  if(!supabase)return
  setPairing(true);setPairMessage('')
  try{
   const {data,error}=await supabase.functions.invoke('bridge-pairing',{body:{}})
   if(error||!data?.code)throw new Error(data?.error??error?.message??'Could not create a pairing code.')
   const response=await fetch('http://127.0.0.1:8765/api/pair',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code:data.code,device_name:'Alphentra Windows PC',supabase_url:import.meta.env.VITE_SUPABASE_URL,publishable_key:import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY})})
   const result=await response.json()
   if(!response.ok||!result.paired)throw new Error(result.error??'Local Bridge pairing failed.')
   setPairMessage('This Windows PC is paired. Heartbeat reporting will run while the Bridge service stays open.')
   await Promise.all([load(),checkLocalBridge()])
  }catch(e){setPairMessage(e instanceof Error?e.message:'Pairing failed. Check that the local Bridge is running.')}
  finally{setPairing(false)}
 },[load,checkLocalBridge])
 const syncRunningTerminals=useCallback(async()=>{
  setSyncing(true);setSyncMessage("")
  try{
   const response=await fetch("http://127.0.0.1:8765/api/terminals/sync",{method:"POST",headers:{"Content-Type":"application/json"},body:"{}"})
   const result=await response.json()
   if(!response.ok)throw new Error(result.error??"Terminal sync failed.")
   setSyncMessage("Synced "+result.synced+" terminal record(s). Only already-running MT5 terminals were inspected.")
   await load()
  }catch(e){setSyncMessage(e instanceof Error?e.message:"Terminal sync failed.")}
  finally{setSyncing(false)}
 },[load])
 const active=bridges.filter(b=>b.status!=='revoked'&&fresh(b.last_seen_at))
 return <div className="bridge-page">
  <section className="bridge-hero"><div className="bridge-hero-icon"><Activity size={23}/></div><div className="bridge-hero-copy"><span className={active.length?'bridge-live':'bridge-offline'}><i/>{active.length?'BRIDGE ONLINE':'NOT CONNECTED'}</span><h2>Alphentra Bridge for MetaTrader 5</h2><p>A secure local connector that links this workspace to MT5 terminals installed on your Windows computer. Trading remains inside your MT5 Expert Advisors.</p></div><button className="bridge-refresh" onClick={()=>void load()} disabled={loading}><RefreshCw size={14}/> Refresh</button></section>
  {error&&<div className="bridge-error"><AlertCircle size={15}/>{error}</div>}
  <section className="bridge-panel bridge-local-panel"><div className="bridge-panel-head"><div><h3>Local Windows service</h3><p>Check the local service and pair this PC to your signed-in Alphentra account.</p></div><div className="bridge-local-actions"><button className="bridge-refresh" onClick={()=>void checkLocalBridge()} disabled={localChecking}><RefreshCw size={14}/>{localChecking?'Checking…':'Check this PC'}</button><button className="bridge-pair-button" onClick={()=>void pairThisPC()} disabled={pairing||!!localHealth?.paired}><ShieldCheck size={14}/>{pairing?'Pairing…':localHealth?.paired?'Paired':'Pair this PC'}</button></div></div>
   {localError&&<div className="bridge-error"><AlertCircle size={15}/>{localError}</div>}{pairMessage&&<div className={pairMessage.startsWith('This Windows PC')?'bridge-pair-success':'bridge-error'}>{pairMessage}</div>}
   {localHealth&&<><div className="bridge-local-health"><span className="bridge-local-running"><i/>LOCAL SERVICE RUNNING</span><span>Version {localHealth.version}</span><span>Platform {localHealth.platform}</span><span>MT5 discovery {localHealth.mt5_discovery}</span><span>{localHealth.paired?'Cloud pairing active':'Not paired to cloud'}</span></div><div className="bridge-local-note">{localHealth.paired?'This device has a stored credential. Heartbeat reporting is active while the Bridge service is running. Trading remains disabled.':'Local service detected but not paired. Use Pair this PC to securely link this Windows device to your account.'}</div><div className="bridge-local-terminals"><div className="bridge-terminal-discovery-head"><b>Installations found on this PC: {localTerminals.length}</b><button className="bridge-pair-button" onClick={()=>void syncRunningTerminals()} disabled={syncing||!localHealth.paired}><Database size={13}/>{syncing?"Syncing…":"Sync running terminals"}</button></div>{syncMessage&&<div className="bridge-local-note">{syncMessage}</div>}{localTerminals.length?localTerminals.map(t=><div key={t.executable}><span>{t.name}</span><small>{t.executable}</small></div>):<small>No MT5 installation paths found. Install MT5 or check its Windows registry entry.</small>}</div></>}
   {!localHealth&&!localError&&<div className="bridge-empty compact"><WifiOff size={20}/><span>Local service has not been checked yet.</span></div>}
  </section>
  <div className="bridge-stats"><div><span>REGISTERED BRIDGES</span><b>{bridges.filter(b=>b.status!=='revoked').length}</b></div><div><span>ONLINE NOW</span><b>{active.length}</b></div><div><span>MT5 TERMINALS</span><b>{terminals.length}</b></div></div>
  <section className="bridge-panel"><div className="bridge-panel-head"><div><h3>Bridge devices</h3><p>Only paired devices with a recent heartbeat are shown as online.</p></div><span className="bridge-security"><ShieldCheck size={14}/> Owner-only access</span></div>
   {loading?<div className="bridge-empty">Checking registered devices…</div>:bridges.length===0?<div className="bridge-empty"><WifiOff size={26}/><b>No Bridge paired</b><p>Your workspace has no registered Bridge device yet. The local Windows connector and secure pairing flow are the next installation step; this page will not report a connection until a real device checks in.</p></div>:<div className="bridge-device-list">{bridges.map(b=><article className="bridge-device" key={b.id}><div className="bridge-device-icon"><Monitor size={19}/></div><div className="bridge-device-copy"><b>{b.device_name}</b><small>{b.platform.toUpperCase()} · {b.bridge_version??'Version not reported'}</small><small>Paired {date(b.paired_at)} · Last heartbeat {date(b.last_seen_at)}</small></div><span className={b.status==='revoked'?'bridge-revoked':fresh(b.last_seen_at)&&b.status==='online'?'bridge-device-online':'bridge-device-offline'}><i/>{b.status==='revoked'?'REVOKED':fresh(b.last_seen_at)&&b.status==='online'?'ONLINE':'OFFLINE'}</span></article>)}</div>}
  </section>
  <section className="bridge-panel"><div className="bridge-panel-head"><div><h3>Discovered MT5 terminals</h3><p>Terminal details are supplied by the paired local Bridge.</p></div></div>
   {terminals.length===0?<div className="bridge-empty compact"><Monitor size={22}/><span>No terminal discovery data has been received.</span></div>:<div className="bridge-terminal-list">{terminals.map(t=><article key={t.id}><div><b>{t.terminal_name}</b><small>{t.account_company??'Broker not reported'} · {t.broker_server??'Server unavailable'}</small><small>Account {t.account_login_masked??'—'} · {t.account_currency??'—'} · Build {t.terminal_build??'—'}</small></div><span className={t.connection_status==='connected'&&fresh(t.last_seen_at)?'bridge-device-online':'bridge-device-offline'}><i/>{t.connection_status==='connected'&&fresh(t.last_seen_at)?'CONNECTED':'DISCONNECTED'}</span></article>)}</div>}
  </section>
  <section className="bridge-setup"><div><h3>Windows setup</h3><p>The local Bridge checks running MT5 terminals automatically every 60 seconds while this Windows service is running.</p></div><ol><li><span>1</span><div><b>Install the Alphentra Bridge</b><small>Run the signed Windows installer on the same PC as MetaTrader 5.</small></div></li><li><span>2</span><div><b>Sign in and pair securely</b><small>Approve a short-lived one-time pairing request from your authenticated Alphentra workspace.</small></div></li><li><span>3</span><div><b>Select MT5 terminals</b><small>Open the MT5 terminals you want to connect. The Bridge detects running instances and masks account logins.</small></div></li><li><span>4</span><div><b>Review connection and heartbeat</b><small>Confirm the terminals and account metadata shown in your workspace.</small></div></li></ol><div className="bridge-safety"><ShieldCheck size={15}/><span>The Bridge will bind to localhost, use authenticated pairing, and never expose a broker password or MT5 terminal control port to the public internet. No trade is initiated by this web page.</span></div></section>
 </div>
}
