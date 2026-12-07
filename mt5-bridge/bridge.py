"""Alphentra Bridge local Windows discovery and pairing service."""
from __future__ import annotations
import ctypes
import ctypes.wintypes
import json
import os
import platform
import threading
import urllib.error
import urllib.request
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

VERSION="0.5.0"
HOST="127.0.0.1"
PORT=int(os.environ.get("ALPHENTRA_BRIDGE_PORT","8765"))
ALLOWED_ORIGIN=os.environ.get("ALPHENTRA_ALLOWED_ORIGIN","http://localhost:3000").rstrip("/")
STOP=threading.Event()
PAIR_LOCK=threading.Lock()
HEARTBEAT_STARTED=False
HEARTBEAT_LOCK=threading.Lock()

def data_dir():
    path=Path(os.environ.get("LOCALAPPDATA",str(Path.home()/"AppData"/"Local")))/"AlphentraBridge"
    path.mkdir(parents=True,exist_ok=True)
    return path

def protect_token(token):
    if os.name!="nt": raise RuntimeError("Secure token storage requires Windows DPAPI.")
    class BLOB(ctypes.Structure):
        _fields_=[("cbData",ctypes.wintypes.DWORD),("pbData",ctypes.POINTER(ctypes.c_byte))]
    raw=token.encode()
    buf=ctypes.create_string_buffer(raw)
    source=BLOB(len(raw),ctypes.cast(buf,ctypes.POINTER(ctypes.c_byte)))
    output=BLOB()
    fn=ctypes.windll.crypt32.CryptProtectData
    fn.argtypes=[ctypes.POINTER(BLOB),ctypes.c_wchar_p,ctypes.POINTER(BLOB),ctypes.c_void_p,ctypes.c_void_p,ctypes.wintypes.DWORD,ctypes.POINTER(BLOB)]
    fn.restype=ctypes.wintypes.BOOL
    if not fn(ctypes.byref(source),"Alphentra Bridge credential",None,None,None,0,ctypes.byref(output)): raise ctypes.WinError()
    try:
        target=data_dir()/"device.credential"; temp=target.with_suffix(".tmp")
        temp.write_bytes(ctypes.string_at(output.pbData,output.cbData)); os.replace(temp,target)
    finally: ctypes.windll.kernel32.LocalFree(output.pbData)

def unprotect_token():
    target=data_dir()/"device.credential"
    if not target.exists() or os.name!="nt": return None
    class BLOB(ctypes.Structure):
        _fields_=[("cbData",ctypes.wintypes.DWORD),("pbData",ctypes.POINTER(ctypes.c_byte))]
    raw=target.read_bytes(); buf=ctypes.create_string_buffer(raw)
    source=BLOB(len(raw),ctypes.cast(buf,ctypes.POINTER(ctypes.c_byte))); output=BLOB()
    fn=ctypes.windll.crypt32.CryptUnprotectData
    fn.argtypes=[ctypes.POINTER(BLOB),ctypes.POINTER(ctypes.c_wchar_p),ctypes.POINTER(BLOB),ctypes.c_void_p,ctypes.c_void_p,ctypes.wintypes.DWORD,ctypes.POINTER(BLOB)]
    fn.restype=ctypes.wintypes.BOOL
    if not fn(ctypes.byref(source),None,None,None,None,0,ctypes.byref(output)): raise ctypes.WinError()
    try: return ctypes.string_at(output.pbData,output.cbData).decode()
    finally: ctypes.windll.kernel32.LocalFree(output.pbData)

def cloud_post(base_url,key,payload):
    req=urllib.request.Request(base_url.rstrip("/")+"/functions/v1/bridge-device",data=json.dumps(payload).encode(),headers={"Content-Type":"application/json","apikey":key},method="POST")
    try:
        with urllib.request.urlopen(req,timeout=12) as response: return json.loads(response.read(16384).decode())
    except urllib.error.HTTPError as exc:
        try: detail=json.loads(exc.read(4096).decode()).get("error","Cloud request rejected")
        except Exception: detail="Cloud request rejected"
        raise RuntimeError(detail) from exc

def heartbeat_loop():
    last_sync=0.0
    while not STOP.wait(45):
        try:
            token=unprotect_token()
            if not token: continue
            config=json.loads((data_dir()/"cloud.json").read_text(encoding="utf-8"))
            cloud_post(config["supabase_url"],config["publishable_key"],{"action":"heartbeat","device_token":token})
            now=__import__("time").monotonic()
            if now-last_sync>=60:
                try:
                    terminals=sync_running_mt5_terminals()
                    result=cloud_post(config["supabase_url"],config["publishable_key"],{"action":"sync_terminals","device_token":token,"terminals":terminals})
                    print("[bridge] Automatic terminal sync:",result.get("synced",0),"record(s)")
                    last_sync=now
                except Exception as sync_error:
                    print("[bridge] Automatic terminal sync failed:",str(sync_error)[:180])
        except Exception as exc:
            print("[bridge] Heartbeat failed:",str(exc))

