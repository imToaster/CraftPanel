/* CraftPanel – vanilla JS, no build step. */
const APP_VERSION = "1.9.0";
const KEYS = { rules: "craftpanel.rules", events: "craftpanel.events", settings: "craftpanel.settings", integrations: "craftpanel.integrations", monitor: "craftpanel.monitor", workspace: "craftpanel.workspace", plugins: "craftpanel.plugins" };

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
const themeMq = window.matchMedia ? matchMedia("(prefers-color-scheme: light)") : null;
function applyTheme() {
  let t = settings.theme || "dark";
  if (t === "system") t = themeMq && themeMq.matches ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", t);
}
if (themeMq && themeMq.addEventListener) themeMq.addEventListener("change", () => { if (settings.theme === "system") applyTheme(); });
$("set-theme").value = settings.theme || "dark";
$("set-theme").onchange = () => { settings.theme = $("set-theme").value; store.save(KEYS.settings, settings); applyTheme(); };
$("set-server").value = settings.serverName;
$("set-server").oninput = () => {
  settings.serverName = $("set-server").value.trim(); store.save(KEYS.settings, settings); renderAnnouncement(); renderSide();
};
$("clear-data").onclick = () => {
  if (!confirm("Delete all saved rules, events and settings on this device?")) return;
  Object.values(KEYS).forEach((k) => localStorage.removeItem(k));
  rules = []; events = []; settings = { serverName: "" }; integ = { mc: "", webhook: "" };
  $("mc-address").value = ""; $("dc-webhook").value = ""; $("mc-result").innerHTML = "";
  mon = { address: "", edition: "java", history: [] }; $("mon-address").value = ""; renderMonitor(); plugins = []; renderPlugins(); if (sb) sb.auth.signOut();
  $("set-server").value = ""; $("set-theme").value = "dark"; applyTheme(); renderRules(); renderEvents(); renderAnnouncement(); renderSide(); toast("Saved data cleared");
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
  store.save(KEYS.monitor, mon); renderMonitor(); cloudSaveCheck(entry);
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

/* ---------- Accounts and cloud data (Supabase) ---------- */
// These two values are public by design. Security comes from the row-level rules in the database.
const SUPABASE_URL = "https://zzceveggfjdpghfngsuw.supabase.co";
const SUPABASE_KEY = "sb_publishable_7_hs9zQ1_95bpG0JS_ERYQ_sRtLO-1n";
const sb = window.supabase ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY) : null;
let user = null, servers = [], ws = null, myRole = "";
const RANK = { owner: 4, admin: 3, moderator: 2, viewer: 1 };
const canMod = () => (RANK[myRole] || 0) >= 2;
const cloudReady = () => !!(sb && user && ws);
const when = (t) => new Date(t).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });

function renderSide() {
  $("side-server").textContent = (ws && ws.name) || settings.serverName || "Your server";
  $("side-sub").textContent = !user ? "Sign in" : ws ? (ws.plan === "premium" ? "Premium plan" : "Free plan") : user.email;
}
function renderCloud() {
  $("acc-guest").hidden = !!user; $("acc-user").hidden = !user;
  if (user) {
    $("acc-who").textContent = user.email;
    $("ws-select").innerHTML = servers.map((s) => `<option value="${s.id}"${ws && ws.id === s.id ? " selected" : ""}>${esc(s.name)}</option>`).join("") || '<option value="">No workspaces yet</option>';
  }
  $("ws-hint").textContent = user && !servers.length ? "You do not have a workspace yet. Create one below, or join one with an invite." : "";
  document.querySelectorAll(".cloud").forEach((v) => {
    const g = v.querySelector(".gate");
    g.querySelector("h3").textContent = user ? "Create a workspace first" : "Sign in to use this";
    g.querySelector("p").textContent = user ? "A workspace is one Minecraft server or community. Create one on the Account page, or join one with an invite." : "This is saved to your account so your team shares the same records. The free tools still work without one.";
    g.hidden = cloudReady(); v.querySelector(".cb").hidden = !cloudReady();
  });
  renderSide();
}
async function loadServers() {
  const { data, error } = await sb.from("servers").select("id,name,address,edition,plan,webhook_set").order("created_at");
  if (error) toast("Could not load your workspaces.");
  servers = data || [];
  const saved = store.load(KEYS.workspace, "");
  ws = servers.find((s) => s.id === saved) || servers[0] || null;
  await loadRole();
}
async function loadRole() {
  myRole = "";
  if (ws) {
    const { data } = await sb.from("server_members").select("role").eq("server_id", ws.id).eq("user_id", user.id).maybeSingle();
    myRole = data ? data.role : "";
  }
  store.save(KEYS.workspace, ws ? ws.id : "");
  renderCloud(); renderPlayers(); renderModeration(); renderStaff(); renderTickets(); renderAutomation(); renderAnalytics(); renderBackups();
}
if (sb) sb.auth.onAuthStateChange((_event, session) => setTimeout(async () => {
  user = session ? session.user : null;
  if (user) {
    await loadServers();
    let pj = null; try { pj = sessionStorage.getItem("craftpanel.join"); } catch {}
    if (pj) await joinWithCode(pj);
  } else {
    servers = []; ws = null; myRole = ""; renderCloud();
    try { if (sessionStorage.getItem("craftpanel.join")) accMsg("Sign in or create an account to accept your invite."); } catch {}
  }
}, 0));

