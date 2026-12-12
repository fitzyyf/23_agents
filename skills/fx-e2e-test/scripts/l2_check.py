#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""跨项目通用 L2 真实浏览器健康与布局契约检查（ego / chrome 双驱动，支持 --batch 与 --screenshot，仅用 Python 3 标准库）。"""
from __future__ import annotations

import argparse, base64, datetime, json, os, shutil, socket, struct, subprocess, sys, tempfile, time, urllib.parse, urllib.request
from pathlib import Path
from typing import Any

EGO_MARKER = "__E2E_QA_L2_JSON__"
METRICS_JS = (
    "(() => { const de = document.documentElement, t = (document.body && document.body.innerText || '').trim();"
    " return { title: document.title || '', href: location.href || '', bodyLength: t.length,"
    " scrollWidth: de ? de.scrollWidth : 0, clientWidth: de ? de.clientWidth : 0,"
    " docOverflow: de ? (de.scrollWidth > de.clientWidth + 1) : false,"
    " hookedErrors: Array.isArray(window.__e2eConsoleErrors) ? window.__e2eConsoleErrors : [] }; })()"
)
CHROME_CANDS = (
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
    "/Applications/Google Chrome Canary.app/Contents/MacOS/Google Chrome Canary",
    "google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "microsoft-edge", "msedge",
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
)


def parse_viewport(raw: str) -> tuple[int, int]:
    parts = raw.lower().replace("*", "x").split("x")
    try:
        if len(parts) == 2 and int(parts[0]) > 0 and int(parts[1]) > 0:
            return int(parts[0]), int(parts[1])
    except ValueError:
        pass
    return 1440, 900


def detect_ego() -> str | None:
    cand = Path.home() / ".local" / "bin" / "ego-browser"
    return shutil.which("ego-browser") or (str(cand) if cand.is_file() and os.access(cand, os.X_OK) else None)


def detect_chrome(explicit: str = "") -> str | None:
    for item in (explicit, os.environ.get("CHROME_PATH") or "", os.environ.get("BROWSER_PATH") or "", *CHROME_CANDS):
        if not item:
            continue
        p = Path(item).expanduser()
        if os.path.isabs(str(p)):
            if p.is_file():
                return str(p)
        elif found := shutil.which(item):
            return found
    return None


def _save_png(b64_data: str, path_str: str) -> str:
    out = Path(path_str).expanduser()
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_bytes(base64.b64decode(b64_data))
    return str(out)


