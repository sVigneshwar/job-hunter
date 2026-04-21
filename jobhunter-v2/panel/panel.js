// ── JobHunter Panel v3 ────────────────────────────────────────────────────────

let currentTab = "analyser";
let currentResult = null;
let currentJobData = null;
let activeTabId = null;
let retryTimer = null;

// ── Boot ──────────────────────────────────────────────────────────────────────
document.addEventListener("DOMContentLoaded", () => {
  setupTabs();
  setupModal();
  getActiveTab();
});

function getActiveTab() {
  chrome.tabs.query({ active: true, currentWindow: true }, tabs => {
    if (!tabs[0]) return;
    activeTabId = tabs[0].id;
    updateSiteBadge(tabs[0].url);
    pingAndAnalyse();
  });
}

function updateSiteBadge(url) {
  const b = document.getElementById("siteBadge");
  if (!url) return;
  try {
    const h = new URL(url).hostname;
    if (h.includes("linkedin"))   b.textContent = "LinkedIn";
    else if (h.includes("indeed"))b.textContent = "Indeed";
    else if (h.includes("seek"))  b.textContent = "Seek";
    else if (h.includes("glassdoor")) b.textContent = "Glassdoor";
    else b.textContent = h.replace("www.", "").slice(0, 18);
  } catch(_) {}
}

// ── PING first, then request data ────────────────────────────────────────────
// This is the key fix — we check the content script is alive before asking for data
function pingAndAnalyse(attempt = 0) {
  if (!activeTabId) return;
  clearTimeout(retryTimer);

  if (currentTab !== "analyser") return;
  showScanning(attempt > 0 ? `Retrying… (${attempt})` : "Reading page…");

  chrome.tabs.sendMessage(activeTabId, { type: "PING" }, res => {
    if (chrome.runtime.lastError || !res?.ok) {
      // Content script not ready — inject it then retry
      chrome.scripting.executeScript(
        { target: { tabId: activeTabId }, files: ["content/reader.js"] },
        () => {
          if (chrome.runtime.lastError) {
            // Can't inject (e.g. chrome:// page)
            showNoJobPage("Can't run on this page.");
            return;
          }
          retryTimer = setTimeout(() => pingAndAnalyse(attempt + 1), 1500);
        }
      );
      return;
    }
    // Content script alive — get data
    fetchAndAnalyse();
  });
}

function fetchAndAnalyse() {
  chrome.tabs.sendMessage(activeTabId, { type: "GET_PAGE_DATA" }, data => {
    if (chrome.runtime.lastError || !data) {
      showNoJobPage("Page data unavailable.");
      return;
    }
    currentJobData = data;
    if (!data.title && (!data.description || data.description.length < 150)) {
      showNoJobPage("No job content detected on this page.");
      return;
    }
    chrome.runtime.sendMessage({ type: "ANALYSE", ...data }, res => {
      if (!res?.result) { showNoJobPage("Analysis failed."); return; }
      currentResult = res.result;
      renderAnalyser();
      // Trigger highlights in the content script after every successful analysis
      chrome.tabs.sendMessage(activeTabId, { type: "HIGHLIGHT_NOW" }, () => {
        if (chrome.runtime.lastError) {} // ignore if content script isn't ready
      });
    });
  });
}

// ── Listen for auto-push from content script ──────────────────────────────────
chrome.runtime.onMessage.addListener(msg => {
  if (msg.type === "PAGE_ANALYSED" && currentTab === "analyser") {
    currentJobData = msg.data;
    // Re-run analysis with fresh data
    chrome.runtime.sendMessage({ type: "ANALYSE", ...msg.data }, res => {
      if (res?.result) {
        currentResult = res.result;
        renderAnalyser();
        // Trigger highlights after auto-push too
        chrome.tabs.sendMessage(activeTabId, { type: "HIGHLIGHT_NOW" }, () => {
          if (chrome.runtime.lastError) {}
        });
      }
    });
  }
});

