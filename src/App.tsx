import { useState } from 'react'
import { Activity, ArrowUpRight, Bell, Bot, Boxes, ClipboardCheck, CreditCard, Gauge, LayoutDashboard, LockKeyhole, Network, Package, Settings, ShieldCheck, Users, Wallet, Workflow } from 'lucide-react'

type Area = 'customer' | 'admin'
const customerItems = [
  ['Overview', LayoutDashboard], ['Official EAs', Boxes], ['EA Marketplace', Package],
  ['EA Builder', Workflow], ['AI EA Builder', Bot], ['Testing Centre', ClipboardCheck],
  ['Test Reports', ClipboardCheck], ['My EAs', Boxes], ['MT5 Accounts', Network],
  ['Alphentra Bridge', Activity], ['Subscriptions', CreditCard], ['Revenue', Wallet], ['Referrals', Users],
] as const
const adminItems = [
  ['Admin Overview', Gauge], ['Users & Roles', Users], ['Official EAs', Boxes],
  ['Marketplace Review', Package], ['Builders & AI', Bot], ['Testing Jobs', ClipboardCheck],
  ['License Manager', LockKeyhole], ['Subscriptions', CreditCard], ['MT5 & Bridge', Network],
  ['Revenue & Payouts', Wallet], ['Notifications', Bell], ['Audit Logs', ShieldCheck], ['Platform Settings', Settings],
] as const

export function WorkspaceApp({ initialArea, canAccessAdmin, onSignOut }: { initialArea: Area; canAccessAdmin: boolean; onSignOut: () => void }) {
  const [area,setArea]=useState<Area>(initialArea)
  const [active,setActive]=useState(initialArea==='admin'?'Admin Overview':'Overview')
  const items=area==='admin'?adminItems:customerItems
  const descriptions:Record<string,string>={
    Overview:'Your MT5 automation workspace at a glance.',
    'Admin Overview':'Manage Alphentra operations, products and platform access.',
    'Official EAs':'Explore and manage Expert Advisors developed by Alphentra.',
    'EA Marketplace':'Discover MT5 automation products from independent creators.',
    'EA Builder':'Create Expert Advisors using visual strategy components.',
    'AI EA Builder':'Turn strategy descriptions into MQL5 implementations.',
    'Testing Centre':'Validate Expert Advisors using MT5 testing workflows.',
    'Test Reports':'Review backtest, forward-test, demo and verified live results.',
    'Alphentra Bridge':'Connect local MetaTrader 5 terminals.',
  }
  function changeArea(next:Area){setArea(next);setActive(next==='admin'?'Admin Overview':'Overview');window.history.replaceState({},'',next==='admin'?'/admin':'/app')}
  return <div className="workspace">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark">A</div><div><b>ALPHENTRA</b><small>TRADE BEYOND LIMITS.</small></div></div>
      <div className="area-tabs"><button className={area==='customer'?'selected':''} onClick={()=>changeArea('customer')}>Workspace</button>{canAccessAdmin&&<button className={area==='admin'?'selected':''} onClick={()=>changeArea('admin')}>Admin</button>}</div>
      <div className="nav-caption">{area==='admin'?'CONTROL CENTRE':'YOUR WORKSPACE'}</div>
      <nav>{items.map(([name,Icon])=><button key={name} className={active===name?'nav-active':''} onClick={()=>setActive(name)}><Icon size={17}/>{name}</button>)}</nav>
      <button className="signout" onClick={onSignOut}>Sign out</button>
    </aside>
    <main className="content">
      <header className="topbar"><span>Alphentra <i>/</i> {area==='admin'?'Admin Control Centre':'Workspace'}</span><span className="status"><b/> {area==='admin'?'ADMIN CONSOLE':'MT5 WORKSPACE'}</span></header>
      <section className="page">
        <div className="eyebrow">{area==='admin'?'CONTROL CENTRE':'YOUR WORKSPACE'}</div>
        <div className="title-row"><div><h1>{active}</h1><p>{descriptions[active]??'Manage and monitor this area of Alphentra.'}</p></div><span className="badge">ALPHENTRA 2.0</span></div>
        {active==='Overview'?<><div className="banner"><Activity/><div><b>Connect your MT5 environment</b><p>Install and connect Alphentra Bridge to manage your Expert Advisors.</p></div><button onClick={()=>setActive('Alphentra Bridge')}>Set up Bridge <ArrowUpRight size={15}/></button></div><h2>Workspace modules</h2><div className="cards">{customerItems.slice(1,7).map(([name,Icon])=><button className="card" key={name} onClick={()=>setActive(name)}><Icon/><b>{name}</b><span>Open module <ArrowUpRight size={14}/></span></button>)}</div></>:active==='Admin Overview'?<><div className="banner"><ShieldCheck/><div><b>Administrator workspace</b><p>Manage customers, EAs, subscriptions, licensing and platform operations.</p></div><span className="badge">ROLE VERIFIED</span></div><h2>Administration modules</h2><div className="cards">{adminItems.slice(1,7).map(([name,Icon])=><button className="card" key={name} onClick={()=>setActive(name)}><Icon/><b>{name}</b><span>Open module <ArrowUpRight size={14}/></span></button>)}</div></>:<div className="placeholder"><ShieldCheck/><h2>{active}</h2><p>This module is included in the Alphentra 2.0 build plan. Customer and administrator workflows will be implemented together and connected to verified Supabase data.</p><span>Foundation mapped · Implementation pending</span></div>}
        <footer>ALPHENTRA 2.0 <span>MT5 AUTOMATION ECOSYSTEM</span></footer>
      </section>
    </main>
  </div>
}
