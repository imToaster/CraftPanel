/* CraftPanel – vanilla JS, no build step. */
const APP_VERSION = "1.4.0";
const KEYS = { rules: "craftpanel.rules", events: "craftpanel.events", settings: "craftpanel.settings", integrations: "craftpanel.integrations", monitor: "craftpanel.monitor" };

/* ---------- Storage (swap these two for Supabase later) ---------- */
const store = {
  load(key, fallback) { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } },
  save(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { toast("Could not save. Storage may be full or blocked."); } }
};

/* ---------- Helpers ---------- */
const $ = (id) => document.getElementById(id);
const esc = (s) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
let toastTimer;
function toast(msg) {
  const t = $("toast"); t.textContent = msg; t.classList.add("show");
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("show"), 1800);
}
async function copyText(text) {
  if (!text.trim()) return toast("Nothing to copy yet.");
  try { await navigator.clipboard.writeText(text); }
  catch { const a = document.createElement("textarea"); a.value = text; document.body.append(a); a.select(); document.execCommand("copy"); a.remove(); }
  toast("Copied to clipboard");
}

const PLANNED = {
  analytics: ["Analytics", "Daily and weekly player counts, peak players, new players, retention and activity graphs.", "A backend that records your server's player count around the clock."],
  players: ["Players", "Player profiles, Java and Bedrock UUID lookup, notes, warnings and activity history.", "Accounts and a database, so records are shared with your staff."],
  moderation: ["Moderation", "Warning, mute and ban records with a full history for each player.", "Accounts, a database and staff roles, so only the right people can see and edit records."],
  staff: ["Staff Management", "Staff directory, roles, applications, promotion history, activity logs and internal notes.", "Accounts with roles, so staff can only see what they are allowed to."],
  tickets: ["Support Tickets", "Player reports, bug reports, staff applications and support tickets with statuses and replies.", "Accounts and a database, so players and staff can share tickets."],
  plugins: ["Plugin Manager", "Organize installed plugins and versions and check for outdated ones.", "Nothing special. This is planned for the next update."],
  automation: ["Automation Center", "Scheduled announcements, event reminders, downtime alerts and welcome messages.", "A bot or backend that runs around the clock."],
  backups: ["Backups", "Backup schedules, history, status and storage tracking.", "A secure agent on your server that makes the real backups. A website alone cannot do this."],
};
function fillPlanned(k) {
  const [t, d, n] = PLANNED[k];
  $("pl-title").textContent = t; $("pl-desc").textContent = d; $("pl-needs").textContent = "What it needs: " + n;
}

/* ---------- Navigation ---------- */
function show(view) {
  if (!PLANNED[view] && !$("view-" + view)) view = "dashboard";
  let page = view;
  if (PLANNED[view]) { fillPlanned(view); page = "planned"; }
  document.querySelectorAll(".view").forEach((v) => v.classList.toggle("active", v.id === "view-" + page));
  document.querySelectorAll("#nav button").forEach((b) => b.classList.toggle("active", b.dataset.view === view));
  history.replaceState(null, "", "#" + view);
  window.scrollTo(0, 0);
}
document.querySelectorAll("[data-view],[data-go]").forEach((el) =>
  el.addEventListener("click", () => show(el.dataset.view || el.dataset.go)));

/* ---------- Rules Builder ---------- */
let rules = store.load(KEYS.rules, []);
function renderRules() {
  $("rule-list").innerHTML = rules.map((r, i) =>
    `<li><span class="grow">${esc(r)}</span><button class="del" data-i="${i}" aria-label="Delete rule ${i + 1}">Delete</button></li>`).join("");
  $("rule-empty").hidden = rules.length > 0;
  $("rule-copy").hidden = rules.length === 0;
  $("rule-send").hidden = rules.length === 0;
  $("rule-count").textContent = rules.length;
  renderDashboard();
}
function addRule() {
  const v = $("rule-input").value.trim();
  if (!v) return toast("Type a rule first.");
  rules.push(v); store.save(KEYS.rules, rules); $("rule-input").value = ""; renderRules();
}
$("rule-add").onclick = addRule;
$("rule-input").onkeydown = (e) => { if (e.key === "Enter") addRule(); };
$("rule-list").onclick = (e) => {
  const i = e.target.dataset.i; if (i === undefined) return;
  rules.splice(+i, 1); store.save(KEYS.rules, rules); renderRules();
};
$("rule-copy").onclick = () => copyText(rules.map((r, i) => `${i + 1}. ${r}`).join("\n"));