// ── Tab switching ─────────────────────────────────────────────────────────────
function setupTabs() {
  document.querySelectorAll(".tab").forEach(tab => {
    tab.addEventListener("click", () => {
      document.querySelectorAll(".tab").forEach(t => t.classList.remove("active"));
      tab.classList.add("active");
      currentTab = tab.dataset.tab;
      renderTab();
    });
  });
}

function renderTab() {
  if (currentTab === "analyser") {
    if (currentResult && currentJobData) renderAnalyser();
    else pingAndAnalyse();
  } else if (currentTab === "history") renderHistory();
  else if (currentTab === "settings") renderSettings();
}

// ── States ────────────────────────────────────────────────────────────────────
function showScanning(msg = "Reading page…") {
  if (currentTab !== "analyser") return;
  document.getElementById("content").innerHTML = `
    <div class="scanning">
      <div class="scan-spinner"></div>
      <div class="scan-text">${esc(msg)}</div>
    </div>`;
}

function showNoJobPage(reason = "") {
  if (currentTab !== "analyser") return;
  document.getElementById("content").innerHTML = `
    <div class="empty">
      <div class="empty-icon">🔍</div>
      <div class="empty-title">No job detected</div>
      <div class="empty-sub">${esc(reason) || "Open a job listing on LinkedIn, Indeed, Seek, Glassdoor, or any company career page."}</div>
    </div>
    <div style="padding:12px">
      <button class="btn btn-secondary" id="retryBtn" style="width:100%">🔄 Retry</button>
    </div>`;
  document.getElementById("retryBtn")?.addEventListener("click", () => pingAndAnalyse());
}

