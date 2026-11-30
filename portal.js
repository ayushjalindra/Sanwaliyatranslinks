firebase.initializeApp({
  apiKey: "AIzaSyB1ZUxuzAZAlal7VDVNOHUmIAh_OdlC134",
  authDomain: "sanwaliya-translinks.firebaseapp.com",
  databaseURL: "https://sanwaliya-translinks-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "sanwaliya-translinks",
  appId: "1:178682750304:web:e169f9cfac0d5a2ef5aa05"
});
const auth = firebase.auth(), db = firebase.database(), TS = firebase.database.ServerValue.TIMESTAMP;
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const STAGES = ["Booking received", "Confirmed", "Truck assigned", "Loading", "In transit", "Reached destination", "Delivered"];
const EXCEPTIONS = ["On hold", "Delayed", "Cancelled"];
try { document.documentElement.dataset.theme = localStorage.getItem("stl_theme") === "dark" ? "dark" : "light"; } catch (e) {}

/* Serial tracking numbers: STL0001, STL0002, ... from one counter in the database (never repeats, even with two admins) */
async function nextTrackingId() {
  const r = await db.ref("counters/shipment").transaction((n) => (n || 0) + 1);
  if (!r.committed) throw new Error("Could not allocate a tracking number");
  return "STL" + String(r.snapshot.val()).padStart(4, "0");
}
function normId(raw) {
  const s = String(raw || "").trim().toUpperCase().replace(/\s+/g, ""), m = s.match(/^STL-?(\d{1,9})$/);
  return m ? "STL" + m[1].padStart(4, "0") : s;
}
const ID_RE = /^STL(\d{4,9}|-\d{4}-[A-Z0-9]{5})$/;
const isAdmin = (uid) => db.ref("admins/" + uid).once("value").then((s) => s.val() === true).catch(() => false);
const fmt = (ts) => ts ? new Date(ts).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "";
const tone = (s) => s === "Delivered" ? "good" : s === "Cancelled" ? "bad" : (s === "Delayed" || s === "On hold") ? "warn" : "";
const badge = (s) => `<span class="badge ${tone(s)}">${esc(s || "Unknown")}</span>`;
const signOut = () => auth.signOut().then(() => location.replace("login.html"));

/* Roles: admin (you), owner (truck owner / driver), customer. Everyone signs in on the same page. */
const ROLE_HOME = { admin: "admin.html", owner: "owner.html", customer: "account.html" };
async function getRole(uid) {
  if (await isAdmin(uid)) return "admin";
  try { const s = await db.ref("users/" + uid + "/role").once("value"); return s.val() === "owner" ? "owner" : "customer"; } catch (e) { return "customer"; }
}
function requireRole(want) {
  want = want === "user" ? "customer" : want;
  return new Promise((resolve) => auth.onAuthStateChanged(async (u) => {
    if (!u) return location.replace("login.html");
    const role = await getRole(u.uid);
    if (role !== want) return location.replace(ROLE_HOME[role]);
    resolve({ user: u, admin: role === "admin", role });
  }));
}

function trackingHTML(r) {
  const i = STAGES.indexOf(r.status), pct = r.status === "Delivered" ? 100 : i < 0 ? 0 : Math.round((i / (STAGES.length - 1)) * 100);
  const tl = Object.values(r.timeline || {}).sort((a, b) => (b.ts || 0) - (a.ts || 0));
  return `<div class="line" style="justify-content:space-between;align-items:center"><span class="id">${esc(r.id)}</span>${badge(r.status)}</div>
    <h3 style="margin-top:10px">${esc(r.route)}</h3>
    <p class="muted">${esc(r.vehicle || "")}${r.eta ? " · Expected " + esc(r.eta) : ""}${r.place ? " · Last seen: " + esc(r.place) : ""}</p>
    <div class="bar"><i style="width:${pct}%"></i></div>
    <ul class="tl">${tl.map((t) => `<li><b>${esc(t.status)}</b>${t.place ? " · " + esc(t.place) : ""}<br><span class="muted">${esc(t.note || "")} ${fmt(t.ts)}</span></li>`).join("")}</ul>`;
}

