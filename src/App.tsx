import { useEffect, useMemo, useState } from 'react'
import { Activity, ArrowUpRight, Bell, Bot, Boxes, ClipboardCheck, CreditCard, Gauge, LayoutDashboard, LockKeyhole, Network, Package, Search, Settings, ShieldCheck, Users, Wallet, Workflow, ChevronDown, Copy, ExternalLink, RefreshCw, X, UserRound, CircleHelp, LogOut, Headset, CheckCircle2, FileCode2, SlidersHorizontal, BarChart3, Monitor } from 'lucide-react'
import { supabase } from './lib/supabase'
import Marketplace from './Marketplace'
import MarketplaceReview from './MarketplaceReview'
import CreatorCentre from './CreatorCentre'
import EABuilder from './EABuilder'
import StrategyBacktest from './StrategyBacktest'
import AIEABuilder from './AIEABuilder'
import TestingCentre from './TestingCentre'
import TestReports from './TestReports'
import AlphentraBridge from './AlphentraBridge'
import MT5Accounts from './MT5Accounts'
import MyEAs from './MyEAs'
import EASubmissions from './EASubmissions'
import EASubmissionForm from './EASubmissionForm'
import MyProfile from './MyProfile'
import SupportCentre from './SupportCentre'
import SubscriptionCentre from './SubscriptionCentre'
import WalletCentre from './WalletCentre'
import PlatformSettings from './PlatformSettings'

type EthereumProvider={request:(args:{method:string;params?:unknown[]})=>Promise<unknown>;on?:(event:string,listener:(...args:unknown[])=>void)=>void;removeListener?:(event:string,listener:(...args:unknown[])=>void)=>void;isMetaMask?:boolean}
declare global { interface Window { ethereum?: EthereumProvider } }
type Area='customer'|'admin'
type Profile={id:string;email:string;display_name:string|null;created_at:string}
type UserRole={user_id:string;role:string}
type EAProduct={id:string;name:string;slug:string;summary:string;description:string|null;strategy_type:string;version:string;status:'published';pricing_currency:string;monthly_price:number|null;annual_price:number|null;updated_at:string;published_at:string;submission_details:Record<string,any>}
const catalogueValue=(v:unknown):string=>{if(v===null||v===undefined||v==='')return 'Not provided';if(typeof v==='boolean')return v?'Enabled':'Disabled';if(Array.isArray(v))return v.map(x=>typeof x==='object'?JSON.stringify(x):String(x)).join(' · ');if(typeof v==='object')return Object.entries(v as Record<string,unknown>).map(([k,x])=>k.replace(/_/g,' ').replace(/\b\w/g,z=>z.toUpperCase())+': '+catalogueValue(x)).join(' · ');return String(v)}
const catalogueLabel=(v:string)=>v.replace(/_/g,' ').replace(/\b\w/g,z=>z.toUpperCase())
const BSC_MAINNET='0x38'
const BSC_TESTNET='0x61'
const BSC_PARAMS={chainId:BSC_MAINNET,chainName:'BNB Smart Chain',nativeCurrency:{name:'BNB',symbol:'BNB',decimals:18},rpcUrls:['https://bsc-dataseed.binance.org/'],blockExplorerUrls:['https://bscscan.com/']}
const BSC_TEST_PARAMS={chainId:BSC_TESTNET,chainName:'BNB Smart Chain Testnet',nativeCurrency:{name:'tBNB',symbol:'tBNB',decimals:18},rpcUrls:['https://data-seed-prebsc-1-s1.bnbchain.org:8545/'],blockExplorerUrls:['https://testnet.bscscan.com/']}
const customerItems=[['Overview',LayoutDashboard],['Official EAs',Boxes],['EA Marketplace',Package],['EA Builder',Workflow],['AI EA Builder',Bot],['Testing Centre',ClipboardCheck],['Test Reports',ClipboardCheck],['My EAs',Boxes],['Wallet',Wallet],['Subscriptions',CreditCard],['MT5 Accounts',Network],['Alphentra Bridge',Activity],['Revenue',Wallet],['Referrals',Users],['Help Centre',Headset]] as const
const adminItems=[['Admin Overview',Gauge],['Users & Roles',Users],['Support Centre',Headset],['Official EAs',Boxes],['Marketplace Review',Package],['EA Builder',Workflow],['AI EA Builder',Bot],['Testing Jobs',ClipboardCheck],['License Manager',LockKeyhole],['Subscriptions',CreditCard],['MT5 & Bridge',Network],['Revenue & Payouts',Wallet],['Notifications',Bell],['Audit Logs',ShieldCheck],['Platform Settings',Settings]] as const

