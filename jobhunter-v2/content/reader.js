// ── JobHunter Reader v5 ───────────────────────────────────────────────────────
if (window.__jh_v5) { /* skip */ } else {
window.__jh_v5 = true;

const SITE = (() => {
  const h = location.hostname;
  if (h.includes("linkedin"))  return "linkedin";
  if (h.includes("indeed"))    return "indeed";
  if (h.includes("seek"))      return "seek";
  if (h.includes("glassdoor")) return "glassdoor";
  return "other";
})();

// ── Keyword sets for highlighting ─────────────────────────────────────────────
const HL = {
  visa_yes: {
    color: "#16a34a", bg: "#dcfce7",
    words: ["visa sponsorship","sponsor visa","will sponsor","sponsorship provided",
      "sponsorship available","visa support","relocation assistance","relocation package",
      "relocation support","482 visa","tss visa","aewv","accredited employer","tier 2",
      "skilled worker visa","work permit provided","global talent","we sponsor",
      "happy to sponsor","can sponsor","able to sponsor","visa sponsorship available",
      "open to international","international candidates welcome"]
  },
  visa_no: {
    color: "#dc2626", bg: "#fee2e2",
    words: ["no visa sponsorship","no sponsorship","cannot sponsor","unable to sponsor",
      "will not sponsor","does not sponsor","do not sponsor","us only","citizens only",
      "permanent residents only","must have right to work","local candidates only","no work visa"]
  },
  skill: {
    color: "#1d4ed8", bg: "#dbeafe",
    words: ["react","reactjs","react.js","typescript","javascript","frontend","front-end",
      "next.js","nextjs","redux","redux toolkit","html5","css3","scss","webpack","vite",
      "jest","tailwind","styled-components","graphql","core web vitals","wcag","accessibility",
      "i18n","internationalisation","internationalization","chrome extension","micro frontend"]
  },
  country: {
    color: "#7c3aed", bg: "#ede9fe",
    words: ["australia","sydney","melbourne","brisbane","perth","canberra",
      "new zealand","auckland","wellington","germany","berlin","munich","hamburg",
      "japan","tokyo","osaka","canada","toronto","vancouver","ireland","dublin"]
  }
};

// ── Highlight keywords on the page ───────────────────────────────────────────
const HIGHLIGHT_CLASS = "jh-highlight";
let highlightStyleInjected = false;
let hlObserver = null;
let hlEnabled = true;

function injectHighlightStyle() {
  if (highlightStyleInjected) return;
  highlightStyleInjected = true;
  const s = document.createElement("style");
  s.id = "jh-highlight-style";
  s.textContent = `
    .jh-highlight {
      border-radius: 3px !important;
      padding: 1px 3px !important;
      font-weight: 700 !important;
      cursor: default !important;
      display: inline !important;
    }
    .jh-highlight:hover { filter: brightness(0.9); }
  `;
  (document.head || document.documentElement).appendChild(s);
}

function clearHighlights() {
  // Stop observer while we modify DOM
  if (hlObserver) { hlObserver.disconnect(); hlObserver = null; }
  document.querySelectorAll("." + HIGHLIGHT_CLASS).forEach(el => {
    const parent = el.parentNode;
    if (!parent) return;
    parent.replaceChild(document.createTextNode(el.textContent || ""), el);
    parent.normalize();
  });
}

// Core: walk a container and highlight all keyword matches
function applyHighlightsToContainer(container) {
  if (!container || !hlEnabled) return;
  injectHighlightStyle();

  // Build sorted phrase list (longest first)
  const allPhrases = [];
  for (const [, cfg] of Object.entries(HL)) {
    for (const word of cfg.words) {
      allPhrases.push({ word: word.toLowerCase(), color: cfg.color, bg: cfg.bg });
    }
  }
  allPhrases.sort((a, b) => b.word.length - a.word.length);

  // Collect all text nodes recursively
  function collectTextNodes(root) {
    const nodes = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        const p = node.parentElement;
        if (!p) return NodeFilter.FILTER_REJECT;
        const tag = p.tagName.toLowerCase();
        if (["script","style","noscript","textarea","input"].includes(tag)) return NodeFilter.FILTER_REJECT;
        // Skip already-highlighted nodes
        if (p.closest("." + HIGHLIGHT_CLASS)) return NodeFilter.FILTER_REJECT;
        if ((node.nodeValue || "").trim().length < 2) return NodeFilter.FILTER_SKIP;
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    let n;
    while ((n = walker.nextNode())) nodes.push(n);
    return nodes;
  }

  const textNodes = collectTextNodes(container);

  for (const tNode of textNodes) {
    if (!tNode.parentNode) continue;
    const raw = tNode.nodeValue || "";
    const lower = raw.toLowerCase();

    for (const { word, color, bg } of allPhrases) {
      const idx = lower.indexOf(word);
      if (idx === -1) continue;

      // Split the text node around the match
      const before = document.createTextNode(raw.slice(0, idx));
      const mark = document.createElement("mark");
      mark.className = HIGHLIGHT_CLASS;
      // Inline style with !important via setAttribute so LinkedIn can't override
      mark.setAttribute("style",
        `background:${bg} !important;color:${color} !important;` +
        `border:1.5px solid ${color} !important;border-radius:3px !important;` +
        `padding:1px 3px !important;font-weight:700 !important;display:inline !important;`
      );
      mark.textContent = raw.slice(idx, idx + word.length);
      const after = document.createTextNode(raw.slice(idx + word.length));

      const parent = tNode.parentNode;
      try {
        parent.insertBefore(before, tNode);
        parent.insertBefore(mark, tNode);
        parent.insertBefore(after, tNode);
        parent.removeChild(tNode);
      } catch(_) {}
      break; // one match per text node, move to next
    }
  }
}

function highlightKeywords(container) {
  if (!container || !hlEnabled) return;
  // Clear previous highlights first
  clearHighlights();
  // Apply fresh highlights
  applyHighlightsToContainer(container);

  // Track text length to detect REAL content changes vs trivial DOM mutations
  // (LinkedIn's React fires dozens of DOM mutations for images, analytics, etc.
  //  which used to reset the debounce timer before highlights could be re-applied)
  let baseTextLen = (container.innerText || "").length;
  let reHighlightTimer = null;

  hlObserver = new MutationObserver(() => {
    if (!hlEnabled) return;
    clearTimeout(reHighlightTimer);
    reHighlightTimer = setTimeout(() => {
      const fresh = getDescriptionContainer();
      if (!fresh) return;
      const newLen = (fresh.innerText || "").length;
      // Only re-highlight if text content changed substantially
      // (our own marks don't change innerText length, but a full re-render does)
      if (Math.abs(newLen - baseTextLen) > 80) {
        baseTextLen = newLen;
        highlightKeywords(fresh);
      } else if (!fresh.querySelector("." + HIGHLIGHT_CLASS)) {
        // Marks were wiped (e.g. LinkedIn re-rendered) but text is same — re-apply only
        applyHighlightsToContainer(fresh);
      }
    }, 800);
  });
  hlObserver.observe(container, { childList: true, subtree: true });
}

// ── Find the job description container ───────────────────────────────────────
function getDescriptionContainer() {
  const selMap = {
    // LinkedIn selectors ordered from most-specific/current to fallback
    linkedin:  [
      "#job-details",
      ".jobs-description__content",
      ".jobs-description",
      ".job-view-layout",
      "[class*='job-details']",
      ".scaffold-layout__detail"
    ],
    indeed:    ["#jobDescriptionText", ".jobsearch-jobDescriptionText", "[class*='jobDescription']"],
    seek:      ["[data-automation='jobAdDetails']", "[class*='jobDescription']"],
    glassdoor: [".jobDescriptionContent", "[class*='JobDescription']"],
    other:     [
      "[class*='description']", "[class*='job-detail']",
      "[class*='jobDescription']", "main", "article"
    ]
  };
  const sels = selMap[SITE] || selMap.other;
  for (const sel of sels) {
    const el = document.querySelector(sel);
    if (el && (el.innerText || "").trim().length > 50) return el;
  }
  return null;
}

// ── Expand "...more" buttons ──────────────────────────────────────────────────
function expandMore() {
  const sels = [
    ".jobs-description__footer-button",
    ".jobs-description__see-more-button",
    ".see-more-less-html__button--more",
    "button[aria-label*='see more']",
    "button[aria-label*='Show more']",
    "[data-automation='job-detail-show-more']",
    "#jobDescriptionText button",
    "button.show-more",
    "button[class*='show-more']"
  ];
  sels.forEach(sel => {
    document.querySelectorAll(sel).forEach(btn => {
      const t = (btn.innerText || btn.getAttribute("aria-label") || "").toLowerCase();
      if (t.includes("more") || t.includes("show") || t.includes("expand")) {
        try { btn.click(); } catch(_) {}
      }
    });
  });
}

// ── Extract job data ──────────────────────────────────────────────────────────
function extract() {
  let title = "", company = "", location = "", description = "", jobId = null;

  if (SITE === "linkedin") {
    title = (
      document.querySelector(".job-details-jobs-unified-top-card__job-title h1") ||
      document.querySelector(".jobs-unified-top-card__job-title h1") ||
      document.querySelector("h1.t-24") || document.querySelector("h1")
    )?.innerText?.trim() || "";
    company = (
      document.querySelector(".job-details-jobs-unified-top-card__company-name a") ||
      document.querySelector(".job-details-jobs-unified-top-card__company-name") ||
      document.querySelector(".jobs-unified-top-card__company-name a") ||
      document.querySelector(".jobs-unified-top-card__company-name")
    )?.innerText?.trim() || "";
    location = (
      document.querySelector(".job-details-jobs-unified-top-card__primary-description-container") ||
      document.querySelector(".jobs-unified-top-card__bullet") ||
      document.querySelector(".job-details-jobs-unified-top-card__bullet")
    )?.innerText?.trim() || "";
    description = (
      document.querySelector("#job-details") ||
      document.querySelector(".jobs-description__content") ||
      document.querySelector(".jobs-description")
    )?.innerText?.trim() || "";
    const m = window.location.href.match(/currentJobId=(\d+)|\/view\/(\d+)/);
    if (m) jobId = "li_" + (m[1] || m[2]);

  } else if (SITE === "indeed") {
    title    = (document.querySelector("h1.jobsearch-JobInfoHeader-title") || document.querySelector("h1"))?.innerText?.trim() || "";
    company  = document.querySelector("[data-testid='inlineHeader-companyName']")?.innerText?.trim() || "";
    location = document.querySelector("[data-testid='job-location']")?.innerText?.trim() || "";
    description = (document.querySelector("#jobDescriptionText") || document.querySelector(".jobsearch-jobDescriptionText"))?.innerText?.trim() || "";
    const jk = new URLSearchParams(window.location.search).get("jk");
    if (jk) jobId = "in_" + jk;

  } else if (SITE === "seek") {
    title    = (document.querySelector("[data-automation='job-detail-title']") || document.querySelector("h1"))?.innerText?.trim() || "";
    company  = document.querySelector("[data-automation='advertiser-name']")?.innerText?.trim() || "";
    location = document.querySelector("[data-automation='job-detail-location']")?.innerText?.trim() || "";
    description = document.querySelector("[data-automation='jobAdDetails']")?.innerText?.trim() || "";
    const m2 = window.location.href.match(/\/(\d+)(?:\?|$)/);
    if (m2) jobId = "sk_" + m2[1];

  } else if (SITE === "glassdoor") {
    title    = (document.querySelector("[data-test='job-title']") || document.querySelector("h1"))?.innerText?.trim() || "";
    company  = document.querySelector("[data-test='employer-name']")?.innerText?.trim() || "";
    location = document.querySelector("[data-test='location']")?.innerText?.trim() || "";
    description = document.querySelector(".jobDescriptionContent")?.innerText?.trim() || "";

  } else {
    title    = document.querySelector("h1")?.innerText?.trim() || document.title || "";
    company  = window.location.hostname.replace("www.", "");
    description = (document.querySelector("[class*='description'],[class*='job-detail'],main") || document.body)?.innerText?.slice(0, 8000) || "";
  }

  if (!description || description.length < 150) {
    description = document.body?.innerText?.slice(0, 8000) || "";
  }

  return { title, company, location, description, jobId, source: SITE, url: window.location.href };
}

// ── Main: analyse + highlight ─────────────────────────────────────────────────
let lastJobId = null;
let analysisTimeout = null;

function analyseNow(fromClick = false) {
  clearTimeout(analysisTimeout);

  expandMore();

  // Small wait after expand click
  const wait = fromClick ? 200 : 0;
  setTimeout(() => {
    const data = extract();
    const currentId = data.jobId || data.url;

    // Highlight regardless of whether jobId changed
    const container = getDescriptionContainer();
    if (container) {
      highlightKeywords(container);
    } else {
      // Container not ready yet — retry once more after 2s
      setTimeout(() => {
        const c2 = getDescriptionContainer();
        if (c2 && hlEnabled) highlightKeywords(c2);
      }, 2000);
    }

    // Only re-send analysis if job actually changed
    if (currentId === lastJobId && !fromClick) return;
    lastJobId = currentId;

    if (!data.title && data.description.length < 150) return;

    chrome.runtime.sendMessage({ type: "ANALYSE", ...data }, () => {
      chrome.runtime.sendMessage({ type: "PAGE_ANALYSED", data });
    });
  }, wait);
}

// ── Only activate on job sites ───────────────────────────────────────────────
const IS_JOB_SITE = [
  "linkedin.com","indeed.com","seek.com","glassdoor.com",
  "greenhouse.io","lever.co","workday.com","myworkdayjobs.com",
  "ashbyhq.com","smartrecruiters.com","bamboohr.com","jobvite.com","taleo.net"
].some(d => location.hostname.includes(d));

if (!IS_JOB_SITE) {
  // Not a job site — do nothing, exit silently
  // (script is injected on all_urls but should only act on job sites)
} else {

// ── Click listener — re-analyse on any click ─────────────────────────────────
let clickDebounce = null;
document.addEventListener("click", (e) => {
  if (e.target.classList?.contains(HIGHLIGHT_CLASS)) return;
  clearTimeout(clickDebounce);
  clickDebounce = setTimeout(() => analyseNow(true), 600);
}, true);

// ── SPA navigation watcher ────────────────────────────────────────────────────
let lastUrl = location.href;
new MutationObserver(() => {
  if (location.href !== lastUrl) {
    lastUrl = location.href;
    lastJobId = null;
    clearHighlights();
    // Wait longer (1.8s) for SPA to finish rendering the new job description
    // then retry once more if container is still null at 3.5s
    setTimeout(() => analyseNow(false), 1800);
    setTimeout(() => {
      const container = getDescriptionContainer();
      if (container && !container.querySelector("." + HIGHLIGHT_CLASS)) {
        highlightKeywords(container);
      }
    }, 3500);
  }
}).observe(document.body, { childList: true, subtree: true });

// ── Form fill ─────────────────────────────────────────────────────────────────
function fill(el, val) {
  if (!el || !val) return;
  const proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(el, val);
  ["input","change","blur"].forEach(ev => el.dispatchEvent(new Event(ev, { bubbles: true })));
}

function delay(min, max) { return new Promise(r => setTimeout(r, min + Math.random() * (max - min))); }

async function autofill(profile, password) {
  const trusted = profile.trustedDomains?.some(d => location.hostname.includes(d));
  for (const el of document.querySelectorAll("input,textarea,select")) {
    await delay(50, 120);
    const lbl = [el.getAttribute("aria-label"),el.getAttribute("placeholder"),el.getAttribute("name"),el.getAttribute("id"),document.querySelector(`label[for="${el.id}"]`)?.innerText].filter(Boolean).join(" ").toLowerCase();
    const type = (el.type||"text").toLowerCase();
    if (type==="file"||type==="hidden") continue;
    if (el.tagName==="SELECT") {
      if (lbl.match(/country/)) { const o=[...el.options].find(o=>o.text.toLowerCase().includes("india")); if(o){el.value=o.value;el.dispatchEvent(new Event("change",{bubbles:true}));} }
      continue;
    }
    if      (lbl.match(/first.?name|firstname/))              fill(el, profile.firstName);
    else if (lbl.match(/last.?name|lastname|surname/))        fill(el, profile.lastName);
    else if (lbl.match(/^name$|full.?name/))                  fill(el, profile.fullName);
    else if (lbl.match(/email/))                              fill(el, profile.email);
    else if (lbl.match(/phone|mobile|tel/))                   fill(el, profile.phone);
    else if (lbl.match(/city|location|address/))              fill(el, profile.city);
    else if (lbl.match(/linkedin/))                           fill(el, profile.linkedin);
    else if (lbl.match(/github/))                             fill(el, profile.github);
    else if (lbl.match(/portfolio|website/))                  fill(el, profile.portfolio);
    else if (lbl.match(/years.*(exp|experience)|exp.*years/)) fill(el, profile.yearsExperience);
    else if (lbl.match(/title|position/))                     fill(el, profile.currentTitle);
    else if (lbl.match(/cover.?letter/))                      fill(el, (profile.coverLetter||"").replace("{{COMPANY}}","your organisation").replace("{{ROLE}}","this role"));
    else if (type==="password" && password && trusted)        fill(el, password);
  }
}

async function linkedinAutoApply(profile, password) {
  const modal = () => document.querySelector(".jobs-easy-apply-modal,[data-test-modal-id='easy-apply-modal']");
  if (!modal()) return { done: false, reason: "Modal not open" };
  for (let i = 0; i < 12; i++) {
    await delay(1800, 3200);
    await autofill(profile, password);
    await delay(600, 1000);
    const m = modal();
    if (!m) return { done: false, reason: "Modal closed" };
    const submit = m.querySelector("button[aria-label*='Submit'],button[aria-label*='submit']");
    if (submit && !submit.disabled) { await delay(800,2000); submit.click(); return { done: true }; }
    const next = m.querySelector("button[aria-label='Continue to next step']") || m.querySelector("button[aria-label='Review your application']") || m.querySelector("footer button.artdeco-button--primary");
    if (next && !next.disabled) next.click(); else break;
  }
  return { done: false, reason: "Couldn't find Submit" };
}

// ── Message listener ──────────────────────────────────────────────────────────
chrome.runtime.onMessage.addListener((msg, _, respond) => {
  if (msg.type === "PING") {
    respond({ ok: true, site: SITE });
    return true;
  }
  if (msg.type === "GET_PAGE_DATA") {
    expandMore();
    setTimeout(() => { respond(extract()); }, 400);
    return true;
  }
  if (msg.type === "AUTOFILL") {
    chrome.runtime.sendMessage({ type: "GET_PROFILE" }, async res => {
      await autofill(res.profile, res.password);
      respond({ ok: true });
    });
    return true;
  }
  if (msg.type === "AUTO_APPLY_LINKEDIN") {
    chrome.runtime.sendMessage({ type: "GET_PROFILE" }, async res => {
      respond(await linkedinAutoApply(res.profile, res.password));
    });
    return true;
  }
  if (msg.type === "CLICK_EASY_APPLY") {
    const btn = document.querySelector("button.jobs-apply-button") || document.querySelector(".jobs-apply-button--top-card") || [...document.querySelectorAll("button")].find(b=>b.innerText?.includes("Easy Apply"));
    if (btn) { btn.click(); respond({ ok: true }); }
    else respond({ ok: false, reason: "Not found" });
    return true;
  }
  if (msg.type === "HIGHLIGHT_NOW") {
    hlEnabled = true;
    const container = getDescriptionContainer();
    if (container) highlightKeywords(container);
    respond({ ok: true });
    return true;
  }
  if (msg.type === "CLEAR_HIGHLIGHTS") {
    hlEnabled = false;
    clearHighlights();
    respond({ ok: true });
    return true;
  }
});

// ── Initial run ─────────────────────────────────────────────────────────────
setTimeout(() => analyseNow(false), 1200);

} // end IS_JOB_SITE block
} // end guard
