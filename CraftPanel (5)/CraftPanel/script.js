/* CraftPanel – vanilla JS, no build step. */
const APP_VERSION = "1.3.0";
const KEYS = { rules: "craftpanel.rules", events: "craftpanel.events", settings: "craftpanel.settings", integrations: "craftpanel.integrations" };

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

/* ---------- Navigation ---------- */
function show(view) {
  if (!$("view-" + view)) view = "dashboard";
  document.querySelectorAll(".view").forEach((v) => v.classList.toggle("active", v.id === "view-" + view));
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

/* ---------- Start up ---------- */
renderRules(); renderMotd(); renderAnnouncement(); renderEvents(); renderSide();
show(location.hash.slice(1) || "dashboard");

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("service-worker.js").catch(() => {}));
}
