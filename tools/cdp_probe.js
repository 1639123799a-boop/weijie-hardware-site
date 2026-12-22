/* Small layout probe: node cdp_probe.js <width> <height> <selector> [url] */
const { spawn } = require("child_process");
const os = require("os");
const path = require("path");
const fs = require("fs");
const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const PORT = 9335;
const width = Number(process.argv[2] || 390);
const height = Number(process.argv[3] || 844);
const selector = process.argv[4] || ".manifesto";
const url = process.argv[5] || "http://127.0.0.1:8787/";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const profile = path.join(os.tmpdir(), "weijie-probe-" + Date.now());
  const chrome = spawn(CHROME, ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run", "--remote-debugging-port=" + PORT, "--user-data-dir=" + profile, "about:blank"], { stdio: "ignore" });
  let version;
  for (let i = 0; i < 80; i++) { try { version = await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; } catch (_) { await sleep(200); } }
  const target = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: "PUT" })).json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  let id = 0; const pending = new Map();
  ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { const h = pending.get(m.id); pending.delete(m.id); m.error ? h.reject(m.error) : h.resolve(m.result); } });
  const send = (method, params = {}) => new Promise((resolve, reject) => { const i = ++id; pending.set(i, { resolve, reject }); ws.send(JSON.stringify({ id: i, method, params })); });
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 700 });
  await send("Page.navigate", { url });
  await sleep(2200);
  const expr = `JSON.stringify((() => { const els = [...document.querySelectorAll(${JSON.stringify(selector)})]; return els.map(el => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return { tag: el.tagName, cls: el.className, text: (el.textContent || '').trim().slice(0, 50), rect: [Math.round(r.x), Math.round(r.top + scrollY), Math.round(r.width), Math.round(r.height)], display: s.display, padding: s.padding, margin: s.margin, fontSize: s.fontSize, columns: s.gridTemplateColumns, width: s.width }; }); })())`;
  const result = await send("Runtime.evaluate", { expression: expr, returnByValue: true });
  console.log(JSON.stringify(JSON.parse(result.result.value), null, 2));
  await fetch(`http://127.0.0.1:${PORT}/json/close/${target.id}`).catch(() => {});
  ws.close(); chrome.kill();
  try { fs.rmSync(profile, { recursive: true, force: true }); } catch (_) {}
})();