/* ---------- MOTD Previewer ---------- */
const MC_COLORS = { 0:"#000000",1:"#0000aa",2:"#00aa00",3:"#00aaaa",4:"#aa0000",5:"#aa00aa",6:"#ffaa00",7:"#aaaaaa",
  8:"#555555",9:"#5555ff",a:"#55ff55",b:"#55ffff",c:"#ff5555",d:"#ff55ff",e:"#ffff55",f:"#ffffff" };
const MC_NAMES = { 0:"Black",1:"Dark Blue",2:"Dark Green",3:"Dark Aqua",4:"Dark Red",5:"Dark Purple",6:"Gold",7:"Gray",
  8:"Dark Gray",9:"Blue",a:"Green",b:"Aqua",c:"Red",d:"Light Purple",e:"Yellow",f:"White" };

function motdToHtml(text) {
  let color = "", fmt = new Set(), out = "";
  const parts = text.replace(/&([0-9a-fk-or])/gi, "§$1").split("§");
  parts.forEach((part, idx) => {
    if (idx > 0) {
      const code = part[0].toLowerCase(); part = part.slice(1);
      if (MC_COLORS[code]) { color = MC_COLORS[code]; fmt.clear(); }   // a color resets formatting
      else if (code === "r") { color = ""; fmt.clear(); }
      else if ("lmno".includes(code)) fmt.add(code);
    }
    if (!part) return;
    const style = [color && `color:${color}`, fmt.has("l") && "font-weight:700", fmt.has("o") && "font-style:italic",
      (fmt.has("n") || fmt.has("m")) && `text-decoration:${[fmt.has("n") && "underline", fmt.has("m") && "line-through"].filter(Boolean).join(" ")}`]
      .filter(Boolean).join(";");
    out += `<span style="${style}">${esc(part)}</span>`;
  });
  return out;
}
function renderMotd() {
  const v = $("motd-input").value;
  $("motd-preview").innerHTML = v.trim() ? motdToHtml(v) : '<span style="color:#777">Your MOTD preview will appear here.</span>';
}
$("motd-input").oninput = renderMotd;
$("motd-input").onkeydown = (e) => {      // Minecraft MOTD supports 2 lines
  if (e.key === "Enter" && $("motd-input").value.split("\n").length >= 2) e.preventDefault();
};
$("motd-copy").onclick = () => copyText($("motd-input").value);
$("motd-codes").innerHTML = Object.keys(MC_COLORS).map((k) =>
  `<span><i style="background:${MC_COLORS[k]}"></i>&amp;${k} ${MC_NAMES[k]}</span>`).join("") +
  "<span>&amp;l Bold</span><span>&amp;o Italic</span><span>&amp;n Underline</span><span>&amp;m Strikethrough</span><span>&amp;r Reset</span>";
$("motd-codes-toggle").onclick = () => {
  const c = $("motd-codes"); c.hidden = !c.hidden;
  $("motd-codes-toggle").textContent = c.hidden ? "Show color codes" : "Hide color codes";
};

/* ---------- Announcement Maker ---------- */
let settings = store.load(KEYS.settings, { serverName: "" });
function buildAnnouncement() {
  const t = $("ann-title").value.trim(), b = $("ann-body").value.trim();
  if (!t && !b) return "";
  return [t && `📢 **${t}**`, b, settings.serverName && `— ${settings.serverName}`].filter(Boolean).join("\n\n");
}
function renderAnnouncement() {
  const text = buildAnnouncement();
  $("ann-preview").innerHTML = text ? esc(text).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    : '<span class="empty">Your announcement will appear here.</span>';
}
$("ann-title").oninput = $("ann-body").oninput = renderAnnouncement;
$("ann-copy").onclick = () => copyText(buildAnnouncement());

