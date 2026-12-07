import { useEffect, useState } from 'react'
import {
  Activity, ArrowUpRight, Bell, Blocks, Bot, Boxes, BriefcaseBusiness,
  ChartNoAxesCombined, ChevronDown, CircleHelp, ClipboardCheck, CreditCard,
  Gauge, LayoutDashboard, LifeBuoy, LockKeyhole, Menu, Network, Package,
  PanelLeftClose, Search, Settings2, ShieldCheck, Sparkles, Users, Wallet,
  Workflow, X,
} from 'lucide-react'

type Area = 'customer' | 'admin'

const customerNav = [
  { label: 'WORKSPACE', items: [{ name: 'Overview', icon: LayoutDashboard }] },
  { label: 'EXPLORE', items: [{ name: 'Official EAs', icon: Boxes }, { name: 'EA Marketplace', icon: Package }] },
  { label: 'DEVELOPMENT', items: [{ name: 'EA Builder', icon: Workflow }, { name: 'AI EA Builder', icon: Bot }] },
  { label: 'TESTING', items: [{ name: 'Testing Centre', icon: ClipboardCheck }, { name: 'Test Reports', icon: ChartNoAxesCombined }] },
  { label: 'MANAGEMENT', items: [{ name: 'My EAs', icon: BriefcaseBusiness }, { name: 'MT5 Accounts', icon: Network }, { name: 'Alphentra Bridge', icon: Activity }] },
  { label: 'FINANCIAL', items: [{ name: 'Subscriptions', icon: CreditCard }, { name: 'Revenue', icon: Wallet }, { name: 'Referrals', icon: Users }] },
]
const adminNav = [
  { label: 'OVERVIEW', items: [{ name: 'Admin Overview', icon: Gauge }] },
  { label: 'PLATFORM', items: [{ name: 'Users & Roles', icon: Users }, { name: 'Official EAs', icon: Boxes }, { name: 'Marketplace Review', icon: Package }, { name: 'Builders & AI', icon: Sparkles }] },
  { label: 'OPERATIONS', items: [{ name: 'Testing Jobs', icon: ClipboardCheck }, { name: 'License Manager', icon: LockKeyhole }, { name: 'Subscriptions', icon: CreditCard }, { name: 'MT5 & Bridge', icon: Network }] },
  { label: 'FINANCE', items: [{ name: 'Revenue & Payouts', icon: Wallet }, { name: 'Referral Programme', icon: Users }] },
  { label: 'SYSTEM', items: [{ name: 'Notifications', icon: Bell }, { name: 'Audit Logs', icon: ShieldCheck }, { name: 'Platform Settings', icon: Settings2 }] },
]
const descriptions: Record<string, string> = {
  Overview: 'Your trading automation workspace at a glance.',
  'Official EAs': 'Explore Expert Advisors developed and maintained by Alphentra.',
  'EA Marketplace': 'Discover MT5 automation products from independent creators.',
  'EA Builder': 'Design an Expert Advisor using visual strategy components.',
  'AI EA Builder': 'Describe a trading strategy and develop its MQL5 implementation.',
  'Testing Centre': 'Validate Expert Advisors with structured MT5 testing workflows.',
  'Test Reports': 'Review backtest, forward-test, demo and verified live results.',
  'My EAs': 'Manage your subscribed and created Expert Advisors.',
  'MT5 Accounts': 'Manage the MetaTrader 5 accounts linked to your workspace.',
  'Alphentra Bridge': 'Connect the local Bridge to supported MT5 terminals.',
  Subscriptions: 'Manage EA subscriptions, renewals and billing history.',
  Revenue: 'Review your creator earnings and payout history.',
  Referrals: 'Track referral activity and eligible commissions.',
  'Admin Overview': 'Platform operations, health and administrative activity.',
}