def start_heartbeat():
    global HEARTBEAT_STARTED
    with HEARTBEAT_LOCK:
        if HEARTBEAT_STARTED: return
        HEARTBEAT_STARTED=True
    threading.Thread(target=heartbeat_loop,name="AlphentraHeartbeat",daemon=True).start()

def discover_mt5_installations():
    if os.name!="nt": return []
    found={}
    try:
        import winreg
        roots=[(winreg.HKEY_CURRENT_USER,r"Software\MetaQuotes\Terminal"),(winreg.HKEY_LOCAL_MACHINE,r"SOFTWARE\MetaQuotes\Terminal"),(winreg.HKEY_LOCAL_MACHINE,r"SOFTWARE\WOW6432Node\MetaQuotes\Terminal")]
        for hive,key_path in roots:
            try:
                with winreg.OpenKey(hive,key_path) as root:
                    index=0
                    while True:
                        try: subkey=winreg.EnumKey(root,index); index+=1
                        except OSError: break
                        try:
                            with winreg.OpenKey(root,subkey) as key:
                                value,_=winreg.QueryValueEx(key,"Path"); folder=Path(value)
                                exe=folder/"terminal64.exe"
                                if not exe.exists(): exe=folder/"terminal.exe"
                                if exe.exists(): found[str(exe).lower()]={"name":folder.parent.name or "MetaTrader 5","executable":str(exe),"source":"windows_registry"}
                        except OSError: continue
            except OSError: continue
    except ImportError: pass
    return sorted(found.values(),key=lambda x:x["executable"].lower())

def sync_running_mt5_terminals():
    """Read account metadata from already-running terminals only; never launch/login."""
    if os.name != "nt": raise RuntimeError("MT5 account discovery requires Windows.")
    try:
        import MetaTrader5 as mt5
        import psutil
    except ImportError as exc:
        raise RuntimeError("Install bridge requirements: python -m pip install -r requirements.txt") from exc
    running = {str(Path(proc.info["exe"]).resolve()).lower() for proc in psutil.process_iter(["exe"]) if proc.info.get("exe")}
    results = []
    for item in discover_mt5_installations():
        exe = str(Path(item["executable"]).resolve())
        record = {"terminal_name": item["name"], "terminal_path": exe, "connection_status": "disconnected", "account_login_masked": None, "broker_server": None, "account_currency": None, "account_company": None, "terminal_build": None}
        if exe.lower() not in running:
            results.append(record); continue
        try:
            if not mt5.initialize(path=exe, timeout=5000):
                results.append(record); continue
            try:
                terminal = mt5.terminal_info(); account = mt5.account_info()
                connected = bool(terminal and getattr(terminal, "connected", False) and account)
                login = str(getattr(account, "login", "")) if account else ""
                record.update({"terminal_name": str(getattr(terminal, "name", item["name"])) if terminal else item["name"], "terminal_path": str(Path(getattr(terminal, "path", str(Path(exe).parent))).resolve()), "connection_status": "connected" if connected else "disconnected", "account_login_masked": ("••••" + login[-4:]) if len(login) >= 4 else ("••••" if login else None), "broker_server": getattr(account, "server", None) if account else None, "account_currency": getattr(account, "currency", None) if account else None, "account_company": getattr(account, "company", None) if account else None, "terminal_build": str(getattr(terminal, "build", "")) if terminal else None})
            finally: mt5.shutdown()
        except Exception as exc:
            print("[bridge] MT5 discovery failed:", str(exc)[:160])
        results.append(record)
    return results