class SimpleCDP:
    """极简 RFC 6455 WebSocket 客户端，驱动 Chrome DevTools Protocol。"""

    def __init__(self, ws_url: str, timeout: float = 15.0) -> None:
        u = urllib.parse.urlparse(ws_url)
        host, port = u.hostname or "127.0.0.1", u.port or 80
        path = (u.path or "/") + (f"?{u.query}" if u.query else "")
        self.sock = socket.create_connection((host, port), timeout=timeout)
        self.sock.settimeout(timeout)
        self._buf, self._id, self.events = bytearray(), 1, []
        key = base64.b64encode(os.urandom(16)).decode("ascii")
        self.sock.sendall(f"GET {path} HTTP/1.1\r\nHost: {host}:{port}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n\r\n".encode("ascii"))
        resp = b""
        while b"\r\n\r\n" not in resp:
            chunk = self.sock.recv(4096)
            if not chunk:
                raise RuntimeError("CDP WebSocket 握手意外断开")
            resp += chunk
        end = resp.index(b"\r\n\r\n") + 4
        if "101 " not in resp[:end].decode("latin1", errors="replace").splitlines()[0]:
            raise RuntimeError("CDP WebSocket 握手失败")
        self._buf.extend(resp[end:])

    def close(self) -> None:
        try:
            self.sock.close()
        except Exception:
            pass

    def _read(self, n: int) -> bytes:
        while len(self._buf) < n:
            chunk = self.sock.recv(65536)
            if not chunk:
                raise EOFError("CDP 连接已关闭")
            self._buf.extend(chunk)
        out = bytes(self._buf[:n])
        del self._buf[:n]
        return out

    def _send_text(self, text: str) -> None:
        payload, mask = text.encode("utf-8"), os.urandom(4)
        n, hdr = len(payload), bytearray([0x81])
        hdr.extend([0x80 | n] if n < 126 else ([0x80 | 126, *struct.pack("!H", n)] if n < 65536 else [0x80 | 127, *struct.pack("!Q", n)]))
        hdr.extend(mask)
        self.sock.sendall(bytes(hdr) + bytes(b ^ mask[i & 3] for i, b in enumerate(payload)))

    def _recv(self) -> dict[str, Any] | None:
        frags = bytearray()
        while True:
            b1, b2 = self._read(2)
            fin, op, masked, n = bool(b1 & 0x80), b1 & 0x0F, bool(b2 & 0x80), b2 & 0x7F
            if n == 126:
                n = struct.unpack("!H", self._read(2))[0]
            elif n == 127:
                n = struct.unpack("!Q", self._read(8))[0]
            mask = self._read(4) if masked else None
            data = self._read(n) if n else b""
            if mask:
                data = bytes(b ^ mask[i & 3] for i, b in enumerate(data))
            if op == 0x8:
                return None
            if op == 0x9:
                self.sock.sendall(bytes([0x8A, 0x80]) + os.urandom(4))
                continue
            if op in (0x0, 0x1, 0x2):
                frags.extend(data)
                if fin:
                    return json.loads(frags.decode("utf-8"))

    def send(self, method: str, params: dict[str, Any] | None = None) -> dict[str, Any]:
        mid, self._id = self._id, self._id + 1
        req: dict[str, Any] = {"id": mid, "method": method, **({"params": params} if params else {})}
        self._send_text(json.dumps(req))
        while True:
            msg = self._recv()
            if msg is None:
                raise RuntimeError(f"等待 CDP 响应 {method} 时连接关闭")
            if msg.get("id") == mid:
                if "error" in msg:
                    raise RuntimeError(f"CDP 错误 {method}: {msg['error']}")
                return msg.get("result") or {}
            if "method" in msg:
                self.events.append(msg)

    def drain(self, wait_s: float, stop_event: str = "") -> bool:
        if stop_event and any(e.get("method") == stop_event for e in self.events):
            return True
        deadline, old = time.monotonic() + wait_s, self.sock.gettimeout()
        try:
            while time.monotonic() < deadline:
                self.sock.settimeout(min(0.5 if stop_event else 0.2, max(0.05, deadline - time.monotonic())))
                try:
                    msg = self._recv()
                except socket.timeout:
                    continue
                if msg is None:
                    break
                if "method" in msg:
                    self.events.append(msg)
                    if stop_event and msg.get("method") == stop_event:
                        return True
        finally:
            self.sock.settimeout(old)
        return False