export function WorkspaceApp({ initialArea, onSignOut }: { initialArea: 'customer' | 'admin'; onSignOut: () => void }) {
  const [area, setArea] = useState<Area>(initialArea)
  const [active, setActive] = useState(initialArea === 'admin' ? 'Admin Overview' : 'Overview')
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const nav = area === 'admin' ? adminNav : customerNav

  useEffect(() => {
    const handler = (event: Event) => setActive((event as CustomEvent<string>).detail)
    window.addEventListener('alphentra:navigate', handler)
    return () => window.removeEventListener('alphentra:navigate', handler)
  }, [])

  function switchArea(next: Area) {
    setArea(next)
    setActive(next === 'admin' ? 'Admin Overview' : 'Overview')
    window.history.replaceState({}, '', next === 'admin' ? '/admin' : '/app')
    setMobileOpen(false)
  }

  return (
    <div className="app-shell">
      <aside className={`sidebar ${collapsed ? 'sidebar-collapsed' : ''} ${mobileOpen ? 'sidebar-mobile-open' : ''}`}>
        <div className="brand-row">
          <div className="brand-mark">A</div>
          {!collapsed && <div className="brand-copy"><strong>ALPHENTRA</strong><span>TRADE BEYOND LIMITS.</span></div>}
          <button className="icon-button collapse-button" onClick={() => setCollapsed(!collapsed)} aria-label="Toggle sidebar"><PanelLeftClose size={17} /></button>
          <button className="icon-button mobile-close" onClick={() => setMobileOpen(false)} aria-label="Close menu"><X size={18} /></button>
        </div>
        <div className="area-switch">
          <button className={area === 'customer' ? 'area-active' : ''} onClick={() => switchArea('customer')}>Workspace</button>
          <button className={area === 'admin' ? 'area-active' : ''} onClick={() => switchArea('admin')}>Admin</button>
        </div>
        <nav className="side-nav">
          {nav.map(group => <section className="nav-group" key={group.label}>
            {!collapsed && <div className="nav-label">{group.label}</div>}
            {group.items.map(item => {
              const Icon = item.icon
              return <button key={item.name} className={`nav-item ${active === item.name ? 'nav-item-active' : ''}`} onClick={() => { setActive(item.name); setMobileOpen(false) }} title={collapsed ? item.name : undefined}>
                <Icon size={17} strokeWidth={1.8} /><span>{item.name}</span>
              </button>
            })}
          </section>)}
        </nav>
        {!collapsed && <div className="sidebar-bottom">
          <div className="support-card"><div className="support-icon"><LifeBuoy size={17} /></div><div><strong>Need a hand?</strong><span>Visit Help & Support</span></div><ArrowUpRight size={14} /></div>
          <div className="sidebar-foot"><span className="online-dot" /> Platform workspace <span className="version">v0.1</span></div>
        </div>}
      </aside>
      {mobileOpen && <button className="mobile-scrim" onClick={() => setMobileOpen(false)} aria-label="Close navigation" />}
      <main className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button className="icon-button mobile-menu" onClick={() => setMobileOpen(true)} aria-label="Open menu"><Menu size={19} /></button>
            <div className="breadcrumb"><span>Alphentra</span><span className="crumb-slash">/</span><strong>{area === 'admin' ? 'Admin Control Centre' : 'Workspace'}</strong></div>
          </div>
          <div className="topbar-actions">
            <div className="environment-pill"><span className="environment-dot" /> {area === 'admin' ? 'ADMIN CONSOLE' : 'MT5 WORKSPACE'}</div>
            <button className="icon-button search-button" aria-label="Search"><Search size={18} /></button>
            <button className="icon-button notification-button" aria-label="Notifications"><Bell size={18} /><i /></button>
            <button className="user-chip signout-chip" onClick={onSignOut}><div className="avatar">A</div><div className="user-meta"><strong>Sign out</strong><span>{area === 'admin' ? 'Administrator' : 'Customer workspace'}</span></div><ChevronDown size={15} /></button>
          </div>
        </header>
        <div className="page-content">
          <div className="page-heading">
            <div><div className="eyebrow">{area === 'admin' ? 'CONTROL CENTRE' : 'YOUR WORKSPACE'}</div><h1>{active}</h1><p>{descriptions[active] ?? 'Manage and monitor this area of Alphentra.'}</p></div>
            <div className="heading-actions"><button className="button button-quiet"><CircleHelp size={16} /> Help</button><button className="button button-primary" onClick={() => setActive(area === 'admin' ? 'Platform Settings' : 'Official EAs')}><Sparkles size={16} /> {area === 'admin' ? 'Platform settings' : 'Explore EAs'}</button></div>
          </div>
          {active === 'Overview' ? <CustomerOverview /> : active === 'Admin Overview' ? <AdminOverview /> : <ModulePlaceholder title={active} area={area} />}
          <footer className="page-footer"><span>ALPHENTRA 2.0</span><span>MT5 automation ecosystem</span><span>Foundation build · 0.1</span></footer>
        </div>
      </main>
    </div>
  )
}

