// projects.js - show projects from Firestore to every visitor, live
import { db as firestore } from "./firebase.js";
import { collection, onSnapshot } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

// Other people's text goes into your page, so make it safe to display
const safe = v => String(v ?? "").replace(/[&<>"']/g,
  c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const list = v => Array.isArray(v) ? v.map(safe) : [];
const validId = v => /^[\w-]+$/.test(v);

onSnapshot(collection(firestore, "projects"), snapshot => {
  db.projects = snapshot.docs
    .filter(d => validId(d.id) && validId(d.data().ownerId))
    .map(d => {
      const p = d.data();
      // saves, filled and status still live in this browser for now
      const local = db.projects.find(x => x.id === d.id);
      return {
        id: d.id, ownerId: p.ownerId,
        title: safe(p.title), desc: safe(p.desc), category: safe(p.category),
        college: safe(p.college), ownerName: safe(p.ownerName),
        ownerAvatar: safe(p.ownerAvatar), deadline: safe(p.deadline),
        skills: list(p.skills), roles: list(p.roles),
        size: Number(p.size) || 4, created: Number(p.created) || 0,
        filled: local?.filled ?? (Number(p.filled) || 1),
        status: local?.status ?? safe(p.status || "Open"),
        saves: local?.saves ?? []
      };
    });
  saveDB(db);
  renderProjects();
  renderLanding();
  refreshDashboard();
}, error => console.error("Could not load projects:", error));
