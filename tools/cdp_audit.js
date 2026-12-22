/* Interaction + responsive audit using headless Chrome (DevTools protocol). */
const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");
const os = require("os");

const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const BASE = "http://127.0.0.1:8787/";
const ROOT = path.resolve(__dirname, "..");
const OUT = path.join(ROOT, "_review");
const DOWNLOADS = path.join(OUT, "downloads");
const PORT = 9334;
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(DOWNLOADS, { recursive: true });
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitForEndpoint(url, tries = 80) {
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
  const profile = path.join(os.tmpdir(), "weijie-audit-" + Date.now());
  const chrome = spawn(CHROME, [
    "--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run",
    "--no-default-browser-check", "--disable-extensions", "--disable-background-networking",
    "--remote-debugging-port=" + PORT, "--user-data-dir=" + profile, "about:blank"
  ], { stdio: "ignore" });

  const version = await waitForEndpoint(`http://127.0.0.1:${PORT}/json/version`);
  const target = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: "PUT" })).json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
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
      if (!handler) return;
      pending.delete(message.id);
      if (message.error) handler.reject(new Error(JSON.stringify(message.error)));
      else handler.resolve(message.result);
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
  async function wait(ms) { await sleep(ms); }
  async function screenshot(name, format = "png") {
    const params = { format, fromSurface: true };
    if (format === "jpeg") params.quality = 86;
    const shot = await send("Page.captureScreenshot", params);
    const target = path.join(OUT, name);
    fs.writeFileSync(target, Buffer.from(shot.data, "base64"));
    console.log("screenshot", name, fs.statSync(target).size);
  }
  async function setViewport(width, height, mobile = false) {
    await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile });
  }
  async function load(width, height, mobile = false) {
    await setViewport(width, height, mobile);
    await send("Page.navigate", { url: BASE + "?audit=" + Date.now() });
    await wait(2400);
  }
  async function fullScreenshot(name) {
    await evaluate(`(() => {
      const style = document.createElement('style');
      style.id = 'audit-static-style';
      style.textContent = '*,*::before,*::after{animation:none!important;transition:none!important}.js [data-reveal],.js .product-card{opacity:1!important;transform:none!important}.hero__parallax{opacity:1!important;animation:none!important}.hero__canvas{display:none!important}.ticker__track{animation:none!important}';
      document.head.appendChild(style);
      document.querySelectorAll('[data-reveal], .product-card').forEach(e => e.classList.add('is-visible'));
      document.querySelectorAll('img').forEach(img => { img.loading = 'eager'; });
      window.scrollTo(0, 0);
      return true;
    })()`);
    await wait(900);
    await evaluate("Promise.all([...document.images].map(img => img.decode().catch(() => {}))).then(() => true)");
    await wait(250);
    const metrics = await send("Page.getLayoutMetrics");
    const width = metrics.cssContentSize.width;
    const height = metrics.cssContentSize.height;
    const shot = await send("Page.captureScreenshot", {
      format: "jpeg", quality: 84, captureBeyondViewport: true, fromSurface: true,
      clip: { x: 0, y: 0, width, height: Math.ceil(height), scale: 1 }
    });
    const target = path.join(OUT, name);
    fs.writeFileSync(target, Buffer.from(shot.data, "base64"));
    console.log("fullScreenshot", name, fs.statSync(target).size, Math.round(width) + "x" + Math.round(height));
    await evaluate("(() => { const s = document.querySelector('#audit-static-style'); if (s) s.remove(); return true; })()");
  }
  async function scrollToElement(selector, extra = 0) {
    await evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; const top = el.getBoundingClientRect().top + scrollY + (${extra}); window.scrollTo(0, Math.max(0, top)); return true; })()`);
    await wait(1400);
  }
  async function scrollToNumber(y) {
    await evaluate(`window.scrollTo(0, ${Math.round(y)}); true`);
    await wait(1000);
  }
  async function clickReal(selector) {
    const point = JSON.parse(await evaluate(`JSON.stringify((() => { const r = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })())`));
    await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: point.x, y: point.y });
    await send("Input.dispatchMouseEvent", { type: "mousePressed", x: point.x, y: point.y, button: "left", clickCount: 1 });
    await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: point.x, y: point.y, button: "left", clickCount: 1 });
  }
  async function state(extra = "") {
    const raw = await evaluate(`JSON.stringify((() => { ${extra}; return {
      inner: [innerWidth, innerHeight], scrollY: Math.round(scrollY), scrollWidth: document.documentElement.scrollWidth,
      bodyHeight: document.body.scrollHeight, scrollbar: innerWidth - document.documentElement.clientWidth,
      revealVisible: [...document.querySelectorAll('[data-reveal]')].filter(e => e.classList.contains('is-visible')).length,
      cardsVisible: [...document.querySelectorAll('.product-card')].filter(e => e.classList.contains('is-visible') && !e.hidden).length
    }; })())`);
    return JSON.parse(raw);
  }

  const results = {};
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Log.enable");
  await send("Network.enable");
  try {
    await send("Browser.grantPermissions", { origin: "http://127.0.0.1:8787", permissions: ["clipboardReadWrite", "clipboardSanitizedWrite"] });
    await send("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: DOWNLOADS });
  } catch (error) { console.log("permission setup", error.message); }

  // ------------------------------- desktop -------------------------------
  await load(1440, 1000);
  results.desktopState = await state();
  results.contactConfig = JSON.parse(await evaluate(`JSON.stringify({
    wechat: document.querySelector('[data-contact="wechat"]').textContent.trim(),
    wechatCopyButton: Boolean(document.querySelector('[data-contact="wechat"] [data-copy-wechat]')),
    email: document.querySelector('[data-contact="email"]').textContent.trim(),
    emailHref: document.querySelector('[data-contact="email"] a')?.getAttribute('href'),
    hint: document.querySelector('.contact__hint').textContent.trim(),
    hintHidden: document.querySelector('.contact__hint').hidden
  })`));
  await screenshot("desktop-hero.png");
  await fullScreenshot("desktop-full.jpg");

  // Gallery lower row and closing section strips.
  await scrollToElement("#gallery", 690);
  await screenshot("desktop-products-lower.png");
  await scrollToElement(".manifesto", -110);
  await screenshot("desktop-manifesto.png");
  await scrollToNumber(99999);
  await wait(500);
  await screenshot("desktop-footer.png");
  await scrollToElement("#contact", 0);
  await screenshot("desktop-contact.png");

  // Filter interaction.
  await scrollToElement("#products", 250);
  await evaluate(`document.querySelector('[data-filter="elastic"]').click(); true`);
  await wait(850);
  results.filterElastic = JSON.parse(await evaluate(`JSON.stringify({
    active: document.querySelector('.filter-btn.is-active').dataset.filter,
    shown: [...document.querySelectorAll('.product-card')].filter(c => !c.hidden).map(c => c.dataset.productId || c.querySelector('[data-product-open]').dataset.productOpen),
    count: document.querySelector('#visible-count').textContent,
    galleryFiltered: document.querySelector('#gallery').classList.contains('is-filtered')
  })`));
  await screenshot("desktop-filter-elastic.png");
  await evaluate(`document.querySelector('[data-filter="all"]').click(); true`);
  await wait(500);

  // Lightbox + next + inquire prefill.
  await scrollToElement("#products", 300);
  await evaluate(`document.querySelector('[data-product-open="p01"]').click(); true`);
  await wait(700);
  results.lightboxOpen = JSON.parse(await evaluate(`JSON.stringify({
    open: document.querySelector('#product-dialog').open,
    title: document.querySelector('#lightbox-title').textContent,
    image: document.querySelector('#lightbox-image').getAttribute('src'),
    points: document.querySelectorAll('#lightbox-points li').length,
    bodyLocked: document.body.classList.contains('modal-open')
  })`));
  await screenshot("desktop-lightbox.png");
  await evaluate(`document.querySelector('#lightbox-next').click(); true`);
  await wait(450);
  results.lightboxNext = JSON.parse(await evaluate(`JSON.stringify({
    title: document.querySelector('#lightbox-title').textContent,
    pos: document.querySelector('#lightbox-pos').textContent,
    image: document.querySelector('#lightbox-image').getAttribute('src')
  })`));
  await evaluate(`document.querySelector('#lightbox-inquire').click(); true`);
  await wait(1400);
  results.inquirePrefill = JSON.parse(await evaluate(`JSON.stringify({
    dialogOpen: document.querySelector('#product-dialog').open,
    category: document.querySelector('#rfq-category').value,
    requirements: document.querySelector('#rfq-requirements').value,
    active: document.activeElement.id,
    contactTop: Math.round(document.querySelector('#contact').getBoundingClientRect().top)
  })`));

  // Form validation and generation.
  await evaluate(`document.querySelector('#rfq-submit-missing') || document.querySelector('#rfq-form button[type="submit"]').click(); true`);
  await wait(600);
  results.validation = JSON.parse(await evaluate(`JSON.stringify({
    active: document.activeElement.id,
    invalidCount: document.querySelectorAll('#rfq-form .field.has-error').length,
    nameMessage: document.querySelector('#err-name').textContent,
    consentMessage: document.querySelector('#err-consent').textContent
  })`));
  await evaluate(`(() => {
    const set = (id, value) => { const el = document.getElementById(id); el.value = value; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); };
    set('rfq-name', '测试客户'); set('rfq-contact', '13800000000'); set('rfq-company', '测试公司'); set('rfq-quantity', '500 件');
    set('rfq-requirements', '按图定制异形折弯件，材质 304 不锈钢，表面拉丝，先确认样品。');
    const cb = document.getElementById('rfq-consent'); cb.checked = true; cb.dispatchEvent(new Event('change', { bubbles: true }));
    const dt = new DataTransfer(); dt.items.add(new File(['test'], '图纸-测试.pdf', { type: 'application/pdf' })); dt.items.add(new File(['test'], '产品实拍.jpg', { type: 'image/jpeg' }));
    const files = document.getElementById('rfq-files'); files.files = dt.files; files.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  })()`);
  await evaluate(`(() => {
    window.__mailtoHref = "";
    if (!window.__mailtoPatched) {
      const originalClick = HTMLAnchorElement.prototype.click;
      HTMLAnchorElement.prototype.click = function () {
        if (this.id === "rfq-mailto") { window.__mailtoHref = this.href; return; }
        return originalClick.apply(this, arguments);
      };
      window.__mailtoPatched = true;
    }
    return true;
  })()`);
  await wait(200);
  await evaluate(`document.querySelector('#rfq-form button[type="submit"]').click(); true`);
  await wait(700);
  results.rfqGenerated = JSON.parse(await evaluate(`JSON.stringify((() => {
    const mailto = window.__mailtoHref || "";
    const parts = mailto.split("?");
    const params = new URLSearchParams(parts[1] || "");
    return {
      dialogOpen: document.querySelector('#rfq-dialog').open,
      resultTitle: document.querySelector('#rfq-result-title').textContent,
      resultKicker: document.querySelector('#rfq-result-kicker').textContent,
      resultIntro: document.querySelector('#rfq-result-intro').textContent,
      preview: document.querySelector('#rfq-preview').textContent,
      bodyLocked: document.body.classList.contains('modal-open'),
      errorCount: document.querySelectorAll('#rfq-form .field.has-error').length,
      fileChips: [...document.querySelectorAll('#file-list li span')].map(e => e.textContent),
      mailtoHref: mailto,
      mailtoAddress: parts[0],
      mailtoSubject: params.get("subject"),
      mailtoBodyHasName: (params.get("body") || "").includes("测试客户"),
      mailtoBodyHasFiles: (params.get("body") || "").includes("图纸-测试.pdf"),
      mailtoLinkVisible: !document.querySelector('#rfq-mailto').hidden
    };
  })())`));
  results.rfqGenerated.mailtoHref = results.rfqGenerated.mailtoHref.slice(0, 220);
  await screenshot("desktop-rfq-result.png");

  await send("Page.bringToFront");
  await evaluate(`document.querySelector('#rfq-copy').scrollIntoView({ block: 'center' }); true`);
  await wait(250);
  const copyPoint = JSON.parse(await evaluate(`JSON.stringify((() => { const r = document.querySelector('#rfq-copy').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })())`));
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: copyPoint.x, y: copyPoint.y });
  await send("Input.dispatchMouseEvent", { type: "mousePressed", x: copyPoint.x, y: copyPoint.y, button: "left", clickCount: 1 });
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: copyPoint.x, y: copyPoint.y, button: "left", clickCount: 1 });
  await wait(500);
  results.copyResult = JSON.parse(await evaluate(`JSON.stringify({ label: document.querySelector('#rfq-copy span').textContent, status: document.querySelector('#rfq-copy-status').textContent })`));
  let clipboardText = "";
  try { clipboardText = await evaluate("navigator.clipboard.readText()"); } catch (error) { clipboardText = "READ_ERROR: " + error.message; }
  results.clipboardStartsCorrectly = String(clipboardText).startsWith("【东莞市伟杰五金配件厂");
  results.clipboardLength = String(clipboardText).length;
  await evaluate(`document.querySelector('#rfq-download').click(); true`);
  await wait(1000);
  results.downloadedFiles = fs.readdirSync(DOWNLOADS);

  await evaluate(`document.querySelector('#rfq-dialog [data-dialog-close]').click(); true`);
  await wait(400);
  results.afterResultClose = JSON.parse(await evaluate(`JSON.stringify({ open: document.querySelector('#rfq-dialog').open, bodyLocked: document.body.classList.contains('modal-open') })`));
  await evaluate(`document.querySelector('[data-contact="wechat"] [data-copy-wechat]').scrollIntoView({ block: 'center' }); true`);
  await wait(500);
  await clickReal('[data-contact="wechat"] [data-copy-wechat]');
  await wait(350);
  let wechatClipboard = "";
  try { wechatClipboard = await evaluate("navigator.clipboard.readText()"); } catch (error) { wechatClipboard = "READ_ERROR"; }
  results.wechatCopy = JSON.parse(await evaluate(`JSON.stringify({ label: document.querySelector('[data-contact="wechat"] [data-copy-wechat] small').textContent, clipboard: ${JSON.stringify(wechatClipboard)} })`));

  // -------------------------------- mobile --------------------------------
  await load(390, 844, true);
  results.mobileState = await state();
  await screenshot("mobile-hero.png");
  await fullScreenshot("mobile-full.jpg");
  await scrollToElement("#products", 0);
  await screenshot("mobile-products.png");
  await scrollToElement("#gallery", 160);
  await screenshot("mobile-products-cards.png");
  await evaluate(`document.querySelector('[data-product-open="p03"]').click(); true`);
  await wait(650);
  results.mobileLightbox = JSON.parse(await evaluate(`JSON.stringify({ open: document.querySelector('#product-dialog').open, title: document.querySelector('#lightbox-title').textContent, width: Math.round(document.querySelector('#product-dialog').getBoundingClientRect().width), innerHeight: innerHeight })`));
  await screenshot("mobile-lightbox.png");
  await evaluate(`document.querySelector('[data-product-close]').click(); true`);
  await wait(300);
  await scrollToElement("#capability", 0);
  await screenshot("mobile-capability.png");
  await scrollToElement(".manifesto", -110);
  await screenshot("mobile-manifesto.png");
  await scrollToElement("#process", 0);
  await screenshot("mobile-process.png");
  await scrollToElement("#contact", 0);
  await screenshot("mobile-contact.png");
  await scrollToElement(".rfq-card", 10);
  await screenshot("mobile-form.png");
  await evaluate(`(() => {
    window.__mailtoHref = "";
    if (!window.__mailtoPatched) {
      const originalClick = HTMLAnchorElement.prototype.click;
      HTMLAnchorElement.prototype.click = function () {
        if (this.id === "rfq-mailto") { window.__mailtoHref = this.href; return; }
        return originalClick.apply(this, arguments);
      };
      window.__mailtoPatched = true;
    }
    const set = (id, value) => { const el = document.getElementById(id); el.value = value; el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true })); };
    set("rfq-name", "手机端测试"); set("rfq-contact", "微信同号"); set("rfq-requirements", "想咨询一个异形折弯件，数量先按 100 件估算。"); set("rfq-category", "钣金支架");
    const cb = document.getElementById("rfq-consent"); cb.checked = true; cb.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  })()`);
  await wait(200);
  await evaluate(`document.querySelector('#rfq-form button[type="submit"]').click(); true`);
  await wait(700);
  results.mobileRfqGenerated = JSON.parse(await evaluate(`JSON.stringify((() => {
    const dialog = document.querySelector("#rfq-dialog");
    const rect = dialog.getBoundingClientRect();
    return {
      open: dialog.open, width: Math.round(rect.width), height: Math.round(rect.height), innerHeight,
      scrollable: dialog.scrollHeight > dialog.clientHeight + 1,
      mailtoStartsCorrectly: (window.__mailtoHref || "").startsWith("mailto:1639123799@qq.com?"),
      title: document.querySelector("#rfq-result-title").textContent
    };
  })())`));
  await screenshot("mobile-rfq-result.png");
  await evaluate(`document.querySelector('#rfq-dialog [data-dialog-close]').click(); true`);
  await wait(250);

  // Mobile menu.
  await evaluate(`window.scrollTo(0, 0); true`);
  await wait(400);
  await clickReal("[data-menu-toggle]");
  await wait(600);
  results.mobileMenu = JSON.parse(await evaluate(`JSON.stringify({ open: document.querySelector('#mobile-menu').open, expanded: document.querySelector('[data-menu-toggle]').getAttribute('aria-expanded'), bodyLocked: document.body.classList.contains('modal-open') })`));
  await screenshot("mobile-menu.png");
  await clickReal('.mobile-menu__nav a[href="#products"]');
  await wait(1700);
  results.mobileMenuAfterNav = JSON.parse(await evaluate(`JSON.stringify({ open: document.querySelector('#mobile-menu').open, expanded: document.querySelector('[data-menu-toggle]').getAttribute('aria-expanded'), productsTop: Math.round(document.querySelector('#products').getBoundingClientRect().top), hash: location.hash, scrollY: Math.round(scrollY) })`));

  // -------------------------------- tablet --------------------------------
  await load(820, 1100, true);
  results.tabletState = await state();
  await screenshot("tablet-hero.png");
  await scrollToElement("#products", 0);
  await screenshot("tablet-products.png");
  await scrollToElement("#gallery", 560);
  await screenshot("tablet-products-lower.png");
  await scrollToElement("#contact", 0);
  await screenshot("tablet-contact.png");
  await fullScreenshot("tablet-full.jpg");

  results.consoleMessages = consoleMessages;
  results.exceptions = exceptions;
  fs.writeFileSync(path.join(OUT, "audit-results.json"), JSON.stringify(results, null, 2));
  console.log("AUDIT_RESULTS", JSON.stringify({
    desktopState: results.desktopState, contactConfig: results.contactConfig, filterElastic: results.filterElastic,
    lightboxOpen: results.lightboxOpen, lightboxNext: results.lightboxNext, inquirePrefill: results.inquirePrefill,
    validation: results.validation, rfqDialogOpen: results.rfqGenerated.dialogOpen,
    errorCount: results.rfqGenerated.errorCount, fileChips: results.rfqGenerated.fileChips,
    copyResult: results.copyResult, clipboardStartsCorrectly: results.clipboardStartsCorrectly,
    downloadedFiles: results.downloadedFiles, afterResultClose: results.afterResultClose,
    mailtoAddress: results.rfqGenerated.mailtoAddress, mailtoSubject: results.rfqGenerated.mailtoSubject,
    mailtoBodyHasName: results.rfqGenerated.mailtoBodyHasName, mailtoBodyHasFiles: results.rfqGenerated.mailtoBodyHasFiles,
    mailtoLinkVisible: results.rfqGenerated.mailtoLinkVisible, wechatCopy: results.wechatCopy,
    mobileRfqGenerated: results.mobileRfqGenerated,
    mobileState: results.mobileState, mobileLightbox: results.mobileLightbox, mobileMenu: results.mobileMenu,
    mobileMenuAfterNav: results.mobileMenuAfterNav, tabletState: results.tabletState,
    consoleMessages: results.consoleMessages, exceptions: results.exceptions
  }, null, 2));

  await fetch(`http://127.0.0.1:${PORT}/json/close/${target.id}`).catch(() => {});
  ws.close();
  chrome.kill();
  await sleep(300);
  try { fs.rmSync(profile, { recursive: true, force: true }); } catch (_) {}
}

main().catch((error) => { console.error(error); process.exit(1); });
