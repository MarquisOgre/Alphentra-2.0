import { useCallback,useEffect,useState } from 'react'
import { ClipboardList,Plus,RefreshCw } from 'lucide-react'
import { supabase } from './lib/supabase'
import EASubmissionForm from './EASubmissionForm'
type Submission={id:string;name:string;version:string;category:string;developer:string;status:string;summary:string;created_at:string;submission_details:Record<string,unknown>}
export default function EASubmissions({userId}:{userId:string}){
 const [rows,setRows]=useState<Submission[]>([])
 const [loading,setLoading]=useState(true)
 const [error,setError]=useState('')
 const [creating,setCreating]=useState(false)
 const [selected,setSelected]=useState<Submission|null>(null)
 const load=useCallback(async()=>{if(!supabase)return;setLoading(true);setError('');const {data,error}=await supabase.from('ea_submissions').select('id,name,version,category,developer,status,summary,created_at,submission_details').order('created_at',{ascending:false});if(error)setError(error.message);else setRows((data??[]) as Submission[]);setLoading(false)},[])
 useEffect(()=>{void load()},[load])
 if(creating)return <div className="ea-submissions"><button className="ea-secondary" onClick={()=>setCreating(false)}>← Back to submissions</button><EASubmissionForm userId={userId} kind="official" onDone={()=>{setCreating(false);void load()}}/></div>
 return <div className="ea-submissions">
  <div className="ea-toolbar"><div><h2>Technical EA submissions</h2><p>Review source-derived EA specifications before they enter the Official EA catalogue.</p></div><button className="ea-primary" onClick={()=>setCreating(true)}><Plus size={15}/> New EA submission</button></div>
  {error&&<div className="auth-error">{error}</div>}
  <div className="ea-submission-actions"><span>{rows.length} submission{rows.length===1?'':'s'}</span><button className="ea-secondary" onClick={()=>void load()}><RefreshCw size={14}/> Refresh</button></div>
  {loading?<div className="ea-empty">Loading technical submissions…</div>:rows.length===0?<div className="ea-empty"><ClipboardList/><b>No technical submissions yet</b><p>Start by providing the EA source files. The technical submission form captures strategy, instruments, risk, testing and compatibility details.</p><button className="ea-primary" onClick={()=>setCreating(true)}>Create first submission</button></div>:<div className="ea-submission-list">{rows.map(row=><article className="ea-submission-card" key={row.id}><div className="ea-product-top"><span className="ea-product-category">{row.category} · Version {row.version}</span><span className={'ea-status ea-status-'+row.status}>{row.status.replace('_',' ')}</span></div><h3>{row.name}</h3><p>{row.summary}</p><div className="ea-submission-meta"><span>{row.developer||'Developer not specified'}</span><span>{new Date(row.created_at).toLocaleDateString()}</span></div><button className="ea-secondary" onClick={()=>setSelected(selected?.id===row.id?null:row)}>{selected?.id===row.id?'Hide technical details':'View technical details'}</button>{selected?.id===row.id&&<pre className="ea-submission-json">{JSON.stringify(row.submission_details,null,2)}</pre>}</article>)}</div>}
  <p className="ea-footnote">Technical submissions are private to administrators. Approval, pricing and publication are separate steps. Only published products appear in the Official EAs showcase.</p>
 </div>
}
