/* Headless Chrome visual/behavior check over the DevTools protocol. Node 22+. */
const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");
const os = require("os");

const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const BASE = "http://127.0.0.1:8787/";
const ROOT = path.resolve(__dirname, "..");
const OUT = path.join(ROOT, "_review");
const PORT = 9333;
fs.mkdirSync(OUT, { recursive: true });

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitForEndpoint(url, tries = 60) {
  for (let i = 0; i < tries; i++) {
    try {
      const response = await fetch(url);
      if (response.ok) return await response.json();
    } catch (_) {}
    await sleep(250);
  }
  throw new Error("Chrome debugging endpoint did not start: " + url);
}

async function main() {
  const profile = path.join(os.tmpdir(), "weijie-cdp-" + Date.now());
  const chrome = spawn(CHROME, [
    "--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run",
    "--no-default-browser-check", "--disable-extensions", "--disable-background-networking",
    "--remote-debugging-port=" + PORT, "--user-data-dir=" + profile, "about:blank"
  ], { stdio: "ignore" });

  const version = await waitForEndpoint(`http://127.0.0.1:${PORT}/json/version`);
  const newTarget = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: "PUT" })).json();
  const ws = new WebSocket(newTarget.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener("open", resolve, { once: true });
    ws.addEventListener("error", reject, { once: true });
  });

  let sequence = 0;
  const pending = new Map();
  const consoleMessages = [];
  const exceptions = [];
  ws.addEventListener("message", (event) => {
    const message = JSON.parse(event.data);
    if (message.id) {
      const handler = pending.get(message.id);
      if (handler) {
        pending.delete(message.id);
        if (message.error) handler.reject(new Error(JSON.stringify(message.error)));
        else handler.resolve(message.result);
      }
      return;
    }
    if (message.method === "Runtime.consoleAPICalled") {
      consoleMessages.push(message.params.type + ": " + message.params.args.map((arg) => arg.value ?? arg.description ?? "").join(" "));
    } else if (message.method === "Runtime.exceptionThrown") {
      exceptions.push(message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text);
    } else if (message.method === "Log.entryAdded") {
      const e = message.params.entry;
      if (e.level === "error" || e.level === "warning") consoleMessages.push("log/" + e.level + ": " + e.text + " " + (e.url || ""));
    }
  });
  function send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = ++sequence;
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async function evaluate(expression) {
    const result = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
    return result.result.value;
  }
  async function screenshot(name) {
    const shot = await send("Page.captureScreenshot", { format: "png", fromSurface: true });
    const target = path.join(OUT, name);
    fs.writeFileSync(target, Buffer.from(shot.data, "base64"));
    console.log("screenshot", name, fs.statSync(target).size);
  }
  async function setViewport(width, height, mobile = false) {
    await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile });
  }
  async function wait(ms) { await sleep(ms); }

  await send("Page.enable");
  await send("Runtime.enable");
  await send("Log.enable");
  await send("Network.enable");
  await setViewport(1440, 1000);
  await send("Page.navigate", { url: BASE });
  await wait(3200);

  const snapshot = await evaluate(`JSON.stringify({
    title: document.title,
    readyState: document.readyState,
    bodyHeight: document.body.scrollHeight,
    viewport: [innerWidth, innerHeight],
    heroOpacity: getComputedStyle(document.querySelector('.hero__title')).opacity,
    revealVisible: [...document.querySelectorAll('[data-reveal]')].filter(e => e.classList.contains('is-visible')).length,
    revealTotal: document.querySelectorAll('[data-reveal]').length,
    cardsVisible: [...document.querySelectorAll('.product-card')].filter(e => e.classList.contains('is-visible')).length,
    heroFade: getComputedStyle(document.querySelector('.hero__photo')).opacity,
    fonts: document.fonts.status,
    headerWidth: document.querySelector('.site-header').getBoundingClientRect().width,
    scrollWidth: document.documentElement.scrollWidth
  })`);
  console.log("SNAPSHOT", snapshot);
  await screenshot("desktop-hero.png");

  // Capture each major section at a readable desktop viewport.
  const offsets = await evaluate(`JSON.stringify([...document.querySelectorAll('main > section')].map(s => ({id:s.id, top: Math.round(s.getBoundingClientRect().top + scrollY), height: Math.round(s.getBoundingClientRect().height)})))`);
  console.log("SECTIONS", offsets);
  const sections = JSON.parse(offsets);
  for (const section of sections) {
    if (section.id === "home") continue;
    await evaluate(`window.scrollTo(0, ${section.top + 10}); true`);
    await wait(900);
    await screenshot(`desktop-${section.id}.png`);
  }

  // Full-page render for layout review.
  await evaluate("window.scrollTo(0, 0); true");
  await wait(300);
  const metrics = await send("Page.getLayoutMetrics");
  const fullHeight = Math.min(Math.ceil(metrics.cssContentSize.height), 14000);
  await setViewport(1440, fullHeight);
  await wait(700);
  await evaluate("window.scrollTo(0, 0); true");
  await wait(200);
  await screenshot("desktop-full.png");

  console.log("CONSOLE", JSON.stringify(consoleMessages, null, 2));
  console.log("EXCEPTIONS", JSON.stringify(exceptions, null, 2));

  await fetch(`http://127.0.0.1:${PORT}/json/close/${newTarget.id}`).catch(() => {});
  ws.close();
  chrome.kill();
  await sleep(300);
  try { fs.rmSync(profile, { recursive: true, force: true }); } catch (_) {}
}

main().catch((error) => { console.error(error); process.exit(1); });