export function WorkspaceApp({initialArea,canAccessAdmin,userId,userEmail,isCreator,onSignOut}:{initialArea:Area;canAccessAdmin:boolean;userId:string;userEmail:string;isCreator:boolean;onSignOut:()=>void}){
 const [area,setArea]=useState<Area>(initialArea)
 const [walletAddress,setWalletAddress]=useState('')
 const [walletChain,setWalletChain]=useState('')
 const [walletBusy,setWalletBusy]=useState(false)
 const [walletError,setWalletError]=useState('')
 const [walletNotice,setWalletNotice]=useState('')
 const [walletMenuOpen,setWalletMenuOpen]=useState(false)
 const [accountMenuOpen,setAccountMenuOpen]=useState(false)
 const [accountName,setAccountName]=useState(userEmail.split('@')[0]||'Alphentra user')
 const [walletModalOpen,setWalletModalOpen]=useState(false)
 const [walletBalance,setWalletBalance]=useState('')
 const [,setWalletVerified]=useState(false)
 const [profiles,setProfiles]=useState<Profile[]>([])
 const [roles,setRoles]=useState<UserRole[]>([])
 const [userSearch,setUserSearch]=useState('')
 const [dataLoading,setDataLoading]=useState(false)
 const [dataError,setDataError]=useState('')
 const [eaProducts,setEaProducts]=useState<EAProduct[]>([])
 const [selectedOfficialEA,setSelectedOfficialEA]=useState<EAProduct|null>(null)
 const [eaLoading,setEaLoading]=useState(false)
 const [eaError,setEaError]=useState('')
 const [eaSearch,setEaSearch]=useState('')
 const items=area==='admin'?adminItems:isCreator?[...customerItems.slice(0,-1),['Creator Centre',Users] as const,['Marketplace Submission',Package] as const,customerItems[customerItems.length-1]]:customerItems
 const [active,setActive]=useState(initialArea==='admin'?'Admin Overview':'Overview')
 const descriptions:Record<string,string>={Settings:'Manage your Alphentra account preferences.',Help:'Get assistance with your Alphentra workspace.','Help Centre':'AI guidance and direct support from the Alphentra team.','Support Centre':'Manage customer support conversations and escalations.',Overview:'Your MT5 automation workspace at a glance.','Admin Overview':'Manage Alphentra operations, products and platform access.','Official EAs':'Explore and manage Expert Advisors developed by Alphentra.','EA Marketplace':'Discover MT5 automation products from independent creators.','EA Builder':'Build Expert Advisors using visual strategy components and configurable trading rules.','AI EA Builder':'Generate and refine MQL5 Expert Advisors from natural-language strategy instructions.','Testing Centre':'Validate Expert Advisors using MT5 testing workflows.','Test Reports':'Review backtest, forward-test, demo and verified live results.','Alphentra Bridge':'Connect local MetaTrader 5 terminals.','My Profile':'Manage your account profile.','Wallet':'Manage ALPH and USDT assets, transfers and platform payments.','Subscriptions':'Manage EA plans, payment records and active access.','Users & Roles':'Review registered users and their assigned platform roles.','Creator Centre':'Manage your third-party EA listings and marketplace submissions.','Marketplace Submission':'Submit a third-party Expert Advisor listing to the Alphentra Marketplace.'}
 const chainLabel=(id:string)=>({'0x38':'BNB Smart Chain','0x61':'BNB Smart Chain Testnet','0x1':'Ethereum Mainnet','0xaa36a7':'Sepolia'}[id.toLowerCase()]??'Unsupported network')
 const shortAddress=(address:string)=>address?address.slice(0,6)+'…'+address.slice(-4):''
 const explorerUrl=walletChain===BSC_TESTNET?'https://testnet.bscscan.com/address/':walletChain===BSC_MAINNET?'https://bscscan.com/address/':walletChain==='0x1'?'https://etherscan.io/address/':walletChain==='0xaa36a7'?'https://sepolia.etherscan.io/address/':''
 async function syncWallet(){
  const eth=window.ethereum
  if(!eth)return
  try{
   const chain=await eth.request({method:'eth_chainId'})
   if(typeof chain==='string')setWalletChain(chain)
  }catch{ /* provider may be locked or unavailable */ }
 }
 async function refreshBalance(address=walletAddress,chain=walletChain){
  if(!window.ethereum||!address)return
  try{
   const result=await window.ethereum.request({method:'eth_getBalance',params:[address,'latest']})
   if(typeof result==='string'){
    const value=Number(BigInt(result))/1e18
    setWalletBalance(value.toFixed(5)+' '+(chain===BSC_TESTNET?'tBNB':'BNB'))
   }
  }catch{setWalletBalance('Unavailable')}
 }
 useEffect(()=>{
  const eth=window.ethereum
  if(!eth)return
  let alive=true
  const updateAccounts=(accounts:unknown)=>{if(!alive)return;const list=Array.isArray(accounts)?accounts as string[]:[];if(!list[0]||!walletAddress||list[0].toLowerCase()!==walletAddress.toLowerCase()){setWalletAddress('');setWalletVerified(false);setWalletNotice('Wallet account changed. Connect and sign again.');setWalletBalance('')}}
  const updateChain=(chain:unknown)=>{if(!alive||typeof chain!=='string')return;setWalletChain(chain);setWalletAddress('');setWalletVerified(false);setWalletNotice('Network changed. Connect and sign again to verify this wallet.');setWalletBalance('')}
  eth.on?.('accountsChanged',updateAccounts);eth.on?.('chainChanged',updateChain)
  eth.on?.('disconnect',()=>{if(alive){setWalletAddress('');setWalletChain('');setWalletBalance('')}})
  return()=>{alive=false;eth.removeListener?.('accountsChanged',updateAccounts);eth.removeListener?.('chainChanged',updateChain)}
 },[])
 useEffect(()=>{if(walletAddress&&walletChain)void refreshBalance(walletAddress,walletChain)},[walletAddress,walletChain])
 useEffect(()=>{if(!supabase||!userId)return;let alive=true;supabase.from('profiles').select('display_name').eq('id',userId).maybeSingle().then(({data})=>{if(alive&&data?.display_name)setAccountName(data.display_name)});return()=>{alive=false}},[userId])

 useEffect(()=>{if(!walletNotice&&!walletError)return;const timer=window.setTimeout(()=>{setWalletNotice('');setWalletError('')},4500);return()=>window.clearTimeout(timer)},[walletNotice,walletError])
 useEffect(()=>{if(!supabase||active!=='Official EAs'||area==='admin')return;let alive=true;setEaLoading(true);setEaError('');supabase.from('official_ea_catalogue').select('id,name,slug,summary,description,category,version,pricing_currency,monthly_price,annual_price,updated_at,published_at,submission_details').eq('status','published').order('published_at',{ascending:false}).then(({data,error})=>{if(!alive)return;if(error)setEaError(error.message.includes('permission denied')?'Catalogue access is not enabled for this database role.':error.message);else setEaProducts((data??[]).map((row:any)=>({...row,strategy_type:row.category})) as EAProduct[]);setEaLoading(false)});return()=>{alive=false}},[active,area])
 useEffect(()=>{if(!supabase||active!=='Users & Roles'||!canAccessAdmin)return;let alive=true;setDataLoading(true);setDataError('');Promise.all([supabase.from('profiles').select('id,email,display_name,created_at').order('created_at',{ascending:false}).limit(250),supabase.from('user_roles').select('user_id,role')]).then(([p,r])=>{if(!alive)return;if(p.error||r.error)setDataError('Could not load user records. Check administrator permissions and retry.');else{setProfiles((p.data??[]) as Profile[]);setRoles((r.data??[]) as UserRole[])}setDataLoading(false)});return()=>{alive=false}},[active,canAccessAdmin])
 const visibleProfiles=useMemo(()=>profiles.filter(p=>(p.email+' '+(p.display_name??'')).toLowerCase().includes(userSearch.toLowerCase())),[profiles,userSearch])
 const filteredEAs=eaProducts.filter(product=>(product.name+' '+product.summary+' '+product.strategy_type).toLowerCase().includes(eaSearch.toLowerCase()))
 async function connectWallet(){
  setWalletError('');setWalletNotice('');setWalletVerified(false)
  if(!window.ethereum){setWalletError('MetaMask is not detected. Install the MetaMask browser extension, then refresh this page.');return}
  setWalletBusy(true)
  try{
   const accounts=await window.ethereum.request({method:'eth_requestAccounts'})
   const list=Array.isArray(accounts)?accounts as string[]:[]
   const selected=list[0]
   if(!selected)throw new Error('No wallet account was selected.')
   const chain=await window.ethereum.request({method:'eth_chainId'})
   if(typeof chain!=='string')throw new Error('Could not read the selected wallet network.')
   const message=['Alphentra 2.0 Wallet Connection','','Sign this message to connect and verify ownership of this wallet.','This is NOT a transaction. It will not move tokens or spend gas.','','Domain: '+window.location.host,'Wallet: '+selected,'Chain ID: '+chain,'Timestamp: '+new Date().toISOString()].join('\\n')
   const signature=await window.ethereum.request({method:'personal_sign',params:[message,selected]})
   if(typeof signature!=='string'||!signature.startsWith('0x'))throw new Error('MetaMask did not return a valid signature.')
   const [activeAccounts,activeChain]=await Promise.all([window.ethereum.request({method:'eth_accounts'}),window.ethereum.request({method:'eth_chainId'})])
   const activeList=Array.isArray(activeAccounts)?activeAccounts as string[]:[]
   if(activeList[0]?.toLowerCase()!==selected.toLowerCase()||activeChain!==chain)throw new Error('The active wallet or network changed during signing. Please try again.')
   setWalletAddress(selected);setWalletChain(chain);setWalletVerified(true);setWalletNotice('Wallet connected and verified successfully.')
  }catch(error){
   const e=error as {code?:number;message?:string}
   setWalletAddress('');setWalletVerified(false)
   setWalletError(e.code===4001?'MetaMask request was rejected. Your wallet has not been connected to Alphentra.':e.message??'Wallet connection and verification failed.')
  }finally{setWalletBusy(false)}
 }
 async function switchNetwork(testnet=false){
  if(!window.ethereum)return
  const target=testnet?BSC_TESTNET:BSC_MAINNET
  setWalletBusy(true);setWalletError('');setWalletNotice('')
  try{await window.ethereum.request({method:'wallet_switchEthereumChain',params:[{chainId:target}]})}
  catch(error){
   const e=error as {code?:number;message?:string}
   if(e.code===4902){
    try{await window.ethereum.request({method:'wallet_addEthereumChain',params:[testnet?BSC_TEST_PARAMS:BSC_PARAMS]})}
    catch(addError){const a=addError as {message?:string};setWalletError(a.message??'Could not add the selected BNB network.')}
   }else setWalletError(e.code===4001?'Network change was rejected in MetaMask.':e.message??'Could not switch network.')
  }finally{await syncWallet();setWalletBusy(false)}
 }
 async function disconnectWallet(){setWalletAddress('');setWalletVerified(false);setWalletBalance('');setWalletMenuOpen(false);setWalletNotice('Wallet disconnected from this interface. MetaMask permissions remain unchanged.')}
 async function copyAddress(){try{await navigator.clipboard.writeText(walletAddress);setWalletNotice('Wallet address copied.')}catch{setWalletError('Clipboard access is unavailable in this browser.')}}
 useEffect(()=>{const handler=(event:Event)=>{const target=(event as CustomEvent<string>).detail;if(target)setActive(target)};window.addEventListener('alphentra:navigate',handler);return()=>window.removeEventListener('alphentra:navigate',handler)},[])
 function changeArea(next:Area){setArea(next);setActive(next==='admin'?'Admin Overview':'Overview');window.history.replaceState({},'',next==='admin'?'/admin':'/app')}
 return <div className="workspace"><aside className="sidebar"><div className="brand"><img className="brand-logo" src="/logo.png" alt="Alphentra"/></div><nav>{items.map(([name,Icon])=><button key={name} className={active===name?'nav-active':''} onClick={()=>setActive(name)}><Icon size={17}/>{name}</button>)}</nav></aside>
 <main className="content"><header className="topbar"><div className="header-area-tabs"><button className={area==='customer'?'selected':''} onClick={()=>changeArea('customer')}>Workspace</button>{canAccessAdmin&&<button className={area==='admin'?'selected':''} onClick={()=>changeArea('admin')}>Admin</button>}</div><div className="topbar-actions"><div className="topbar-wallet">
 {!walletAddress?<button className="wallet-connect" onClick={()=>void connectWallet()} disabled={walletBusy}><Wallet size={15}/>{walletBusy?'Connecting…':'Connect MetaMask'}</button>:<div className="wallet-control"><button className="wallet-connected-trigger" onClick={()=>setWalletMenuOpen(v=>!v)} aria-expanded={walletMenuOpen}><span className="wallet-avatar"><Wallet size={15}/></span><span className="wallet-trigger-copy"><b>{shortAddress(walletAddress)}</b><small>{chainLabel(walletChain)}</small></span><ChevronDown size={14}/></button>{walletMenuOpen&&<div className="wallet-dropdown"><div className="wallet-dropdown-address"><span>CONNECTED WALLET</span><b>{shortAddress(walletAddress)}</b><small>{walletBalance||'Reading native balance…'}</small></div><button onClick={()=>void copyAddress()}><Copy size={14}/> Copy address</button><button onClick={()=>void refreshBalance()}><RefreshCw size={14}/> Refresh balance</button><button onClick={()=>setWalletModalOpen(true)}><Settings size={14}/> Network settings</button>{explorerUrl&&<a href={explorerUrl+walletAddress} target="_blank" rel="noreferrer"><ExternalLink size={14}/> View on explorer</a>}<button className="wallet-disconnect" onClick={()=>void disconnectWallet()}>Disconnect from Alphentra</button></div>}</div>}
 </div><div className="account-control"><button className="account-trigger" onClick={()=>{setAccountMenuOpen(v=>!v);setWalletMenuOpen(false)}} aria-expanded={accountMenuOpen}><span className="account-trigger-name">{accountName}</span><ChevronDown size={15}/></button>{accountMenuOpen&&<div className="account-dropdown"><div className="account-dropdown-identity"><b>{accountName}</b><span>{userEmail}</span></div><button onClick={()=>{setActive('My Profile');setAccountMenuOpen(false)}}><UserRound size={17}/> Profile</button><button onClick={()=>{setActive('Subscriptions');setAccountMenuOpen(false)}}><CreditCard size={17}/> My Subscriptions</button><button onClick={()=>{setActive('Settings');setAccountMenuOpen(false)}}><Settings size={17}/> Settings</button><button onClick={()=>{setActive('Help Centre');setAccountMenuOpen(false)}}><CircleHelp size={17}/> Help</button><div className="account-dropdown-divider"/><button className="account-signout" onClick={()=>{setAccountMenuOpen(false);onSignOut()}}><LogOut size={17}/> Sign out</button></div>}</div></div></header>
 {(walletError||walletNotice)&&<div className={walletError?'wallet-alert wallet-alert-error':'wallet-alert'}>{walletError||walletNotice}<button onClick={()=>{setWalletError('');setWalletNotice('')}} aria-label="Dismiss"><X size={13}/></button></div>}
 {walletModalOpen&&<div className="wallet-modal-backdrop" onClick={()=>setWalletModalOpen(false)}><section className="wallet-modal" onClick={e=>e.stopPropagation()}><header><div><span>WALLET NETWORK</span><h2>Network settings</h2></div><button onClick={()=>setWalletModalOpen(false)} aria-label="Close"><X size={17}/></button></header><p>Choose the BNB network to use with Alphentra. MetaMask will ask you to approve the change.</p><button className={'wallet-network-option '+(walletChain===BSC_MAINNET?'active':'')} onClick={()=>void switchNetwork(false)} disabled={walletBusy}><span><b>BNB Smart Chain</b><small>Chain ID 56 · Mainnet · BNB</small></span><strong>{walletChain===BSC_MAINNET?'Connected':'Switch'}</strong></button><button className={'wallet-network-option '+(walletChain===BSC_TESTNET?'active':'')} onClick={()=>void switchNetwork(true)} disabled={walletBusy}><span><b>BNB Smart Chain Testnet</b><small>Chain ID 97 · Testnet · tBNB</small></span><strong>{walletChain===BSC_TESTNET?'Connected':'Switch'}</strong></button><div className="wallet-security-note"><ShieldCheck size={15}/> Alphentra only requests wallet access and public blockchain information. It never asks for your seed phrase or private key.</div></section></div>}
 <section className="page"><div className="page-section-header"><div className="page-section-header-mark"><span/></div><div className="page-section-header-copy"><span>ALPHENTRA WORKSPACE</span><h1>{active}</h1><p>{descriptions[active]??'Manage and monitor this area of Alphentra.'}</p></div><div className="page-section-header-accent" aria-hidden="true"/></div>
 {active==='Overview'?<><div className="bridge-banner"><div className="bridge-symbol"><Activity/></div><div className="bridge-copy"><span className="status-pill status-offline"><i/> BRIDGE NOT CONNECTED</span><b>Connect your MetaTrader 5 environment</b><p>Install Alphentra Bridge to discover terminals, sync Expert Advisors and monitor your trading accounts.</p></div><button onClick={()=>setActive('Alphentra Bridge')}>Set up Bridge <ArrowUpRight size={15}/></button></div><div className="overview-stats"><button className="overview-stat" onClick={()=>setActive('Alphentra Bridge')}><span className="stat-icon"><Network/></span><span className="stat-label">MT5 ACCOUNTS</span><strong>—</strong><small>Connect a terminal to sync</small></button><button className="overview-stat" onClick={()=>setActive('My EAs')}><span className="stat-icon"><Boxes/></span><span className="stat-label">ACTIVE EAs</span><strong>—</strong><small>Waiting for bridge sync</small></button><button className="overview-stat" onClick={()=>setActive('Subscriptions')}><span className="stat-icon"><CreditCard/></span><span className="stat-label">SUBSCRIPTIONS</span><strong>—</strong><small>Subscription data unavailable</small></button><button className="overview-stat" onClick={()=>setActive('Test Reports')}><span className="stat-icon"><Gauge/></span><span className="stat-label">PERFORMANCE</span><strong>—</strong><small>Verified account data required</small></button></div><div className="overview-grid"><section className="overview-panel active-eas"><div className="panel-heading"><div><h2>Active Expert Advisors</h2><p>EA instances detected by your connected MT5 terminals.</p></div><button onClick={()=>setActive('My EAs')}>View all <ArrowUpRight size={14}/></button></div><div className="empty-state"><div className="empty-icon"><Boxes/></div><b>No terminal data yet</b><p>Connect Alphentra Bridge to securely sync your installed Expert Advisors.</p><button onClick={()=>setActive('Alphentra Bridge')}>Connect MT5 Bridge</button></div></section><section className="overview-panel account-panel"><div className="panel-heading"><div><h2>MT5 Connections</h2><p>Terminal connectivity and account status.</p></div><button onClick={()=>setActive('MT5 Accounts')}>Manage <ArrowUpRight size={14}/></button></div><div className="connection-empty"><Network/><div><b>No terminals connected</b><small>Your terminal status will appear here after bridge setup.</small></div></div><div className="connection-footer"><span><i/> Bridge status</span><b>Disconnected</b></div></section><section className="overview-panel performance-panel"><div className="panel-heading"><div><h2>Trading performance</h2><p>Verified results from your MT5 accounts.</p></div><button onClick={()=>setActive('Test Reports')}>Reports <ArrowUpRight size={14}/></button></div><div className="performance-empty"><Activity/><b>Performance data will appear here</b><p>Connect an MT5 account to view verified equity and trading metrics. No sample or simulated figures are shown.</p></div></section><section className="overview-panel activity-panel"><div className="panel-heading"><div><h2>Recent activity</h2><p>Account, EA and subscription events.</p></div><span className="live-label">LIVE FEED</span></div><div className="activity-empty"><Bell/><span>No activity recorded yet.</span></div></section></div></>:active==='Admin Overview'?<><div className="banner"><ShieldCheck/><div><b>Administrator workspace</b><p>Manage customers, EAs, subscriptions, licensing and platform operations.</p></div><span className="badge">ROLE VERIFIED</span></div><h2>Administration modules</h2><div className="cards">{adminItems.slice(1,7).map(([name,Icon])=><button className="card" key={name} onClick={()=>setActive(name)}><Icon/><b>{name}</b><span>Open module <ArrowUpRight size={14}/></span></button>)}</div></>:active==='Official EAs'&&area==='admin'?<EASubmissions userId={userId}/>
:active==='Official EAs'?<div className="ea-catalogue ea-catalogue-rich">
 <div className="ea-catalogue-hero"><div><span>ALPHENTRA OFFICIAL COLLECTION</span><h2>Expert Advisor Catalogue</h2><p>Explore officially published trading systems with transparent technical specifications, risk information and pricing.</p></div><div className="ea-catalogue-hero-icon"><Boxes size={27}/></div></div>
 <div className="ea-catalogue-toolbar"><div><b>{filteredEAs.length} Official Expert Advisor{filteredEAs.length===1?'':'s'}</b><small>Official publication · Full technical details</small></div><div className="ea-catalogue-search"><Search size={15}/><input value={eaSearch} onChange={e=>setEaSearch(e.target.value)} placeholder="Search by name, category or description"/></div></div>
 {eaError&&<div className="auth-error">{eaError}</div>}
 {eaLoading?<div className="ea-catalogue-empty">Loading official Expert Advisors…</div>:filteredEAs.length===0?<div className="ea-catalogue-empty"><Boxes size={28}/><b>{eaSearch?'No matching Expert Advisors':'The official catalogue is getting ready'}</b><p>{eaSearch?'Try another search term.':'New Alphentra EAs will appear here after technical review and publication.'}</p></div>:<div className="ea-catalogue-grid">{filteredEAs.map(product=>{
 const d=product.submission_details??{},pres=d.presentation??{},strategy=pres.strategy_overview??d.strategy_logic??{},risk=pres.risk_and_markets??d.risk_management??{},perf=pres.performance_snapshot??d.testing_and_performance??{}
 const verified=perf.performance_claims_permitted===true,currency=product.pricing_currency||'USD'
 const money=(n:number|null)=>{if(n===null)return 'Not set';try{return new Intl.NumberFormat('en-US',{style:'currency',currency}).format(n)}catch{return n+' '+currency}}
 return <article className="ea-catalogue-card" key={product.id}>
  <div className="ea-catalogue-card-head"><span className="ea-catalogue-product-icon"><FileCode2 size={21}/></span><span className="ea-catalogue-published"><i/> OFFICIAL · PUBLISHED</span></div>
  <div className="ea-catalogue-category">{product.strategy_type} <span>·</span> Version {product.version}</div><h3>{product.name}</h3><p className="ea-catalogue-summary">{product.summary}</p>
  <div className="ea-catalogue-highlights"><div><span>TRADE DIRECTION</span><b>{strategy.direction??'BUY & SELL'}</b></div><div><span>MARKETS</span><b>{catalogueValue(risk.markets??'Not specified')}</b></div><div><span>TEST EVIDENCE</span><b>{String(perf.verification_status??perf.backtesting_report_status??'Not provided').replace(/_/g,' ')}</b></div></div>
  <div className="ea-catalogue-pricing"><div><small>MONTHLY</small><b>{money(product.monthly_price)}</b></div><div><small>ANNUAL</small><b>{money(product.annual_price)}</b></div></div>
  <div className="ea-catalogue-card-footer"><span>{verified?<><CheckCircle2 size={13}/> Evidence supplied</>:<><ShieldCheck size={13}/> Performance not verified</>}</span><button onClick={()=>setSelectedOfficialEA(product)}>View full strategy <ArrowUpRight size={14}/></button></div>
 </article>
 })}</div>}
 <p className="ea-footnote">Only published official EAs are displayed. Performance figures are presented as submitted and are not independently guaranteed.</p>
 {selectedOfficialEA&&(()=>{const p=selectedOfficialEA.submission_details??{},pr=p.presentation??{},s=pr.strategy_overview??p.strategy_logic??{},r=pr.risk_and_markets??p.risk_management??{},t=pr.performance_snapshot??p.testing_and_performance??{},e=pr.mt5_execution??p.execution_and_compatibility??{};const grid=(obj:Record<string,unknown>)=><div className="ea-catalogue-detail-grid">{Object.entries(obj).map(([k,v])=><div key={k}><span>{catalogueLabel(k)}</span><b>{catalogueValue(v)}</b></div>)}</div>;return <div className="ea-catalogue-overlay" role="dialog" aria-modal="true" aria-label={selectedOfficialEA.name+' strategy details'} onMouseDown={ev=>{if(ev.target===ev.currentTarget)setSelectedOfficialEA(null)}}><section className="ea-catalogue-modal"><header><div><span className="ea-catalogue-modal-kicker">ALPHENTRA OFFICIAL EA · VERSION {selectedOfficialEA.version}</span><h2>{selectedOfficialEA.name}</h2><p>{selectedOfficialEA.summary}</p></div><button aria-label="Close details" onClick={()=>setSelectedOfficialEA(null)}><X size={19}/></button></header><div className="ea-catalogue-modal-body">
  <section><h3><SlidersHorizontal size={15}/> Strategy overview</h3>{grid({'Strategy approach':s.approach??s.strategy_approach??selectedOfficialEA.strategy_type,'Trade direction':s.direction??'Not specified','Entry rules':s.entry??s.entry_rules??'Not provided','Exit rules':s.exit??s.exit_rules??'Not provided'})}</section>
  <section><h3><BarChart3 size={15}/> Performance snapshot</h3>{grid({'Verification status':t.verification_status??t.backtesting_report_status??'Not provided','Return':t.return??t.total_return,'Maximum drawdown':t.max_drawdown??t.drawdown,'Win rate':t.win_rate,'Sharpe ratio':t.sharpe_ratio??t.sharpe,'Evidence notes':t.notes??t.note??'No evidence notes supplied'})}<p className="ea-catalogue-disclaimer">Performance information is supplied by the developer. It is not a guarantee of future results.</p></section>
  <section><h3><ShieldCheck size={15}/> Risk & markets</h3>{grid({'Markets':r.markets??'Not specified','Symbols':r.symbols??'Not specified','Position sizing':r.position_sizing??'Not specified','Risk per trade':r.risk_per_trade??'Not specified','Daily loss limit':r.daily_loss_limit??'Not specified','Maximum spread':r.max_spread??'Not specified'})}</section>
  <section><h3><Monitor size={15}/> MT5 execution & compatibility</h3>{grid({'Platform':e.platform??'MetaTrader 5','Language':e.language??'MQL5','Execution method':e.execution_method??s.order_execution??'Not specified','Compatibility':e.compatibility??e.installation_requirements??'Not specified'})}</section>
 </div><footer><span>Published {selectedOfficialEA.published_at?new Date(selectedOfficialEA.published_at).toLocaleDateString():'date unavailable'} · {selectedOfficialEA.strategy_type} · v{selectedOfficialEA.version}</span><button className="ea-secondary" onClick={()=>setSelectedOfficialEA(null)}>Close</button></footer></section></div>})()}
 </div>:active==='My EAs'?<MyEAs userId={userId}/>:active==='MT5 Accounts'?<MT5Accounts userId={userId}/>:active==='Alphentra Bridge'?<AlphentraBridge userId={userId}/>:active==='Test Reports'?<TestReports userId={userId}/>:active==='Testing Centre'?<TestingCentre userId={userId}/>:active==='AI EA Builder'?<AIEABuilder userId={userId}/>:active==='EA Builder'?<StrategyBacktest userId={userId}/> :active==='Marketplace Submission'&&area==='customer'&&isCreator?<EASubmissionForm userId={userId} kind='marketplace' onDone={()=>setActive('Creator Centre')}/>:active==='Creator Centre'&&isCreator?<CreatorCentre userId={userId}/>:active==='Marketplace Review'&&canAccessAdmin?<MarketplaceReview/>:active==='EA Marketplace'?<Marketplace userId={userId}/> :active==='Help Centre'&&area==='customer'?<SupportCentre userId={userId}/>:active==='Support Centre'&&area==='admin'&&canAccessAdmin?<SupportCentre userId={userId} isAdmin/>:active==='Wallet'?<WalletCentre address={walletAddress} chain={walletChain} nativeBalance={walletBalance} onConnect={()=>void connectWallet()} onRefresh={()=>void refreshBalance()}/>:active==='Subscriptions'?<SubscriptionCentre userId={userId} isAdmin={area==='admin'}/>:active==='Platform Settings'&&area==='admin'&&canAccessAdmin?<PlatformSettings userId={userId}/>:active==='My Profile'?<MyProfile userId={userId} userEmail={userEmail}/>:active==='Users & Roles'?<div className="users-panel"><div className="users-toolbar"><h2>Registered users</h2><div className="user-search"><Search size={15}/><input value={userSearch} onChange={e=>setUserSearch(e.target.value)} placeholder="Search name or email"/></div></div>{dataError&&<div className="auth-error">{dataError}</div>}{dataLoading?<p>Loading users…</p>:<div className="table-wrap"><table><thead><tr><th>USER</th><th>EMAIL</th><th>ROLE</th><th>JOINED</th></tr></thead><tbody>{visibleProfiles.map(p=><tr key={p.id}><td>{p.display_name||'—'}</td><td>{p.email}</td><td>{roles.filter(r=>r.user_id===p.id).map(r=>r.role.replace('_',' ')).join(', ')||'customer'}</td><td>{new Date(p.created_at).toLocaleDateString()}</td></tr>)}</tbody></table>{visibleProfiles.length===0&&<p className="empty-table">No matching users.</p>}</div>}<p className="profile-note">Role changes are intentionally disabled in this first release. They will be performed through an audited, server-authorized workflow.</p></div>:<div className="placeholder"><ShieldCheck/><h2>{active}</h2><p>This module is included in the Alphentra 2.0 build plan. Customer and administrator workflows will be implemented together and connected to verified Supabase data.</p><span>Foundation mapped · Implementation pending</span></div>}
 <footer className="workspace-footer"><span>© 2026 ALPHENTRA. All rights reserved. · Developed by <strong>Aventra Technologies</strong>.</span></footer></section></main></div>
}