def run_chrome_batch(chrome_bin: str, items: list[dict[str, str]], w: int, h: int, timeout: int) -> list[dict[str, Any]]:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        port = int(s.getsockname()[1])
    user_dir = tempfile.mkdtemp(prefix="fx-e2e-test-chrome-")
    proc = subprocess.Popen(
        [chrome_bin, "--headless=new", f"--remote-debugging-port={port}", "--remote-allow-origins=*",
         f"--window-size={w},{h}", "--no-first-run", "--no-default-browser-check", "--disable-gpu",
         "--disable-background-networking", f"--user-data-dir={user_dir}", "about:blank"],
        stdout=subprocess.DEVNULL, stderr=subprocess.PIPE,
    )
    cdp: SimpleCDP | None = None
    try:
        ws_url, deadline = "", time.monotonic() + min(15, timeout)
        while time.monotonic() < deadline and not ws_url:
            if proc.poll() is not None:
                err = (proc.stderr.read() if proc.stderr else b"").decode("utf-8", errors="replace")
                raise RuntimeError(f"Chrome 启动退出（code={proc.returncode}）：{err[:300]}")
            try:
                with urllib.request.urlopen(f"http://127.0.0.1:{port}/json", timeout=1.5) as r:
                    ws_url = next((t["webSocketDebuggerUrl"] for t in json.loads(r.read().decode("utf-8")) if t.get("type") == "page" and t.get("webSocketDebuggerUrl")), "")
            except Exception:
                time.sleep(0.2)
        if not ws_url:
            raise RuntimeError("未能连接到 Chrome DevTools 调试端口")
        cdp = SimpleCDP(ws_url, timeout=float(timeout))
        for m in ("Page.enable", "Runtime.enable", "Network.enable"):
            cdp.send(m)
        cdp.send("Emulation.setDeviceMetricsOverride", {"width": w, "height": h, "deviceScaleFactor": 1, "mobile": False})
        out: list[dict[str, Any]] = []
        for it in items:
            cdp.events.clear()
            nav = cdp.send("Page.navigate", {"url": it["url"]})
            if nav.get("errorText"):
                raise RuntimeError(f"页面导航失败（{it['url']}）：{nav['errorText']}")
            cdp.drain(float(timeout), stop_event="Page.loadEventFired")
            cdp.drain(0.8)
            metrics = ((cdp.send("Runtime.evaluate", {"expression": METRICS_JS, "returnByValue": True}).get("result") or {}).get("value")) or {}
            saved = ""
            if it.get("screenshot"):
                b64 = cdp.send("Page.captureScreenshot", {"format": "png"}).get("data") or ""
                if not b64:
                    raise RuntimeError(f"Chrome 截图返回空数据：{it['url']}")
                saved = _save_png(b64, it["screenshot"])
            ce, h5 = [], []
            for ev in cdp.events:
                m, p = ev.get("method"), ev.get("params") or {}
                if m == "Runtime.consoleAPICalled" and p.get("type") == "error":
                    ce.append(" ".join(str(a.get("value") or a.get("description") or "") for a in (p.get("args") or [])).strip() or "console.error")
                elif m == "Runtime.exceptionThrown":
                    ce.append(str((p.get("exceptionDetails") or {}).get("text") or "Uncaught exception"))
                elif m == "Network.responseReceived" and int((p.get("response") or {}).get("status") or 0) >= 500:
                    resp = p.get("response") or {}
                    h5.append(f"{resp.get('status')} {resp.get('url', '')}")
            out.append({"driver": "chrome", "scenario_id": it.get("scenario_id", ""), "url": it["url"], "screenshot": saved, "metrics": metrics, "console_errors": ce, "http_5xx_list": h5})
        return out
    finally:
        if cdp:
            cdp.close()
        if proc.poll() is None:
            proc.terminate()
            try:
                proc.wait(timeout=3)
            except subprocess.TimeoutExpired:
                proc.kill()
        shutil.rmtree(user_dir, ignore_errors=True)


def run_ego_batch(ego_bin: str, items: list[dict[str, str]], w: int, h: int, timeout: int) -> list[dict[str, Any]]:
    js_items = [{"scenario_id": i.get("scenario_id", ""), "url": i["url"], "wantShot": bool(i.get("screenshot"))} for i in items]
    js = f"""
const batchItems = {json.dumps(js_items, ensure_ascii=False)};
const task = await taskSpace("fx-e2e-test-l2-check"); const page = task.page("p1");
try {{
  try {{ await page.cdp("Emulation.setDeviceMetricsOverride", {{ width: {w}, height: {h}, deviceScaleFactor: 1, mobile: false }}); }} catch (_e) {{}}
  try {{ await page.cdp("Page.addScriptToEvaluateOnNewDocument", {{ source: `window.__e2eConsoleErrors=[];const _oe=console.error;console.error=function(...a){{window.__e2eConsoleErrors.push(a.map(String).join(" "));return _oe.apply(this,a);}};window.addEventListener("error",e=>window.__e2eConsoleErrors.push(String(e.message||e)));window.addEventListener("unhandledrejection",e=>window.__e2eConsoleErrors.push(String(e.reason||e)));` }}); }} catch (_e) {{}}
  let seen = 0; const results = [];
  for (const item of batchItems) {{
    await page.goto(item.url); await new Promise((r) => setTimeout(r, 800));
    const metrics = await page.evaluate(() => ({METRICS_JS}));
    let shotB64 = "";
    if (item.wantShot) {{ const s = await page.cdp("Page.captureScreenshot", {{ format: "png" }}); shotB64 = (s && (s.data || (s.result && s.result.data))) || ""; }}
    let ce = Array.isArray(metrics.hookedErrors) ? [...metrics.hookedErrors] : [], h5 = [];
    try {{
      if (typeof page.events === "function") {{
        const all = await page.events(), list = Array.isArray(all) ? all : [];
        for (const ev of list.slice(seen)) {{
          const k = String(ev.type || ev.kind || "").toLowerCase();
          if ((k.includes("console") && String(ev.level || ev.severity || "").toLowerCase() === "error") || k.includes("pageerror") || k.includes("exception")) ce.push(String(ev.text || ev.message || k));
          const st = Number(ev.status || ev.statusCode || 0); if (st >= 500) h5.push(st + " " + String(ev.url || ""));
        }}
        seen = list.length;
      }}
    }} catch (_e) {{}}
    results.push({{ scenario_id: item.scenario_id, url: item.url, metrics, console_errors: ce, http_5xx_list: h5, shot_b64: shotB64 }});
  }}
  console.log({json.dumps(EGO_MARKER)} + JSON.stringify({{ results }}));
}} finally {{ try {{ await task.finish({{ keep: false }}); }} catch (_e) {{}} }}
"""
    proc = subprocess.run([ego_bin, "nodejs"], input=js, text=True, capture_output=True, timeout=max(timeout + 10, timeout * max(1, len(items)) + 15))
    if proc.returncode != 0:
        raise RuntimeError(f"ego-browser 执行失败（code={proc.returncode}）：{(proc.stderr or proc.stdout)[:400]}")
    combined = (proc.stdout or "") + "\n" + (proc.stderr or "")
    for line in combined.splitlines():
        if line.startswith(EGO_MARKER):
            out = []
            for idx, entry in enumerate(json.loads(line[len(EGO_MARKER):]).get("results") or []):
                target, b64 = (items[idx].get("screenshot", "") if idx < len(items) else ""), entry.pop("shot_b64", "") or ""
                if target and not b64:
                    raise RuntimeError(f"ego-browser 截图返回空数据：{entry.get('url', '')}")
                entry.update({"driver": "ego", "screenshot": _save_png(b64, target) if target else ""})
                out.append(entry)
            return out
    raise RuntimeError(f"ego-browser 未输出结构化结果：{combined[:300]}")


