import { createClient } from "npm:@supabase/supabase-js@2"
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"}
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json"}})
const systemPrompt=`You are Alphentra AI EA Builder, a requirements analyst for MetaTrader 5 Forex Expert Advisors. Convert the user's strategy description into a precise, conservative, implementation-ready specification. Do not invent guaranteed profitability. Do not imply backtesting or validation has occurred. If important rules are missing, list assumptions and questions. Return JSON only with keys: summary (string), symbol (string), timeframe (string), strategy_type (string), entry_conditions (array of objects with indicator, operator, value, timeframe), exit_conditions (same shape), risk_settings (object with risk_mode, risk_value, max_positions, stop_loss_points, take_profit_points, use_trailing_stop), assumptions (array of strings), clarification_questions (array of strings), safety_notes (array of strings). Specify no martingale or grid unless explicitly requested. Keep risk controls explicit.`
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors})
 if(req.method!=="POST")return json({error:"Method not allowed"},405)
 const authorization=req.headers.get("Authorization")
 if(!authorization?.startsWith("Bearer "))return json({error:"Authentication required"},401)
 const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),key=Deno.env.get("OPENAI_API_KEY")
 if(!url||!anon)return json({error:"Supabase configuration unavailable"},500)
 if(!key)return json({error:"AI provider is not configured yet. An administrator must add OPENAI_API_KEY to Supabase Edge Function secrets."},503)
 const userClient=createClient(url,anon,{global:{headers:{Authorization:authorization}}})
 const token=authorization.slice(7),{data:auth,error:authError}=await userClient.auth.getUser(token)
 if(authError||!auth.user)return json({error:"Invalid session"},401)
 let body:{requestId?:string;prompt?:string}
 try{body=await req.json()}catch{return json({error:"Invalid JSON"},400)}
 if(!body.requestId||!body.prompt||body.prompt.trim().length<30||body.prompt.length>12000)return json({error:"A saved request and a strategy description of 30–12000 characters are required."},400)
 const {data:request,error:requestError}=await userClient.from("ai_ea_requests").select("id").eq("id",body.requestId).eq("user_id",auth.user.id).maybeSingle()
 if(requestError||!request)return json({error:"AI EA request not found"},404)
 const response=await fetch("https://api.openai.com/v1/chat/completions",{method:"POST",headers:{"Authorization":"Bearer "+key,"Content-Type":"application/json"},body:JSON.stringify({model:"gpt-4.1-mini",temperature:0.2,response_format:{type:"json_object"},messages:[{role:"system",content:systemPrompt},{role:"user",content:body.prompt}]})})
 if(!response.ok){const detail=await response.text();return json({error:"AI generation provider error: "+detail.slice(0,500)},502)}
 const result=await response.json()
 let spec
 try{spec=JSON.parse(result.choices?.[0]?.message?.content??"")}catch{return json({error:"AI returned an invalid specification"},502)}
 const required=["summary","symbol","timeframe","strategy_type","entry_conditions","exit_conditions","risk_settings","assumptions","clarification_questions","safety_notes"]
 if(!required.every(k=>k in spec)||!Array.isArray(spec.entry_conditions)||!Array.isArray(spec.exit_conditions)||!Array.isArray(spec.assumptions)||!Array.isArray(spec.clarification_questions)||!Array.isArray(spec.safety_notes))return json({error:"AI response did not match the required EA specification format"},502)
 const {error:updateError}=await userClient.from("ai_ea_requests").update({status:"generated",generated_spec:spec,model_name:"gpt-4.1-mini",error_message:null}).eq("id",body.requestId).eq("user_id",auth.user.id)
 if(updateError)return json({error:"Specification generated but could not be saved: "+updateError.message},500)
 return json({ok:true,spec,model:"gpt-4.1-mini"})
})