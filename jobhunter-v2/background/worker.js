// ── JobHunter Worker v3 ───────────────────────────────────────────────────────

const PROFILE = {
  firstName: "Vigneshwar", lastName: "S", fullName: "Vigneshwar S",
  email: "vigneshwar.s1996@gmail.com", phone: "+91 9500013901",
  city: "Chennai, India", yearsExperience: "8",
  currentTitle: "Senior Frontend Developer",
  linkedin: "https://linkedin.com/in/vigneshwar-sv/",
  github: "https://github.com/sVigneshwar/",
  portfolio: "https://portfolio-vigneshwar.vercel.app",
  trustedDomains: ["greenhouse.io","lever.co","workday.com","ashbyhq.com","smartrecruiters.com","bamboohr.com","jobvite.com","taleo.net","myworkdayjobs.com"],
  coverLetter: `Dear Hiring Manager,

I'm a Frontend Developer with 8 years of experience building scalable, accessible web applications for international markets. At Zoho Corporation, I led frontend development for the Japan CRM Academy platform — a fully localised learning system supporting 5,000+ MAU that contributed to ~30% signup growth.

My core expertise is in React, TypeScript, performance optimisation (Core Web Vitals), WCAG accessibility, and internationalisation at scale. I also build AI-assisted internal tools and Chrome extensions that reduced manual QA effort by ~30%.

I am particularly interested in joining {{COMPANY}} as {{ROLE}}. I am open to relocation and prepared to begin the visa sponsorship process.

Thank you for your consideration.

Vigneshwar S
vigneshwar.s1996@gmail.com`
};

// ── Skills ────────────────────────────────────────────────────────────────────
const SKILLS = {
  // These MUST appear for a job to be relevant at all
  must: [
    ["react", "reactjs", "react.js", "react developer", "react engineer"],
    ["javascript", "typescript", "js developer", "ts developer", "frontend", "front-end", "front end", "ui developer", "ui engineer", "web developer"]
  ],
  // These boost the score
  tech: ["next.js","nextjs","redux","redux toolkit","rtk","html5","css3","scss","less","webpack","vite","jest","react testing library","tailwind","styled-components","graphql","rest api"],
  seniority: ["senior","lead","principal","staff","sr."],
  bonus: ["chrome extension","i18n","internationalization","wcag","accessibility","core web vitals","micro frontend","web components","performance"]
};

// ── Visa signals ──────────────────────────────────────────────────────────────
const VISA_YES = [
  "visa sponsorship","sponsor visa","will sponsor","sponsorship provided",
  "sponsorship available","visa support","relocation assistance","relocation package",
  "relocation support","open to relocation","482 visa","tss visa","aewv",
  "accredited employer","tier 2","skilled worker visa","work permit provided",
  "global talent","international candidates welcome","open to international",
  "we sponsor","happy to sponsor","can sponsor","able to sponsor","visa sponsorship available"
];
const VISA_NO = [
  "no visa sponsorship","no sponsorship","sponsorship not available","cannot sponsor",
  "unable to sponsor","will not sponsor","does not sponsor","do not sponsor",
  "us only","citizens only","permanent residents only","must be authorized",
  "must have right to work","local candidates only","no work visa"
];

// ── Target countries ──────────────────────────────────────────────────────────
const COUNTRIES = {
  "🇦🇺": ["australia","sydney","melbourne","brisbane","perth","canberra","adelaide"],
  "🇳🇿": ["new zealand","auckland","wellington","christchurch"],
  "🇩🇪": ["germany","berlin","munich","hamburg","frankfurt","cologne"],
  "🇯🇵": ["japan","tokyo","osaka","kyoto"],
  "🇨🇦": ["canada","toronto","vancouver","calgary","ottawa","montreal"],
  "🇮🇪": ["ireland","dublin","cork"]
};