// ── Render analyser ───────────────────────────────────────────────────────────
function renderAnalyser() {
  if (currentTab !== "analyser") return;
  const r = currentResult;
  const d = currentJobData;
  if (!r || !d) { showNoJobPage(); return; }

  const col = r.recommendation === "strong" ? "#22c55e" : r.recommendation === "possible" ? "#f59e0b" : "#ef4444";
  const recLabel = { strong: "✅ Strong Match", possible: "⚠️ Possible Match", weak: "❌ Weak Match" }[r.recommendation];
  const C = 2 * Math.PI * 30;
  const offset = C - (r.overall / 100) * C;

  const visaIcon = r.visaStatus === "yes" ? "✅" : r.visaStatus === "no" ? "🚫" : "⚠️";
  const visaText = r.visaStatus === "yes" ? "Sponsorship confirmed in description"
    : r.visaStatus === "no" ? "No sponsorship mentioned"
    : "Visa not mentioned — verify manually";
  const visaBg = r.visaStatus === "yes" ? "yes" : r.visaStatus === "no" ? "no" : "unknown";

  document.getElementById("content").innerHTML = `
    <div class="analyser">

      <div class="status-bar">
        <div class="pulse active"></div>
        <span>${esc(d.source || "job page")} · live</span>
        <button id="refreshBtn" class="btn btn-secondary" style="margin-left:auto;padding:2px 8px;font-size:10px">↻</button>
      </div>

      <div class="job-info">
        <div class="job-title-text">${esc(d.title || "—")}</div>
        <div class="job-company-text">${r.countryFlag || ""} ${esc(d.company || "")}${d.location ? " · " + esc(d.location) : ""}</div>
      </div>

      <!-- Highlight legend -->
      <div style="display:flex;align-items:center;gap:5px;margin-bottom:10px;flex-wrap:wrap">
        <span class="hl-pill" style="background:#dcfce7;color:#16a34a;border:1px solid #16a34a44">✅ Visa confirmed</span>
        <span class="hl-pill" style="background:#fee2e2;color:#dc2626;border:1px solid #dc262644">🚫 No sponsorship</span>
        <span class="hl-pill" style="background:#dbeafe;color:#1d4ed8;border:1px solid #1d4ed844">🔧 Your skills</span>
        <span class="hl-pill" style="background:#ede9fe;color:#7c3aed;border:1px solid #7c3aed44">🌏 Country</span>
        <button class="hl-toggle on" id="hlToggle" title="Toggle keyword highlights on page">Highlights ON</button>
      </div>

      <!-- Score ring -->
      <div class="score-section">
        <div class="ring-wrap">
          <svg width="72" height="72" viewBox="0 0 72 72">
            <circle class="ring-bg" cx="36" cy="36" r="30"/>
            <circle class="ring-fill" cx="36" cy="36" r="30"
              stroke="${col}" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${offset.toFixed(1)}"/>
          </svg>
          <div class="ring-label">
            <div class="ring-pct" style="color:${col}">${r.overall}%</div>
            <div class="ring-sub">match</div>
          </div>
        </div>
        <div class="score-detail">
          <div class="score-label ${r.recommendation}">${recLabel}</div>
          <div class="sub-scores">
            ${subBar("Skills",   r.skillPct,   "skill")}
            ${subBar("Visa",     r.visaPct,    "visa")}
            ${subBar("Country",  r.countryPct, "country")}
          </div>
        </div>
      </div>

      <!-- Visa badge -->
      <div class="visa-badge ${visaBg}">
        <span style="font-size:16px">${visaIcon}</span>
        <div>
          <div style="font-weight:600">${visaText}</div>
          ${r.visaMatched ? `<div class="visa-signal">Detected: "${esc(r.visaMatched)}"</div>` : ""}
        </div>
      </div>

      <!-- Matched skills -->
      ${r.matchedSkills?.length ? `
      <div class="skills-section">
        <div class="section-label">Your skills found in this job</div>
        <div class="tags">${r.matchedSkills.map(s => `<span class="tag">${esc(s)}</span>`).join("")}</div>
      </div>` : ""}

      ${r.missingCore?.length ? `
      <div class="skills-section">
        <div class="section-label" style="color:var(--red)">Not found</div>
        <div class="tags">${r.missingCore.map(s => `<span class="tag missing">${esc(s)}</span>`).join("")}</div>
      </div>` : ""}

      <!-- Actions -->
      <div class="actions">
        ${r.easyApply && d.source === "linkedin" ? `
          <button class="btn btn-primary" id="autoApplyBtn">⚡ Auto Apply (Easy Apply)</button>` : ""}
        <div class="btn-row">
          <button class="btn btn-secondary" id="autofillBtn">📝 Autofill Form</button>
          <button class="btn btn-secondary" id="coverBtn">📄 Cover Letter</button>
        </div>
      </div>
      <div class="status-msg" id="statusMsg"></div>
    </div>`;

  // Bind
  document.getElementById("refreshBtn")?.addEventListener("click", () => pingAndAnalyse());

  document.getElementById("autoApplyBtn")?.addEventListener("click", () => {
    showMsg("info", "Clicking Easy Apply…");
    chrome.tabs.sendMessage(activeTabId, { type: "CLICK_EASY_APPLY" }, res => {
      if (!res?.ok) return showMsg("err", "Easy Apply button not found");
      showMsg("info", "Filling & submitting…");
      setTimeout(() => {
        chrome.tabs.sendMessage(activeTabId, { type: "AUTO_APPLY_LINKEDIN" }, res2 => {
          if (res2?.done) showMsg("ok", "✅ Application submitted!");
          else showMsg("err", "Could not submit: " + (res2?.reason || "unknown"));
        });
      }, 2500);
    });
  });

  document.getElementById("autofillBtn")?.addEventListener("click", () => {
    chrome.tabs.sendMessage(activeTabId, { type: "AUTOFILL" }, res => {
      showMsg(res?.ok ? "ok" : "err", res?.ok ? "✅ Form fields filled!" : "❌ No form fields found");
    });
  });

  // Highlight toggle
  let hlOn = true;
  document.getElementById("hlToggle")?.addEventListener("click", () => {
    hlOn = !hlOn;
    const btn = document.getElementById("hlToggle");
    if (hlOn) {
      btn.textContent = "Highlights ON"; btn.classList.add("on");
      chrome.tabs.sendMessage(activeTabId, { type: "HIGHLIGHT_NOW" });
    } else {
      btn.textContent = "Highlights OFF"; btn.classList.remove("on");
      chrome.tabs.sendMessage(activeTabId, { type: "CLEAR_HIGHLIGHTS" });
    }
  });

  document.getElementById("coverBtn")?.addEventListener("click", () => {
    chrome.runtime.sendMessage({ type: "GET_COVER_LETTER", company: d.company, role: d.title }, res => {
      document.getElementById("coverText").value = res?.letter || "";
      document.getElementById("coverModal").classList.add("show");
    });
  });
}

