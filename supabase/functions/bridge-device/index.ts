import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store"}});
const hex=(bytes:Uint8Array)=>Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("");
async function hash(value:string){return hex(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value))))}
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return json({error:"method_not_allowed"},405);
 const admin=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,{auth:{autoRefreshToken:false,persistSession:false}});
 let body:Record<string,unknown>;try{body=await req.json()}catch{return json({error:"invalid_json"},400)}
 const token=typeof body.device_token==="string"?body.device_token:"";
 if(!/^[a-f0-9]{64}$/i.test(token))return json({error:"invalid_device_token"},401);
 const {data:bridge,error}=await admin.from("mt5_bridges").select("id,user_id,status").eq("device_token_hash",await hash(token)).maybeSingle();
 if(error||!bridge||bridge.status==="revoked")return json({error:"device_not_authorized"},401);
 if(body.action==="heartbeat"){
  const {error:updateError}=await admin.from("mt5_bridges").update({status:"online",last_seen_at:new Date().toISOString()}).eq("id",bridge.id);
  if(updateError)return json({error:"heartbeat_failed"},500);
  return json({ok:true,server_time:new Date().toISOString()});
 }
 if(body.action==="sync_ea_instances"){
  const terminalPath=typeof body.terminal_path==="string"?body.terminal_path.trim():"";
  if(!terminalPath||terminalPath.length>500||!Array.isArray(body.instances)||body.instances.length>100)return json({error:"invalid_ea_instance_report"},400);
  const {data:terminal,error:terminalError}=await admin.from("mt5_terminals").select("id").eq("bridge_id",bridge.id).eq("terminal_path",terminalPath).maybeSingle();
  if(terminalError||!terminal)return json({error:"terminal_not_registered"},404);
  const rows=[];const seen=new Set<string>();
  for(const item of body.instances){
   if(!item||typeof item!=="object")return json({error:"invalid_ea_instance"},400);
   const x=item as Record<string,unknown>;
   const chart=typeof x.chart_id==="string"?x.chart_id:"";
   const name=typeof x.ea_name==="string"?x.ea_name.trim():"";
   const symbol=typeof x.symbol==="string"?x.symbol.trim():"";
   const timeframe=typeof x.timeframe==="string"?x.timeframe.trim():"";
   if(!chart||chart.length>32||!name||name.length>120||!symbol||symbol.length>32||!timeframe||timeframe.length>20||seen.has(chart))return json({error:"invalid_or_duplicate_ea_instance"},400);
   seen.add(chart);
   rows.push({user_id:bridge.user_id,bridge_id:bridge.id,terminal_path:terminalPath,chart_id:chart,ea_name:name,symbol,timeframe,status:"running",last_seen_at:new Date().toISOString(),updated_at:new Date().toISOString()});
  }
  const {error:stopError}=await admin.from("mt5_ea_instances").update({status:"stopped",updated_at:new Date().toISOString()}).eq("bridge_id",bridge.id).eq("terminal_path",terminalPath);
  if(stopError)return json({error:"ea_instance_refresh_failed"},500);
  if(rows.length){
   const {error:upsertError}=await admin.from("mt5_ea_instances").upsert(rows,{onConflict:"bridge_id,terminal_path,chart_id"});
   if(upsertError)return json({error:"ea_instance_sync_failed"},500);
  }
  return json({synced:rows.length});
 }
 if(body.action==="sync_terminals"){
  if(!Array.isArray(body.terminals)||body.terminals.length>50)return json({error:"invalid_terminal_list"},400);
  const rows=[];const seen=new Set<string>();
  for(const item of body.terminals){
   if(!item||typeof item!=="object")return json({error:"invalid_terminal_record"},400);
   const t=item as Record<string,unknown>,name=typeof t.terminal_name==="string"?t.terminal_name.trim():"",path=typeof t.terminal_path==="string"?t.terminal_path.trim():"";
   if(name.length<2||name.length>120||!path||path.length>500||seen.has(path.toLowerCase()))return json({error:"invalid_or_duplicate_terminal"},400);
   seen.add(path.toLowerCase());const optional=(v:unknown,max:number)=>typeof v==="string"&&v.trim()?v.trim().slice(0,max):null;
   rows.push({user_id:bridge.user_id,bridge_id:bridge.id,terminal_name:name,terminal_path:path,connection_status:t.connection_status==="connected"?"connected":"disconnected",account_login_masked:optional(t.account_login_masked,16),broker_server:optional(t.broker_server,120),account_currency:optional(t.account_currency,12),account_company:optional(t.account_company,120),terminal_build:optional(t.terminal_build,32),last_seen_at:new Date().toISOString()});
  }
  if(rows.length){const {error:upsertError}=await admin.from("mt5_terminals").upsert(rows,{onConflict:"bridge_id,terminal_path"});if(upsertError)return json({error:"terminal_sync_failed"},500)}
  const {error:heartbeatError}=await admin.from("mt5_bridges").update({status:"online",last_seen_at:new Date().toISOString(),bridge_version:"0.5.0"}).eq("id",bridge.id);
  if(heartbeatError)return json({error:"bridge_heartbeat_failed"},500);
  return json({synced:rows.length});
 }
 return json({error:"unsupported_action"},400);
});