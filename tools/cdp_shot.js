/* Clean single-viewport screenshot: node cdp_shot.js <width> <height> <out.png> [mobile] */
const { spawn } = require("child_process");
const os = require("os");
const path = require("path");
const fs = require("fs");
const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const PORT = 9338;
const width = Number(process.argv[2] || 390);
const height = Number(process.argv[3] || 844);
const name = process.argv[4] || "shot.png";
const mobile = process.argv[5] === "true";
const url = process.argv[6] || "http://127.0.0.1:8787/";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const profile = path.join(os.tmpdir(), "weijie-shot-" + Date.now());
  const chrome = spawn(CHROME, ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run", "--remote-debugging-port=" + PORT, "--user-data-dir=" + profile, "about:blank"], { stdio: "ignore" });
  for (let i = 0; i < 80; i++) { try { await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); break; } catch (_) { await sleep(200); } }
  const target = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: "PUT" })).json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  let id = 0; const pending = new Map(); const errors = [];
  ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { const h = pending.get(m.id); pending.delete(m.id); m.error ? h.reject(m.error) : h.resolve(m.result); } else if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); });
  const send = (method, params = {}) => new Promise((resolve, reject) => { const i = ++id; pending.set(i, { resolve, reject }); ws.send(JSON.stringify({ id: i, method, params })); });
  await send("Page.enable"); await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile });
  await send("Page.navigate", { url: url === "http://127.0.0.1:8787/" ? url + "?shot=" + Date.now() : url });
  await sleep(3600);
  const shot = await send("Page.captureScreenshot", { format: "png", fromSurface: true });
  const out = path.join(__dirname, "..", "_review", name);
  fs.writeFileSync(out, Buffer.from(shot.data, "base64"));
  const info = await send("Runtime.evaluate", { returnByValue: true, expression: `JSON.stringify({ heroPhotoOpacity: getComputedStyle(document.querySelector('.hero__photo')).opacity, heroHingeOpacity: getComputedStyle(document.querySelector('.hero__hinge')).opacity, scrollHeight: document.documentElement.scrollHeight, innerWidth, innerHeight, fonts: document.fonts.status, notoLoaded: document.fonts.check('900 30px "Noto Sans SC"') })` });
  console.log("saved", out, fs.statSync(out).size, info.result.value, "errors", JSON.stringify(errors));
  await fetch(`http://127.0.0.1:${PORT}/json/close/${target.id}`).catch(() => {});
  ws.close(); chrome.kill();
  try { fs.rmSync(profile, { recursive: true, force: true }); } catch (_) {}
})();
