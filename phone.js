/* Philos 电话 v15：保活自检（后台是否还在跑）+ 通知双通道兜底 + 60 秒循环 + 掉线守护 + 补课
   另含：拨出电话三结果 / 通话小窗最高层 / 微信红点兜底 / 深色开关 / 大组件配色纠正 /
        分类换行 / 造句分类 / 气泡预设 / 频率页即时 + 上限 120 */
(function () {
    "use strict";

    var MAIN_KEY = "private_chat_app_v1";
    var PHONE_KEY = "philos_phone";
    var CALLS_KEY = "philos_calls";
    var UNREAD_KEY = "philos_unread";
    var WORD_KEY = "philos_words";
    var WX_KEY = "philos_wechat";
    var PAT_IV_KEY = "philos_pat_interval";
    var KA_KEY = "philos_keepalive";
    var LAST_KEY = "philos_last_active";
    var HB_KEY = "philos_hb";
    var CAP_MIN = 120;

    var view = null, listEl = null, nameEl = null, avatarEl = null, bgEl = null, unreadTimer = null, syncTimer = null;
    var hb = { ts: 0, fg: 0, bg: 0 };

    function $(id) { return document.getElementById(id); }
    function mainData() { try { return JSON.parse(localStorage.getItem(MAIN_KEY) || "{}"); } catch (e) { return {}; } }
    function saveMain(d) { try { localStorage.setItem(MAIN_KEY, JSON.stringify(d)); } catch (e) {} }
    function pad(n) { return n < 10 ? "0" + n : "" + n; }
    function fmtDur(sec) { return pad(Math.floor(sec / 60)) + ":" + pad(sec % 60); }
    function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
    function clock(ts) {
        var d = new Date(Number(ts) || Date.now());
        return pad(d.getHours()) + ":" + pad(d.getMinutes()) + ":" + pad(d.getSeconds());
    }

    function phoneData() {
        var d = null;
        try { d = JSON.parse(localStorage.getItem(PHONE_KEY) || "null"); } catch (e) { d = null; }
        if (!d || typeof d !== "object") d = {};
        if (typeof d.bgImage !== "string") d.bgImage = "";
        return d;
    }
    function savePhone(d) { try { localStorage.setItem(PHONE_KEY, JSON.stringify(d)); } catch (e) {} }

    function getCalls() {
        try { var v = JSON.parse(localStorage.getItem(CALLS_KEY) || "[]"); return Array.isArray(v) ? v : []; } catch (e) { return []; }
    }

    function getUnread() {
        var s = null;
        try { s = JSON.parse(localStorage.getItem(UNREAD_KEY) || "null"); } catch (e) { s = null; }
        if (!s || typeof s !== "object") s = {};
        if (typeof s.chat !== "number") s.chat = 0;
        if (typeof s.wx !== "number") s.wx = 0;
        if (typeof s.call !== "number") s.call = 0;
        return s;
    }
    function saveUnread(s) { try { localStorage.setItem(UNREAD_KEY, JSON.stringify(s)); } catch (e) {} }

    function loadModule(src) {
        if (document.querySelector('script[data-philos="' + src + '"]')) return;
        var s = document.createElement("script");
        s.src = src;
        s.setAttribute("data-philos", src);
        document.body.appendChild(s);
    }

    function fmtTime(ts) {
        var d = new Date(Number(ts) || Date.now());
        return (d.getMonth() + 1) + "月" + d.getDate() + "日 " + pad(d.getHours()) + ":" + pad(d.getMinutes());
    }

    function systemName() {
        var d = mainData();
        var n = typeof d.taName === "string" ? d.taName.trim() : "";
        if (n && n !== "他") return n;
        var h = $("headerName");
        var t = h ? (h.textContent || "").trim() : "";
        if (t && t !== "Typing...") return t;
        return "他";
    }
    function taAvatarSrc() {
        var live = document.querySelector("#headerAvatar img, #taProfileAvatar img, #callAvatar img, #peekAvatar img");
        if (live) {
            var s = live.getAttribute("src") || "";
            if (s) return s;
        }
        var raw = mainData().taAvatar || "";
        return /^(data:image\/|https?:\/\/|blob:)/.test(raw) ? raw : "";
    }

    /* ================= 保活自检：后台到底有没有在跑 ================= */
    function loadHb() {
        var v = null;
        try { v = JSON.parse(localStorage.getItem(HB_KEY) || "null"); } catch (e) { v = null; }
        if (!v || typeof v !== "object") v = {};
        hb.ts = Number(v.ts) || 0;
        hb.fg = Number(v.fg) || 0;
        hb.bg = Number(v.bg) || 0;
    }
    function saveHb() {
        try { localStorage.setItem(HB_KEY, JSON.stringify({ ts: hb.ts, fg: hb.fg, bg: hb.bg })); } catch (e) {}
    }
    function beat() {
        hb.ts = Date.now();
        if (document.hidden) hb.bg++;
        else hb.fg++;
        saveHb();
        updateHbRow();
    }

    function ensureHbRow() {
        var page = document.querySelector('[data-page="permission"]');
        if (!page || page.querySelector("[data-philos-hb-row]")) return;
        var row = document.createElement("div");
        row.className = "group-card control-card";
        row.setAttribute("data-philos-hb-row", "1");
        row.innerHTML =
            '<div class="card-title">保活自检</div>' +
            '<div class="control-row"><span class="control-label">后台运行次数</span><span class="control-value" data-hb="bg">0</span></div>' +
            '<div class="control-row"><span class="control-label">最近一次心跳</span><span class="control-value" data-hb="ts">—</span></div>' +
            '<div class="control-row"><span class="control-label">通知状态</span><span class="control-value" data-hb="notify">—</span></div>' +
            '<div class="ahb-tip" data-hb="tip"></div>' +
            '<div class="control-block"><button class="wide-btn" data-hb-act="reset" type="button">清零重新测</button></div>';
        row.addEventListener("click", function (e) {
            var btn = e.target.closest ? e.target.closest("[data-hb-act]") : null;
            if (!btn) return;
            hb.bg = 0; hb.fg = 0; hb.ts = Date.now();
            saveHb();
            updateHbRow();
        });
        page.appendChild(row);
        updateHbRow();
    }

    function notifyStatusText() {
        try {
            if (!("Notification" in window)) return "不支持（需添加到主屏幕）";
            if (Notification.permission === "granted") return "已授权";
            if (Notification.permission === "denied") return "被拒绝";
            return "未申请";
        } catch (e) { return "未知"; }
    }

    function updateHbRow() {
        var row = document.querySelector("[data-philos-hb-row]");
        if (!row) return;
        var bgEl2 = row.querySelector('[data-hb="bg"]');
        var tsEl = row.querySelector('[data-hb="ts"]');
        var nEl = row.querySelector('[data-hb="notify"]');
        var tip = row.querySelector('[data-hb="tip"]');
        if (bgEl2) bgEl2.textContent = hb.bg + " 次";
        if (tsEl) tsEl.textContent = hb.ts ? clock(hb.ts) : "—";
        if (nEl) nEl.textContent = notifyStatusText();
        if (tip) {
            if (hb.bg > 2) tip.textContent = "后台有心跳 → 页面没被挂起，收不到通知是通知通道的问题（看下面「通知状态」）。";
            else tip.textContent = "后台心跳为 0 → 系统把网页挂起了，本地通知发不出来，只能靠服务器推送。";
        }
    }

    /* ================= 通知双通道兜底 ================= */
    function hookNotification() {
        try {
            if (!window.ServiceWorkerRegistration) return;
            var proto = window.ServiceWorkerRegistration.prototype;
            if (!proto.showNotification || proto.showNotification.__philos) return;
            var orig = proto.showNotification;
            var wrapped = function (title, opts) {
                var self = this;
                var p;
                try { p = orig.call(self, title, opts); } catch (e) { p = null; }
                if (p && p.catch) {
                    p.catch(function () {
                        try { new Notification(title, opts); } catch (e) {}
                    });
                }
                return p || Promise.resolve();
            };
            wrapped.__philos = true;
            proto.showNotification = wrapped;
        } catch (e) {}
    }

    /* ================= 无声保活（60 秒循环） ================= */
    var ka = { audio: null, uri: "", hooked: false, guard: null };

    function silentUri() {
        if (ka.uri) return ka.uri;
        try {
            var rate = 8000, sec = 60, n = rate * sec;
            var buf = new ArrayBuffer(44 + n);
            var v = new DataView(buf);
            function w(o, s) { for (var i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); }
            w(0, "RIFF"); v.setUint32(4, 36 + n, true); w(8, "WAVE"); w(12, "fmt ");
            v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
            v.setUint32(24, rate, true); v.setUint32(28, rate, true);
            v.setUint16(32, 1, true); v.setUint16(34, 8, true);
            w(36, "data"); v.setUint32(40, n, true);
            for (var i = 0; i < n; i++) v.setUint8(44 + i, 128);
            var bytes = new Uint8Array(buf);
            var chunks = [];
            for (var o = 0; o < bytes.length; o += 0x8000) {
                chunks.push(String.fromCharCode.apply(null, bytes.subarray(o, Math.min(o + 0x8000, bytes.length))));
            }
            ka.uri = "data:audio/wav;base64," + btoa(chunks.join(""));
        } catch (e) { ka.uri = ""; }
        return ka.uri;
    }

    function ensureAudio() {
        if (ka.audio) return ka.audio;
        var uri = silentUri();
        if (!uri) return null;
        var a = document.createElement("audio");
        a.src = uri;
        a.loop = true;
        a.volume = 0.02;
        a.setAttribute("playsinline", "");
        a.setAttribute("webkit-playsinline", "");
        a.preload = "auto";
        a.style.display = "none";
        document.body.appendChild(a);
        ka.audio = a;
        return a;
    }

    function applyMediaSession() {
        if (!("mediaSession" in navigator)) return;
        try {
            if (window.MediaMetadata) {
                navigator.mediaSession.metadata = new window.MediaMetadata({
                    title: "☆Philos",
                    artist: systemName(),
                    album: "在线",
                    artwork: [
                        { src: "icon-192.png", sizes: "192x192", type: "image/png" },
                        { src: "icon-512.png", sizes: "512x512", type: "image/png" }
                    ]
                });
            }
            navigator.mediaSession.playbackState = "playing";
        } catch (e) {}
        if (ka.hooked) return;
        ka.hooked = true;
        try {
            navigator.mediaSession.setActionHandler("play", function () { tryKeepAlive(); });
            navigator.mediaSession.setActionHandler("pause", function () { stopKeepAlive(); });
            navigator.mediaSession.setActionHandler("stop", function () { stopKeepAlive(); });
        } catch (e) {}
    }

    function tryKeepAlive() {
        if (localStorage.getItem(KA_KEY) !== "1") return;
        var a = ensureAudio();
        if (!a) return;
        try {
            var p = a.play();
            if (p && p.then) p.then(applyMediaSession).catch(function () {});
            else applyMediaSession();
        } catch (e) {}
    }

    function stopKeepAlive() {
        if (!ka.audio) return;
        try { ka.audio.pause(); } catch (e) {}
        try { if ("mediaSession" in navigator) navigator.mediaSession.playbackState = "paused"; } catch (e) {}
    }

    function startKaGuard() {
        if (ka.guard) return;
        ka.guard = setInterval(function () {
            if (localStorage.getItem(KA_KEY) !== "1") return;
            var a = ka.audio;
            if (!a) { tryKeepAlive(); return; }
            if (a.paused || a.ended) tryKeepAlive();
            else applyMediaSession();
        }, 25000);
    }

    function ensureKeepAliveRow() {
        var page = document.querySelector('[data-page="main"]');
        if (!page || page.querySelector("[data-philos-ka-row]")) return;
        var themeRow = page.querySelector("[data-philos-theme-row]");
        var row = document.createElement("div");
        row.className = "settings-item";
        row.setAttribute("data-philos-ka-row", "1");
        row.innerHTML = '<span>后台保活（无声播放）</span><label class="switch"><input type="checkbox" data-philos-ka><span class="switch-track"></span></label>';
        var input = row.querySelector("[data-philos-ka]");
        if (input) {
            input.checked = localStorage.getItem(KA_KEY) === "1";
            input.addEventListener("change", function (e) {
                var on = !!e.target.checked;
                try { localStorage.setItem(KA_KEY, on ? "1" : "0"); } catch (err) {}
                if (on) tryKeepAlive();
                else stopKeepAlive();
            });
        }
        if (themeRow && themeRow.parentNode) themeRow.parentNode.insertBefore(row, themeRow.nextSibling);
        else page.appendChild(row);
    }

    /* ================= 回来补课 ================= */
    var catching = false;

    function cardPool() {
        var d = mainData();
        var text = [], emoji = [], sticker = [], status = [];
        (d.cards || []).forEach(function (c) {
            if (!c || typeof c.content !== "string" || !c.content) return;
            if (c.kind === "text") text.push(c.content);
            else if (c.kind === "emoji") emoji.push(c.content);
            else if (c.kind === "sticker" && /^(data:image\/|https?:\/\/|blob:|idb:\/\/)/.test(c.content)) sticker.push(c.content);
            else if (c.kind === "status") status.push(c.content);
        });
        return { text: text, emoji: emoji, sticker: sticker, status: status };
    }

    function patInterval() {
        var v = null;
        try { v = JSON.parse(localStorage.getItem(PAT_IV_KEY) || "null"); } catch (e) { v = null; }
        if (!v || typeof v !== "object") v = {};
        if (typeof v.min !== "number") v.min = 25;
        if (typeof v.max !== "number") v.max = 90;
        if (v.min < 1) v.min = 1;
        if (v.max < v.min) v.max = v.min;
        return v;
    }

    function catchUp() {
        if (catching) return;
        var now = Date.now();
        var last = Number(localStorage.getItem(LAST_KEY) || 0);
        try { localStorage.setItem(LAST_KEY, String(now)); } catch (e) {}
        if (!last) return;
        var gap = now - last;
        if (gap < 120000) return;

        catching = true;
        var d = mainData();
        var perm = (d.settings && d.settings.permission) || {};
        var pool = cardPool();
        var span = Math.min(gap, 12 * 3600000);
        var start = now - span;
        var out = [];

        if (perm.activeEnabled && (pool.text.length || pool.emoji.length || pool.sticker.length)) {
            var aMin = Math.max(1, Number(perm.activeMin) || 30);
            var aMax = Math.max(aMin, Number(perm.activeMax) || aMin);
            var t = start + (aMin + Math.random() * (aMax - aMin)) * 60000;
            var guard = 0;
            while (t < now - 60000 && out.length < 30 && guard++ < 200) {
                var count = 1 + Math.floor(Math.random() * 3);
                for (var i = 0; i < count && out.length < 30; i++) {
                    var r = Math.random();
                    var msg = null;
                    if (r < 0.62 && pool.text.length) msg = { from: "ta", type: "text", text: pick(pool.text), status: "" };
                    else if (r < 0.78 && pool.emoji.length) msg = { from: "ta", type: "text", text: pick(pool.emoji), status: "" };
                    else if (r < 0.9 && pool.sticker.length) msg = { from: "ta", type: "sticker", text: pick(pool.sticker), status: "" };
                    else if (pool.text.length) {
                        var t2 = pick(pool.text);
                        if (pool.emoji.length) t2 += pick(pool.emoji);
                        msg = { from: "ta", type: "text", text: t2, status: "" };
                    }
                    if (!msg) break;
                    msg.time = Math.round(t) + i * 1500;
                    out.push(msg);
                }
                t += Math.max(60000, (aMin + Math.random() * (aMax - aMin)) * 60000);
            }
        }

        if (pool.status.length) {
            var chance = perm.patChance == null ? 30 : Number(perm.patChance);
            if (chance > 0) {
                var iv = patInterval();
                var pMin = Math.max(1, iv.min), pMax = Math.max(pMin, iv.max);
                var pt = start + (pMin + Math.random() * (pMax - pMin)) * 60000;
                var g2 = 0, pats = 0;
                while (pt < now - 60000 && pats < 6 && g2++ < 60) {
                    if (Math.random() * 100 < chance) {
                        out.push({ type: "status", text: "—— " + pick(pool.status) + " ——", time: Math.round(pt) });
                        pats++;
                    }
                    pt += Math.max(60000, (pMin + Math.random() * (pMax - pMin)) * 60000);
                }
            }
        }

        if (perm.callEnabled) {
            var cMin = Math.max(1, Number(perm.callMin) || 60);
            var cMax = Math.max(cMin, Number(perm.callMax) || cMin);
            var ct = start + (cMin + Math.random() * (cMax - cMin)) * 60000;
            var g3 = 0, calls = 0;
            while (ct < now - 60000 && calls < 3 && g3++ < 40) {
                out.push({ type: "call", text: "未接来电", time: Math.round(ct) });
                calls++;
                ct += Math.max(60000, (cMin + Math.random() * (cMax - cMin)) * 60000);
            }
        }

        if (!out.length) { catching = false; return; }
        out.sort(function (a, b) { return (a.time || 0) - (b.time || 0); });

        if (!Array.isArray(d.chatHistory)) d.chatHistory = [];
        out.forEach(function (m) { d.chatHistory.push(m); });
        saveMain(d);
        catching = false;

        if (window.philosReload) setTimeout(function () { window.philosReload(); }, 200);
    }

    /* ================= 主题 ================= */
    function isDarkNow() {
        var d = mainData();
        var mode = d.themeMode || "auto";
        if (mode === "dark") return true;
        if (mode === "light") return false;
        try { return window.matchMedia("(prefers-color-scheme: dark)").matches; } catch (e) { return false; }
    }
    function applyThemeNow(dark) {
        document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
        var meta = document.querySelector('meta[name="theme-color"]');
        if (meta) meta.setAttribute("content", dark ? "#000000" : "#eef1f5");
    }

    var LIGHT_TOP = ["#eef1f5", "#eef1f5ff"];
    var LIGHT_BOTTOM = ["#ffffff", "#ffffffff"];
    var DARK_TOP = ["#1e2024"];
    var DARK_BOTTOM = ["#202226"];
    var normalizing = false;
    function normalizeHeroColors() {
        if (normalizing) return;
        var dark = isDarkNow();
        var d = mainData();
        var hc = d.heroConfig;
        if (!hc || typeof hc !== "object") return;
        var top = hc.top && typeof hc.top === "object" ? hc.top : null;
        var bottom = hc.bottom && typeof hc.bottom === "object" ? hc.bottom : null;
        var changed = false;
        function check(el, list) {
            if (!el) return;
            var c = String(el.color || "").toLowerCase();
            if (!c) return;
            if (list.indexOf(c) >= 0) { el.color = ""; changed = true; }
        }
        if (dark) { check(top, LIGHT_TOP); check(bottom, LIGHT_BOTTOM); }
        else { check(top, DARK_TOP); check(bottom, DARK_BOTTOM); }
        if (!changed) return;
        normalizing = true;
        saveMain(d);
        if (window.philosReload) setTimeout(function () { normalizing = false; window.philosReload(); }, 80);
        else setTimeout(function () { normalizing = false; }, 400);
    }

    function ensureThemeRow() {
        var page = document.querySelector('[data-page="main"]');
        if (!page || page.querySelector("[data-philos-theme-row]")) return;
        var appearanceBtn = page.querySelector('[data-goto="appearance"]');
        var row = document.createElement("div");
        row.className = "settings-item";
        row.setAttribute("data-philos-theme-row", "1");
        row.innerHTML = '<span>深色模式</span><label class="switch"><input type="checkbox" data-philos-theme><span class="switch-track"></span></label>';
        var input = row.querySelector("[data-philos-theme]");
        if (input) {
            input.checked = isDarkNow();
            input.addEventListener("change", function (e) {
                var dark = !!e.target.checked;
                var d = mainData();
                d.themeMode = dark ? "dark" : "light";
                saveMain(d);
                applyThemeNow(dark);
                if (window.philosReload) setTimeout(function () { window.philosReload(); }, 120);
                setTimeout(normalizeHeroColors, 260);
            });
        }
        if (appearanceBtn && appearanceBtn.parentNode) appearanceBtn.parentNode.insertBefore(row, appearanceBtn);
        else page.appendChild(row);
    }

    /* ================= 气泡预设 ================= */
    function currentPreset() {
        var d = mainData();
        var b = d.settings && d.settings.bubble;
        var p = b && typeof b.preset === "string" ? b.preset : "tail";
        if (["tail", "large", "small", "square"].indexOf(p) < 0) p = "tail";
        return p;
    }
    function syncBubblePreset() {
        var p = currentPreset();
        var root = document.documentElement;
        if (root.getAttribute("data-bubble-preset") !== p) root.setAttribute("data-bubble-preset", p);
        var h = document.querySelector('[data-key="bubble.height"]');
        if (h && h.getAttribute("min") !== "4") { h.setAttribute("min", "4"); h.min = 4; }
        var r = document.querySelector('[data-key="bubble.radius"]');
        if (r && r.getAttribute("min") !== "0") { r.setAttribute("min", "0"); r.min = 0; }
        var cards = document.querySelectorAll("[data-preset]");
        for (var i = 0; i < cards.length; i++) cards[i].classList.toggle("selected", cards[i].getAttribute("data-preset") === p);
    }

    /* ================= 未读红点 ================= */
    function paintDot(el, cls, n) {
        if (!el) return;
        var box = el.querySelector(".app-icon-box") || el;
        var dot = box.querySelector("." + cls);
        if (!n) { if (dot && dot.parentNode) dot.parentNode.removeChild(dot); return; }
        if (!dot) {
            dot = document.createElement("span");
            dot.className = cls;
            try { if (getComputedStyle(box).position === "static") box.style.position = "relative"; } catch (e) { box.style.position = "relative"; }
            box.appendChild(dot);
        }
        dot.textContent = n > 99 ? "99+" : String(n);
    }

    function refreshPhoneBadge() {
        var s = getUnread();
        var calls = getCalls();
        var n = 0;
        for (var i = 0; i < calls.length; i++) if ((Number(calls[i] && calls[i].time) || 0) > s.call) n++;
        paintDot($("btnPhone"), "philos-dot", n);
    }

    function refreshWxBadgeFallback() {
        var s = getUnread();
        var d = null;
        try { d = JSON.parse(localStorage.getItem(WX_KEY) || "null"); } catch (e) { d = null; }
        var n = 0;
        if (d && Array.isArray(d.history)) {
            d.history.forEach(function (m) {
                if (!m || m.from !== "ta") return;
                if ((Number(m.time) || 0) > s.wx) n++;
            });
        }
        var v = document.getElementById("wechatView");
        if (v && v.classList.contains("show")) {
            s.wx = Date.now();
            saveUnread(s);
            paintDot($("btnWechat"), "wx-unread", 0);
            return;
        }
        paintDot($("btnWechat"), "wx-unread", n);
    }

    function markRead() {
        var s = getUnread();
        s.call = Date.now();
        saveUnread(s);
        setTimeout(refreshPhoneBadge, 40);
    }

    /* ================= 拨出电话 ================= */
    var outCall = { active: false, connected: false, seconds: 0, ticker: null, timer: null, minimized: false, done: false };

    function buildOutCall() {
        if ($("philosCallOut")) return;
        var wrap = document.createElement("div");
        wrap.className = "call-in";
        wrap.id = "philosCallOut";
        wrap.innerHTML =
            '<div class="call-in-card">' +
                '<button class="call-min" id="coutMin" type="button" aria-label="最小化"><svg class="svg-icon" viewBox="0 0 24 24"><use href="#ic-down-double"></use></svg></button>' +
                '<div class="call-in-body">' +
                    '<div class="call-in-avatar" id="coutAvatar">Ta</div>' +
                    '<div class="call-in-name" id="coutName">他</div>' +
                    '<div class="call-in-state" id="coutState">正在呼叫…</div>' +
                '</div>' +
                '<div class="call-in-actions" id="coutActions">' +
                    '<div class="call-in-act">' +
                        '<button class="call-in-btn hang round" id="coutHang" type="button" aria-label="挂断">' +
                            '<svg class="svg-icon" viewBox="0 0 24 24" style="transform:rotate(135deg)"><use href="#ic-phone"></use></svg>' +
                        '</button><span class="call-in-act-label">挂断</span>' +
                    '</div>' +
                '</div>' +
            '</div>';
        document.body.appendChild(wrap);
        $("coutHang").addEventListener("click", function () { hangOutCall(); });
        $("coutMin").addEventListener("click", function () {
            outCall.minimized = true;
            wrap.classList.remove("show");
            var pill = $("philosOutPill");
            if (!pill) {
                pill = document.createElement("button");
                pill.type = "button";
                pill.id = "philosOutPill";
                pill.className = "call-mini-pill";
                pill.innerHTML = '<i></i><span>正在呼叫</span>';
                pill.addEventListener("click", function () {
                    outCall.minimized = false;
                    pill.classList.remove("show");
                    wrap.classList.add("show");
                });
                document.body.appendChild(pill);
            }
            updateOutPill();
            pill.classList.add("show");
        });
    }

    function updateOutPill() {
        var pill = $("philosOutPill");
        if (!pill || !outCall.active) return;
        var lb = pill.querySelector("span");
        if (lb) lb.textContent = outCall.connected ? ("通话中 " + fmtDur(outCall.seconds)) : "正在呼叫";
    }

    function clearOutTimers() {
        if (outCall.ticker) { clearInterval(outCall.ticker); outCall.ticker = null; }
        if (outCall.timer) { clearTimeout(outCall.timer); outCall.timer = null; }
    }

    function closeOutOverlay() {
        var wrap = $("philosCallOut");
        if (wrap) wrap.classList.remove("show");
        var pill = $("philosOutPill");
        if (pill) pill.classList.remove("show");
        outCall.active = false;
        outCall.connected = false;
        outCall.seconds = 0;
        outCall.minimized = false;
        outCall.done = false;
    }

    function recordCall(text) {
        if (!text) return;
        if (window.philosPushMessage) window.philosPushMessage({ type: "call", text: text, time: Date.now() });
    }

    function startOutCall() {
        injectStyles();
        buildOutCall();
        if (outCall.active) return;
        outCall.active = true;
        outCall.connected = false;
        outCall.seconds = 0;
        outCall.minimized = false;
        outCall.done = false;

        var av = $("coutAvatar");
        var src = taAvatarSrc();
        if (av) {
            if (src) av.innerHTML = '<img src="' + src.replace(/"/g, "&quot;") + '" alt="">';
            else av.textContent = (systemName() || "他").slice(0, 2);
        }
        var nm = $("coutName");
        if (nm) nm.textContent = systemName();
        var st = $("coutState");
        if (st) st.textContent = "正在呼叫…";

        var r = Math.random();
        var outcome = r < 0.62 ? "connect" : (r < 0.85 ? "noAnswer" : "rejected");
        var wait;
        if (outcome === "connect") wait = 1000 + Math.random() * 9000;
        else if (outcome === "noAnswer") wait = 9000 + Math.random() * 13000;
        else wait = 2500 + Math.random() * 4500;

        $("philosCallOut").classList.add("show");

        outCall.timer = setTimeout(function () {
            if (!outCall.active || outCall.done) return;
            if (outcome === "connect") {
                outCall.connected = true;
                var s = $("coutState");
                if (s) s.textContent = "通话中 00:00";
                updateOutPill();
                outCall.ticker = setInterval(function () {
                    outCall.seconds++;
                    var el = $("coutState");
                    if (el) el.textContent = "通话中 " + fmtDur(outCall.seconds);
                    updateOutPill();
                }, 1000);
                return;
            }
            outCall.done = true;
            clearOutTimers();
            var stt = $("coutState");
            if (stt) stt.textContent = outcome === "noAnswer" ? "未接听" : "对方已挂断";
            recordCall(outcome === "noAnswer" ? "未接听" : "对方已挂断");
            setTimeout(function () { if (outCall.done) closeOutOverlay(); }, 1300);
        }, wait);
    }

    function hangOutCall() {
        if (!outCall.active) return;
        if (outCall.done) { closeOutOverlay(); return; }
        outCall.done = true;
        clearOutTimers();
        if (outCall.connected) recordCall("语音通话 时长 " + fmtDur(outCall.seconds));
        else recordCall("已取消");
        closeOutOverlay();
    }

    document.addEventListener("click", function (e) {
        var t = e.target;
        if (!t || !t.closest) return;
        if (!t.closest("#btnChatCall")) return;
        e.preventDefault();
        e.stopPropagation();
        if (e.stopImmediatePropagation) e.stopImmediatePropagation();
        startOutCall();
    }, true);

    /* ================= 频率页 ================= */
    var MODE_ROWS = [["text", "文字"], ["emoji", "emoji"], ["sticker", "表情包"], ["textEmoji", "文字 + emoji"], ["combo", "多条组合"], ["sentence", "造句"]];
    var MODE_DEFAULTS = { text: 40, emoji: 10, sticker: 10, textEmoji: 20, combo: 20, sentence: 10 };

    function replyModes() {
        var d = mainData();
        var p = (d.settings && d.settings.permission) || {};
        var m = p.replyModes && typeof p.replyModes === "object" ? p.replyModes : {};
        var out = {};
        MODE_ROWS.forEach(function (row) {
            var cfg = m[row[0]];
            out[row[0]] = cfg && typeof cfg.weight === "number" ? Math.max(0, cfg.weight) : MODE_DEFAULTS[row[0]];
        });
        return out;
    }
    function pctTotal(w) { var t = 0; for (var k in w) t += w[k]; return t; }
    function percentOf(w, key) { var t = pctTotal(w); return t ? Math.round(w[key] / t * 100) : 0; }

    function buildPercentCard() {
        var body = $("freqBody");
        if (!body || body.querySelector("[data-freq-percent]")) return;
        var w = replyModes();
        var perm = (mainData().settings && mainData().settings.permission) || {};

        var card = document.createElement("div");
        card.className = "group-card control-card";
        card.setAttribute("data-freq-percent", "1");
        card.innerHTML = '<div class="card-title">他回复的方式（按百分比）</div>';

        MODE_ROWS.forEach(function (row) {
            var key = row[0], label = row[1];
            var block = document.createElement("div");
            block.className = "control-block";
            block.innerHTML =
                '<div class="control-head"><span class="control-label">' + label + '</span><span class="control-value" data-pct-val="' + key + '">' + percentOf(w, key) + '%</span></div>' +
                '<input class="slider" type="range" data-pct-key="' + key + '" min="0" max="100" step="1" value="' + w[key] + '">';
            card.appendChild(block);
        });

        var block2 = document.createElement("div");
        block2.className = "control-block";
        block2.innerHTML =
            '<div class="control-head"><span class="control-label">造句最少用几个词</span><span class="control-value" data-sent-min>' + (perm.sentMin || 3) + '个</span></div>' +
            '<input class="slider" type="range" data-sent-key="min" min="2" max="10" step="1" value="' + (perm.sentMin || 3) + '">' +
            '<div class="control-head"><span class="control-label">造句最多用几个词</span><span class="control-value" data-sent-max>' + (perm.sentMax || 5) + '个</span></div>' +
            '<input class="slider" type="range" data-sent-key="max" min="2" max="12" step="1" value="' + (perm.sentMax || 5) + '">';
        card.appendChild(block2);

        var btns = document.createElement("div");
        btns.className = "control-block";
        btns.innerHTML = '<button class="wide-btn" data-pct-act="test" type="button">让他回一句试试</button>';
        card.appendChild(btns);

        card.addEventListener("input", function (e) {
            var key = e.target.getAttribute && e.target.getAttribute("data-pct-key");
            if (key) {
                var cur = replyModes();
                cur[key] = Number(e.target.value) || 0;
                MODE_ROWS.forEach(function (row) {
                    var lbl = card.querySelector('[data-pct-val="' + row[0] + '"]');
                    if (lbl) lbl.textContent = percentOf(cur, row[0]) + "%";
                });
            }
            var sk = e.target.getAttribute && e.target.getAttribute("data-sent-key");
            if (sk) {
                var v = Number(e.target.value) || 2;
                var lbl2 = card.querySelector(sk === "min" ? "[data-sent-min]" : "[data-sent-max]");
                if (lbl2) lbl2.textContent = v + "个";
            }
        });

        card.addEventListener("change", function (e) {
            var key = e.target.getAttribute && e.target.getAttribute("data-pct-key");
            if (key) { if (window.philosSetReplyWeights) window.philosSetReplyWeights(replyModes()); return; }
            var sk = e.target.getAttribute && e.target.getAttribute("data-sent-key");
            if (sk) {
                var d = mainData();
                if (!d.settings) d.settings = {};
                if (!d.settings.permission) d.settings.permission = {};
                var v = Number(e.target.value) || 2;
                if (sk === "min") d.settings.permission.sentMin = v;
                else d.settings.permission.sentMax = v;
                var p = d.settings.permission;
                if (p.sentMax < p.sentMin) p.sentMax = p.sentMin;
                try { localStorage.setItem(MAIN_KEY, JSON.stringify(d)); } catch (err) {}
                if (window.philosReload) setTimeout(window.philosReload, 120);
            }
        });

        card.addEventListener("click", function (e) {
            var btn = e.target.closest ? e.target.closest("[data-pct-act]") : null;
            if (!btn) return;
            var chat = document.getElementById("appChat");
            if (chat) chat.click();
        });

        body.appendChild(card);
    }

    function orderFreq() {
        var body = $("freqBody");
        if (!body) return;
        var cards = Array.prototype.slice.call(body.children);
        if (cards.length < 3) return;
        function text(c) { return (c.textContent || "").slice(0, 40); }
        function find(kw) {
            for (var i = 0; i < cards.length; i++) if (text(cards[i]).indexOf(kw) >= 0) return cards[i];
            return null;
        }
        var groups = [
            find("回复延迟"),
            body.querySelector("[data-freq-percent]"),
            find("他回复的条数"),
            find("主动发消息"),
            find("主动打电话"),
            find("拍一拍"),
            body.querySelector("[data-philos-testcard]")
        ];
        var used = [];
        groups.forEach(function (el) {
            if (!el || used.indexOf(el) >= 0) return;
            used.push(el);
            body.appendChild(el);
        });
        cards.forEach(function (el) { if (used.indexOf(el) < 0) body.appendChild(el); });
    }

    var clamping = false;
    function capIntervals() {
        ["permission.activeMax", "permission.callMax"].forEach(function (k) {
            var el = document.querySelector('[data-key="' + k + '"]');
            if (!el) return;
            if (el.getAttribute("max") !== String(CAP_MIN)) { el.setAttribute("max", String(CAP_MIN)); el.max = CAP_MIN; }
            if (Number(el.value) > CAP_MIN) el.value = CAP_MIN;
        });
        var patMax = document.querySelector('[data-pat-key="max"]');
        if (patMax) {
            if (patMax.getAttribute("max") !== String(CAP_MIN)) { patMax.setAttribute("max", String(CAP_MIN)); patMax.max = CAP_MIN; }
            if (Number(patMax.value) > CAP_MIN) patMax.value = CAP_MIN;
        }
        if (clamping) return;
        var changed = false;
        var d = mainData();
        var p = d.settings && d.settings.permission;
        if (p) {
            if (typeof p.activeMax === "number" && p.activeMax > CAP_MIN) { p.activeMax = CAP_MIN; changed = true; }
            if (typeof p.callMax === "number" && p.callMax > CAP_MIN) { p.callMax = CAP_MIN; changed = true; }
            if (typeof p.activeMin === "number" && p.activeMin > CAP_MIN) { p.activeMin = CAP_MIN; changed = true; }
            if (typeof p.callMin === "number" && p.callMin > CAP_MIN) { p.callMin = CAP_MIN; changed = true; }
        }
        var iv = null;
        try { iv = JSON.parse(localStorage.getItem(PAT_IV_KEY) || "null"); } catch (e) { iv = null; }
        if (iv && typeof iv === "object" && typeof iv.max === "number" && iv.max > CAP_MIN) {
            iv.max = CAP_MIN;
            if (iv.min > iv.max) iv.min = iv.max;
            try { localStorage.setItem(PAT_IV_KEY, JSON.stringify(iv)); } catch (e) {}
        }
        if (changed) {
            clamping = true;
            saveMain(d);
            if (window.philosReload) setTimeout(function () { clamping = false; window.philosReload(); }, 150);
            else setTimeout(function () { clamping = false; }, 400);
        }
    }

    function ensureFreqReady() { buildPercentCard(); orderFreq(); capIntervals(); }

    document.addEventListener("click", function (e) {
        var t = e.target;
        if (!t || !t.closest) return;
        if (!t.closest("#btnFreq")) return;
        setTimeout(ensureFreqReady, 20);
        setTimeout(ensureFreqReady, 120);
    }, true);

    /* ================= 造句分类 ================= */
    function wordStore() {
        var v = null;
        try { v = JSON.parse(localStorage.getItem(WORD_KEY) || "null"); } catch (e) { v = null; }
        if (Array.isArray(v)) {
            v = { items: v.filter(function (s) { return typeof s === "string" && s.trim(); })
                .map(function (t) { return { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), text: t, category: "未分类" }; }), categories: [] };
        }
        if (!v || typeof v !== "object") v = {};
        if (!Array.isArray(v.items)) v.items = [];
        if (!Array.isArray(v.categories)) v.categories = [];
        return v;
    }
    function saveWordStore(v) { try { localStorage.setItem(WORD_KEY, JSON.stringify(v)); } catch (e) { alert("保存失败。"); } }

    var wcatEditing = "";
    function buildCatSheet() {
        if ($("wceSheet")) return;
        var mask = document.createElement("div");
        mask.className = "wce-mask";
        mask.id = "wceMask";
        var sheet = document.createElement("div");
        sheet.className = "wce-sheet";
        sheet.id = "wceSheet";
        sheet.innerHTML =
            '<div class="wce-title" id="wceTitle">编辑分类</div>' +
            '<input class="wce-input" id="wceInput" type="text" maxlength="12" placeholder="分类名称" autocomplete="off">' +
            '<div class="wce-row"><button class="wce-btn ghost" id="wceCancel" type="button">取消</button><button class="wce-btn primary" id="wceSave" type="button">保存</button></div>' +
            '<div class="wce-row"><button class="wce-btn danger" id="wceDel" type="button">删除这个分类</button></div>';
        document.body.appendChild(mask);
        document.body.appendChild(sheet);
        mask.addEventListener("click", closeCatSheet);
        $("wceCancel").addEventListener("click", closeCatSheet);
        $("wceSave").addEventListener("click", saveCatRename);
        $("wceDel").addEventListener("click", deleteCat);
    }
    function openCatSheet(name) {
        buildCatSheet();
        wcatEditing = name;
        $("wceTitle").textContent = "编辑分类「" + name + "」";
        $("wceInput").value = name;
        $("wceMask").classList.add("show");
        $("wceSheet").classList.add("show");
        setTimeout(function () { try { $("wceInput").focus(); $("wceInput").select(); } catch (e) {} }, 60);
    }
    function closeCatSheet() {
        var mask = $("wceMask"), sheet = $("wceSheet");
        if (mask) mask.classList.remove("show");
        if (sheet) sheet.classList.remove("show");
        wcatEditing = "";
    }
    function refreshWordUI() { var chip = document.querySelector("[data-sub-chips] .ck-chip"); if (chip) chip.click(); }
    function saveCatRename() {
        var next = ($("wceInput") ? $("wceInput").value : "").trim();
        if (!wcatEditing) { closeCatSheet(); return; }
        if (!next || next === wcatEditing) { closeCatSheet(); return; }
        if (next === "全部" || next === "未分类") { alert("这个名字不能用。"); return; }
        var st = wordStore();
        var i = st.categories.indexOf(wcatEditing);
        if (i >= 0) st.categories[i] = next;
        else st.categories.push(next);
        st.categories = st.categories.filter(function (n, idx, arr) { return n && arr.indexOf(n) === idx; });
        st.items.forEach(function (it) { if (it && (it.category || "未分类") === wcatEditing) it.category = next; });
        saveWordStore(st);
        closeCatSheet();
        refreshWordUI();
    }
    function deleteCat() {
        if (!wcatEditing) return;
        if (!confirm("删除分类「" + wcatEditing + "」？里面的词会移到「未分类」。")) return;
        var st = wordStore();
        st.categories = st.categories.filter(function (n) { return n !== wcatEditing; });
        st.items.forEach(function (it) { if (it && (it.category || "未分类") === wcatEditing) it.category = "未分类"; });
        saveWordStore(st);
        closeCatSheet();
        refreshWordUI();
    }

    document.addEventListener("click", function (e) {
        var t = e.target;
        if (!t || !t.closest) return;
        var chip = t.closest("[data-sub-chips] .ck-chip");
        if (!chip) return;
        if (!chip.classList.contains("active")) return;
        var name = (chip.textContent || "").trim();
        if (!name || name === "全部" || name === "未分类" || name.indexOf("分类") === 0) return;
        e.stopPropagation();
        e.preventDefault();
        openCatSheet(name);
    }, true);

    /* ================= 样式 ================= */
    function injectStyles() {
        if (document.getElementById("philos-phone-style")) return;
        var st = document.createElement("style");
        st.id = "philos-phone-style";
        st.textContent =
            ".ph-view{position:fixed;inset:0;z-index:486;display:none;flex-direction:column;overflow:hidden;}" +
            ".ph-view.show{display:flex;}" +
            ".ph-bg{position:absolute;inset:0;background-color:#D9DEE4;background-size:cover;background-position:center;}" +
            ".ph-scrim{position:absolute;inset:0;background:linear-gradient(180deg,rgba(255,255,255,0.10) 0%,rgba(255,255,255,0) 34%,rgba(30,40,55,0.14) 100%);pointer-events:none;}" +
            ".ph-content{position:relative;z-index:2;display:flex;flex-direction:column;height:100%;min-height:0;}" +
            ".ph-top{flex:0 0 auto;display:flex;align-items:center;justify-content:space-between;padding:calc(env(safe-area-inset-top) + 10px) 14px 0;}" +
            ".ph-btn{width:40px;height:40px;border-radius:13px;display:flex;align-items:center;justify-content:center;color:#2b323b;background:rgba(255,255,255,0.52);border:1px solid rgba(255,255,255,0.62);box-shadow:0 2px 10px rgba(50,70,95,0.10);}" +
            ".ph-btn .svg-icon{width:22px;height:22px;stroke-width:1.6;}" +
            ".ph-avatar{flex:0 0 auto;width:106px;height:106px;margin:30px auto 0;border-radius:50%;overflow:hidden;border:3px solid rgba(255,255,255,0.55);background:rgba(255,255,255,0.40);box-shadow:0 14px 34px rgba(35,50,70,0.22);display:flex;align-items:center;justify-content:center;color:#7d8ea2;font-size:32px;font-weight:600;padding:0;}" +
            ".ph-avatar img{width:100%;height:100%;object-fit:cover;display:block;border-radius:50%;border:none;box-shadow:none;}" +
            ".ph-name{flex:0 0 auto;width:72%;margin:16px auto 0;height:38px;border:none;background:transparent;outline:none;text-align:center;font-size:21px;font-weight:600;letter-spacing:0.3px;color:#ffffff;text-shadow:0 2px 10px rgba(30,40,55,0.35);padding:0;}" +
            ".ph-name::placeholder{color:rgba(255,255,255,0.72);}" +
            ".ph-calls{flex:1 1 auto;min-height:0;display:flex;flex-direction:column;margin-top:24px;}" +
            ".ph-call-list{flex:1 1 auto;min-height:0;overflow-y:auto;padding:0 16px calc(env(safe-area-inset-bottom) + 26px);-webkit-mask-image:linear-gradient(180deg,transparent 0,#000 30px,#000 100%);mask-image:linear-gradient(180deg,transparent 0,#000 30px,#000 100%);}" +
            ".ph-call{background:rgba(255,255,255,0.52);border:1px solid rgba(255,255,255,0.58);border-radius:16px;padding:12px 14px;margin-bottom:10px;box-shadow:0 4px 14px rgba(45,65,90,0.10);}" +
            ".ph-call-text{font-size:14px;line-height:1.5;color:#252b33;word-break:break-word;}" +
            ".ph-call-time{font-size:11.5px;color:rgba(45,55,70,0.55);margin-top:4px;}" +
            ".ph-empty{text-align:center;font-size:13px;color:rgba(45,55,70,0.55);padding:40px 0;}" +
            ".philos-dot,.wx-unread{position:absolute;top:-4px;right:-4px;min-width:17px;height:17px;padding:0 4px;border-radius:9px;background:#ff3b30;color:#fff;font-size:10px;line-height:17px;text-align:center;font-weight:600;box-shadow:0 1px 4px rgba(0,0,0,.28);z-index:12;pointer-events:none;box-sizing:border-box;}" +
            "[data-philos-theme-row],[data-philos-ka-row]{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:0 16px;min-height:52px;}" +
            "[data-philos-theme-row] > span,[data-philos-ka-row] > span{font-size:16px;color:var(--text-primary);}" +
            "[data-philos-theme-row] .switch,[data-philos-ka-row] .switch{flex:0 0 auto;margin:0;}" +
            ".ahb-tip{font-size:12px;line-height:1.5;color:var(--text-secondary);padding:2px 16px 12px;}" +
            "#cardCats,#cardCats.cat-scroll,[data-sub-chips].ck-chips{display:flex !important;flex-wrap:wrap !important;align-items:center !important;" +
                "gap:8px !important;overflow:visible !important;overflow-x:visible !important;white-space:normal !important;" +
                "padding:4px 16px 10px !important;height:auto !important;max-height:none !important;}" +
            "#cardCats > *,[data-sub-chips] > *{flex:0 0 auto !important;}" +
            "html[data-bubble-preset=\"tail\"] .msg-row.me .msg-bubble{border-bottom-right-radius:5px !important;}" +
            "html[data-bubble-preset=\"tail\"] .msg-row.ta .msg-bubble{border-bottom-left-radius:5px !important;}" +
            "html[data-bubble-preset=\"tail\"] .pv-row.me .pv-bubble{border-bottom-right-radius:5px !important;}" +
            "html[data-bubble-preset=\"tail\"] .pv-row.ta .pv-bubble{border-bottom-left-radius:5px !important;}" +
            "html[data-bubble-preset=\"large\"] .msg-row .msg-bubble,html[data-bubble-preset=\"large\"] .pv-row .pv-bubble{border-radius:calc(var(--bubble-radius,16px) * 1.4) !important;}" +
            "html[data-bubble-preset=\"small\"] .msg-row .msg-bubble,html[data-bubble-preset=\"small\"] .pv-row .pv-bubble{border-radius:calc(var(--bubble-radius,16px) * 0.6) !important;" +
                "padding-top:calc(var(--bubble-pad-y,10px) * 0.7) !important;padding-bottom:calc(var(--bubble-pad-y,10px) * 0.7) !important;}" +
            "html[data-bubble-preset=\"square\"] .msg-row .msg-bubble,html[data-bubble-preset=\"square\"] .pv-row .pv-bubble{border-radius:5px !important;}" +
            ".call-pill,.call-mini-pill{position:fixed !important;z-index:700 !important;}" +
            ".call-pill{right:16px !important;bottom:calc(env(safe-area-inset-bottom) + 92px) !important;}" +
            ".call-mini-pill{right:16px !important;bottom:calc(env(safe-area-inset-bottom) + 150px) !important;}" +
            ".wce-mask{position:fixed;inset:0;z-index:940;background:rgba(16,20,26,0.32);display:none;}" +
            ".wce-mask.show{display:block;}" +
            ".wce-sheet{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%) scale(.94);opacity:0;pointer-events:none;z-index:941;" +
                "width:86%;max-width:330px;padding:18px;border-radius:20px;background:#ffffff;border:1px solid rgba(255,255,255,0.9);" +
                "box-shadow:0 22px 50px rgba(20,30,45,0.24);transition:transform .18s ease,opacity .18s ease;}" +
            ".wce-sheet.show{transform:translate(-50%,-50%) scale(1);opacity:1;pointer-events:auto;}" +
            ".wce-title{font-size:16px;font-weight:600;color:#1b1d21;text-align:center;margin-bottom:14px;}" +
            ".wce-input{width:100%;height:44px;border-radius:12px;border:1px solid rgba(120,135,155,0.30);background:#fff;padding:0 12px;font-size:16px;color:#1b1d21;outline:none;box-sizing:border-box;}" +
            ".wce-row{display:flex;gap:10px;margin-top:12px;}" +
            ".wce-btn{flex:1;height:44px;border-radius:13px;font-size:15px;border:none;}" +
            ".wce-btn.ghost{background:rgba(120,132,148,0.14);color:#1b1d21;}" +
            ".wce-btn.primary{background:#5b7fa6;color:#fff;}" +
            ".wce-btn.danger{background:rgba(255,59,48,0.12);color:#ff3b30;}" +
            "[data-theme=\"dark\"] .wce-sheet{background:#1c1d21;border-color:rgba(255,255,255,0.12);}" +
            "[data-theme=\"dark\"] .wce-title{color:#f2f3f6;}" +
            "[data-theme=\"dark\"] .wce-input{background:rgba(255,255,255,0.08);border-color:rgba(255,255,255,0.14);color:#f2f3f6;}" +
            "[data-theme=\"dark\"] .wce-btn.ghost{background:rgba(255,255,255,0.10);color:#f2f3f6;}";
        document.head.appendChild(st);
    }

    function renderBackground() {
        if (!bgEl) return;
        var d = phoneData();
        if (d.bgImage && /^(data:image\/|https?:\/\/|blob:)/.test(d.bgImage)) {
            bgEl.style.backgroundImage = 'url("' + d.bgImage.replace(/"/g, "&quot;") + '")';
            bgEl.style.backgroundColor = "#D9DEE4";
        } else {
            bgEl.style.backgroundImage = "none";
            bgEl.style.backgroundColor = "#D9DEE4";
        }
    }

    function renderAvatar() {
        if (!avatarEl) return;
        var src = taAvatarSrc();
        if (src) avatarEl.innerHTML = '<img src="' + src.replace(/"/g, "&quot;") + '" alt="">';
        else avatarEl.textContent = (systemName() || "他").slice(0, 2);
    }

    function renderName() {
        if (!nameEl) return;
        if (document.activeElement === nameEl) return;
        var n = systemName();
        nameEl.value = n === "他" ? "" : n;
        nameEl.placeholder = "他的称呼（在设置里改）";
    }

    function renderCalls() {
        if (!listEl) return;
        var calls = getCalls();
        listEl.innerHTML = "";
        if (!calls.length) {
            var empty = document.createElement("div");
            empty.className = "ph-empty";
            empty.textContent = "还没有通话记录";
            listEl.appendChild(empty);
            return;
        }
        calls.forEach(function (c) {
            var card = document.createElement("div");
            card.className = "ph-call";
            var text = document.createElement("div");
            text.className = "ph-call-text";
            text.textContent = (c && c.text) || "语音通话";
            var time = document.createElement("div");
            time.className = "ph-call-time";
            time.textContent = fmtTime(c && c.time);
            card.appendChild(text);
            card.appendChild(time);
            listEl.appendChild(card);
        });
    }

    function compressImage(file, cb) {
        var url = URL.createObjectURL(file);
        var img = new Image();
        img.onload = function () {
            var max = 900;
            var scale = Math.min(1, max / Math.max(img.width, img.height));
            var w = Math.max(1, Math.round(img.width * scale));
            var h = Math.max(1, Math.round(img.height * scale));
            var c = document.createElement("canvas");
            c.width = w; c.height = h;
            c.getContext("2d").drawImage(img, 0, 0, w, h);
            var out = "";
            try { out = c.toDataURL("image/webp", 0.8); } catch (e) {}
            if (!out || out.indexOf("data:image/") !== 0) out = c.toDataURL("image/png");
            URL.revokeObjectURL(url);
            cb(out);
        };
        img.onerror = function () { URL.revokeObjectURL(url); cb(""); };
        img.src = url;
    }

    function build() {
        if (view) return;
        injectStyles();
        view = document.createElement("div");
        view.className = "ph-view";
        view.id = "philosPhone";
        view.innerHTML =
            '<div class="ph-bg" id="phBg"></div>' +
            '<div class="ph-scrim"></div>' +
            '<div class="ph-content">' +
                '<div class="ph-top">' +
                    '<button class="ph-btn" id="phBack" type="button"><svg class="svg-icon" viewBox="0 0 24 24"><use href="#ic-back"></use></svg></button>' +
                    '<button class="ph-btn" id="phBgBtn" type="button"><svg class="svg-icon" viewBox="0 0 24 24"><use href="#ic-image"></use></svg></button>' +
                '</div>' +
                '<button class="ph-avatar" id="phAvatar" type="button">Ta</button>' +
                '<input class="ph-name" id="phName" type="text" maxlength="16" placeholder="他的称呼（在设置里改）" autocomplete="off" autocapitalize="off" spellcheck="false">' +
                '<div class="ph-calls"><div class="ph-call-list" id="phCallList"></div></div>' +
            '</div>' +
            '<input type="file" id="phBgFile" accept="image/*" hidden>';
        document.body.appendChild(view);

        bgEl = $("phBg");
        listEl = $("phCallList");
        nameEl = $("phName");
        avatarEl = $("phAvatar");

        $("phBack").addEventListener("click", function () { close(); });
        $("phBgBtn").addEventListener("click", function () { var f = $("phBgFile"); if (f) f.click(); });
        $("phBgFile").addEventListener("change", function (e) {
            var f = e.target.files && e.target.files[0];
            var input = e.target;
            if (f) {
                compressImage(f, function (src) {
                    if (!src) return;
                    var d = phoneData();
                    d.bgImage = src;
                    savePhone(d);
                    renderBackground();
                });
            }
            input.value = "";
        });

        nameEl.addEventListener("input", function () {
            var val = nameEl.value.trim();
            if (syncTimer) clearTimeout(syncTimer);
            syncTimer = setTimeout(function () {
                var d = mainData();
                d.taName = val || "他";
                saveMain(d);
                var h = $("headerName");
                if (h) h.textContent = d.taName;
                if (window.philosReload) setTimeout(function () { window.philosReload(); }, 120);
                renderAvatar();
                applyMediaSession();
            }, 500);
        });

        avatarEl.addEventListener("click", function () { close(); startOutCall(); });
    }

    function open() {
        build();
        renderAvatar();
        renderName();
        renderCalls();
        renderBackground();
        view.classList.add("show");
        markRead();
        setTimeout(function () { if (listEl) listEl.scrollTop = 0; }, 30);
    }

    function close() { if (view) view.classList.remove("show"); }

    document.addEventListener("click", function (e) {
        var t = e.target;
        if (!t || !t.closest) return;
        if (!t.closest("#btnPhone")) return;
        e.preventDefault();
        e.stopPropagation();
        if (e.stopImmediatePropagation) e.stopImmediatePropagation();
        open();
    }, true);

    function init() {
        injectStyles();
        hookNotification();
        loadHb();
        loadModule("fixes.js");
        buildCatSheet();
        ensureThemeRow();
        ensureKeepAliveRow();
        ensureHbRow();
        normalizeHeroColors();
        syncBubblePreset();
        capIntervals();
        refreshPhoneBadge();
        refreshWxBadgeFallback();
        tryKeepAlive();
        startKaGuard();
        setTimeout(catchUp, 1500);

        if (unreadTimer) clearInterval(unreadTimer);
        unreadTimer = setInterval(function () {
            beat();
            if (document.hidden) return;
            ensureThemeRow();
            ensureKeepAliveRow();
            ensureHbRow();
            syncBubblePreset();
            refreshPhoneBadge();
            refreshWxBadgeFallback();
            try {
                var last = Number(localStorage.getItem(LAST_KEY) || 0);
                if (!last || Date.now() - last > 20000) localStorage.setItem(LAST_KEY, String(Date.now()));
            } catch (e) {}
            if (view && view.classList.contains("show")) { renderAvatar(); renderName(); }
            var fv = document.getElementById("freqView");
            if (fv && fv.classList.contains("show")) ensureFreqReady();
        }, 1500);

        document.addEventListener("pointerdown", function () { tryKeepAlive(); }, { once: true });

        document.addEventListener("visibilitychange", function () {
            if (document.hidden) {
                try { localStorage.setItem(LAST_KEY, String(Date.now())); } catch (e) {}
                return;
            }
            refreshPhoneBadge();
            refreshWxBadgeFallback();
            syncBubblePreset();
            tryKeepAlive();
            catchUp();
            updateHbRow();
        });
        window.addEventListener("focus", function () { syncBubblePreset(); refreshWxBadgeFallback(); tryKeepAlive(); });
        window.addEventListener("pagehide", function () {
            try { localStorage.setItem(LAST_KEY, String(Date.now())); } catch (e) {}
        });
    }

    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
    else setTimeout(init, 0);

    window.PhilosOpenPhone = open;
    window.PhilosStartCall = startOutCall;
})();