/* ---------- Event Planner ---------- */
let events = store.load(KEYS.events, []);
function renderEvents() {
  events.sort((a, b) => a.date.localeCompare(b.date));
  const now = new Date();
  $("ev-list").innerHTML = events.map((e) => {
    const d = new Date(e.date), ok = !isNaN(d), past = ok && d < now;
    const day = ok ? d.getDate() : "?", mon = ok ? d.toLocaleString([], { month: "short" }) : "";
    const when = ok ? d.toLocaleString([], { weekday: "long", hour: "numeric", minute: "2-digit" }) : "";
    return `<li class="${past ? "past" : ""}"><div class="date"><b>${day}</b><span>${mon}</span></div>` +
      `<div class="grow">${esc(e.name)}${past ? '<em class="tag">Ended</em>' : ""}<span class="when">${when}</span></div>` +
      `<button class="del" data-share="${e.id}">Send to Discord</button><button class="del" data-id="${e.id}" aria-label="Delete ${esc(e.name)}">Delete</button></li>`;
  }).join("");
  $("ev-empty").hidden = events.length > 0;
  $("ev-count").textContent = events.length;
  renderDashboard();
}
function renderDashboard() {
  const now = new Date();
  const upcoming = events.filter((e) => new Date(e.date) >= now).sort((a, b) => a.date.localeCompare(b.date));
  const next = upcoming[0];
  $("dash-rules").textContent = rules.length;
  $("dash-events").textContent = upcoming.length;
  $("dash-next-name").textContent = next ? next.name : "No events planned";
  $("dash-next-when").textContent = next
    ? new Date(next.date).toLocaleString([], { dateStyle: "full", timeStyle: "short" })
    : "Plan one and it will show up here.";
}
function renderSide() { $("side-server").textContent = settings.serverName || "Your server"; }
$("ev-add").onclick = () => {
  const name = $("ev-name").value.trim(), date = $("ev-date").value;
  if (!name || !date) return toast("Add an event name and date.");
  events.push({ id: Date.now().toString(36), name, date }); store.save(KEYS.events, events);
  $("ev-name").value = ""; $("ev-date").value = ""; renderEvents();
};
$("ev-list").onclick = (e) => {
  const id = e.target.dataset.id; if (!id) return;
  events = events.filter((x) => x.id !== id); store.save(KEYS.events, events); renderEvents();
};

/* ---------- Settings ---------- */
$("app-version").textContent = APP_VERSION;
$("set-server").value = settings.serverName;
$("set-server").oninput = () => {
  settings.serverName = $("set-server").value.trim(); store.save(KEYS.settings, settings); renderAnnouncement(); renderSide();
};
$("clear-data").onclick = () => {
  if (!confirm("Delete all saved rules, events and settings on this device?")) return;
  Object.values(KEYS).forEach((k) => localStorage.removeItem(k));
  rules = []; events = []; settings = { serverName: "" }; integ = { mc: "", webhook: "" };
  $("mc-address").value = ""; $("dc-webhook").value = ""; $("mc-result").innerHTML = "";
  mon = { address: "", edition: "java", history: [] }; $("mon-address").value = ""; renderMonitor();
  $("set-server").value = ""; renderRules(); renderEvents(); renderAnnouncement(); renderSide(); toast("Saved data cleared");
};

/* ---------- Integrations: Minecraft status + Discord ---------- */
let integ = store.load(KEYS.integrations, { mc: "", webhook: "" });
$("mc-address").value = integ.mc || "";
$("dc-webhook").value = integ.webhook || "";