const accMsg = (t) => { $("acc-msg").textContent = t; };
$("acc-in").onclick = async () => {
  if (!sb) return accMsg("Could not load the sign-in service. Check your connection.");
  const { error } = await sb.auth.signInWithPassword({ email: $("acc-email").value.trim(), password: $("acc-pass").value });
  accMsg(error ? error.message : ""); if (!error) { $("acc-pass").value = ""; toast("Signed in"); }
};
$("acc-up").onclick = async () => {
  if (!sb) return accMsg("Could not load the sign-in service. Check your connection.");
  if ($("acc-pass").value.length < 8) return accMsg("Use a password with at least 8 characters.");
  const { data, error } = await sb.auth.signUp({ email: $("acc-email").value.trim(), password: $("acc-pass").value,
    options: { emailRedirectTo: location.origin + location.pathname } });
  if (error) return accMsg(error.message);
  accMsg(data.session ? "Account created." : "Check your email to confirm your account, then sign in."); $("acc-pass").value = "";
};
$("acc-signout").onclick = () => sb && sb.auth.signOut();
$("ws-select").onchange = async () => { ws = servers.find((s) => s.id === $("ws-select").value) || null; await loadRole(); };
$("ws-create").onclick = async () => {
  const name = $("ws-name").value.trim();
  if (!name) return toast("Give the workspace a name.");
  const { data, error } = await sb.from("servers").insert({ owner_id: user.id, name, edition: $("ws-edition").value })
    .select("id,name,address,edition,plan,webhook_set").single();
  if (error) return toast("Could not create it: " + error.message);
  $("ws-name").value = ""; servers.push(data); ws = data; await loadRole(); toast("Workspace created");
};

/* Players */
let playersCache = [], selPlayer = null;
const recHtml = (r) => `<li class="${r.active ? "" : "past"}"><span class="pill ${r.kind === "note" ? "on" : "off"}">${r.kind}</span>` +
  `<div class="grow">${esc(r.reason) || "No reason given"}<span class="when">${when(r.created_at)}${r.active ? "" : " (resolved)"}</span></div></li>`;
async function renderPlayers() {
  if (!cloudReady()) return;
  $("pp-add-card").hidden = !canMod();
  const { data } = await sb.from("players").select("id,name,edition,first_seen").eq("server_id", ws.id).order("name");
  playersCache = data || []; selPlayer = null; $("pp-detail").hidden = true; drawPlayers();
}
function drawPlayers() {
  const q = $("pp-search").value.trim().toLowerCase();
  $("pp-count").textContent = playersCache.length;
  $("pp-list").innerHTML = playersCache.filter((p) => p.name.toLowerCase().includes(q)).map((p) =>
    `<li><div class="grow"><b>${esc(p.name)}</b><span class="when">${p.edition === "java" ? "Java" : "Bedrock"}</span></div><button class="del" data-open="${p.id}">Open</button></li>`).join("");
  $("pp-empty").hidden = playersCache.length > 0;
}
async function openPlayer(id) {
  selPlayer = playersCache.find((p) => p.id === id); if (!selPlayer) return;
  $("pp-detail").hidden = false; $("pp-dname").textContent = selPlayer.name;
  $("pp-dmeta").textContent = `${selPlayer.edition === "java" ? "Java" : "Bedrock"} player, listed ${new Date(selPlayer.first_seen).toLocaleDateString()}`;
  $("rec-add-row").hidden = !canMod();
  const { data } = await sb.from("player_records").select("id,kind,reason,active,created_at").eq("player_id", id).order("created_at", { ascending: false });
  $("rec-list").innerHTML = (data || []).map(recHtml).join("") || `<li class="empty">${canMod() ? "No records yet." : "Only moderators can see records."}</li>`;
}
$("pp-search").oninput = drawPlayers;
$("pp-list").onclick = (e) => { if (e.target.dataset.open) openPlayer(e.target.dataset.open); };
$("pp-add").onclick = async () => {
  const name = $("pp-name").value.trim(); if (!name) return toast("Enter a player name.");
  const { error } = await sb.from("players").insert({ server_id: ws.id, name, edition: $("pp-edition").value });
  if (error) return toast(error.code === "23505" ? "That player is already listed." : "You need moderator access to add players.");
  $("pp-name").value = ""; renderPlayers();
};
$("rec-add").onclick = async () => {
  if (!selPlayer) return;
  const { error } = await sb.from("player_records").insert({ server_id: ws.id, player_id: selPlayer.id, kind: $("rec-kind").value,
    reason: $("rec-reason").value.trim(), created_by: user.id });
  if (error) return toast("You need moderator access to add records.");
  $("rec-reason").value = ""; openPlayer(selPlayer.id); renderModeration();
};

/* Moderation feed */
async function renderModeration() {
  if (!cloudReady()) return;
  const { data } = await sb.from("player_records").select("id,kind,reason,active,created_at,players(name)")
    .eq("server_id", ws.id).order("created_at", { ascending: false }).limit(50);
  const rows = data || [];
  $("mod-list").innerHTML = rows.map((r) => `<li class="${r.active ? "" : "past"}"><span class="pill ${r.kind === "note" ? "on" : "off"}">${r.kind}</span>` +
    `<div class="grow"><b>${esc(r.players ? r.players.name : "Unknown")}</b> ${esc(r.reason)}<span class="when">${when(r.created_at)}${r.active ? "" : " (resolved)"}</span></div>` +
    (canMod() ? `<button class="del" data-toggle="${r.id}" data-active="${r.active}">${r.active ? "Mark resolved" : "Reactivate"}</button>` : "") + "</li>").join("");
  $("mod-empty").textContent = canMod() ? "No records yet." : "Only moderators and above can see moderation records.";
  $("mod-empty").hidden = rows.length > 0;
}
$("mod-list").onclick = async (e) => {
  const id = e.target.dataset.toggle; if (!id) return;
  await sb.from("player_records").update({ active: e.target.dataset.active !== "true" }).eq("id", id);
  renderModeration();
};

