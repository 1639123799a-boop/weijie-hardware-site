/* Check key breakpoints for horizontal overflow and clipped interactive text. */
const { spawn } = require("child_process");
const os = require("os");
const path = require("path");
const fs = require("fs");
const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const PORT = 9336;
const BASE = "http://127.0.0.1:8787/";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const profile = path.join(os.tmpdir(), "weijie-breakpoints-" + Date.now());
  const chrome = spawn(CHROME, ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run", "--remote-debugging-port=" + PORT, "--user-data-dir=" + profile, "about:blank"], { stdio: "ignore" });
  for (let i = 0; i < 80; i++) { try { await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; } catch (_) { await sleep(200); } }
  const target = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: "PUT" })).json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  let id = 0; const pending = new Map();
  ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { const h = pending.get(m.id); pending.delete(m.id); m.error ? h.reject(m.error) : h.resolve(m.result); } });
  const send = (method, params = {}) => new Promise((resolve, reject) => { const i = ++id; pending.set(i, { resolve, reject }); ws.send(JSON.stringify({ id: i, method, params })); });
  await send("Page.enable"); await send("Runtime.enable");
  for (const width of [320, 360, 480, 640, 768, 1024, 1280, 1920]) {
    const height = width < 700 ? 844 : 1000;
    await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 700 });
    await send("Page.navigate", { url: BASE + "?bp=" + width + "&t=" + Date.now() });
    await sleep(1400);
    const result = await send("Runtime.evaluate", { returnByValue: true, expression: `JSON.stringify((() => {
      const ignore = '.ticker,.products__watermark,.hero__bg-word,.hero__blueprint-mark,.hero__halo,.hero__glow,.site-footer__word,.hero__orbit-badge,.hero__side-note';
      const selectors = 'h1,h2,h3,p,a,button,label,dd,strong,small,figcaption,input,select,textarea,span';
      const bad = [...document.querySelectorAll(selectors)].filter(el => {
        if (el.closest('[aria-hidden="true"]') || el.closest(ignore) || el.closest('dialog:not([open])') || el.closest('.sr-only') || el.closest('.visually-hidden') || el.closest('.hero__photo') || el.closest('.hero__hinge')) return false;
        const s = getComputedStyle(el); const r = el.getBoundingClientRect();
        if (s.display === 'none' || s.visibility === 'hidden' || r.width < 1 || r.height < 1) return false;
        if (s.position === 'fixed' && (el.closest('.site-header') || el.closest('.skip-link'))) return true;
        return r.right > innerWidth + 1 || r.left < -1;
      }).slice(0, 8).map(el => ({ tag: el.tagName, cls: String(el.className).slice(0, 40), text: (el.innerText || '').trim().replace(/\\s+/g, ' ').slice(0, 34), rect: [Math.round(el.getBoundingClientRect().left), Math.round(el.getBoundingClientRect().right)] }));
      const buttons = [...document.querySelectorAll('.hero__actions .btn')].map(el => { const r = el.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right), Math.round(r.top), Math.round(r.bottom)]; });
      return { width: innerWidth, overflowX: document.documentElement.scrollWidth - innerWidth, bodyHeight: document.body.scrollHeight, bad, heroButtons: buttons, titleRight: Math.round(document.querySelector('.hero__title').getBoundingClientRect().right) };
    })())` });
    console.log(JSON.stringify(JSON.parse(result.result.value)));
  }
  await fetch(`http://127.0.0.1:${PORT}/json/close/${target.id}`).catch(() => {});
  ws.close(); chrome.kill();
  try { fs.rmSync(profile, { recursive: true, force: true }); } catch (_) {}
})();
