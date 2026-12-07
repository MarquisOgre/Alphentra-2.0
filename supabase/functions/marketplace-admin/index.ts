import { createClient } from "npm:@supabase/supabase-js@2"
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"}
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json"}})
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors})
 if(req.method!=="POST")return json({error:"Method not allowed"},405)
 const authorization=req.headers.get("Authorization")
 if(!authorization?.startsWith("Bearer "))return json({error:"Authentication required"},401)
 const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),secret=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")
 if(!url||!anon||!secret)return json({error:"Server configuration unavailable"},500)
 const token=authorization.slice(7),userClient=createClient(url,anon,{global:{headers:{Authorization:authorization}}})
 const {data:auth,error:authError}=await userClient.auth.getUser(token)
 if(authError||!auth.user)return json({error:"Invalid session"},401)
 const db=createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false}})
 const {data:role,error:roleError}=await db.from("user_roles").select("role").eq("user_id",auth.user.id).in("role",["admin","super_admin"]).limit(1).maybeSingle()
 if(roleError||!role)return json({error:"Administrator access required"},403)
 let b:{action?:string;applicationId?:string;productId?:string;decision?:string;notes?:string}
 try{b=await req.json()}catch{return json({error:"Invalid JSON"},400)}
 const notes=(b.notes??"").trim().slice(0,1000),now=new Date().toISOString()
 if(b.action==="review_creator"){
  if(!b.applicationId||!["approved","rejected"].includes(b.decision??""))return json({error:"Invalid creator review"},400)
  const {data:app,error}=await db.from("creator_applications").select("id,user_id,status,display_name").eq("id",b.applicationId).maybeSingle()
  if(error||!app)return json({error:"Application not found"},404)
  if(app.status!=="pending")return json({error:"Application already reviewed"},409)
  const {error:updateError}=await db.from("creator_applications").update({status:b.decision,reviewed_by:auth.user.id,reviewed_at:now,review_notes:notes||null}).eq("id",app.id).eq("status","pending")
  if(updateError)return json({error:updateError.message},500)
  if(b.decision==="approved"){
   const {data:existing,error:roleCheck}=await db.from("user_roles").select("id").eq("user_id",app.user_id).eq("role","creator").maybeSingle()
   if(roleCheck)return json({error:"Could not verify creator role"},500)
   if(!existing){const {error:grantError}=await db.from("user_roles").insert({user_id:app.user_id,role:"creator",granted_by:auth.user.id});if(grantError)return json({error:"Creator role grant failed"},500)}
  }
  await db.from("admin_audit_logs").insert({actor_user_id:auth.user.id,action:"creator_application_"+b.decision,target_type:"creator_application",target_id:app.id,details:{applicant_id:app.user_id,display_name:app.display_name,notes}})
  return json({ok:true})
 }
 if(b.action==="review_product"){
  if(!b.productId||!["published","rejected","archived"].includes(b.decision??""))return json({error:"Invalid product review"},400)
  const {data:p,error}=await db.from("marketplace_products").select("id,name,status,creator_id").eq("id",b.productId).maybeSingle()
  if(error||!p)return json({error:"Product not found"},404)
  if(!["submitted","in_review","published"].includes(p.status))return json({error:"Product is not awaiting review"},409)
  const {error:updateError}=await db.from("marketplace_products").update({status:b.decision,reviewed_by:auth.user.id,reviewed_at:now,rejection_reason:b.decision==="rejected"?(notes||"Please contact support for review feedback."):null,published_at:b.decision==="published"?now:null}).eq("id",p.id)
  if(updateError)return json({error:updateError.message},500)
  await db.from("admin_audit_logs").insert({actor_user_id:auth.user.id,action:"marketplace_product_"+b.decision,target_type:"marketplace_product",target_id:p.id,details:{product_name:p.name,creator_id:p.creator_id,notes}})
  return json({ok:true})
 }
 return json({error:"Unknown action"},400)
})