/* Cloud copy of Server Monitor checks (moderators and above) */
async function cloudSaveCheck(e) {
  if (cloudReady() && canMod())
    await sb.from("status_checks").insert({ server_id: ws.id, checked_at: new Date(e.t).toISOString(), online: e.up, players_online: e.players, players_max: e.max });
}

/* ---------- Team invites and staff ---------- */
const inviteLink = (code) => location.origin + location.pathname + "#join-" + code;
async function joinWithCode(code) {
  try { sessionStorage.removeItem("craftpanel.join"); } catch {}
  const { data, error } = await sb.rpc("accept_invite", { p_code: code });
  if (error) return toast(error.message);
  toast("You joined the workspace");
  await loadServers();
  if (data) { ws = servers.find((s) => s.id === data) || ws; await loadRole(); }
}
$("join-btn").onclick = () => {
  const c = $("join-code").value.trim().replace(/^.*#join-/, "");
  if (c) joinWithCode(c); else toast("Paste an invite link or code first.");
};
async function renderStaff() {
  if (!cloudReady()) return;
  const { data: mem } = await sb.from("server_members").select("user_id,role,joined_at").eq("server_id", ws.id);
  const members = (mem || []).sort((a, b) => RANK[b.role] - RANK[a.role]);
  const { data: prof } = await sb.from("profiles").select("id,display_name").in("id", members.map((m) => m.user_id));
  const names = Object.fromEntries((prof || []).map((p) => [p.id, p.display_name]));
  const isAdmin = (RANK[myRole] || 0) >= 3;
  $("st-count").textContent = members.length;
  $("st-list").innerHTML = members.map((m) => {
    const me = m.user_id === user.id, locked = m.role === "owner", manage = isAdmin && !locked && !me;
    const role = manage
      ? `<select data-role="${m.user_id}" aria-label="Role">${["admin", "moderator", "viewer"].map((r) => `<option value="${r}"${r === m.role ? " selected" : ""}>${r}</option>`).join("")}</select>`
      : `<span class="pill on">${m.role}</span>`;
    const btn = manage || (me && !locked) ? `<button class="del" data-remove="${m.user_id}">${me ? "Leave" : "Remove"}</button>` : "";
    return `<li><div class="grow"><b>${esc(names[m.user_id] || "Member")}</b>${me ? " (you)" : ""}<span class="when">Joined ${new Date(m.joined_at).toLocaleDateString()}</span></div>${role}${btn}</li>`;
  }).join("");
  $("st-invite-card").hidden = !isAdmin;
  if (isAdmin) loadInvites();
}
async function loadInvites() {
  const { data } = await sb.from("invites").select("id,code,role,expires_at,uses,max_uses")
    .eq("server_id", ws.id).eq("revoked", false).order("created_at", { ascending: false });
  const active = (data || []).filter((i) => new Date(i.expires_at) > new Date() && i.uses < i.max_uses);
  $("inv-list").innerHTML = active.map((i) => `<li><div class="grow">${i.role} invite<span class="when">Expires ${when(i.expires_at)}</span></div>` +
    `<button class="del" data-copy="${i.code}">Copy link</button><button class="del" data-revoke="${i.id}">Revoke</button></li>`).join("");
}
$("inv-create").onclick = async () => {
  const { data, error } = await sb.from("invites").insert({ server_id: ws.id, role: $("inv-role").value, created_by: user.id }).select("code").single();
  if (error) return toast("Could not create the invite.");
  $("inv-new").innerHTML = `<p class="hint">Copied. Send this link to the person you are inviting:</p><input type="text" readonly value="${inviteLink(data.code)}">`;
  copyText(inviteLink(data.code)); loadInvites();
};
$("inv-new").onclick = (e) => { if (e.target.select) e.target.select(); };
$("inv-list").onclick = async (e) => {
  if (e.target.dataset.copy) return copyText(inviteLink(e.target.dataset.copy));
  if (e.target.dataset.revoke) { await sb.from("invites").update({ revoked: true }).eq("id", e.target.dataset.revoke); loadInvites(); }
};
$("st-list").onchange = async (e) => {
  const id = e.target.dataset.role; if (!id) return;
  const { error } = await sb.from("server_members").update({ role: e.target.value }).eq("server_id", ws.id).eq("user_id", id);
  toast(error ? "Could not change the role." : "Role updated"); renderStaff();
};
$("st-list").onclick = async (e) => {
  const id = e.target.dataset.remove; if (!id) return;
  const leaving = id === user.id;
  if (!confirm(leaving ? "Leave this workspace?" : "Remove this person from the workspace?")) return;
  const { error } = await sb.from("server_members").delete().eq("server_id", ws.id).eq("user_id", id);
  if (error) return toast("Could not do that.");
  if (leaving) { ws = null; await loadServers(); } else renderStaff();
};
const mj = /^join-([0-9a-f]{32})$/.exec(location.hash.slice(1));
if (mj) { try { sessionStorage.setItem("craftpanel.join", mj[1]); } catch {} }

/* ---------- Plugin Manager ---------- */
let plugins = store.load(KEYS.plugins, []);
const norm = (v) => String(v).trim().replace(/^v/i, "").toLowerCase();
function renderPlugins() {
  $("pg-count").textContent = plugins.length;
  $("pg-list").innerHTML = plugins.map((p) => {
    const tag = p.latest ? (norm(p.latest) === norm(p.version) ? '<em class="tag">Up to date</em>' : `<span class="pill off">Newer: ${esc(p.latest)}</span>`) : "";
    const meta = [p.note, p.slug && `Modrinth: ${p.slug}`, p.error].filter(Boolean).map(esc).join(", ");
    return `<li><div class="grow"><b>${esc(p.name)}</b> ${esc(p.version)} ${tag}<span class="when">${meta}</span></div><button class="del" data-del="${p.id}">Delete</button></li>`;
  }).join("");
  $("pg-empty").hidden = plugins.length > 0;
}
async function checkPlugin(p) {
  if (!p.slug) return;
  try {
    const r = await fetch(`https://api.modrinth.com/v2/project/${encodeURIComponent(p.slug)}/version`);
    if (!r.ok) { p.latest = ""; p.error = "Not found on Modrinth"; return; }
    const v = await r.json(); p.latest = v[0] ? v[0].version_number : ""; p.error = "";
  } catch { p.error = "Could not reach Modrinth"; }
}
$("pg-add").onclick = () => {
  const name = $("pg-name").value.trim(); if (!name) return toast("Enter a plugin name.");
  plugins.push({ id: Date.now().toString(36), name, version: $("pg-version").value.trim() || "unknown", slug: $("pg-slug").value.trim(), note: $("pg-note").value.trim() });
  store.save(KEYS.plugins, plugins);
  ["pg-name", "pg-version", "pg-slug", "pg-note"].forEach((id) => ($(id).value = "")); renderPlugins();
};
$("pg-list").onclick = (e) => {
  if (!e.target.dataset.del) return;
  plugins = plugins.filter((p) => p.id !== e.target.dataset.del); store.save(KEYS.plugins, plugins); renderPlugins();
};
$("pg-check").onclick = async () => {
  if (!plugins.some((p) => p.slug)) return toast("Add a Modrinth name to at least one plugin first.");
  toast("Checking..."); await Promise.all(plugins.map(checkPlugin)); store.save(KEYS.plugins, plugins); renderPlugins(); toast("Check finished");
};
$("pg-copy").onclick = () => copyText(plugins.map((p) => `${p.name} ${p.version}`).join("\n"));

/* ---------- Support Tickets ---------- */
const TK_KIND = { support: "Support", report: "Player report", bug: "Bug report", application: "Staff application" };
const TK_STATUS = { open: "Open", in_progress: "In progress", resolved: "Resolved", closed: "Closed" };
const tkPill = (s) => `<span class="pill ${s === "open" || s === "in_progress" ? "on" : "mute"}">${TK_STATUS[s]}</span>`;
let tickets = [], selTicket = null;
async function renderTickets() {
  if (!cloudReady()) return;
  let q = sb.from("tickets").select("id,kind,title,body,status,created_by,created_at").eq("server_id", ws.id).order("created_at", { ascending: false }).limit(100);
  if ($("tk-filter").value) q = q.eq("status", $("tk-filter").value);
  const { data } = await q;
  tickets = data || [];
  $("tk-count").textContent = tickets.length;
  $("tk-list").innerHTML = tickets.map((t) => `<li>${tkPill(t.status)}<div class="grow"><b>${esc(t.title)}</b><span class="when">${TK_KIND[t.kind]}, ${when(t.created_at)}</span></div><button class="del" data-open="${t.id}">Open</button></li>`).join("");
  $("tk-empty").textContent = canMod() ? "No tickets here." : "You have not created any tickets.";
  $("tk-empty").hidden = tickets.length > 0;
  if (selTicket) openTicket(selTicket.id);
}
async function openTicket(id) {
  selTicket = tickets.find((t) => t.id === id) || selTicket; if (!selTicket || selTicket.id !== id) return;
  const { data: msgs } = await sb.from("ticket_messages").select("id,author_id,body,created_at").eq("ticket_id", id).order("created_at");
  const ids = [...new Set([selTicket.created_by, ...(msgs || []).map((m) => m.author_id)])];
  const { data: prof } = await sb.from("profiles").select("id,display_name").in("id", ids);
  const names = Object.fromEntries((prof || []).map((p) => [p.id, p.display_name]));
  $("tk-detail").hidden = false;
  $("tk-dtitle").textContent = selTicket.title;
  $("tk-dmeta").textContent = `${TK_KIND[selTicket.kind]} from ${names[selTicket.created_by] || "a member"}, ${when(selTicket.created_at)}`;
  $("tk-dbody").textContent = selTicket.body || "No details given.";
  $("tk-status").value = selTicket.status; $("tk-status-row").hidden = !canMod();
  $("tk-msgs").innerHTML = (msgs || []).map((m) => `<li><div class="grow"><b>${esc(names[m.author_id] || "Member")}</b> ${esc(m.body)}<span class="when">${when(m.created_at)}</span></div></li>`).join("");
}
$("tk-filter").onchange = () => { selTicket = null; $("tk-detail").hidden = true; renderTickets(); };
$("tk-list").onclick = (e) => { if (e.target.dataset.open) { selTicket = tickets.find((t) => t.id === e.target.dataset.open); openTicket(e.target.dataset.open); } };
$("tk-add").onclick = async () => {
  const title = $("tk-title").value.trim(); if (!title) return toast("Give the ticket a title.");
  const { error } = await sb.from("tickets").insert({ server_id: ws.id, kind: $("tk-kind").value, title, body: $("tk-body").value.trim(), created_by: user.id });
  if (error) return toast("Could not submit the ticket.");
  $("tk-title").value = ""; $("tk-body").value = ""; toast("Ticket submitted"); renderTickets();
};
$("tk-send").onclick = async () => {
  const body = $("tk-reply").value.trim(); if (!body || !selTicket) return;
  const { error } = await sb.from("ticket_messages").insert({ ticket_id: selTicket.id, author_id: user.id, body });
  if (error) return toast("Could not send the reply.");
  $("tk-reply").value = ""; openTicket(selTicket.id);
};
$("tk-save").onclick = async () => {
  if (!selTicket) return;
  const { error } = await sb.from("tickets").update({ status: $("tk-status").value }).eq("id", selTicket.id);
  toast(error ? "Only moderators can change the status." : "Status updated");
  if (!error) { selTicket.status = $("tk-status").value; renderTickets(); }
};

/* ---------- Automation Center ---------- */
const AKIND = { announcement: "Announcement", reminder: "Event reminder", maintenance: "Maintenance notice", status: "Status report", downtime: "Downtime alerts" };
let autos = [];
async function renderAutomation() {
  if (!cloudReady()) return;
  const admin = (RANK[myRole] || 0) >= 3;
  $("au-admin").hidden = !admin; $("au-denied").hidden = admin;
  if (!admin) return;
  $("au-hook-state").textContent = ws.webhook_set ? "A Discord webhook is connected." : "No Discord webhook is connected yet.";
  $("au-address").value = ws.address || ""; $("au-edition").value = ws.edition || "java";
  const { data } = await sb.from("automations").select("id,kind,name,title,enabled,run_at,repeat,last_run_at,last_error").eq("server_id", ws.id).order("created_at", { ascending: false });
  autos = data || [];
  const dt = autos.find((a) => a.kind === "downtime");
  $("au-downtime").checked = !!(dt && dt.enabled);
  const list = autos.filter((a) => !["downtime", "tracking"].includes(a.kind));
  $("au-list").innerHTML = list.map((a) => {
    const next = a.run_at ? `Next: ${when(a.run_at)}${a.repeat !== "none" ? ` (${a.repeat})` : ""}` : "Finished";
    const last = a.last_run_at ? `, last sent ${when(a.last_run_at)}` : "";
    return `<li class="${a.enabled ? "" : "past"}"><div class="grow"><b>${esc(a.name)}</b><em class="tag">${AKIND[a.kind]}</em><span class="when">${next}${last}${a.last_error ? ", " + esc(a.last_error) : ""}</span></div>` +
      `<button class="del" data-toggle="${a.id}" data-on="${a.enabled}">${a.enabled ? "Pause" : "Resume"}</button><button class="del" data-del="${a.id}">Delete</button></li>`;
  }).join("");
  $("au-empty").hidden = list.length > 0;
}
const hookRpc = async (fn, okMsg) => {
  const { error } = await sb.rpc(fn, { p_server: ws.id, ...(fn === "set_webhook" ? { p_url: $("au-hook").value.trim() } : {}) });
  if (error) return toast(error.message);
  if (fn === "set_webhook") { ws.webhook_set = true; $("au-hook").value = ""; }
  if (fn === "clear_webhook") ws.webhook_set = false;
  toast(okMsg); renderAutomation();
};
$("au-hook-save").onclick = () => hookRpc("set_webhook", "Webhook saved");
$("au-hook-test").onclick = () => hookRpc("send_test_message", "Test sent. Check your Discord channel.");
$("au-hook-clear").onclick = () => hookRpc("clear_webhook", "Webhook removed");
$("au-address-save").onclick = async () => {
  const address = $("au-address").value.trim();
  if (address && !/^[A-Za-z0-9._:-]{1,100}$/.test(address)) return toast("Use only the address, like play.example.com or play.example.com:25565.");
  const { error } = await sb.from("servers").update({ address, edition: $("au-edition").value }).eq("id", ws.id);
  if (error) return toast("Could not save it.");
  ws.address = address; ws.edition = $("au-edition").value; toast("Saved");
};
$("au-downtime").onchange = async () => {
  const on = $("au-downtime").checked, dt = autos.find((a) => a.kind === "downtime");
  if (on && !ws.address) { $("au-downtime").checked = false; return toast("Save your server address first."); }
  const { error } = dt ? await sb.from("automations").update({ enabled: on }).eq("id", dt.id)
    : await sb.from("automations").insert({ server_id: ws.id, kind: "downtime", name: "Downtime alerts", created_by: user.id });
  if (error) toast(error.message);
  renderAutomation();
};
$("au-add").onclick = async () => {
  const kind = $("au-kind").value, title = $("au-title").value.trim(), message = $("au-message").value.trim(), first = $("au-when").value;
  if (kind !== "status" && !title && !message) return toast("Add a title or a message.");
  if (kind === "status" && !ws.address) return toast("Save your server address first.");
  const at = new Date(first);
  if (!first || isNaN(at) || at <= new Date()) return toast("Pick a time in the future.");
  const { error } = await sb.from("automations").insert({ server_id: ws.id, kind, name: title || AKIND[kind], title, message, run_at: at.toISOString(), repeat: $("au-repeat").value, created_by: user.id });
  if (error) return toast(error.message);
  $("au-title").value = ""; $("au-message").value = ""; toast("Scheduled"); renderAutomation();
};
$("au-list").onclick = async (e) => {
  if (e.target.dataset.toggle) await sb.from("automations").update({ enabled: e.target.dataset.on !== "true" }).eq("id", e.target.dataset.toggle);
  else if (e.target.dataset.del) { if (!confirm("Delete this scheduled post?")) return; await sb.from("automations").delete().eq("id", e.target.dataset.del); }
  else return;
  renderAutomation();
};

/* ---------- Analytics ---------- */
function drawChart(id, labels, series, bars, fixedMax) {
  const el = $(id);
  if (!labels.length) { el.innerHTML = '<p class="empty">No data yet.</p>'; return; }
  const W = 600, H = 190, L = 36, B = 22, T = 10, R = 8, n = labels.length;
  const max = fixedMax || Math.max(1, ...series.flatMap((s) => s.values));
  const y = (v) => T + (H - T - B) * (1 - v / max);
  const lx = (i) => L + (n === 1 ? (W - L - R) / 2 : (i * (W - L - R)) / (n - 1));
  const bx = (i) => L + ((i + 0.5) * (W - L - R)) / n;
  const txt = (x, yy, t, a) => `<text x="${x}" y="${yy}" text-anchor="${a}" font-size="11" class="ch-text">${esc(String(t))}</text>`;
  let g = `<line x1="${L}" y1="${y(0)}" x2="${W - R}" y2="${y(0)}" class="ch-axis"/><line x1="${L}" y1="${y(max)}" x2="${W - R}" y2="${y(max)}" class="ch-axis"/>` +
    txt(L - 6, y(max) + 4, Math.round(max), "end") + txt(L - 6, y(0) + 4, 0, "end") + txt(L, H - 4, labels[0], "start") + txt(W - R, H - 4, labels[n - 1], "end");
  if (bars) {
    const bw = Math.max(2, ((W - L - R) / n) * 0.7);
    g += series[0].values.map((v, i) => `<rect x="${bx(i) - bw / 2}" y="${y(v)}" width="${bw}" height="${Math.max(0, y(0) - y(v))}" rx="2" style="fill:${series[0].color}"/>`).join("");
  } else for (const s of series) g += `<polyline fill="none" style="stroke:${s.color}" stroke-width="2" points="${s.values.map((v, i) => `${lx(i)},${y(v)}`).join(" ")}"/>`;
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Chart">${g}</svg>`;
}
async function renderAnalytics() {
  if (!cloudReady()) return;
  const days = Number($("an-range").value), admin = (RANK[myRole] || 0) >= 3;
  $("an-track-row").hidden = !admin;
  if (admin) {
    const { data: t } = await sb.from("automations").select("id,enabled").eq("server_id", ws.id).eq("kind", "tracking").maybeSingle();
    $("an-track").checked = !!(t && t.enabled);
  }
  const { data } = await sb.rpc("server_analytics", { p_server: ws.id, p_days: days });
  const rows = data || [];
  const checks = rows.reduce((s, r) => s + r.checks, 0), up = rows.reduce((s, r) => s + r.up_checks, 0);
  const avgSum = rows.reduce((s, r) => s + Number(r.avg_players || 0) * r.up_checks, 0);
  $("an-checks").textContent = checks || "-";
  $("an-uptime").textContent = checks ? `${Math.round((up / checks) * 1000) / 10}%` : "-";
  $("an-peak").textContent = rows.length ? Math.max(...rows.map((r) => r.peak_players)) : "-";
  $("an-avg").textContent = up ? (Math.round((avgSum / up) * 10) / 10) : "-";
  $("an-note").textContent = rows.length ? "" : "No data yet. An admin can turn on data collection above after saving the server address in Automation Center. The first points appear within about 10 minutes.";
  const fmt = days <= 2 ? { month: "short", day: "numeric", hour: "numeric" } : { month: "short", day: "numeric" };
  const labels = rows.map((r) => new Date(r.bucket).toLocaleString([], fmt));
  drawChart("an-players", labels, [{ values: rows.map((r) => r.peak_players), color: "var(--chart-1)" }, { values: rows.map((r) => Number(r.avg_players || 0)), color: "var(--chart-2)" }], false);
  drawChart("an-up", labels, [{ values: rows.map((r) => (r.checks ? Math.round((r.up_checks / r.checks) * 100) : 0)), color: "var(--chart-2)" }], true, 100);
  const span = Math.max(days, 7), counts = {};
  const since = new Date(Date.now() - span * 86400000).toISOString();
  const { data: pl } = await sb.from("players").select("first_seen").eq("server_id", ws.id).gte("first_seen", since).limit(1000);
  (pl || []).forEach((p) => { const k = new Date(p.first_seen).toLocaleDateString([], { month: "short", day: "numeric" }); counts[k] = (counts[k] || 0) + 1; });
  const dayLabels = Array.from({ length: span }, (_, i) => new Date(Date.now() - (span - 1 - i) * 86400000).toLocaleDateString([], { month: "short", day: "numeric" }));
  drawChart("an-new", dayLabels, [{ values: dayLabels.map((d) => counts[d] || 0), color: "var(--chart-2)" }], true);
}
$("an-range").onchange = renderAnalytics;
$("an-track").onchange = async () => {
  const on = $("an-track").checked;
  if (on && !ws.address) { $("an-track").checked = false; return toast("Save your server address in Automation Center first."); }
  const { data: ex } = await sb.from("automations").select("id").eq("server_id", ws.id).eq("kind", "tracking").maybeSingle();
  const { error } = ex ? await sb.from("automations").update({ enabled: on }).eq("id", ex.id)
    : await sb.from("automations").insert({ server_id: ws.id, kind: "tracking", name: "Data collection", created_by: user.id });
  if (error) toast(error.message); else toast(on ? "Collecting data every 5 minutes" : "Data collection paused");
  renderAnalytics();
};

/* ---------- Backups ---------- */
const BK_KIND = { full: "Full server", world: "World", config: "Configuration", plugins: "Plugins" };
const mb = (n) => (n >= 1024 ? `${(n / 1024).toFixed(1)} GB` : `${Math.round(n)} MB`);
async function renderBackups() {
  if (!cloudReady()) return;
  const admin = (RANK[myRole] || 0) >= 3;
  $("bk-denied").hidden = canMod(); $("bk-body").hidden = !canMod();
  if (!canMod()) return;
  $("bk-add-card").hidden = !admin;
  const { data } = await sb.from("backups").select("id,name,kind,status,size_mb,location,restore_point,taken_at").eq("server_id", ws.id).order("taken_at", { ascending: false }).limit(200);
  const list = data || [], last = list.find((b) => b.status === "completed");
  $("bk-count").textContent = list.length;
  $("bk-total").textContent = mb(list.reduce((s, b) => s + Number(b.size_mb || 0), 0));
  $("bk-last").textContent = last ? when(last.taken_at) : "None yet";
  $("bk-list").innerHTML = list.map((b) => `<li><span class="pill ${b.status === "completed" ? "on" : b.status === "failed" ? "off" : "mute"}">${b.status.replace("_", " ")}</span>` +
    `<div class="grow"><b>${esc(b.name)}</b>${b.restore_point ? '<em class="tag">Restore point</em>' : ""}<span class="when">${BK_KIND[b.kind]}, ${b.size_mb != null ? mb(Number(b.size_mb)) + ", " : ""}${when(b.taken_at)}${b.location ? ", " + esc(b.location) : ""}</span></div>` +
    (admin ? `<button class="del" data-rp="${b.id}" data-on="${b.restore_point}">${b.restore_point ? "Unmark" : "Restore point"}</button><button class="del" data-del="${b.id}">Delete</button>` : "") + "</li>").join("");
  $("bk-empty").hidden = list.length > 0;
}
$("bk-add").onclick = async () => {
  const name = $("bk-name").value.trim(); if (!name) return toast("Give the backup a name.");
  const size = $("bk-size").value, at = $("bk-when").value ? new Date($("bk-when").value) : new Date();
  const { error } = await sb.from("backups").insert({ server_id: ws.id, name, kind: $("bk-kind").value, status: $("bk-status").value,
    size_mb: size === "" ? null : Number(size), location: $("bk-loc").value.trim(), notes: $("bk-notes").value.trim(),
    restore_point: $("bk-restore").checked, taken_at: at.toISOString(), created_by: user.id });
  if (error) return toast("Only admins can record backups.");
  ["bk-name", "bk-size", "bk-loc", "bk-notes", "bk-when"].forEach((id) => ($(id).value = "")); $("bk-restore").checked = false;
  toast("Saved"); renderBackups();
};
$("bk-list").onclick = async (e) => {
  if (e.target.dataset.rp) await sb.from("backups").update({ restore_point: e.target.dataset.on !== "true" }).eq("id", e.target.dataset.rp);
  else if (e.target.dataset.del) { if (!confirm("Delete this backup record? This does not delete the backup itself.")) return; await sb.from("backups").delete().eq("id", e.target.dataset.del); }
  else return;
  renderBackups();
};

/* ---------- Minecraft Tools ---------- */
function wlMake(cmd) {
  const names = [...new Set($("wl-input").value.split(/\r?\n/).map((l) => l.trim()).filter(Boolean))];
  const good = [], bad = [];
  for (const n of names) {
    if (/^[A-Za-z0-9_]{3,16}$/.test(n)) good.push(n);
    else if (/^\.[A-Za-z0-9_ ]{1,16}$/.test(n)) good.push(n.replace(/ /g, "_"));   // Floodgate swaps spaces for underscores
    else bad.push(n);
  }
  $("wl-out").innerHTML = (good.length ? `<textarea id="wl-text" rows="${Math.min(good.length, 8)}" readonly>${esc(good.map((n) => `whitelist ${cmd} ${n}`).join("\n"))}</textarea><button id="wl-copy" class="btn ghost" style="margin-top:8px">Copy commands</button>` : "") +
    (bad.length ? `<p class="err">Skipped, not valid names: ${esc(bad.join(", "))}</p>` : "") + (names.length ? "" : '<p class="hint">Add at least one name.</p>');
}
$("wl-add").onclick = () => wlMake("add");
$("wl-remove").onclick = () => wlMake("remove");
$("wl-out").onclick = (e) => { if (e.target.id === "wl-copy") copyText($("wl-text").value); };

const COMMANDS = [
  ["/gamemode <survival|creative|adventure|spectator> [player]", "Change a player's game mode"], ["/defaultgamemode <mode>", "Game mode for new players"],
  ["/tp <target> <x y z | destination>", "Teleport a player"], ["/give <player> <item> [count]", "Give items"],
  ["/time set <day|night|noon|midnight|ticks>", "Set the time of day"], ["/weather <clear|rain|thunder> [seconds]", "Change the weather"],
  ["/difficulty <peaceful|easy|normal|hard>", "Set the difficulty"], ["/whitelist <add|remove|list|on|off|reload> [player]", "Manage the whitelist"],
  ["/op <player>", "Make a player an operator"], ["/deop <player>", "Remove operator status"], ["/kick <player> [reason]", "Kick a player"],
  ["/ban <player> [reason]", "Ban a player"], ["/ban-ip <ip|player> [reason]", "Ban an IP address"], ["/pardon <player>", "Unban a player"],
  ["/pardon-ip <ip>", "Unban an IP address"], ["/banlist [ips|players]", "Show banned players or IPs"], ["/say <message>", "Broadcast a message"],
  ["/msg <player> <message>", "Send a private message"], ["/me <action>", "Show an action message"], ["/list", "List online players"],
  ["/effect give <player> <effect> [seconds] [amplifier]", "Give a status effect"], ["/gamerule <rule> [value]", "View or change a game rule"],
  ["/setworldspawn [x y z]", "Set the world spawn"], ["/spawnpoint [player] [x y z]", "Set a player's spawn"], ["/clear [player] [item]", "Clear inventory items"],
  ["/kill [target]", "Kill entities or players"], ["/seed", "Show the world seed"], ["/xp add <player> <amount> [points|levels]", "Give experience"],
  ["/enchant <player> <enchantment> [level]", "Enchant the held item"], ["/fill <x1 y1 z1> <x2 y2 z2> <block>", "Fill an area with blocks"],
  ["/setblock <x y z> <block>", "Place one block"], ["/summon <entity> [x y z]", "Spawn an entity"], ["/worldborder set <size>", "Set the world border size"],
  ["/locate structure <structure>", "Find the nearest structure"], ["/save-all", "Save the world now"], ["/save-off", "Pause automatic saving (for backups)"],
  ["/save-on", "Resume automatic saving"], ["/reload", "Reload data packs"], ["/stop", "Stop the server"],
];
function renderCommands() {
  const q = $("cmd-search").value.trim().toLowerCase();
  $("cmd-list").innerHTML = COMMANDS.filter(([c, d]) => (c + " " + d).toLowerCase().includes(q))
    .map(([c, d]) => `<li><div class="grow"><span class="cmd">${esc(c)}</span><span class="when">${esc(d)}</span></div></li>`).join("") || '<li class="empty">No matching commands.</li>';
}
$("cmd-search").oninput = renderCommands;

$("gz-check").onclick = () => {
  const soft = $("gz-soft").value, online = $("gz-online").value === "true";
  const flood = $("gz-floodgate").checked, udp = $("gz-udp").checked, via = $("gz-via").checked, tips = [];
  if (!udp) tips.push(["fix", "Open UDP port 19132. Bedrock uses UDP, so a TCP-only port forward will not work. Some hosts do not allow extra ports, so ask yours."]);
  if (!flood) tips.push(["fix", "Install Floodgate if Bedrock players should join without a Java account. Without it they need a linked Java account."]);
  else tips.push(["ok", "Floodgate adds a prefix (a dot by default) to Bedrock names. Use it in whitelist and permission commands."]);
  if (!online && !flood) tips.push(["fix", "online-mode is false and Floodgate is missing, so anyone can join with any name. Use online-mode true, or put the server behind a proxy that handles login."]);
  if (soft === "proxy") tips.push(["info", "Install Geyser and Floodgate on the proxy, set auth-type to floodgate in Geyser's config, and keep player-info forwarding enabled for backend servers."]);
  if (soft === "standalone") tips.push(["info", "Standalone Geyser forwards players to a Java server. Make sure the remote address and port in its config match your Java server."]);
  if (soft === "mod") tips.push(["info", "Use the Fabric or Forge build of Geyser and Floodgate. Some mods do not work for Bedrock players, so test with a Bedrock device."]);
  if (!via) tips.push(["info", "If Bedrock clients are newer than your Java server version, add ViaVersion (and ViaBackwards) so they can still connect."]);
  tips.push(["info", "Plugins that depend on Java-only features, like custom resource packs, some inventory menus and certain anticheats, can behave differently for Bedrock players. Test each one with a Bedrock device."]);
  const label = { fix: '<span class="pill off">Fix</span>', ok: '<span class="pill on">Good</span>', info: '<span class="pill mute">Check</span>' };
  $("gz-out").innerHTML = tips.map(([k, t]) => `<li>${label[k]}<div class="grow">${esc(t)}</div></li>`).join("");
};

/* ---------- Start up ---------- */
renderRules(); renderMotd(); renderAnnouncement(); renderEvents(); renderSide(); renderMonitor(); buildConfig(); renderCloud(); renderPlugins(); renderCommands();
show((() => { try { return sessionStorage.getItem("craftpanel.join"); } catch { return null; } })() ? "account" : location.hash.slice(1) || "dashboard");

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("service-worker.js").catch(() => {}));
}