function subBar(name, pct, cls) {
  return `<div class="sub-row">
    <span class="sub-name">${name}</span>
    <div class="bar-track"><div class="bar-fill ${cls}" style="width:${pct}%"></div></div>
    <span class="sub-pct">${pct}%</span>
  </div>`;
}

// ── History ───────────────────────────────────────────────────────────────────
function renderHistory() {
  const content = document.getElementById("content");
  chrome.runtime.sendMessage({ type: "GET_HISTORY" }, res => {
    const history = res?.history || [];
    if (!history.length) {
      content.innerHTML = `<div class="empty"><div class="empty-icon">📋</div><div class="empty-title">No history yet</div><div class="empty-sub">Jobs you view will appear here.</div></div>`;
      return;
    }
    content.innerHTML = `<div class="history-list">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
        <span style="font-size:11px;color:var(--muted)">${history.length} jobs viewed</span>
        <button class="btn btn-danger" id="clearHistBtn" style="padding:3px 10px;font-size:10px">Clear</button>
      </div>
      ${history.map(h => {
        const r = h.result; const rec = r?.recommendation || "weak";
        const d = Math.floor((Date.now() - h.savedAt) / 86400000);
        const t = d === 0 ? "Today" : d === 1 ? "1d ago" : d + "d ago";
        return `<div class="history-card" data-url="${esc(h.url||"")}">
          <div class="hc-top">
            <div><div class="hc-title">${esc(h.title||"?")}</div><div class="hc-company">${r?.countryFlag||""} ${esc(h.company||"")} · ${t}</div></div>
            <div class="hc-score ${rec}">${r?.overall||0}%</div>
          </div>
          <div class="hc-tags">
            <span class="hc-tag">${h.source||"?"}</span>
            ${r?.visaStatus==="yes"?'<span class="hc-tag" style="color:var(--green)">✅ Visa</span>':""}
            ${r?.visaStatus==="no"?'<span class="hc-tag" style="color:var(--red)">🚫 No visa</span>':""}
          </div>
        </div>`;
      }).join("")}
    </div>`;

    document.getElementById("clearHistBtn")?.addEventListener("click", () => {
      if (confirm("Clear all history?")) chrome.runtime.sendMessage({ type: "CLEAR_HISTORY" }, () => renderHistory());
    });
    document.querySelectorAll(".history-card[data-url]").forEach(card => {
      card.addEventListener("click", () => { const u = card.dataset.url; if(u) chrome.tabs.create({url:u}); });
    });
  });
}