def _eval_item(raw: dict[str, Any]) -> dict[str, Any]:
    m, ce, h5 = raw.get("metrics") or {}, raw.get("console_errors") or [], raw.get("http_5xx_list") or []
    bl, sw, cw, ov = int(m.get("bodyLength") or 0), int(m.get("scrollWidth") or 0), int(m.get("clientWidth") or 0), bool(m.get("docOverflow"))
    assertions = [
        {"code": "L2-A1", "desc": "页面可访问且主体非空", "verdict": "通过" if bl > 0 else "未通过", "evidence": f"title={m.get('title') or '—'}，正文字符数={bl}"},
        {"code": "L2-A2", "desc": "页面无横向溢出（docOverflow == false）", "verdict": "通过" if not ov else "未通过", "evidence": f"scrollWidth={sw}，clientWidth={cw}，docOverflow={ov}"},
        {"code": "L2-A3", "desc": "控制台 0 报错（console_error == 0）", "verdict": "通过" if not ce else "未通过", "evidence": "console_error=0" if not ce else "; ".join(ce[:3])},
        {"code": "L2-A4", "desc": "接口 0 服务端错误（http_5xx == 0）", "verdict": "通过" if not h5 else "未通过", "evidence": "http_5xx=0" if not h5 else "; ".join(h5[:3])},
    ]
    res: dict[str, Any] = {"driver": raw["driver"], "url": raw["url"], "verdict": "通过" if all(a["verdict"] == "通过" for a in assertions) else "未通过", "console_error": len(ce), "http_5xx": len(h5), "doc_overflow": ov, "assertions": assertions}
    if raw.get("scenario_id"):
        res["scenario_id"] = raw["scenario_id"]
    if raw.get("screenshot"):
        res["screenshot"], res["screenshots"] = raw["screenshot"], [raw["screenshot"]]
    return res


def build_payload(raw_list: list[dict[str, Any]], is_batch: bool, existing: dict[str, Any] | None = None) -> dict[str, Any]:
    now, evals = datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S"), [_eval_item(r) for r in raw_list]
    payload: dict[str, Any] = dict(existing or {})
    by_sc = dict(payload.get("by_scenario") or {})
    for e in evals:
        if sid := e.get("scenario_id"):
            by_sc[sid] = {k: v for k, v in e.items() if k != "scenario_id"}
    if not is_batch:
        payload.update({"generated_at": now, **{k: v for k, v in evals[0].items() if k != "scenario_id"}, "by_scenario": by_sc})
        return payload
    passed = sum(1 for e in evals if e["verdict"] == "通过")
    payload.update({"generated_at": now, "driver": evals[0]["driver"] if evals else "unknown", "verdict": "通过" if evals and passed == len(evals) else "未通过", "total_items": len(evals), "passed_items": passed, "failed_items": len(evals) - passed, "console_error": sum(int(e["console_error"]) for e in evals), "http_5xx": sum(int(e["http_5xx"]) for e in evals), "doc_overflow": any(bool(e["doc_overflow"]) for e in evals), "items": evals, "by_scenario": by_sc})
    return payload


