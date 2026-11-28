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

function newTrackingId() {
  const A = "23456789ABCDEFGHJKMNPQRSTUVWXYZ", d = new Date();
  const r = Array.from(crypto.getRandomValues(new Uint8Array(5)), (x) => A[x % A.length]).join("");
  return "STL-" + String(d.getFullYear()).slice(2) + String(d.getMonth() + 1).padStart(2, "0") + "-" + r;
}
const ID_RE = /^STL-\d{4}-[A-Z0-9]{5}$/;
const isAdmin = (uid) => db.ref("admins/" + uid).once("value").then((s) => s.val() === true).catch(() => false);
const fmt = (ts) => ts ? new Date(ts).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "";
const tone = (s) => s === "Delivered" ? "good" : s === "Cancelled" ? "bad" : (s === "Delayed" || s === "On hold") ? "warn" : "";
const badge = (s) => `<span class="badge ${tone(s)}">${esc(s || "Unknown")}</span>`;
const signOut = () => auth.signOut().then(() => location.replace("login.html"));

/* Role gate: signed-out -> login. Admin-only pages bounce normal users, and the user page bounces admins. */
function requireRole(role) {
  return new Promise((resolve) => auth.onAuthStateChanged(async (u) => {
    if (!u) return location.replace("login.html");
    const admin = await isAdmin(u.uid);
    if (role === "admin" && !admin) return location.replace("account.html");
    if (role === "user" && admin) return location.replace("admin.html");
    resolve({ user: u, admin });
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
