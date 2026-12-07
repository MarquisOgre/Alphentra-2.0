import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store"}});
const hex=(bytes:Uint8Array)=>Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("");
async function hash(value:string){return hex(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value))))}
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return json({error:"method_not_allowed"},405);
 const auth=req.headers.get("Authorization")??"";
 if(!auth.startsWith("Bearer "))return json({error:"authentication_required"},401);
 const url=Deno.env.get("SUPABASE_URL")!,anon=Deno.env.get("SUPABASE_ANON_KEY")!,service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
 const userClient=createClient(url,anon,{global:{headers:{Authorization:auth}}});
 const {data:{user},error:userError}=await userClient.auth.getUser(auth.slice(7));
 if(userError||!user)return json({error:"invalid_session"},401);
 const admin=createClient(url,service,{auth:{autoRefreshToken:false,persistSession:false}});
 const code=hex(crypto.getRandomValues(new Uint8Array(24))),codeHash=await hash(code),expiresAt=new Date(Date.now()+300000).toISOString();
 const {error:cleanupError}=await admin.from("mt5_bridge_pair_codes").delete().eq("user_id",user.id).is("consumed_at",null);
 if(cleanupError)return json({error:"pairing_initialization_failed"},500);
 const {error:insertError}=await admin.from("mt5_bridge_pair_codes").insert({user_id:user.id,code_hash:codeHash,expires_at:expiresAt});
 if(insertError)return json({error:"pairing_initialization_failed"},500);
 return json({code,expires_at:expiresAt,expires_in_seconds:300});
});