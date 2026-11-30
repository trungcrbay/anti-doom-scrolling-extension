// Content script: đo thời gian cuộn thật sự, tới ngưỡng thì phủ màn hình nghỉ.
(() => {
  const DEFAULTS = {
    enabled: true,
    showTimer: true,
    lang: "vi",
    limitMinutes: 5,
    breakSeconds: 20,
    apps: [
      "instagram",
      "tiktok",
      "facebook",
      "twitter",
      "linkedin",
      "reddit",
      "youtube_shorts",
    ],
    custom: [],
  };
  // Quy tắc khớp cho từng app: host (gồm subdomain) + path tuỳ chọn
  const PRESETS = {
    instagram: [{ host: "instagram.com" }],
    tiktok: [{ host: "tiktok.com" }],
    facebook: [{ host: "facebook.com" }],
    twitter: [{ host: "x.com" }, { host: "twitter.com" }],
    linkedin: [{ host: "linkedin.com" }],
    reddit: [{ host: "reddit.com" }],
    youtube_shorts: [{ host: "youtube.com", path: "/shorts" }],
  };
  const TEXT = {
    vi: {
      label: "Nghỉ một nhịp",
      in: "Hít vào",
      out: "Thở ra",
      title: "Nghỉ một nhịp nhé.",
      body: (m, d) =>
        `Bạn đã cuộn liền ${m} phút. Hôm nay tổng cộng khoảng ${d} mét.`,
      wait: (n) => `Chờ ${n} giây`,
      go: "Tôi đã nghỉ xong, tiếp tục",
      leave: "Rời khỏi trang",
    },
    en: {
      label: "Take a break",
      in: "Breathe in",
      out: "Breathe out",
      title: "Take a breath.",
      body: (m, d) => `You've been scrolling for ${m} min. About ${d} m today.`,
      wait: (n) => `Wait ${n}s`,
      go: "I've rested, continue",
      leave: "Leave this page",
    },
  };
  const host = location.hostname.replace(/^www\./, "");
  const today = () => new Date().toLocaleDateString("sv");

  let settings = { ...DEFAULTS };
  let lastScrollAt = 0;
  let pendingPx = 0;
  let pendingSec = 0;
  let closeOverlay = null;
  let baseSince = 0; // giây đã cuộn kể từ lần nghỉ trước (theo storage)
  let inFlight = 0; // giây đang được ghi vào storage
  let flushing = false;
  let widget = null;
  const lastPos = new WeakMap();

  const hostMatch = (h, rule) => h === rule || h.endsWith("." + rule);
  const onSite = () => {
    if (!settings.enabled) return false;
    const path = location.pathname;
    const byApp = settings.apps.some((id) =>
      (PRESETS[id] || []).some(
        (r) => hostMatch(host, r.host) && (!r.path || path.startsWith(r.path)),
      ),
    );
    return byApp || settings.custom.some((c) => hostMatch(host, c));
  };
  const posOf = (t) =>
    t === document || t === document.documentElement || t === document.body
      ? window.scrollY
      : t.scrollTop || 0;

  // Bắt scroll của cả window lẫn các container cuộn bên trong (TikTok, Shorts...)
  addEventListener(
    "scroll",
    (e) => {
      const y = posOf(e.target);
      const prev = lastPos.get(e.target) ?? y;
      lastPos.set(e.target, y);
      if (!onSite() || closeOverlay) return;
      pendingPx += Math.abs(y - prev);
      lastScrollAt = Date.now();
    },
    { capture: true, passive: true },
  );

  // Feed cuộn kiểu "vuốt từng video" có thể không bắn scroll: ghi nhận hoạt động qua wheel/touch/phím
  const mark = () => {
    if (onSite() && !closeOverlay) lastScrollAt = Date.now();
  };
  addEventListener("wheel", mark, { capture: true, passive: true });
  addEventListener("touchmove", mark, { capture: true, passive: true });
  addEventListener(
    "keydown",
    (e) => {
      if (["ArrowDown", "ArrowUp", "PageDown", "PageUp", " "].includes(e.key))
        mark();
    },
    true,
  );

  async function flush() {
    if (!pendingPx && !pendingSec) return;
    const px = pendingPx,
      sec = pendingSec;
    pendingPx = pendingSec = 0;
    inFlight = sec;
    flushing = true;
    try {
      const { stats: st } = await chrome.storage.local.get("stats");
      const d = today();
      const cur =
        st && st.day === d
          ? st
          : {
              day: d,
              seconds: 0,
              px: 0,
              breaks: 0,
              sinceBreak: st ? st.sinceBreak : 0,
            };
      cur.seconds += sec;
      cur.px += px;
      cur.sinceBreak += sec;
      await chrome.storage.local.set({ stats: cur });
      baseSince = cur.sinceBreak;
      if (!closeOverlay && cur.sinceBreak >= settings.limitMinutes * 60)
        showBreak(cur);
    } catch {
      /* extension vừa được reload, bỏ qua */
    } finally {
      inFlight = 0;
      flushing = false;
    }
  }

  // Đồng hồ đếm ngược nổi trên trang (chỉ chạy khi đang cuộn)
  function createWidget() {
    const el = document.createElement("div");
    el.style.cssText =
      "position:fixed;right:16px;bottom:16px;z-index:2147483646;pointer-events:none;";
    const root = el.attachShadow({ mode: "open" });
    root.innerHTML = `
      <style>
        .pill{display:flex;align-items:center;gap:8px;padding:8px 14px;border-radius:999px;
          background:#0e2a33;color:#e7f0ee;font:600 15px/1 system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;
          font-variant-numeric:tabular-nums;box-shadow:0 2px 10px rgba(0,0,0,.3);opacity:.9}
        .pill.warn{background:#7a2e2e}
        .dot{width:9px;height:9px;border-radius:50%;background:#5d7a80}
        .dot.on{background:#6fd3c4}
      </style>
      <div class="pill" id="pill" aria-hidden="true"><span class="dot" id="dot"></span><span id="t">0:00</span></div>`;
    document.documentElement.appendChild(el);
    return {
      el,
      pill: root.getElementById("pill"),
      dot: root.getElementById("dot"),
      time: root.getElementById("t"),
    };
  }

  function renderWidget() {
    if (!(onSite() && settings.showTimer && !closeOverlay)) {
      if (widget) {
        widget.el.remove();
        widget = null;
      }
      return;
    }
    if (!widget) widget = createWidget();
    const left = Math.max(
      0,
      settings.limitMinutes * 60 - (baseSince + inFlight + pendingSec),
    );
    widget.time.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
    widget.dot.className = Date.now() - lastScrollAt < 2500 ? "dot on" : "dot";
    widget.pill.className = left <= 10 ? "pill warn" : "pill";
  }

  let ticks = 0;
  setInterval(() => {
    if (
      onSite() &&
      !closeOverlay &&
      !document.hidden &&
      Date.now() - lastScrollAt < 2500
    )
      pendingSec++;
    renderWidget();
    if (++ticks % 5 === 0) flush();
  }, 1000);

  async function resetBreak() {
    const { stats: st } = await chrome.storage.local.get("stats");
    if (st)
      await chrome.storage.local.set({
        stats: { ...st, sinceBreak: 0, breaks: st.breaks + 1 },
      });
  }

  function showBreak(stats) {
    const el = document.createElement("div");
    el.style.cssText = "position:fixed;inset:0;z-index:2147483647;";
    const root = el.attachShadow({ mode: "open" });
    const meters = Math.round(stats.px * 0.0002646);
    const mins = Math.max(1, Math.round(settings.limitMinutes));
    const L = TEXT[settings.lang] || TEXT.vi;
    root.innerHTML = `
      <style>
        .wrap{position:fixed;inset:0;display:grid;place-items:center;text-align:center;padding:24px;
          background:radial-gradient(circle at 50% 40%,#1d4a55,#0e2a33 70%);color:#e7f0ee;
          font:16px/1.5 system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif}
        .box{max-width:420px;display:grid;gap:18px;justify-items:center}
        h2{margin:0;font:600 28px/1.2 system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif}
        p{margin:0;color:#b9d2cf}
        .orb{width:120px;height:120px;border-radius:50%;background:radial-gradient(circle at 35%30%,#8fd0d3,#2f7f86);
          animation:breathe 8s ease-in-out infinite;display:grid;place-items:center;color:#0e2a33;font-weight:600}
        @keyframes breathe{0%,100%{transform:scale(.7)}50%{transform:scale(1.15)}}
        .row{display:flex;gap:10px;flex-wrap:wrap;justify-content:center}
        button{font:inherit;border-radius:10px;padding:10px 18px;border:1px solid #5d9ea3;background:transparent;color:#e7f0ee;cursor:pointer}
        button.main{background:#e7f0ee;color:#0e2a33;border-color:#e7f0ee;font-weight:600}
        button:disabled{opacity:.45;cursor:not-allowed}
        button:focus-visible{outline:2px solid #8fd0d3;outline-offset:2px}
        @media (prefers-reduced-motion:reduce){.orb{animation:none}}
      </style>
      <div class="wrap" role="dialog" aria-modal="true" aria-label="${L.label}">
        <div class="box">
          <div class="orb" id="orb">${L.in}</div>
          <h2>${L.title}</h2>
          <p>${L.body(mins, meters)}</p>
          <div class="row">
            <button class="main" id="go" disabled></button>
            <button id="leave">${L.leave}</button>
          </div>
        </div>
      </div>`;

    const prevOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    const block = (e) => e.preventDefault();
    el.addEventListener("wheel", block, { passive: false });
    el.addEventListener("touchmove", block, { passive: false });
    document.documentElement.appendChild(el);

    const go = root.getElementById("go");
    const orb = root.getElementById("orb");
    let left = settings.breakSeconds;
    let phase = 0;
    const paint = () => {
      go.disabled = left > 0;
      go.textContent = left > 0 ? L.wait(left) : L.go;
    };
    paint();
    const timer = setInterval(() => {
      if (left > 0) left--;
      if (++phase % 4 === 0)
        orb.textContent = orb.textContent === L.in ? L.out : L.in;
      paint();
    }, 1000);

    closeOverlay = () => {
      clearInterval(timer);
      el.remove();
      document.documentElement.style.overflow = prevOverflow;
      closeOverlay = null;
      lastScrollAt = 0;
    };
    go.onclick = async () => {
      await resetBreak();
      closeOverlay && closeOverlay();
    };
    root.getElementById("leave").onclick = async () => {
      await resetBreak();
      location.replace("about:blank");
    };
  }

  // Cài đặt + đồng bộ giữa các tab
  chrome.storage.local.get("stats").then((r) => {
    if (r.stats) baseSince = r.stats.sinceBreak;
  });
  chrome.storage.sync.get("settings").then((r) => {
    if (r.settings) settings = { ...DEFAULTS, ...r.settings };
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "sync" && changes.settings) {
      settings = { ...DEFAULTS, ...changes.settings.newValue };
      if (widget) {
        widget.el.remove();
        widget = null;
      }
    }
    if (area === "local" && changes.stats && !flushing)
      baseSince = changes.stats.newValue.sinceBreak;
    // Đã nghỉ ở tab khác thì đóng màn hình nghỉ ở tab này
    if (
      area === "local" &&
      changes.stats &&
      closeOverlay &&
      changes.stats.newValue.sinceBreak < settings.limitMinutes * 60
    )
      closeOverlay();
  });
})();