def main() -> int:
    ap = argparse.ArgumentParser(description="L2 真实浏览器健康与布局契约检查（ego/chrome 双驱动、批量复用、截图）。")
    ap.add_argument("--driver", choices=("auto", "ego", "chrome"), default="auto")
    ap.add_argument("--url", default="", help="单页 URL（与 --batch 二选一）")
    ap.add_argument("--batch", default="", help='批量 JSON 数组文件：[{"scenario_id","url","screenshot"}]')
    ap.add_argument("--screenshot", default="", help="单页 PNG 截图输出路径")
    ap.add_argument("--out", required=True, help="输出 l2-results.json 路径")
    ap.add_argument("--chrome-path", default="", help="显式指定 Chrome/Chromium/Edge 路径")
    ap.add_argument("--viewport", default="1440x900")
    ap.add_argument("--scenario-id", default="", help="单页写入 by_scenario[scenario_id]")
    ap.add_argument("--timeout", type=int, default=25)
    args = ap.parse_args()
    if bool(args.url) == bool(args.batch):
        print("错误：--url 与 --batch 必须且仅指定其一", file=sys.stderr); return 2
    if args.batch:
        raw_b = json.loads(Path(args.batch).expanduser().resolve().read_text(encoding="utf-8"))
        if not isinstance(raw_b, list) or not raw_b or any(not isinstance(x, dict) or not x.get("url") for x in raw_b):
            print("错误：--batch 必须是非空数组且每项含 url", file=sys.stderr); return 2
        items = [{"scenario_id": str(x.get("scenario_id") or "").strip(), "url": str(x["url"]).strip(), "screenshot": str(x.get("screenshot") or "").strip()} for x in raw_b]
    else:
        items = [{"scenario_id": args.scenario_id, "url": args.url, "screenshot": args.screenshot}]

    w, h = parse_viewport(args.viewport)
    ego_bin, chrome_bin, raw_list = detect_ego(), detect_chrome(args.chrome_path), None
    if args.driver in ("ego", "auto") and ego_bin:
        try:
            raw_list = run_ego_batch(ego_bin, items, w, h, args.timeout)
        except Exception as exc:
            if args.driver == "ego":
                raise
            print(f"[auto] ego-browser 不可用（{exc}），自动切换 chrome 无头模式", file=sys.stderr)
    elif args.driver == "ego":
        print("错误：未检测到 ego-browser，请安装或改用 --driver chrome", file=sys.stderr); return 2
    if raw_list is None:
        if not chrome_bin:
            print("错误：未检测到可用浏览器（Chrome/Chromium/Edge）", file=sys.stderr); return 2
        raw_list = run_chrome_batch(chrome_bin, items, w, h, args.timeout)

    out_path = Path(args.out).expanduser().resolve()
    existing = None
    if (args.scenario_id or args.batch) and out_path.is_file():
        try:
            loaded = json.loads(out_path.read_text(encoding="utf-8"))
            existing = loaded if isinstance(loaded, dict) else None
        except Exception:
            pass
    payload = build_payload(raw_list, bool(args.batch), existing)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    if args.batch:
        print(f"L2 批量检查完成：driver={payload['driver']} items={payload['total_items']} (通过 {payload['passed_items']} / 未通过 {payload['failed_items']}) verdict={payload['verdict']} -> {out_path}")
    else:
        shot = f" screenshot={payload['screenshot']}" if payload.get("screenshot") else ""
        print(f"L2 检查完成：driver={payload['driver']} verdict={payload['verdict']} console_error={payload['console_error']} http_5xx={payload['http_5xx']} doc_overflow={payload['doc_overflow']}{shot} -> {out_path}")
    return 0 if payload["verdict"] == "通过" else 1


if __name__ == "__main__":
    raise SystemExit(main())