// ── AES-256 encryption ────────────────────────────────────────────────────────
const ENC_SALT = "jh_v3_2026_salt_9f3k";
async function getKey() {
  const mat = await crypto.subtle.importKey("raw", new TextEncoder().encode(ENC_SALT + chrome.runtime.id), { name:"PBKDF2" }, false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name:"PBKDF2", salt: new TextEncoder().encode("jh_salt"), iterations:100000, hash:"SHA-256" }, mat, { name:"AES-GCM", length:256 }, false, ["encrypt","decrypt"]);
}
async function encryptPassword(p) {
  const key = await getKey(), iv = crypto.getRandomValues(new Uint8Array(12));
  const enc = await crypto.subtle.encrypt({ name:"AES-GCM", iv }, key, new TextEncoder().encode(p));
  const buf = new Uint8Array(iv.byteLength + enc.byteLength);
  buf.set(iv,0); buf.set(new Uint8Array(enc), iv.byteLength);
  return btoa(String.fromCharCode(...buf));
}
async function decryptPassword(c) {
  try {
    const buf = Uint8Array.from(atob(c), x => x.charCodeAt(0));
    const key = await getKey();
    const dec = await crypto.subtle.decrypt({ name:"AES-GCM", iv: buf.slice(0,12) }, key, buf.slice(12));
    return new TextDecoder().decode(dec);
  } catch { return null; }
}

// ── Core analysis ─────────────────────────────────────────────────────────────
function analyse(description, title, company, location) {
  const text = [description, title, location].join(" ").toLowerCase();

  // ── STEP 1: Role gate — must match frontend/react/js to be relevant ──────
  // Check each "must" group — at least one keyword from each group should match
  // Group 0: React variants
  // Group 1: JS/Frontend variants
  // A job passes if it matches at least ONE group (either react OR frontend/JS role)
  const roleMatches = SKILLS.must.map(group => group.some(kw => text.includes(kw)));
  const roleMatch = roleMatches.some(Boolean); // true if any group matches

  if (!roleMatch) {
    // Job has nothing to do with frontend/react/JS — hard fail regardless of visa/country
    return {
      overall: 0,
      skillPct: 0, visaPct: 0, countryPct: 0,
      visaStatus: "unknown", visaMatched: null,
      countryFlag: null, countryName: null,
      matchedSkills: [], missingCore: ["Not a frontend/React/JS role"],
      easyApply: false,
      recommendation: "irrelevant",
      reason: "This job doesn't match your frontend/React skill set"
    };
  }

  // ── STEP 2: Skill scoring (only runs if role gate passes) ─────────────────
  let skillScore = 0;
  const matchedSkills = [];

  // Role match base score
  SKILLS.must.forEach(group => {
    const hit = group.find(kw => text.includes(kw));
    if (hit) { skillScore += 20; matchedSkills.push(hit); }
  });

  // Tech stack match
  let techScore = 0;
  SKILLS.tech.forEach(kw => {
    if (text.includes(kw)) { techScore += 4; matchedSkills.push(kw); }
  });
  skillScore += Math.min(techScore, 20);

  // Seniority match
  SKILLS.seniority.forEach(kw => {
    if (text.includes(kw)) { skillScore += 5; matchedSkills.push(kw); }
  });

  // Bonus skills (i18n, WCAG, Chrome ext etc.)
  SKILLS.bonus.forEach(kw => {
    if (text.includes(kw)) { skillScore += 5; matchedSkills.push(kw); }
  });

  const skillPct = Math.min(Math.round(skillScore / 70 * 100), 100);

  // Skill pct < 20 means only very weak role match — treat as irrelevant
  if (skillPct < 20) {
    return {
      overall: skillPct,
      skillPct, visaPct: 0, countryPct: 0,
      visaStatus: "unknown", visaMatched: null,
      countryFlag: null, countryName: null,
      matchedSkills: [...new Set(matchedSkills)].slice(0, 8),
      missingCore: ["Skill match too weak for this role"],
      easyApply: false,
      recommendation: "weak",
      reason: "Job mentions frontend/JS but doesn't match your specific stack well"
    };
  }

  // ── STEP 3: Visa check ────────────────────────────────────────────────────
  let visaStatus = "unknown", visaMatched = null, visaPct = 0;
  const negHit = VISA_NO.find(kw => text.includes(kw));
  if (negHit) {
    visaStatus = "no"; visaMatched = negHit; visaPct = 0;
  } else {
    const posHit = VISA_YES.find(kw => text.includes(kw));
    if (posHit) { visaStatus = "yes"; visaMatched = posHit; visaPct = 100; }
    else { visaStatus = "unknown"; visaPct = 20; } // neutral — not confirmed, not denied
  }

  // ── STEP 4: Country check ─────────────────────────────────────────────────
  let countryFlag = null, countryName = null, countryPct = 0;
  for (const [flag, keywords] of Object.entries(COUNTRIES)) {
    const hit = keywords.find(kw => text.includes(kw));
    if (hit) { countryFlag = flag; countryName = hit; countryPct = 100; break; }
  }

  // ── STEP 5: Weighted score ────────────────────────────────────────────────
  // Skill is 50% of score — it's the most important gate
  // Visa is 30%, Country is 20%
  // A job with 0% visa is still shown if skill + country are good — but capped lower
  const overall = Math.round(skillPct * 0.50 + visaPct * 0.30 + countryPct * 0.20);

  const missingCore = [];
  if (!text.includes("react") && !text.includes("reactjs")) missingCore.push("React not mentioned");
  if (!text.includes("typescript") && !text.includes("ts")) missingCore.push("TypeScript not mentioned");

  const easyApply = text.includes("easy apply") || text.includes("quick apply");

  return {
    overall,
    skillPct, visaPct, countryPct,
    visaStatus, visaMatched, countryFlag, countryName,
    matchedSkills: [...new Set(matchedSkills)].slice(0, 10),
    missingCore,
    easyApply,
    recommendation: overall >= 65 ? "strong" : overall >= 40 ? "possible" : "weak"
  };
}