const normPhone = (s) => String(s || "").replace(/\D/g, "").slice(-10);
const VEHICLES = [{"name": "Tata Signa 5532.S Heavy Trailer", "select": "Tata Signa 5532.S Heavy Tractor-Trailer (Up to 55T GCW)", "cat": "trailer", "payload": "Up to 55 T GCW", "dims": "Heavy tractor-trailer"}, {"name": "32 ft Container (MXL)", "select": "32 ft Container MXL (15–18 Tonnes)", "cat": "container", "payload": "15–18 Tonnes", "dims": "32 × 8 × 9 ft"}, {"name": "32 ft Container (SXL)", "select": "32 ft Container SXL (7–9 Tonnes)", "cat": "container", "payload": "7–9 Tonnes", "dims": "32 × 8 × 9 ft"}, {"name": "20 ft Closed Container", "select": "20 ft Container Truck (7–10 Tonnes)", "cat": "container", "payload": "7–10 Tonnes", "dims": "20 × 8 × 8 ft"}, {"name": "22 ft Closed Container", "select": "22 ft Container Truck (10 Tonnes)", "cat": "container", "payload": "Up to 10 Tonnes", "dims": "22 × 8 × 8 ft"}, {"name": "24 ft Closed Container", "select": "24 ft Container Truck (14 Tonnes)", "cat": "container", "payload": "Up to 14 Tonnes", "dims": "24 × 8 × 8 ft"}, {"name": "19 ft Open Body Truck", "select": "19 ft Open Truck (7–12 Tonnes)", "cat": "open", "payload": "7–12 Tonnes", "dims": "19 × 7.5 × 7 ft"}, {"name": "10-Tyre Open Lorry", "select": "10-Tyre Open Lorry (16–18 Tonnes)", "cat": "open", "payload": "16–18 Tonnes", "dims": "22 × 7.5 ft"}, {"name": "12-Tyre Open Lorry", "select": "12-Tyre Open Lorry (21–25 Tonnes)", "cat": "open", "payload": "21–25 Tonnes", "dims": "25 × 7.8 ft"}, {"name": "14-Tyre Open Lorry", "select": "14-Tyre Open Lorry (28–30 Tonnes)", "cat": "open", "payload": "28–30 Tonnes", "dims": "28 × 8 ft"}, {"name": "16-Tyre Open Lorry", "select": "16-Tyre Open Lorry (32–35 Tonnes)", "cat": "open", "payload": "32–35 Tonnes", "dims": "32 × 8 ft"}, {"name": "40 ft Flatbed / High-Bed Trailer", "select": "40 ft High-Bed / Flatbed Trailer (35–45 Tonnes)", "cat": "trailer", "payload": "35–45 Tonnes", "dims": "40 × 8 ft"}, {"name": "14 ft Eicher Truck", "select": "14 ft Eicher (3.5–4 Tonnes)", "cat": "lcv", "payload": "3.5–4 Tonnes", "dims": "14 × 6.5 × 6.5 ft"}, {"name": "Tata Ace / Bolero Pickup", "select": "Tata Ace / Bolero Pickup (1–2 Tonnes)", "cat": "lcv", "payload": "1–2 Tonnes", "dims": "7–8 × 5 × 5 ft"}];
const CATS = { container: "Closed containers", open: "Open body lorries", trailer: "Heavy trailers", lcv: "Mini / LCV" };

const CITIES = ["Ludhiana", "Delhi", "Jaipur", "Lucknow", "Guwahati", "Ahmedabad", "Indore", "Kolkata", "Surat", "Nagpur", "Mumbai", "Pune", "Visakhapatnam", "Hyderabad", "Chennai", "Bengaluru", "Kochi", "Amritsar", "Chandigarh", "Jammu", "Agra", "Kanpur", "Varanasi", "Patna", "Ranchi", "Siliguri", "Jodhpur", "Udaipur", "Kota", "Vadodara", "Rajkot", "Bhopal", "Raipur", "Bhubaneswar", "Nashik", "Goa", "Vijayawada", "Mangaluru", "Coimbatore", "Madurai", "Trivandrum", "Imphal", "Port Blair"];
const HI = { "Booking received": "बुकिंग प्राप्त", "Confirmed": "पुष्टि हो गई", "Truck assigned": "ट्रक तय हो गया", "Loading": "लोडिंग हो रही है", "In transit": "रास्ते में", "Reached destination": "गंतव्य पर पहुँचा", "Delivered": "डिलीवर हो गया", "On hold": "रोका गया", "Delayed": "देरी", "Cancelled": "रद्द" };
function waText(kind, o, lang) {
  const url = location.origin + "/?track=" + o.id + "#tracking";
  if (lang === "hi") return kind === "created"
    ? `सांवलिया ट्रांसलिंक्स: आपकी बुकिंग दर्ज हो गई है। ट्रैकिंग नंबर: ${o.id}। रूट: ${o.from} से ${o.upto}। ट्रैक करें: ${url}`
    : `सांवलिया ट्रांसलिंक्स: आपका शिपमेंट ${o.id} (${o.from} से ${o.upto}) अब: ${HI[o.status] || o.status}${o.place ? " — " + o.place : ""}। ट्रैक करें: ${url}`;
  return kind === "created"
    ? `Sanwaliya Translinks: your booking is registered. Tracking number: ${o.id}. Route: ${o.from} to ${o.upto}. Track at ${url}`
    : `Sanwaliya Translinks: shipment ${o.id} (${o.from} to ${o.upto}) is now: ${o.status}${o.place ? " at " + o.place : ""}. Track at ${url}`;
}
