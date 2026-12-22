/* Confirm that real contact values in config.js turn placeholders into usable links. */
const { spawn } = require("child_process");
const os = require("os");
const path = require("path");
const fs = require("fs");
const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const PORT = 9337;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const profile = path.join(os.tmpdir(), "weijie-config-" + Date.now());
  const chrome = spawn(CHROME, ["--headless=new", "--disable-gpu", "--no-first-run", "--remote-debugging-port=" + PORT, "--user-data-dir=" + profile, "about:blank"], { stdio: "ignore" });
  for (let i = 0; i < 80; i++) { try { await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; } catch (_) { await sleep(200); } }
  const target = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: "PUT" })).json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  let id = 0; const pending = new Map();
  ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { const h = pending.get(m.id); pending.delete(m.id); m.error ? h.reject(m.error) : h.resolve(m.result); } });
  const send = (method, params = {}) => new Promise((resolve, reject) => { const i = ++id; pending.set(i, { resolve, reject }); ws.send(JSON.stringify({ id: i, method, params })); });
  await send("Page.enable"); await send("Runtime.enable");
  await send("Page.addScriptToEvaluateOnNewDocument", { source: `(() => { const cfg = { phone: '0769-1234 5678', wechat: 'weijie-test', email: 'sales@weijie.test', city: '广东省东莞市', address: '东莞市测试镇工业路 8 号', icp: '粤ICP备00000000号' }; Object.defineProperty(window, 'WEIJIE_CONFIG', { configurable: true, get: () => cfg, set: () => {} }); })();` });
  await send("Page.navigate", { url: "http://127.0.0.1:8787/?configtest=" + Date.now() });
  await sleep(1600);
  const result = await send("Runtime.evaluate", { returnByValue: true, expression: `JSON.stringify((() => {
    const val = key => document.querySelector('[data-contact="' + key + '"]');
    return {
      phoneText: val('phone').textContent, phoneHref: val('phone').querySelector('a')?.getAttribute('href'),
      wechatText: val('wechat').textContent,
      emailText: val('email').textContent, emailHref: val('email').querySelector('a')?.getAttribute('href'),
      addressText: val('address').textContent,
      hintHidden: document.querySelector('.contact__hint').hidden,
      icpHidden: document.querySelector('#icp-link').hidden, icpText: document.querySelector('#icp-link').textContent
    };
  })())` });
  console.log(result.result.value);
  await fetch(`http://127.0.0.1:${PORT}/json/close/${target.id}`).catch(() => {});
  ws.close(); chrome.kill();
  try { fs.rmSync(profile, { recursive: true, force: true }); } catch (_) {}
})();