async function checkStatus() {
  const addr = $("mc-address").value.trim();
  if (!addr) return toast("Enter your server address.");
  integ.mc = addr; store.save(KEYS.integrations, integ);
  const out = $("mc-result");
  out.innerHTML = '<p class="hint">Checking...</p>';
  try {
    const d = await (await fetch("https://api.mcsrvstat.us/3/" + encodeURIComponent(addr))).json();
    if (!d.online) { out.innerHTML = `<p><span class="pill off">Offline</span>${esc(addr)} did not respond.</p>`; return; }
    const motd = ((d.motd && d.motd.raw) || []).join("\n");
    out.innerHTML = `<p><span class="pill on">Online</span>${esc(d.hostname || addr)}</p>` +
      `<p class="hint">${d.players.online} of ${d.players.max} players online</p>` +
      `<p class="hint">Version: ${esc(String(d.version || "unknown"))}</p>` +
      `<div class="motd-box">${motdToHtml(motd)}</div>`;
  } catch { out.innerHTML = '<p class="hint">Could not check the status. Check your connection and try again.</p>'; }
}
$("mc-check").onclick = checkStatus;
$("mc-address").onkeydown = (e) => { if (e.key === "Enter") checkStatus(); };

const HOOK_RE = /^https:\/\/(discord|discordapp)\.com\/api\/webhooks\/\d+\/[\w-]+$/;
async function sendDiscord(embed) {
  if (!HOOK_RE.test(integ.webhook || "")) { toast("Add your Discord webhook first."); show("integrations"); return; }
  embed.color = 0x1d9b68;
  if (settings.serverName) embed.footer = { text: settings.serverName };
  try {
    const r = await fetch(integ.webhook, { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "CraftPanel", embeds: [embed] }) });
    toast(r.ok ? "Sent to Discord" : "Discord rejected it. Check the webhook URL.");
  } catch { toast("Could not reach Discord. Check your connection."); }
}
$("dc-save").onclick = () => {
  const v = $("dc-webhook").value.trim();
  if (v && !HOOK_RE.test(v)) return toast("That does not look like a Discord webhook URL.");
  integ.webhook = v; store.save(KEYS.integrations, integ); toast(v ? "Webhook saved" : "Webhook removed");
};
$("dc-test").onclick = () => { integ.webhook = $("dc-webhook").value.trim(); sendDiscord({ title: "CraftPanel connected", description: "Your webhook works." }); };

$("rule-send").onclick = () => sendDiscord({ title: "Server rules", description: rules.map((r, i) => `${i + 1}. ${r}`).join("\n").slice(0, 4000) });
$("ann-send").onclick = () => {
  const t = $("ann-title").value.trim(), b = $("ann-body").value.trim();
  if (!t && !b) return toast("Write an announcement first.");
  const embed = {}; if (t) embed.title = t.slice(0, 256); if (b) embed.description = b.slice(0, 4000);
  sendDiscord(embed);
};
$("ev-list").addEventListener("click", (e) => {
  const id = e.target.dataset.share; if (!id) return;
  const ev = events.find((x) => x.id === id); if (!ev) return;
  const t = Math.floor(new Date(ev.date).getTime() / 1000);
  sendDiscord({ title: ev.name.slice(0, 256), description: `<t:${t}:F> (<t:${t}:R>)` });
});

$("export-bot").onclick = () => {
  const data = { serverName: settings.serverName, minecraftAddress: integ.mc || "", rules,
    events: events.map((e) => ({ name: e.name, at: new Date(e.date).toISOString() })) };
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
  a.download = "craftpanel-data.json"; a.click(); URL.revokeObjectURL(a.href);
};