// ── Settings ──────────────────────────────────────────────────────────────────
function renderSettings() {
  document.getElementById("content").innerHTML = `
    <div class="settings-wrap">
      <div class="s-row"><div class="s-label">Profile</div>
        <div class="s-value">Vigneshwar S · vigneshwar.s1996@gmail.com</div>
        <div class="s-value" style="color:var(--muted)">+91 9500013901 · Chennai · 8 yrs</div>
      </div>
      <hr class="s-divider"/>
      <div class="s-row">
        <div class="s-label">Password (AES-256 encrypted · only fills on trusted portals)</div>
        <input type="password" class="s-input" id="pwInput" placeholder="Enter portal password" autocomplete="new-password"/>
        <button class="btn btn-secondary" id="savePwBtn" style="margin-top:6px">Save encrypted</button>
        <div class="save-ok" id="pwOk">✅ Encrypted and saved</div>
      </div>
      <hr class="s-divider"/>
      <div class="s-row">
        <div class="s-label">Claude API Key (optional — for AI cover letters)</div>
        <input type="password" class="s-input" id="apiInput" placeholder="sk-ant-api03-…" autocomplete="off"/>
        <button class="btn btn-secondary" id="saveApiBtn" style="margin-top:6px">Save key</button>
        <div class="save-ok" id="apiOk">✅ Key saved</div>
      </div>
      <hr class="s-divider"/>
      <button class="btn btn-danger" id="clearAllBtn">🗑️ Clear all history</button>
    </div>`;

  chrome.storage.local.get(["apiKey","encPassword"], d => {
    if (d.apiKey) document.getElementById("apiInput").value = d.apiKey;
    if (d.encPassword) document.getElementById("pwInput").placeholder = "Password saved — click to change";
  });

  document.getElementById("savePwBtn")?.addEventListener("click", () => {
    const pw = document.getElementById("pwInput").value.trim();
    if (!pw) return;
    chrome.runtime.sendMessage({ type: "SAVE_PASSWORD", password: pw }, () => {
      document.getElementById("pwInput").value = "";
      document.getElementById("pwInput").placeholder = "Password saved — click to change";
      flash("pwOk");
    });
  });

  document.getElementById("saveApiBtn")?.addEventListener("click", () => {
    const k = document.getElementById("apiInput").value.trim();
    if (!k) return;
    chrome.storage.local.set({ apiKey: k }, () => flash("apiOk"));
  });

  document.getElementById("clearAllBtn")?.addEventListener("click", () => {
    if (confirm("Clear all history?")) chrome.runtime.sendMessage({ type: "CLEAR_HISTORY" }, () => alert("Done."));
  });
}

function flash(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.add("show");
  setTimeout(() => el.classList.remove("show"), 2500);
}

// ── Modal ─────────────────────────────────────────────────────────────────────
function setupModal() {
  ["closeModal","closeModal2"].forEach(id => {
    document.getElementById(id)?.addEventListener("click", () => document.getElementById("coverModal").classList.remove("show"));
  });
  document.getElementById("copyCover")?.addEventListener("click", () => {
    navigator.clipboard.writeText(document.getElementById("coverText").value).then(() => {
      const b = document.getElementById("copyCover");
      b.textContent = "✅ Copied!";
      setTimeout(() => b.textContent = "📋 Copy", 2000);
    });
  });
}

// ── Status msg ────────────────────────────────────────────────────────────────
function showMsg(type, text) {
  const el = document.getElementById("statusMsg");
  if (!el) return;
  el.textContent = text;
  el.className = `status-msg show ${type}`;
  setTimeout(() => el.classList.remove("show"), 4000);
}

// ── Escape ────────────────────────────────────────────────────────────────────
function esc(s) {
  return String(s||"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
}

// ── Tab/URL change listeners ──────────────────────────────────────────────────
chrome.tabs.onActivated.addListener(({ tabId }) => {
  activeTabId = tabId;
  currentResult = null; currentJobData = null;
  chrome.tabs.get(tabId, tab => {
    updateSiteBadge(tab?.url || "");
    if (currentTab === "analyser") pingAndAnalyse();
  });
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (tabId !== activeTabId || changeInfo.status !== "complete") return;
  currentResult = null; currentJobData = null;
  chrome.tabs.get(tabId, tab => {
    updateSiteBadge(tab?.url || "");
    if (currentTab === "analyser") pingAndAnalyse();
  });
});
