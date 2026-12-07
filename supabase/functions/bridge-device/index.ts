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
 if(body.action==="claim"){
  const code=typeof body.code==="string"?body.code:"",name=typeof body.device_name==="string"?body.device_name.trim():"";
  if(!/^[a-f0-9]{48}$/i.test(code)||name.length<2||name.length>100)return json({error:"invalid_pairing_request"},400);
  const {data:claimed,error}=await admin.from("mt5_bridge_pair_codes").update({consumed_at:new Date().toISOString()}).eq("code_hash",await hash(code)).is("consumed_at",null).gt("expires_at",new Date().toISOString()).select("id,user_id").maybeSingle();
  if(error||!claimed)return json({error:"pairing_code_invalid_expired_or_used"},401);
  const token=hex(crypto.getRandomValues(new Uint8Array(32)));
  const {data:bridge,error:insertError}=await admin.from("mt5_bridges").insert({user_id:claimed.user_id,device_name:name,platform:"windows",status:"offline",device_token_hash:await hash(token)}).select("id,device_name,paired_at").single();
  if(insertError)return json({error:"bridge_registration_failed"},500);
  return json({bridge,device_token:token});
 }
 if(body.action==="heartbeat"){
  const token=typeof body.device_token==="string"?body.device_token:"";
  if(!/^[a-f0-9]{64}$/i.test(token))return json({error:"invalid_device_token"},401);
  const {data:bridge,error}=await admin.from("mt5_bridges").select("id,status").eq("device_token_hash",await hash(token)).maybeSingle();
  if(error||!bridge||bridge.status==="revoked")return json({error:"device_not_authorized"},401);
  const {error:updateError}=await admin.from("mt5_bridges").update({status:"online",last_seen_at:new Date().toISOString()}).eq("id",bridge.id);
  if(updateError)return json({error:"heartbeat_failed"},500);
  return json({ok:true,server_time:new Date().toISOString()});
 }
 return json({error:"unsupported_action"},400);
});