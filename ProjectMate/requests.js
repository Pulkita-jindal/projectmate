// requests.js - join requests (apply / accept / reject) through Firestore
import { auth, db as firestore } from "./firebase.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import { collection, doc, setDoc, addDoc, query, where, onSnapshot, runTransaction }
  from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

const safe = v => String(v ?? "").replace(/[&<>"']/g,
  c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const validId = v => /^[\w-]+$/.test(v);
const cleared = () => JSON.parse(localStorage.getItem("pm_cleared") || "[]");

let sent = [], received = [], stop = [];

function remember(id, name) {
  if (id === auth.currentUser?.uid || db.users.some(u => u.id === id)) return;
  db.users.push({ id, name: name || "User", email: "", college: "", course: "", year: "", skills: [],
                  about: "", avatar: `https://i.pravatar.cc/200?u=${id}` });
}

function rebuild() {
  const uid = auth.currentUser?.uid;
  db.applications = [...sent, ...received]
    .filter(a => validId(a.id) && validId(a.applicantId) && validId(a.ownerId)
              && db.projects.some(p => p.id === a.projectId))
    .map(a => ({
      id: a.id, projectId: a.projectId, ownerId: a.ownerId, applicantId: a.applicantId,
      applicantName: safe(a.applicantName), applicantAvatar: safe(a.applicantAvatar),
      applicantCollege: safe(a.applicantCollege), message: safe(a.message),
      status: safe(a.status), created: Number(a.created) || 0
    }));

  // notifications for the bell icon
  const old = db.notifications;
  const hidden = cleared();
  db.notifications = db.applications.map(a => {
    const p = db.projects.find(x => x.id === a.projectId);
    remember(a.applicantId, a.applicantName);
    remember(a.ownerId, p.ownerName);
    const isOwner = a.ownerId === uid;
    if (!isOwner && a.status === "Pending") return null;
    const id = `${a.id}_${isOwner ? "new" : a.status}`;
    return {
      id, to: uid, time: a.created,
      text: isOwner ? `${a.applicantName} requested to join "${p.title}"`
                    : `Your request for "${p.title}" was ${a.status.toLowerCase()}`,
      read: old.find(n => n.id === id)?.read ?? false
    };
  }).filter(n => n && !hidden.includes(n.id));

  saveDB(db);
  renderProjects();
  renderLanding();
  refreshDashboard();
  renderMessagesList();
  updateNotifDot();
  if (activeProjectId && !document.getElementById("projectModal").classList.contains("hidden")
      && db.projects.some(p => p.id === activeProjectId)) openProject(activeProjectId);
}

onAuthStateChanged(auth, user => {
  stop.forEach(unsubscribe => unsubscribe());
  stop = []; sent = []; received = [];
  db.applications = [];
  db.notifications = [];
  saveDB(db);
  if (!user) return;

  const watch = (field, set) => onSnapshot(
    query(collection(firestore, "applications"), where(field, "==", user.uid)),
    snapshot => { set(snapshot.docs.map(d => ({ ...d.data(), id: d.id }))); rebuild(); },
    error => console.error("Could not load requests:", error));

  stop = [
    watch("applicantId", list => sent = list),
    watch("ownerId", list => received = list),
    onSnapshot(collection(firestore, "projects"), () => rebuild())
  ];
});

window.requestToJoin = async function (pid) {
  const user = auth.currentUser;
  if (!user) return openAuth("login");
  const p = db.projects.find(x => x.id === pid);
  if (db.applications.some(a => a.projectId === pid && a.applicantId === user.uid)) return toast("Already applied");
  if (p.filled >= p.size) return toast("Team is full");
  const me = currentUser();
  try {
    await setDoc(doc(firestore, "applications", `${pid}_${user.uid}`), {
      projectId: pid, ownerId: p.ownerId, applicantId: user.uid,
      applicantName: me.name, applicantAvatar: me.avatar || "", applicantCollege: me.college || "",
      message: `Hi! I'd love to join. Skills: ${me.skills.join(", ")}`,
      status: "Pending", created: Date.now()
    });
    toast("Request sent! Owner will review.");
  } catch (error) {
    console.error(error);
    toast("Request not sent");
  }
};

window.handleReq = async function (appId, decision) {
  const appRef = doc(firestore, "applications", appId);
  try {
    const result = await runTransaction(firestore, async tx => {
      const app = (await tx.get(appRef)).data();
      const projectRef = doc(firestore, "projects", app.projectId);
      const project = (await tx.get(projectRef)).data();
      if (app.status !== "Pending") throw new Error("Already handled");
      if (decision === "Accepted") {
        if (project.filled >= project.size) throw new Error("Team is full");
        const filled = project.filled + 1;
        tx.update(projectRef, { filled, status: filled >= project.size ? "Full" : "Open" });
      }
      tx.update(appRef, { status: decision });
      return { to: app.applicantId, title: project.title };
    });
    toast(`Request ${decision}`);
    if (decision === "Accepted") {
      const uid = auth.currentUser.uid;
      await addDoc(collection(firestore, "messages"), {
        from: uid, to: result.to, participants: [uid, result.to], fromName: currentUser().name,
        text: `Welcome to team "${result.title}"! Let's start.`.slice(0, 1000), time: Date.now()
      });
    }
  } catch (error) {
    console.error(error);
    toast(error.message);
  }
};

window.clearNotifs = function () {
  localStorage.setItem("pm_cleared", JSON.stringify([...cleared(), ...db.notifications.map(n => n.id)]));
  db.notifications = [];
  saveDB(db);
  renderNotifs();
};