/* ---------- Server Monitor ---------- */
let mon = store.load(KEYS.monitor, { address: "", edition: "java", history: [] });
$("mon-address").value = mon.address; $("mon-edition").value = mon.edition;
function renderMonitor() {
  const h = mon.history, up = h.filter((x) => x.up).length;
  $("mon-summary").textContent = h.length ? `Online in ${up} of ${h.length} checks (${Math.round((up / h.length) * 100)}%).` : "No checks yet.";
  $("mon-history").innerHTML = h.slice(-15).reverse().map((x) =>
    `<li><span class="pill ${x.up ? "on" : "off"}">${x.up ? "Online" : "Offline"}</span><div class="grow">${x.up ? `${x.players} of ${x.max} players` : "No response"}` +
    `<span class="when">${new Date(x.t).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}</span></div></li>`).join("");
}
async function runMonitor() {
  const address = $("mon-address").value.trim(), edition = $("mon-edition").value;
  if (!address) return toast("Enter your server address.");
  mon.address = address; mon.edition = edition;
  const out = $("mon-result"); out.innerHTML = '<p class="hint">Checking...</p>';
  const entry = { t: Date.now(), up: false, players: 0, max: 0 };
  try {
    const d = await (await fetch(`https://api.mcsrvstat.us/${edition === "bedrock" ? "bedrock/3" : "3"}/${encodeURIComponent(address)}`)).json();
    if (d.online) {
      Object.assign(entry, { up: true, players: d.players.online, max: d.players.max });
      out.innerHTML = `<p><span class="pill on">Online</span>${esc(d.hostname || address)}</p>` +
        `<p class="hint">${d.players.online} of ${d.players.max} players online</p><p class="hint">Version: ${esc(String(d.version || "unknown"))}</p>` +
        `<div class="motd-box">${motdToHtml(((d.motd && d.motd.raw) || []).join("\n"))}</div>`;
    } else out.innerHTML = `<p><span class="pill off">Offline</span>${esc(address)} did not respond.</p>`;
  } catch { out.innerHTML = '<p class="hint">Could not reach the status service, so this check was not recorded.</p>'; return; }
  mon.history = [...mon.history, entry].slice(-100);
  store.save(KEYS.monitor, mon); renderMonitor();
}
$("mon-check").onclick = runMonitor;
$("mon-address").onkeydown = (e) => { if (e.key === "Enter") runMonitor(); };
$("mon-clear").onclick = () => { mon.history = []; store.save(KEYS.monitor, mon); renderMonitor(); };
let monTimer;
$("mon-auto").onchange = () => { clearInterval(monTimer); if ($("mon-auto").checked) monTimer = setInterval(runMonitor, 60000); };

/* ---------- Configuration Manager ---------- */
const CFG = [   // [key, type, default]
  ["motd", "text", "A Minecraft Server"], ["max-players", "num", "20"], ["difficulty", ["peaceful", "easy", "normal", "hard"], "easy"],
  ["gamemode", ["survival", "creative", "adventure", "spectator"], "survival"], ["level-name", "text", "world"],
  ["view-distance", "num", "10"], ["server-port", "num", "25565"], ["hardcore", "bool", "false"], ["pvp", "bool", "true"],
  ["white-list", "bool", "false"], ["online-mode", "bool", "true"],
];
const TEMPLATES = {
  survival: { gamemode: "survival", difficulty: "normal", pvp: "true", hardcore: "false" },
  creative: { gamemode: "creative", difficulty: "peaceful", pvp: "false", hardcore: "false" },
  hardcore: { gamemode: "survival", difficulty: "hard", pvp: "true", hardcore: "true" },
  lobby: { gamemode: "adventure", difficulty: "peaceful", pvp: "false", "view-distance": "6", "max-players": "100" },
};
let cfgOriginal = null;   // text of the file the user loaded, if any
const parseProps = (text) => Object.fromEntries(text.split(/\r?\n/).filter((l) => l.trim() && !l.trim().startsWith("#") && l.includes("="))
  .map((l) => { const i = l.indexOf("="); return [l.slice(0, i).trim(), l.slice(i + 1).trim()]; }));