class Handler(BaseHTTPRequestHandler):
    server_version="AlphentraBridge/"+VERSION
    def send_json(self,status,payload):
        body=json.dumps(payload,separators=(",",":")).encode()
        self.send_response(status); self.send_header("Content-Type","application/json; charset=utf-8"); self.send_header("Content-Length",str(len(body))); self.send_header("Cache-Control","no-store"); self.send_header("X-Content-Type-Options","nosniff")
        if self.headers.get("Origin")==ALLOWED_ORIGIN: self.send_header("Access-Control-Allow-Origin",ALLOWED_ORIGIN); self.send_header("Vary","Origin")
        self.end_headers(); self.wfile.write(body)
    def origin_ok(self): return self.headers.get("Origin") in (None,ALLOWED_ORIGIN)
    def do_OPTIONS(self):
        if not self.origin_ok(): self.send_json(403,{"error":"origin_not_allowed"}); return
        self.send_response(204); self.send_header("Access-Control-Allow-Origin",ALLOWED_ORIGIN); self.send_header("Access-Control-Allow-Methods","GET, POST, OPTIONS"); self.send_header("Access-Control-Allow-Headers","Content-Type"); self.send_header("Vary","Origin"); self.end_headers()
    def do_GET(self):
        if not self.origin_ok(): self.send_json(403,{"error":"origin_not_allowed"}); return
        path=urlparse(self.path).path
        if path=="/health":
            self.send_json(200,{"service":"Alphentra Bridge","version":VERSION,"status":"local_service_running","platform":platform.system().lower(),"mt5_discovery":"available" if os.name=="nt" else "windows_only","timestamp":datetime.now(timezone.utc).isoformat(),"trading_enabled":False,"paired":(data_dir()/"device.credential").exists()})
        elif path=="/api/terminals":
            items=discover_mt5_installations(); self.send_json(200,{"terminals":items,"count":len(items),"discovery_only":True})
        else: self.send_json(404,{"error":"not_found"})
    def do_POST(self):
        route=urlparse(self.path).path
        if route not in ("/api/pair","/api/terminals/sync","/api/ea-instances/sync"): self.send_json(404,{"error":"not_found"}); return
        if not self.origin_ok(): self.send_json(403,{"error":"origin_not_allowed"}); return
        try:
            length=int(self.headers.get("Content-Length","0"))
            if length<1 or length>8192: self.send_json(413,{"error":"invalid_request_size"}); return
            body=json.loads(self.rfile.read(length).decode())
            if route=="/api/ea-instances/sync":
                token=unprotect_token()
                if not token: raise RuntimeError("Pair this PC with Alphentra before syncing EA instances.")
                config=json.loads((data_dir()/"cloud.json").read_text(encoding="utf-8"))
                terminal_path=str(body.get("terminal_path","")).strip()
                instances=body.get("instances")
                if not terminal_path or len(terminal_path)>500 or not isinstance(instances,list) or len(instances)>100:
                    raise ValueError("Invalid EA instance report.")
                result=cloud_post(config["supabase_url"],config["publishable_key"],{"action":"sync_ea_instances","device_token":token,"terminal_path":terminal_path,"instances":instances})
                self.send_json(200,{"synced":result.get("synced",0)}); return
            if route=="/api/terminals/sync":
                token=unprotect_token()
                if not token: raise RuntimeError("Pair this PC with Alphentra before syncing.")
                config=json.loads((data_dir()/"cloud.json").read_text(encoding="utf-8"))
                terminals=sync_running_mt5_terminals()
                result=cloud_post(config["supabase_url"],config["publishable_key"],{"action":"sync_terminals","device_token":token,"terminals":terminals})
                self.send_json(200,{"synced":result.get("synced",0),"terminals":terminals}); return
            code=str(body.get("code","")); name=str(body.get("device_name","Windows PC")).strip()
            base=str(body.get("supabase_url","")).strip(); key=str(body.get("publishable_key","")).strip()
            if len(code)!=48 or len(name)<2 or len(name)>100 or not base.startswith("https://") or not key: raise ValueError("Invalid pairing request or cloud configuration.")
            if os.name!="nt": raise RuntimeError("Pairing requires Windows DPAPI.")
            with PAIR_LOCK:
                result=cloud_post(base,key,{"action":"claim","code":code,"device_name":name})
                token=result.get("device_token")
                if not isinstance(token,str) or len(token)!=64: raise RuntimeError("Invalid device credential response.")
                protect_token(token)
                (data_dir()/"cloud.json").write_text(json.dumps({"supabase_url":base,"publishable_key":key}),encoding="utf-8")
                cloud_post(base,key,{"action":"heartbeat","device_token":token})
            start_heartbeat()
            self.send_json(200,{"paired":True,"device":result.get("bridge",{}).get("device_name",name)})
        except Exception as exc: self.send_json(400,{"error":str(exc)[:180]})
    def log_message(self,fmt,*args): print("[bridge] "+(fmt%args))

def main():
    if (data_dir()/"device.credential").exists(): start_heartbeat()
    server=ThreadingHTTPServer((HOST,PORT),Handler)
    print(f"Alphentra Bridge {VERSION} listening at http://{HOST}:{PORT}")
    print(f"Allowed browser origin: {ALLOWED_ORIGIN}; trading commands disabled.")
    try: server.serve_forever()
    except KeyboardInterrupt: print("\nStopping Alphentra Bridge...")
    finally: STOP.set(); server.server_close()

if __name__=="__main__": main()
