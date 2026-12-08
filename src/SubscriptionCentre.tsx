import { useEffect, useState } from 'react'
import { Activity, AlertCircle, CheckCircle2, Clock3, CreditCard, ExternalLink, ShieldCheck } from 'lucide-react'
import { supabase } from './lib/supabase'
import './subscription-centre.css'

type Subscription = {
  id:string; user_id:string; ea_id:string; order_id:string; plan_interval:'monthly'|'annual'
  status:'active'|'expired'|'cancelled'|'suspended'|'refunded'; starts_at:string; expires_at:string
}
type Order = {
  id:string; user_id:string; ea_id:string; plan_interval:'monthly'|'annual'; amount:number
  pricing_currency:string; payment_asset:'ALPH'|'USDT'; status:string; transaction_hash:string|null
  created_at:string; expires_at:string
}

export default function SubscriptionCentre({userId,isAdmin=false}:{userId:string;isAdmin?:boolean}) {
  const [subscriptions,setSubscriptions]=useState<Subscription[]>([])
  const [orders,setOrders]=useState<Order[]>([])
  const [loading,setLoading]=useState(true)
  const [error,setError]=useState('')
  const [filter,setFilter]=useState('all')

  useEffect(()=>{
    if(!supabase){setError('Supabase is not configured.');setLoading(false);return}
    let alive=true
    setLoading(true);setError('')
    const subsQuery=supabase.from('ea_subscriptions')
      .select('id,user_id,ea_id,order_id,plan_interval,status,starts_at,expires_at')
      .order('created_at',{ascending:false}).limit(250)
    const ordersQuery=supabase.from('ea_subscription_orders')
      .select('id,user_id,ea_id,plan_interval,amount,pricing_currency,payment_asset,status,transaction_hash,created_at,expires_at')
      .order('created_at',{ascending:false}).limit(250)
    Promise.all([isAdmin?subsQuery:subsQuery.eq('user_id',userId),isAdmin?ordersQuery:ordersQuery.eq('user_id',userId)])
      .then(([s,o])=>{
        if(!alive)return
        if(s.error||o.error){setError('Subscription records could not be loaded. Check database access and try again.')}
        else{setSubscriptions((s.data??[]) as Subscription[]);setOrders((o.data??[]) as Order[])}
        setLoading(false)
      })
    return()=>{alive=false}
  },[userId,isAdmin])

  const activeCount=subscriptions.filter(s=>s.status==='active'&&new Date(s.expires_at)>new Date()).length
  const pendingCount=orders.filter(o=>['pending_payment','pending_verification'].includes(o.status)).length
  const visibleSubscriptions=subscriptions.filter(s=>filter==='all'||s.status===filter)
  const money=(amount:number,currency:string)=>{try{return new Intl.NumberFormat('en-US',{style:'currency',currency}).format(amount)}catch{return amount.toFixed(2)+' '+currency}}
  const shortId=(id:string)=>id.slice(0,8).toUpperCase()
  const statusClass=(status:string)=>status.replace(/_/g,'-')

  return <div className="subscription-centre">
    <div className="subscription-hero">
      <div><span className="subscription-kicker">{isAdmin?'BILLING OPERATIONS':'YOUR EA ACCESS'}</span>
        <h2>{isAdmin?'Subscription management':'My subscriptions'}</h2>
        <p>{isAdmin?'Monitor customer access, payment verification and subscription lifecycle.':'Manage your Expert Advisor plans, access periods and payment records in one place.'}</p>
      </div><div className="subscription-hero-icon"><CreditCard size={27}/></div>
    </div>
    <div className="subscription-metrics">
      <article><span><CheckCircle2 size={16}/> ACTIVE ACCESS</span><b>{loading?'—':activeCount}</b><small>Current active subscriptions</small></article>
      <article><span><Clock3 size={16}/> PENDING PAYMENTS</span><b>{loading?'—':pendingCount}</b><small>Awaiting payment or verification</small></article>
      <article><span><Activity size={16}/> TOTAL RECORDS</span><b>{loading?'—':subscriptions.length}</b><small>Subscription records</small></article>
    </div>
    {error&&<div className="subscription-error"><AlertCircle size={16}/>{error}</div>}
    <section className="subscription-panel">
      <div className="subscription-panel-heading"><div><h3>{isAdmin?'Customer subscriptions':'Your EA access'}</h3><p>Access is activated only after a payment has been verified by the server.</p></div>
        <select aria-label="Filter subscriptions" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">All statuses</option><option value="active">Active</option><option value="expired">Expired</option><option value="cancelled">Cancelled</option><option value="suspended">Suspended</option><option value="refunded">Refunded</option></select>
      </div>
      {loading?<div className="subscription-empty">Loading subscription records…</div>:visibleSubscriptions.length===0?
        <div className="subscription-empty"><div><ShieldCheck size={24}/></div><b>No subscriptions to display</b><p>{filter==='all'?'Your purchased Expert Advisor plans will appear here once checkout is enabled and a payment is confirmed.':'No subscriptions match this status filter.'}</p></div>:
        <div className="subscription-table-wrap"><table><thead><tr>{isAdmin&&<th>CUSTOMER</th>}<th>EA REFERENCE</th><th>PLAN</th><th>START DATE</th><th>EXPIRES</th><th>STATUS</th></tr></thead><tbody>{visibleSubscriptions.map(s=><tr key={s.id}>{isAdmin&&<td className="subscription-mono">{shortId(s.user_id)}</td>}<td className="subscription-mono">{shortId(s.ea_id)}</td><td>{s.plan_interval==='annual'?'Annual':'Monthly'}</td><td>{new Date(s.starts_at).toLocaleDateString()}</td><td>{new Date(s.expires_at).toLocaleDateString()}</td><td><span className={'subscription-status '+statusClass(s.status)}>{s.status.replace(/_/g,' ')}</span></td></tr>)}</tbody></table></div>}
    </section>
    <section className="subscription-panel">
      <div className="subscription-panel-heading"><div><h3>{isAdmin?'Payment verification queue':'Payment history'}</h3><p>Transaction references are displayed for audit and support.</p></div><span className="subscription-readonly">READ ONLY</span></div>
      {loading?<div className="subscription-empty">Loading payment records…</div>:orders.length===0?<div className="subscription-empty compact"><b>No payment records yet</b><p>Once checkout is enabled, your payment attempts and verification outcomes will be listed here.</p></div>:
      <div className="subscription-table-wrap"><table><thead><tr>{isAdmin&&<th>CUSTOMER</th>}<th>ORDER</th><th>EA REFERENCE</th><th>PLAN</th><th>AMOUNT</th><th>ASSET</th><th>STATUS</th><th>TRANSACTION</th></tr></thead><tbody>{orders.map(o=><tr key={o.id}>{isAdmin&&<td className="subscription-mono">{shortId(o.user_id)}</td>}<td className="subscription-mono">{shortId(o.id)}</td><td className="subscription-mono">{shortId(o.ea_id)}</td><td>{o.plan_interval}</td><td>{money(Number(o.amount),o.pricing_currency)}</td><td>{o.payment_asset}</td><td><span className={'subscription-status '+statusClass(o.status)}>{o.status.replace(/_/g,' ')}</span></td><td>{o.transaction_hash?<a className="subscription-tx" href={'https://bscscan.com/tx/'+o.transaction_hash} target="_blank" rel="noreferrer">View <ExternalLink size={12}/></a>:'—'}</td></tr>)}</tbody></table></div>}
    </section>
    <div className="subscription-security-note"><ShieldCheck size={17}/><p><b>Secure checkout is being prepared.</b> Subscription creation and activation are server-controlled. Wallet transfers are not enabled until the platform treasury address, accepted USDT contract and on-chain verification settings are configured. Never send funds to a wallet address shown in a chat or support message.</p></div>
  </div>
}