function CustomerOverview() {
  return <>
    <div className="connection-banner">
      <div className="connection-symbol"><Activity size={20} /></div>
      <div className="connection-copy"><strong>Connect your MT5 environment</strong><span>Install and connect Alphentra Bridge to start managing your Expert Advisors.</span></div>
      <button className="button button-outline" onClick={() => window.dispatchEvent(new CustomEvent('alphentra:navigate', { detail: 'Alphentra Bridge' }))}>Set up Bridge <ArrowUpRight size={15} /></button>
    </div>
    <div className="section-title-row"><div><h2>Workspace modules</h2><p>Everything you need to discover, build and manage MT5 Expert Advisors.</p></div><span className="section-tag">FOUNDATION</span></div>
    <div className="module-grid">
      <ModuleCard icon={Boxes} title="Official EAs" text="Alphentra-developed Expert Advisors." tag="DISCOVER" />
      <ModuleCard icon={Package} title="EA Marketplace" text="Explore products from independent creators." tag="DISCOVER" />
      <ModuleCard icon={Workflow} title="EA Builder" text="Create strategies with visual components." tag="BUILD" />
      <ModuleCard icon={Bot} title="AI EA Builder" text="Turn strategy descriptions into MQL5." tag="BUILD" />
      <ModuleCard icon={ClipboardCheck} title="Testing Centre" text="Backtest and validate EA behaviour." tag="VALIDATE" />
      <ModuleCard icon={Network} title="MT5 Accounts & Bridge" text="Connect local MT5 terminals securely." tag="CONNECT" />
    </div>
    <div className="notice-panel"><div className="notice-icon"><ShieldCheck size={18} /></div><div><strong>Verified performance only</strong><p>Alphentra will clearly distinguish backtested, forward-tested, demo and verified live results. No placeholder performance figures are presented as real trading results.</p></div></div>
  </>
}
function AdminOverview() {
  return <>
    <div className="admin-welcome"><div className="admin-welcome-icon"><ShieldCheck size={21} /></div><div><strong>Administrative workspace</strong><p>Manage the platform, customers, EA catalogue, subscriptions, licensing and operational controls.</p></div><span className="access-label">ROLE-GATED</span></div>
    <div className="section-title-row"><div><h2>Control centre</h2><p>Administrative areas will be connected to verified Supabase data as each module is implemented.</p></div><span className="section-tag">ADMIN</span></div>
    <div className="admin-grid">
      <ModuleCard icon={Users} title="Users & Roles" text="Manage customer, creator and administrator access." tag="IDENTITY" />
      <ModuleCard icon={Boxes} title="Official EAs" text="Publish and maintain Alphentra EA products." tag="CATALOGUE" />
      <ModuleCard icon={Package} title="Marketplace Review" text="Review creator onboarding and EA submissions." tag="GOVERNANCE" />
      <ModuleCard icon={ClipboardCheck} title="Testing Jobs" text="Monitor test execution and report integrity." tag="QUALITY" />
      <ModuleCard icon={LockKeyhole} title="License Manager" text="Manage activations, expiry and revocation." tag="ACCESS" />
      <ModuleCard icon={Wallet} title="Revenue & Payouts" text="Reconcile platform, creator and referral ledgers." tag="FINANCE" />
    </div>
    <div className="notice-panel"><div className="notice-icon"><LockKeyhole size={18} /></div><div><strong>Protected administrator workspace</strong><p>Your administrator role is verified through Supabase. Privileged actions will also be enforced by database policies and secure Edge Functions.</p></div></div>
  </>
}
function ModuleCard({ icon: Icon, title, text, tag }: { icon: typeof Boxes; title: string; text: string; tag: string }) {
  return <button className="module-card" onClick={() => window.dispatchEvent(new CustomEvent('alphentra:navigate', { detail: title }))}>
    <div className="module-card-top"><div className="module-icon"><Icon size={18} /></div><span>{tag}</span></div>
    <strong>{title}</strong><p>{text}</p><div className="module-card-bottom"><span>Open module</span><ArrowUpRight size={15} /></div>
  </button>
}
function ModulePlaceholder({ title, area }: { title: string; area: Area }) {
  return <div className="empty-module">
    <div className="empty-module-icon"><Blocks size={23} /></div>
    <div className="eyebrow">{area === 'admin' ? 'ADMIN MODULE' : 'WORKSPACE MODULE'}</div>
    <h2>{title}</h2>
    <p>This module is mapped into the shared product architecture. Its customer and administrative workflows will be implemented together, backed by Supabase policies and verified data.</p>
    <div className="empty-state-line"><span className="online-dot" /> Foundation scaffold in place <span className="empty-state-divider" /> Data integration pending</div>
  </div>
}