function buildConfig() {
  $("cfg-form").innerHTML = CFG.map(([k, type]) => {
    const id = "cfg-" + k;
    if (type === "bool") return `<label class="chk"><input type="checkbox" id="${id}">${k}</label>`;
    if (Array.isArray(type)) return `<div><label for="${id}">${k}</label><select id="${id}">${type.map((o) => `<option>${o}</option>`).join("")}</select></div>`;
    return `<div><label for="${id}">${k}</label><input id="${id}" type="${type === "num" ? "number" : "text"}"></div>`;
  }).join("");
  setConfig({});
}
function setConfig(map) {
  for (const [k, type, def] of CFG) {
    const el = $("cfg-" + k), v = map[k] ?? def;
    if (type === "bool") el.checked = v === "true";
    else el.value = Array.isArray(type) && !type.includes(v) ? def : v;
  }
}
const readConfig = () => Object.fromEntries(CFG.map(([k, type]) => [k, type === "bool" ? String($("cfg-" + k).checked) : $("cfg-" + k).value.trim()]));
function validateConfig(v) {
  const errs = [], int = (s) => (/^\d+$/.test(s) ? Number(s) : NaN);
  const mp = int(v["max-players"]), vd = int(v["view-distance"]), port = int(v["server-port"]);
  if (!(mp >= 1 && mp <= 1000)) errs.push("max-players must be a whole number from 1 to 1000.");
  if (!(vd >= 3 && vd <= 32)) errs.push("view-distance must be a whole number from 3 to 32.");
  if (!(port >= 1024 && port <= 65535)) errs.push("server-port must be a whole number from 1024 to 65535.");
  if (!v["level-name"] || /[\\/]/.test(v["level-name"])) errs.push("level-name cannot be empty or contain slashes.");
  if (v.hardcore === "true" && v.difficulty !== "hard") errs.push("Hardcore servers always run on hard difficulty. Set difficulty to hard.");
  return errs;
}
$("cfg-load").onclick = () => {
  const t = $("cfg-import").value;
  if (!t.includes("=")) return toast("Paste the contents of your server.properties first.");
  cfgOriginal = t; setConfig(parseProps(t)); toast("File loaded");
};
$("cfg-template").onchange = () => {
  const t = TEMPLATES[$("cfg-template").value];
  if (t) setConfig({ ...readConfig(), ...t });
  $("cfg-template").value = "";
};
$("cfg-download").onclick = () => {
  const v = readConfig(), errs = validateConfig(v);
  $("cfg-errors").innerHTML = errs.map((e) => `<p class="err">${esc(e)}</p>`).join("");
  if (errs.length) return toast("Fix the problems first.");
  const before = cfgOriginal ? parseProps(cfgOriginal) : Object.fromEntries(CFG.map(([k, , d]) => [k, d]));
  const changes = CFG.map(([k]) => k).filter((k) => (before[k] ?? "") !== v[k]).map((k) => `${k}: ${before[k] ?? "(not set)"} -> ${v[k]}`);
  if (!changes.length && cfgOriginal) return toast("No changes to apply.");
  const warn = v["online-mode"] === "false" ? "\n\nWarning: online-mode=false lets anyone join with any name. Only use it behind a proxy." : "";
  if (!confirm(`Create server.properties with these changes?\n\n${changes.join("\n") || "Default settings"}${warn}\n\nYou upload the file to your server yourself.`)) return;
  const out = { ...v, motd: v.motd.replace(/§/g, "\\u00a7") };   // properties files store § as \u00a7
  const used = new Set();
  const lines = cfgOriginal ? cfgOriginal.split(/\r?\n/).map((l) => {
    const m = /^\s*([^#=\s][^=]*)=/.exec(l), k = m && m[1].trim();
    if (k && k in out) { used.add(k); return `${k}=${out[k]}`; }
    return l;
  }) : ["#Minecraft server properties", "#Created with CraftPanel"];
  for (const k in out) if (!used.has(k)) lines.push(`${k}=${out[k]}`);
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([lines.join("\n") + "\n"], { type: "text/plain" }));
  a.download = "server.properties"; a.click(); URL.revokeObjectURL(a.href);
};

/* ---------- Start up ---------- */
renderRules(); renderMotd(); renderAnnouncement(); renderEvents(); renderSide(); renderMonitor(); buildConfig();
show(location.hash.slice(1) || "dashboard");

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("service-worker.js").catch(() => {}));
}
