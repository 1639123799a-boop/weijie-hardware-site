/* ==========================================================================
   Weijie Hardware Factory — front-end interactions
   No dependencies. Data lives in the page; contact details in config.js.
   ========================================================================== */
(function () {
  "use strict";

  var CONFIG = Object.assign(
    { phone: "", wechat: "", email: "", city: "广东省东莞市", address: "", icp: "" },
    window.WEIJIE_CONFIG || {}
  );
  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function $(selector, scope) { return (scope || document).querySelector(selector); }
  function $$(selector, scope) { return Array.prototype.slice.call((scope || document).querySelectorAll(selector)); }
  function pad(number) { return String(number).padStart(2, "0"); }
  function clamp(value, min, max) { return Math.min(max, Math.max(min, value)); }
  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (char) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char];
    });
  }
  function syncBodyLock() {
    document.body.classList.toggle("modal-open", Boolean(document.querySelector("dialog[open]")));
  }
  function fallbackCopy(text, host) {
    var area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.left = "-9999px";
    area.style.top = "0";
    // Keep the temporary textarea inside an open dialog: everything behind a
    // modal dialog is inert and cannot be selected by execCommand("copy").
    (host || document.body).appendChild(area);
    area.focus();
    area.select();
    var copied = false;
    try { copied = document.execCommand("copy"); } catch (error) { copied = false; }
    area.remove();
    return copied;
  }
  function copyText(text, host) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).then(function () { return true; }).catch(function () { return fallbackCopy(text, host); });
    }
    return Promise.resolve(fallbackCopy(text, host));
  }

  var PRODUCT_ORDER = ["p01", "p02", "p03", "p04", "p05", "p06"];
  var PRODUCTS = {
    p01: {
      index: "01",
      title: "异形折弯件",
      label: "折弯成型 / BENT PROFILE",
      image: "assets/images/products/p01.jpg",
      width: 1180,
      height: 1023,
      alt: "异形折弯件工厂实拍：一侧为连续波浪折弯，两条直臂向右延伸",
      description: "一条轮廓上连续完成多段波浪折弯，再延伸出两条直臂。异形结构如何排布，是这件产品最值得看的地方。",
      points: [
        "波浪段与两条直臂一体相连，轮廓走向是主要看点。",
        "可围绕臂长、折弯角度、截面和对称度沟通定制。",
        "实物为自然光实拍，材质与表面状态以最终确认为准。"
      ],
      selectCategory: "折弯成型"
    },
    p02: {
      index: "02",
      title: "U 形弹性卡件",
      label: "弹性卡件 / SPRING CLIP",
      image: "assets/images/products/p02.jpg",
      width: 920,
      height: 1205,
      alt: "U 形弹性卡件工厂实拍，银色金属 U 形轮廓，末端有方形孔位",
      description: "近似 U 形的大开口结构，两侧末端各留一个方孔。看似简单，开口尺寸、两臂对称和回弹控制才是沟通重点。",
      points: [
        "大开口 U 形轮廓，末端带两个方形定位 / 卡接孔。",
        "建议重点沟通开口尺寸、两臂对称度、弹力与回弹。",
        "适用于夹持、卡接或固定类结构，具体用法按实际装配确认。"
      ],
      selectCategory: "弹性卡件"
    },
    p03: {
      index: "03",
      title: "弧形多孔连接片",
      label: "冲压件 / PERFORATED STRIP",
      image: "assets/images/products/p03.jpg",
      width: 680,
      height: 660,
      alt: "弧形多孔连接片工厂实拍，银色弧形金属片上排布多个圆形通孔",
      description: "在弧形片体上排布多枚通孔，端部再做翻折。孔位、弧高和折耳角度，决定了它能否顺利装到对应位置上。",
      points: [
        "弧形片体上规则排布多个通孔，端部带折耳。",
        "重点沟通弧高、孔径、孔距、弧度一致性与端部角度。",
        "适合连接、定位、包覆类结构，按实际图样评估。"
      ],
      selectCategory: "冲压件"
    },
    p04: {
      index: "04",
      title: "折弯弹片",
      label: "弹性卡件 / FOLDED SPRING",
      image: "assets/images/products/p04.jpg",
      width: 580,
      height: 740,
      alt: "折弯弹片工厂实拍，光亮的双片对折式金属弹片，两端各有一个安装圆孔",
      description: "两片金属对折出弹性间隙，外观看似轻巧，实际要兼顾夹持手感、安装孔位和表面处理。",
      points: [
        "双片对合式弹性结构，外侧两端各带一个安装孔。",
        "重点沟通弹力、开口间隙、孔位与表面光洁度。",
        "适合夹持、卡接类应用，具体结构需结合装配确认。"
      ],
      selectCategory: "弹性卡件"
    },
    p05: {
      index: "05",
      title: "异形钣金支架",
      label: "钣金支架 / SHEET-METAL BRACKET",
      image: "assets/images/products/p05.jpg",
      width: 1100,
      height: 854,
      alt: "异形钣金支架工厂实拍，不规则金属板件局部覆绿色保护膜，带安装孔、缺口和折耳",
      description: "非对称轮廓，板面上分布安装孔、缺口和折耳，局部还覆着绿色保护膜。它更像是把一个安装想法，直接折进了一块板里。",
      points: [
        "非对称板形轮廓，集成安装孔、边缘缺口与小折耳。",
        "绿色为拍摄时的保护膜状态，交付表面可按需沟通。",
        "重点沟通孔位、折耳角度、平面度以及与配合件的装配关系。"
      ],
      selectCategory: "钣金支架"
    },
    p06: {
      index: "06",
      title: "黑色四孔合页",
      label: "合页 / HINGE",
      image: "assets/images/products/p06.jpg",
      width: 1060,
      height: 960,
      alt: "黑色四孔合页工厂实拍，两片黑色页板由卷边铰链连接，页板上共有四个圆形安装孔",
      description: "两片页板由卷边铰链连接，共四个安装孔位，表面为黑色。开合顺滑与否，往往藏在轴隙和卷边的细节里。",
      points: [
        "两片式合页结构，共四个安装孔，黑色外观。",
        "重点沟通展开尺寸、孔位、轴隙、开合角度与松紧手感。",
        "适合箱体、盖板、门板类连接场景，按图样评估。"
      ],
      selectCategory: "合页"
    }
  };

  /* ----------------------------- contact config ---------------------------- */
  function initContact() {
    var phone = String(CONFIG.phone || "").trim();
    var wechat = String(CONFIG.wechat || "").trim();
    var email = String(CONFIG.email || "").trim();
    var address = String(CONFIG.address || "").trim();
    var city = String(CONFIG.city || "").trim();
    var placeholder = function (text) { return '<span class="is-placeholder">' + escapeHtml(text) + "</span>"; };
    function assign(key, html) {
      $$('[data-contact="' + key + '"]').forEach(function (element) { element.innerHTML = html; });
    }

    if (phone) {
      var phoneHref = phone.replace(/[^\d+]/g, "");
      assign("phone", '<a href="tel:' + escapeHtml(phoneHref) + '">' + escapeHtml(phone) + "</a>");
    } else {
      assign("phone", placeholder("待补充"));
    }
    assign("wechat", wechat
      ? '<button type="button" class="wechat-copy" data-copy-wechat="' + escapeHtml(wechat) + '" aria-label="复制微信号 ' + escapeHtml(wechat) + '"><span>' + escapeHtml(wechat) + '</span><small>复制</small></button>'
      : placeholder("待补充"));
    if (email) {
      assign("email", '<a href="mailto:' + escapeHtml(email) + '">' + escapeHtml(email) + "</a>");
    } else {
      assign("email", placeholder("待补充"));
    }
    if (address) {
      assign("address", escapeHtml(address));
    } else {
      assign("address", placeholder((city ? city + " · " : "") + "详细地址待补充"));
    }

    if (wechat) {
      $$("[data-copy-wechat]").forEach(function (button) { button.setAttribute("data-copy-wechat", wechat); });
      $$("[data-wechat-text]").forEach(function (element) { element.textContent = wechat; });
    }
    $$("[data-wechat-block]").forEach(function (element) { element.hidden = !wechat; });

    var missing = [];
    if (!phone) missing.push("电话");
    if (!wechat) missing.push("微信号");
    if (!email) missing.push("邮箱");
    if (!address) missing.push("详细地址");
    var hint = $(".contact__hint");
    if (hint) {
      if (!missing.length) hint.hidden = true;
      else {
        var hintLabel = $("[data-missing-contact]", hint);
        if (hintLabel) hintLabel.textContent = missing.join("、") + "待补充。";
        hint.hidden = false;
      }
    }

    document.addEventListener("click", function (event) {
      var button = event.target.closest("[data-copy-wechat]");
      if (!button) return;
      var account = button.getAttribute("data-copy-wechat");
      if (!account) return;
      var label = button.querySelector("small");
      var original = label ? label.textContent : "";
      copyText(account, button.closest("dialog") || document.body).then(function (ok) {
        if (!label) return;
        label.textContent = ok ? "已复制" : "复制失败";
        button.classList.toggle("is-copied", ok);
        window.setTimeout(function () {
          label.textContent = original;
          button.classList.remove("is-copied");
        }, 1800);
      });
    });

    var icp = String(CONFIG.icp || "").trim();
    var icpLink = $("#icp-link");
    if (icp && icpLink) {
      icpLink.hidden = false;
      icpLink.textContent = icp;
      icpLink.href = "https://beian.miit.gov.cn/";
    }

    var year = $("#current-year");
    if (year) year.textContent = String(new Date().getFullYear());
  }

  /* --------------------------------- header -------------------------------- */
  function initHeader() {
    var header = $("#site-header");
    var processTrack = $("#process-track");
    if (!header) return;
    var ticking = false;

    function update() {
      var y = window.scrollY || window.pageYOffset || 0;
      header.classList.toggle("is-scrolled", y > 22);
      var maxScroll = document.documentElement.scrollHeight - window.innerHeight;
      var progress = maxScroll > 0 ? clamp(y / maxScroll, 0, 1) : 0;
      header.style.setProperty("--scroll-progress", progress.toFixed(4));

      if (processTrack) {
        var rect = processTrack.getBoundingClientRect();
        var start = window.innerHeight * 0.86;
        var distance = rect.height + window.innerHeight * 0.36;
        var lineProgress = clamp((start - rect.top) / Math.max(distance, 1), 0, 1);
        processTrack.style.setProperty("--process-progress", lineProgress.toFixed(3));
      }
      ticking = false;
    }
    function requestUpdate() {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(update);
    }
    window.addEventListener("scroll", requestUpdate, { passive: true });
    window.addEventListener("resize", requestUpdate, { passive: true });
    update();
  }

  function initScrollSpy() {
    var links = $$(".nav__link");
    var sections = $$("main section[id]");
    if (!links.length || !sections.length || !("IntersectionObserver" in window)) return;
    var spy = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        var target = "#" + entry.target.id;
        links.forEach(function (link) {
          var current = link.getAttribute("href") === target;
          link.classList.toggle("is-current", current);
          if (current) link.setAttribute("aria-current", "location");
          else link.removeAttribute("aria-current");
        });
      });
    }, { rootMargin: "-38% 0px -58% 0px", threshold: 0 });
    sections.forEach(function (section) { spy.observe(section); });
  }

  /* ------------------------------ mobile menu ------------------------------ */
  function initMenu() {
    var menu = $("#mobile-menu");
    var toggle = $("[data-menu-toggle]");
    if (!menu || !toggle) return;

    function setExpanded(open) {
      toggle.setAttribute("aria-expanded", String(open));
      toggle.setAttribute("aria-label", open ? "关闭导航菜单" : "打开导航菜单");
    }
    function openMenu() {
      if (menu.open) return;
      menu.showModal();
      setExpanded(true);
      syncBodyLock();
    }
    function closeMenu() {
      if (menu.open) menu.close();
      // Unlock the page before the link's default anchor navigation runs;
      // the native close event can arrive after that navigation attempt.
      setExpanded(false);
      syncBodyLock();
    }
    toggle.addEventListener("click", function () {
      if (menu.open) closeMenu();
      else openMenu();
    });
    $$("[data-menu-close]", menu).forEach(function (element) {
      element.addEventListener("click", closeMenu);
    });
    menu.addEventListener("close", function () {
      setExpanded(false);
      syncBodyLock();
    });
    menu.addEventListener("click", function (event) {
      if (event.target === menu) closeMenu();
    });
    window.addEventListener("resize", function () {
      if (window.innerWidth > 1050 && menu.open) closeMenu();
    }, { passive: true });
  }

  /* ------------------------------ hero motion ------------------------------ */
  function initHeroMotion() {
    var hero = $("#home");
    var stage = $("#hero-stage");
    var canvas = $("#hero-canvas");
    if (!hero) return;

    if (stage && !reduceMotion) {
      var items = $$(".hero__parallax", stage);
      var targetX = 0, targetY = 0, currentX = 0, currentY = 0, parallaxFrame = null;
      function paintParallax() {
        items.forEach(function (item) {
          var depth = parseFloat(item.getAttribute("data-depth") || "0");
          item.style.setProperty("--tx", (currentX * 24 * depth).toFixed(2) + "px");
          item.style.setProperty("--ty", (currentY * 18 * depth).toFixed(2) + "px");
        });
      }
      function stepParallax() {
        parallaxFrame = null;
        currentX += (targetX - currentX) * 0.085;
        currentY += (targetY - currentY) * 0.085;
        if (Math.abs(targetX - currentX) + Math.abs(targetY - currentY) < 0.002) {
          currentX = targetX;
          currentY = targetY;
          paintParallax();
          return;
        }
        paintParallax();
        parallaxFrame = window.requestAnimationFrame(stepParallax);
      }
      function queueParallax() {
        if (parallaxFrame === null) parallaxFrame = window.requestAnimationFrame(stepParallax);
      }
      stage.addEventListener("pointermove", function (event) {
        if (event.pointerType === "touch") return;
        var rect = stage.getBoundingClientRect();
        targetX = clamp((event.clientX - rect.left) / rect.width - 0.5, -0.7, 0.7);
        targetY = clamp((event.clientY - rect.top) / rect.height - 0.5, -0.7, 0.7);
        queueParallax();
      });
      stage.addEventListener("pointerleave", function () {
        targetX = 0;
        targetY = 0;
        queueParallax();
      });
    }

    if (!canvas) return;
    var ctx = canvas.getContext("2d");
    if (!ctx) return;
    var width = 0, height = 0, particles = [], rafId = null, isVisible = true;
    var colors = ["230,238,241", "146,166,176", "255,105,42"];
    var supportsPointer = Boolean(window.PointerEvent);
    var geometry = window.devicePixelRatio || 1;

    function resizeCanvas() {
      var rect = hero.getBoundingClientRect();
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      geometry = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * geometry);
      canvas.height = Math.round(height * geometry);
      canvas.style.width = width + "px";
      canvas.style.height = height + "px";
      ctx.setTransform(geometry, 0, 0, geometry, 0, 0);
      var count = supportsPointer ? clamp(Math.round(width * height / 24500), 18, 62) : 0;
      particles = [];
      for (var i = 0; i < count; i++) {
        var colorPick = Math.random();
        particles.push({
          x: Math.random() * width,
          y: Math.random() * height,
          vx: (Math.random() - 0.5) * 0.16,
          vy: (Math.random() - 0.5) * 0.16,
          r: Math.random() * 1.25 + 0.35,
          color: colors[colorPick < 0.15 ? 2 : colorPick < 0.42 ? 1 : 0],
          alpha: Math.random() * 0.3 + 0.14,
          phase: Math.random() * Math.PI * 2
        });
      }
    }

    function draw(timestamp) {
      ctx.clearRect(0, 0, width, height);
      var linkDistance = 105;
      var linkDistanceSq = linkDistance * linkDistance;
      for (var i = 0; i < particles.length; i++) {
        var p = particles[i];
        if (!reduceMotion) {
          p.x += p.vx;
          p.y += p.vy;
          if (p.x < -8) p.x = width + 8;
          if (p.x > width + 8) p.x = -8;
          if (p.y < -8) p.y = height + 8;
          if (p.y > height + 8) p.y = -8;
        }
        for (var j = i + 1; j < particles.length; j++) {
          var q = particles[j];
          var dx = p.x - q.x;
          var dy = p.y - q.y;
          var distanceSq = dx * dx + dy * dy;
          if (distanceSq < linkDistanceSq) {
            var lineAlpha = (1 - Math.sqrt(distanceSq) / linkDistance) * 0.12;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(q.x, q.y);
            ctx.strokeStyle = "rgba(172,194,204," + lineAlpha.toFixed(3) + ")";
            ctx.lineWidth = 0.65;
            ctx.stroke();
          }
        }
        var twinkle = reduceMotion ? 1 : 0.78 + 0.22 * Math.sin((timestamp || 0) / 1300 + p.phase);
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(" + p.color + "," + (p.alpha * twinkle).toFixed(3) + ")";
        ctx.fill();
      }
    }
    function loop(timestamp) {
      rafId = null;
      if (!isVisible || reduceMotion) return;
      draw(timestamp);
      rafId = window.requestAnimationFrame(loop);
    }
    function startLoop() {
      if (rafId !== null || reduceMotion || !isVisible) return;
      rafId = window.requestAnimationFrame(loop);
    }
    function stopLoop() {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      rafId = null;
    }

    resizeCanvas();
    draw(0);
    if (!reduceMotion) startLoop();
    var resizeTimer = null;
    window.addEventListener("resize", function () {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(function () {
        resizeCanvas();
        draw(0);
      }, 140);
    }, { passive: true });
    if ("IntersectionObserver" in window && !reduceMotion) {
      new IntersectionObserver(function (entries) {
        isVisible = entries[0].isIntersecting;
        if (isVisible) startLoop();
        else stopLoop();
      }, { threshold: 0.01 }).observe(hero);
    }
  }

  /* --------------------------------- reveal -------------------------------- */
  function initReveal() {
    var elements = $$("[data-reveal], .product-card");
    if (!elements.length) return;
    if (reduceMotion || !("IntersectionObserver" in window)) {
      elements.forEach(function (element) { element.classList.add("is-visible"); });
      return;
    }
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-visible");
        observer.unobserve(entry.target);
      });
    }, { threshold: 0.08, rootMargin: "0px 0px -5% 0px" });
    elements.forEach(function (element) { observer.observe(element); });
  }

  /* ------------------------------ product gallery -------------------------- */
  function initGallery() {
    var gallery = $("#gallery");
    if (!gallery) return;
    var cards = $$(".product-card", gallery);
    var buttons = $$(".filter-btn");
    var countLabel = $("#visible-count");
    var filterStatus = $("#filter-status");
    cards.forEach(function (card, index) { card.style.setProperty("--order", String(index)); });

    function applyFilter(filter) {
      var visible = 0;
      cards.forEach(function (card) {
        var show = filter === "all" || card.getAttribute("data-category") === filter;
        card.hidden = !show;
        if (show) {
          card.style.setProperty("--order", String(visible));
          card.classList.remove("is-visible");
          visible += 1;
        }
      });
      gallery.classList.toggle("is-filtered", filter !== "all");
      void gallery.offsetWidth;
      cards.forEach(function (card) {
        if (!card.hidden) card.classList.add("is-visible");
      });
      if (countLabel) countLabel.textContent = pad(visible);
      if (filterStatus) filterStatus.textContent = "已显示 " + visible + " 件实拍产品。";
    }

    buttons.forEach(function (button) {
      button.addEventListener("click", function () {
        if (button.classList.contains("is-active")) return;
        buttons.forEach(function (item) {
          var active = item === button;
          item.classList.toggle("is-active", active);
          item.setAttribute("aria-pressed", String(active));
        });
        applyFilter(button.getAttribute("data-filter"));
      });
    });
  }

  function initProductDialog() {
    var dialog = $("#product-dialog");
    if (!dialog) return;
    var currentId = "p01";
    var image = $("#lightbox-image");
    var points = $("#lightbox-points");
    var info = $(".lightbox__info", dialog);
    var indexEl = $("#lightbox-index");
    var categoryEl = $("#lightbox-category");
    var titleEl = $("#lightbox-title");
    var descEl = $("#lightbox-desc");
    var posEl = $("#lightbox-pos");
    function fill(id) {
      var product = PRODUCTS[id];
      if (!product) return;
      currentId = id;
      indexEl.textContent = "P." + product.index;
      categoryEl.textContent = product.label;
      titleEl.textContent = product.title;
      descEl.textContent = product.description;
      posEl.textContent = product.index;
      image.src = product.image;
      image.width = product.width;
      image.height = product.height;
      image.alt = product.alt;
      points.textContent = "";
      product.points.forEach(function (text) {
        var item = document.createElement("li");
        item.textContent = text;
        points.appendChild(item);
      });
      dialog.setAttribute("aria-label", product.title + " · 工厂实拍");
      if (info) info.scrollTop = 0;
    }
    function step(direction) {
      var index = PRODUCT_ORDER.indexOf(currentId);
      var next = PRODUCT_ORDER[(index + direction + PRODUCT_ORDER.length) % PRODUCT_ORDER.length];
      fill(next);
      if (!reduceMotion) {
        image.animate(
          [{ opacity: 0.25, transform: "translateY(5px)" }, { opacity: 1, transform: "translateY(0)" }],
          { duration: 380, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }
        );
      }
    }

    $$("[data-product-open]").forEach(function (trigger) {
      trigger.addEventListener("click", function (event) {
        event.preventDefault();
        fill(trigger.getAttribute("data-product-open"));
        dialog.showModal();
        syncBodyLock();
      });
    });
    $$("[data-product-close]", dialog).forEach(function (button) {
      button.addEventListener("click", function () { dialog.close(); });
    });
    dialog.addEventListener("click", function (event) {
      if (event.target === dialog) dialog.close();
    });
    dialog.addEventListener("close", syncBodyLock);
    $("#lightbox-prev").addEventListener("click", function () { step(-1); });
    $("#lightbox-next").addEventListener("click", function () { step(1); });
    dialog.addEventListener("keydown", function (event) {
      if (event.key === "ArrowLeft") { event.preventDefault(); step(-1); }
      if (event.key === "ArrowRight") { event.preventDefault(); step(1); }
    });
    $("#lightbox-inquire").addEventListener("click", function () {
      var product = PRODUCTS[currentId];
      var select = $("#rfq-category");
      var requirements = $("#rfq-requirements");
      dialog.close();
      syncBodyLock();
      if (select) {
        select.value = product.selectCategory;
        select.classList.remove("is-placeholder");
        select.dispatchEvent(new Event("change", { bubbles: true }));
      }
      if (requirements && !requirements.value.trim()) {
        requirements.value = "咨询产品：" + product.title + "（P." + product.index + "）\n请按图样沟通尺寸、材质、表面处理与数量。";
        requirements.dispatchEvent(new Event("input", { bubbles: true }));
      }
      $("#contact").scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
      window.setTimeout(function () {
        var nameInput = $("#rfq-name");
        if (nameInput) nameInput.focus({ preventScroll: true });
      }, reduceMotion ? 0 : 650);
    });
  }

  /* --------------------------------- rfq form ------------------------------ */
  function initRfqForm() {
    var form = $("#rfq-form");
    if (!form) return;
    var resultDialog = $("#rfq-dialog");
    var preview = $("#rfq-preview");
    var copyButton = $("#rfq-copy");
    var downloadButton = $("#rfq-download");
    var mailtoLink = $("#rfq-mailto");
    var submitButton = $("#rfq-submit");
    var submitLabel = $("[data-submit-label]", submitButton);
    var copyStatus = $("#rfq-copy-status");
    var resultTitle = $("#rfq-result-title");
    var resultKicker = $("#rfq-result-kicker");
    var resultIntro = $("#rfq-result-intro");
    var resultIcon = $("#rfq-result-icon");
    var fileInput = $("#rfq-files");
    var fileList = $("#file-list");
    var lastText = "";
    var lastSubject = "";
    var lastMailto = "";
    var lastFileStamp = "";
    var copyResetTimer = null;
    var email = String(CONFIG.email || "").trim();
    var rules = [
      { id: "rfq-name", error: "err-name", message: "请填写你的称呼" },
      { id: "rfq-contact", error: "err-contact", message: "请留下电话、微信或邮箱" },
      { id: "rfq-category", error: "err-category", message: "请选择最接近的产品类别" },
      { id: "rfq-requirements", error: "err-requirements", message: "请简单描述一下需求" },
      { id: "rfq-consent", error: "err-consent", message: "请先勾选同意，再打开邮箱发送" }
    ];

    function validate(rule) {
      var field = $("#" + rule.id);
      if (!field) return true;
      var wrap = field.closest(".field");
      var valid = field.type === "checkbox" ? field.checked : Boolean(field.value.trim());
      if (wrap) wrap.classList.toggle("has-error", !valid);
      field.setAttribute("aria-invalid", String(!valid));
      var error = $("#" + rule.error);
      if (error) error.textContent = valid ? "" : rule.message;
      return valid;
    }
    function clearError(field) {
      var wrap = field.closest(".field");
      if (wrap && !wrap.classList.contains("has-error")) return;
      var rule = rules.filter(function (item) { return item.id === field.id; })[0];
      if (rule) validate(rule);
    }
    rules.forEach(function (rule) {
      var field = $("#" + rule.id);
      if (!field) return;
      field.addEventListener("input", function () { if (field.closest(".field").classList.contains("has-error")) validate(rule); });
      field.addEventListener("change", function () {
        if (field.closest(".field").classList.contains("has-error") || field.tagName === "SELECT") validate(rule);
      });
      field.addEventListener("blur", function () {
        if (field.type !== "checkbox" && field.value.trim() && field.closest(".field").classList.contains("has-error")) validate(rule);
      });
    });

    function renderFiles() {
      if (!fileList || !fileInput) return;
      fileList.textContent = "";
      Array.prototype.slice.call(fileInput.files || []).forEach(function (file, index) {
        var item = document.createElement("li");
        var label = document.createElement("span");
        label.textContent = file.name;
        label.title = file.name;
        var remove = document.createElement("button");
        remove.type = "button";
        remove.setAttribute("data-file-remove", String(index));
        remove.setAttribute("aria-label", "移除 " + file.name);
        remove.textContent = "×";
        item.appendChild(label);
        item.appendChild(remove);
        fileList.appendChild(item);
      });
    }
    if (fileInput) {
      fileInput.addEventListener("change", renderFiles);
      if (fileList) {
        fileList.addEventListener("click", function (event) {
          var button = event.target.closest("[data-file-remove]");
          if (!button) return;
          var removeIndex = Number(button.getAttribute("data-file-remove"));
          try {
            var transfer = new DataTransfer();
            Array.prototype.slice.call(fileInput.files || []).forEach(function (file, index) {
              if (index !== removeIndex) transfer.items.add(file);
            });
            fileInput.files = transfer.files;
            renderFiles();
          } catch (error) {
            // Older browsers cannot rebuild a FileList. Keep the selection intact.
          }
        });
      }
    }
    form.addEventListener("reset", function () {
      window.setTimeout(function () {
        $$(".field.has-error", form).forEach(function (field) { field.classList.remove("has-error"); });
        $$("[aria-invalid]", form).forEach(function (field) { field.removeAttribute("aria-invalid"); });
        $$(".field__error", form).forEach(function (error) { error.textContent = ""; });
        renderFiles();
      }, 0);
    });

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      var honey = $("#rfq-company-website");
      if (honey && honey.value.trim()) {
        honey.value = "";
        return;
      }
      var firstInvalid = null;
      rules.forEach(function (rule) {
        var valid = validate(rule);
        if (!valid && !firstInvalid) firstInvalid = $("#" + rule.id);
      });
      if (firstInvalid) {
        firstInvalid.focus({ preventScroll: true });
        firstInvalid.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "center" });
        return;
      }

      var date = new Date();
      var year = date.getFullYear();
      var month = pad(date.getMonth() + 1);
      var day = pad(date.getDate());
      var hour = pad(date.getHours());
      var minute = pad(date.getMinutes());
      var displayTime = year + "-" + month + "-" + day + " " + hour + ":" + minute;
      lastFileStamp = year + month + day + "-" + hour + minute;
      var files = fileInput ? Array.prototype.slice.call(fileInput.files || []).map(function (file) { return file.name; }) : [];
      var value = function (id) {
        var field = $("#" + id);
        return field && field.value.trim() ? field.value.trim() : "（未填写）";
      };
      var name = value("rfq-name");
      var category = value("rfq-category");
      lastSubject = "【官网询价】" + category + "｜" + name + "｜伟杰五金";
      lastText = [
        "【东莞市伟杰五金配件厂 · 非标定制询价】",
        "",
        "称呼：" + name,
        "公司：" + value("rfq-company"),
        "联系方式：" + value("rfq-contact"),
        "产品类别：" + category,
        "预计数量：" + value("rfq-quantity"),
        "",
        "需求描述：",
        value("rfq-requirements"),
        "",
        "参考图样：" + (files.length ? files.join("、") + "（仅记录文件名，请连同文件一起发送）" : "暂无"),
        "生成时间：" + displayTime,
        "",
        "—— 此询价单由伟杰五金官网生成；请直接回复本邮件联系客户。"
      ].join("\n");
      var mailBody = lastText;
      if (mailBody.length > 1200) {
        mailBody = mailBody.slice(0, 1200) + "\n\n（内容较长，完整询价单请从网页复制或下载后发送。）";
      }
      lastMailto = "mailto:" + email + "?subject=" + encodeURIComponent(lastSubject) + "&body=" + encodeURIComponent(mailBody);
      preview.textContent = lastText;
      copyStatus.textContent = "";
      copyButton.querySelector("span").textContent = "复制询价内容";
      if (email) {
        resultKicker.textContent = "READY TO SEND / 待发送";
        resultTitle.textContent = "询价内容已经填好";
        resultIntro.innerHTML = "已尝试打开你的邮箱，收件人为 <strong>" + escapeHtml(email) + "</strong>。请检查邮件内容并点击「发送」；如果没有弹出邮箱，点下面的按钮再试一次。";
        if (resultIcon) resultIcon.setAttribute("href", "#i-mail");
        if (mailtoLink) {
          mailtoLink.hidden = false;
          mailtoLink.href = lastMailto;
        }
      } else {
        resultKicker.textContent = "COPY & WECHAT / 复制后发送";
        resultTitle.textContent = "请复制询价内容发送";
        resultIntro.textContent = "邮箱地址还没有配置。请复制询价内容，加微信或通过其他方式发送给伟杰五金。";
        if (resultIcon) resultIcon.setAttribute("href", "#i-copy");
        if (mailtoLink) mailtoLink.hidden = true;
      }
      resultDialog.showModal();
      syncBodyLock();
      if (email) {
        window.setTimeout(function () {
          if (mailtoLink) mailtoLink.click();
        }, 90);
      }
    });

    $$("[data-dialog-close]", resultDialog).forEach(function (button) {
      button.addEventListener("click", function () { resultDialog.close(); });
    });
    resultDialog.addEventListener("click", function (event) {
      if (event.target === resultDialog) resultDialog.close();
    });
    resultDialog.addEventListener("close", syncBodyLock);

    copyButton.addEventListener("click", function () {
      if (!lastText) return;
      var label = copyButton.querySelector("span");
      var done = function (ok) {
        if (ok) {
          label.textContent = "已复制，去粘贴发送吧";
          copyStatus.textContent = "询价内容已复制到剪贴板。";
        } else {
          label.textContent = "复制失败，请手动选择上方文字";
          copyStatus.textContent = "复制失败，请手动选择询价单文字复制。";
        }
        window.clearTimeout(copyResetTimer);
        copyResetTimer = window.setTimeout(function () {
          label.textContent = "复制询价内容";
          copyStatus.textContent = "";
        }, 3600);
      };
      copyText(lastText, resultDialog && resultDialog.open ? resultDialog : document.body).then(done);
    });
    downloadButton.addEventListener("click", function () {
      if (!lastText) return;
      var blob = new Blob(["\ufeff" + lastText], { type: "text/plain;charset=utf-8" });
      var url = URL.createObjectURL(blob);
      var link = document.createElement("a");
      link.href = url;
      link.download = "伟杰五金_询价单_" + (lastFileStamp || "draft") + ".txt";
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(function () { URL.revokeObjectURL(url); }, 1200);
    });
  }

  initContact();
  initHeader();
  initScrollSpy();
  initMenu();
  initHeroMotion();
  initGallery();
  initProductDialog();
  initRfqForm();
  initReveal();
})();
