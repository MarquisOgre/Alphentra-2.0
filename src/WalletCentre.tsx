import { useEffect, useMemo, useState } from 'react'
import { Activity, ArrowDownLeft, ArrowUpRight, ArrowLeftRight, BadgeCheck, Coins, Copy, ExternalLink, History, LockKeyhole, RefreshCw, Send, ShieldCheck, Wallet, X, Zap } from 'lucide-react'
import './wallet-centre.css'

type Provider={request:(args:{method:string;params?:unknown[]})=>Promise<unknown>}
declare global { interface Window { ethereum?: Provider } }
type Asset={symbol:'ALPH'|'USDT';name:string;contract:string;decimals:number;balance:string;configured:boolean}
const short=(s:string)=>s? s.slice(0,6)+'…'+s.slice(-4):''
const format=(v:string)=>{const n=Number(v);return Number.isFinite(n)?new Intl.NumberFormat('en-US',{maximumFractionDigits:5}).format(n):'—'}

export default function WalletCentre({address,chain,nativeBalance,onConnect,onRefresh}:{address:string;chain:string;nativeBalance:string;onConnect:()=>void;onRefresh:()=>void}){
 const [balances,setBalances]=useState<Record<string,string>>({})
 const [loading,setLoading]=useState(false)
 const [error,setError]=useState('')
 const [tab,setTab]=useState<'all'|'received'|'sent'|'payments'>('all')
 const [modal,setModal]=useState<'receive'|'send'|'buy'|null>(null)
 const [copied,setCopied]=useState(false)
 const mainnet=chain.toLowerCase()==='0x38'
 const explorer=mainnet?'https://bscscan.com':'https://testnet.bscscan.com'
 const env=(import.meta as any).env??{}
 const assets:Asset[]=[
  {symbol:'ALPH',name:'Alphentra Token',contract:String(env.VITE_ALPH_TOKEN_ADDRESS??''),decimals:Number(env.VITE_ALPH_TOKEN_DECIMALS??18),balance:balances.ALPH??'—',configured:Boolean(env.VITE_ALPH_TOKEN_ADDRESS)},
  {symbol:'USDT',name:'Tether USD',contract:String(env.VITE_USDT_TOKEN_ADDRESS??''),decimals:18,balance:balances.USDT??'—',configured:Boolean(env.VITE_USDT_TOKEN_ADDRESS)}
 ]
 const ready=Boolean(address)&&mainnet
 const totalAssets=assets.filter(a=>a.configured).length
 async function loadBalances(){
  if(!address||!window.ethereum||!mainnet)return
  setLoading(true);setError('')
  try{
   const next:Record<string,string>={}
   for(const asset of assets){
    if(!asset.contract)continue
    const data='0x70a08231'+address.toLowerCase().replace('0x','').padStart(64,'0')
    const raw=await window.ethereum.request({method:'eth_call',params:[{to:asset.contract,data},'latest']})
    if(typeof raw==='string'&&raw.startsWith('0x'))next[asset.symbol]=(Number(BigInt(raw))/10**asset.decimals).toString()
   }
   setBalances(next)
  }catch(e){setError((e as Error).message||'Could not read token balances.')}
  finally{setLoading(false)}
 }
 useEffect(()=>{void loadBalances()},[address,chain])
 const rows=useMemo(()=>[
  {label:'ALPH',title:'Alphentra Token',amount:balances.ALPH??'—',status:assets[0].configured?'On-chain asset':'Contract not configured',icon:'A'},
  {label:'USDT',title:'Tether USD',amount:balances.USDT??'—',status:assets[1].configured?'On-chain asset':'Contract not configured',icon:'₮'}
 ],[balances,assets[0].configured,assets[1].configured])
 async function copy(){if(!address)return;try{await navigator.clipboard.writeText(address);setCopied(true);setTimeout(()=>setCopied(false),1800)}catch{setError('Clipboard access is unavailable.')}}
 return <div className="wallet-centre">
  <section className="wallet-hero">
   <div className="wallet-hero-glow"/>
   <div className="wallet-hero-top"><div><span className="wallet-kicker">ALPHENTRA ECONOMY · WALLET CENTRE</span><h2>Your assets. Your control.</h2><p>Manage ALPH and USDT on BNB Smart Chain from one secure workspace.</p></div><div className="wallet-chain-pill"><i/> {mainnet?'BNB Smart Chain · Mainnet':chain.toLowerCase()==='0x61'?'BNB Smart Chain · Testnet':'Network not verified'}</div></div>
   <div className="wallet-overview-row">
    <div className="wallet-total"><span>TOKEN PORTFOLIO</span><strong>{address?'Live token balances':'Connect your wallet'}</strong><small>{address?'Token balances are read directly from the connected blockchain.':'Connect MetaMask to view your ALPH and USDT assets.'}</small></div>
    <div className="wallet-address-box"><span>CONNECTED WALLET</span>{address?<><b>{short(address)}</b><div><button onClick={()=>void copy()}><Copy size={13}/>{copied?'Copied':'Copy'}</button><a href={explorer+'/address/'+address} target="_blank" rel="noreferrer">Explorer <ExternalLink size={12}/></a></div></>:<button className="wallet-connect-cta" onClick={onConnect}><Wallet size={15}/> Connect MetaMask</button>}</div>
   </div>
   <div className="wallet-hero-foot"><span><ShieldCheck size={14}/> Non-custodial · Alphentra never holds your private keys</span><span>Network gas: <b>{address?(nativeBalance||'Reading…'):'—'}</b></span></div>
  </section>
  {error&&<div className="wallet-inline-error">{error}<button onClick={()=>setError('')}><X size={14}/></button></div>}
  <div className="wallet-action-row">
   <button onClick={()=>setModal('receive')} disabled={!address}><ArrowDownLeft/>Receive<span>Get wallet address</span></button>
   <button onClick={()=>setModal('send')} disabled={!address}><Send/>Send<span>Transfer tokens</span></button>
   <button onClick={()=>setModal('buy')} disabled={!address}><Coins/>Buy / Pay<span>ALPH or USDT</span></button>
   <button onClick={()=>{onRefresh();void loadBalances()}} disabled={!address||loading}><RefreshCw className={loading?'wallet-spin':''}/>Refresh<span>Update balances</span></button>
  </div>
  <div className="wallet-section-heading"><div><span>YOUR PORTFOLIO</span><h3>Assets</h3></div><span className="wallet-network-tag">BEP-20 · BNB Chain</span></div>
  <div className="wallet-assets-grid">{rows.map((asset,i)=><article className={'wallet-asset-card '+(i===0?'alph':'usdt')} key={asset.label}><div className="wallet-asset-top"><div className="wallet-asset-icon">{asset.icon}</div><span>{asset.status}</span></div><div><small>{asset.title}</small><h3>{asset.label}</h3></div><strong>{address?format(asset.amount):'—'} <em>{asset.label}</em></strong><div className="wallet-asset-bottom"><span>{i===0?'Platform utility & payments':'Stablecoin payments'}</span>{assets[i].contract?<a href={explorer+'/token/'+assets[i].contract} target="_blank" rel="noreferrer">Token details <ExternalLink size={11}/></a>:<span className="wallet-not-configured">Setup pending</span>}</div></article>)}</div>
  {!mainnet&&address&&<div className="wallet-testnet-note"><Zap size={16}/><div><b>Test network detected</b><span>Switch MetaMask to BNB Smart Chain Mainnet to view production token balances and use platform payments. Testnet balances are intentionally not mixed with mainnet assets.</span></div></div>}
  <section className="wallet-activity-panel"><div className="wallet-section-heading"><div><span>WALLET LEDGER</span><h3>Recent activity</h3></div><a href={address?explorer+'/address/'+address+'#tokentxns':''} target="_blank" rel="noreferrer" aria-disabled={!address}>View on explorer <ExternalLink size={12}/></a></div><div className="wallet-tabs">{(['all','received','sent','payments'] as const).map(t=><button key={t} className={tab===t?'active':''} onClick={()=>setTab(t)}>{t==='all'?'All activity':t[0].toUpperCase()+t.slice(1)}</button>)}</div><div className="wallet-empty-ledger"><div><History size={23}/></div><b>{address?'Your wallet activity will appear here':'Connect a wallet to view activity'}</b><p>{address?'The transaction ledger will populate after the blockchain history indexer is connected. You can inspect confirmed transfers on BscScan in the meantime.':'Your transfers, platform payments and subscription transactions will be grouped here.'}</p></div></section>
  <div className="wallet-feature-grid"><article><LockKeyhole/><b>Self-custody security</b><p>Transactions are signed in MetaMask. Alphentra never requests recovery phrases or private keys.</p></article><article><BadgeCheck/><b>Verified platform payments</b><p>EA subscriptions and marketplace purchases will be credited only after server-side on-chain verification.</p></article><article><Activity/><b>One payment hub</b><p>Use ALPH or USDT for eligible subscriptions, marketplace purchases and platform services.</p></article></div>
  {modal&&<div className="wallet-modal-shade" onMouseDown={e=>{if(e.target===e.currentTarget)setModal(null)}}><section className="wallet-action-modal"><header><div><span>ALPHENTRA WALLET</span><h3>{modal==='receive'?'Receive assets':modal==='send'?'Send assets':'Buy or pay'}</h3></div><button onClick={()=>setModal(null)}><X size={18}/></button></header>{modal==='receive'?<><p>Share this public wallet address to receive assets. Confirm the sender uses BNB Smart Chain and the correct token contract.</p><div className="wallet-receive-address">{address}</div><button className="wallet-modal-primary" onClick={()=>void copy()}><Copy size={14}/> {copied?'Copied':'Copy address'}</button></>:<><div className="wallet-coming-soon"><LockKeyhole size={24}/><b>{modal==='send'?'Secure transfers are being prepared':'Checkout is being prepared'}</b><p>{modal==='send'?'Token transfers will be enabled after token contracts and transaction safeguards are configured.':'ALPH and USDT checkout will be enabled after the official treasury wallet, token contracts and payment verification service are configured.'}</p></div><button className="wallet-modal-primary" onClick={()=>setModal(null)}>Understood</button></>}</section></div>}
  <div className="wallet-disclaimer"><ShieldCheck size={14}/> Token values are displayed only when verified contract addresses are configured. No placeholder balances or simulated funds are shown.</div>
 </div>
}