// ── Message handler ───────────────────────────────────────────────────────────
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {

  if (msg.type === "ANALYSE") {
    const result = analyse(msg.description || "", msg.title || "", msg.company || "", msg.location || "");
    chrome.storage.local.get(["history"], data => {
      const history = data.history || [];
      const entry = {
        id: msg.jobId || ("job_" + Date.now()),
        title: msg.title, company: msg.company,
        location: msg.location, url: msg.url, source: msg.source,
        result, savedAt: Date.now(), status: "viewed"
      };
      const deduped = history.filter(h => h.id !== entry.id);
      chrome.storage.local.set({ history: [entry, ...deduped].slice(0, 200) });
    });
    sendResponse({ result });
    return true;
  }

  if (msg.type === "GET_PROFILE") {
    chrome.storage.local.get(["encPassword"], async data => {
      let password = null;
      if (data.encPassword) password = await decryptPassword(data.encPassword);
      sendResponse({ profile: PROFILE, hasPassword: !!data.encPassword, password });
    });
    return true;
  }

  if (msg.type === "SAVE_PASSWORD") {
    encryptPassword(msg.password).then(enc => {
      chrome.storage.local.set({ encPassword: enc });
      sendResponse({ ok: true });
    });
    return true;
  }

  if (msg.type === "GET_HISTORY") {
    chrome.storage.local.get(["history"], data => sendResponse({ history: data.history || [] }));
    return true;
  }

  if (msg.type === "UPDATE_STATUS") {
    chrome.storage.local.get(["history"], data => {
      const history = (data.history || []).map(h => h.id === msg.id ? { ...h, status: msg.status } : h);
      chrome.storage.local.set({ history });
      sendResponse({ ok: true });
    });
    return true;
  }

  if (msg.type === "CLEAR_HISTORY") {
    chrome.storage.local.set({ history: [] }, () => sendResponse({ ok: true }));
    return true;
  }

  if (msg.type === "GET_COVER_LETTER") {
    const letter = PROFILE.coverLetter.replace("{{COMPANY}}", msg.company || "your organisation").replace("{{ROLE}}", msg.role || "this role");
    sendResponse({ letter });
    return true;
  }

  if (msg.type === "IS_TRUSTED_DOMAIN") {
    sendResponse({ trusted: PROFILE.trustedDomains.some(d => (msg.hostname||"").includes(d)) });
    return true;
  }
});

// ── Side panel toggle ─────────────────────────────────────────────────────────
chrome.action.onClicked.addListener(tab => chrome.sidePanel.open({ tabId: tab.id }));

// ── Badge ─────────────────────────────────────────────────────────────────────
chrome.storage.onChanged.addListener(changes => {
  if (!changes.history) return;
  const strong = (changes.history.newValue || []).filter(h => h.result?.overall >= 65 && h.status === "viewed").length;
  chrome.action.setBadgeText({ text: strong > 0 ? String(strong) : "" });
  if (strong > 0) chrome.action.setBadgeBackgroundColor({ color: "#16a34a" });
});

// ── Programmatic injection fallback ──────────────────────────────────────────
const injectedTabs = new Set();
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status !== "complete") return;
  if (!tab.url || injectedTabs.has(tabId)) return;
  injectedTabs.add(tabId);
  setTimeout(() => {
    chrome.scripting.executeScript({ target: { tabId }, files: ["content/reader.js"] })
      .catch(() => injectedTabs.delete(tabId));
  }, 1500);
});
chrome.tabs.onRemoved.addListener(tabId => injectedTabs.delete(tabId));
