// features.js - public profile popup + "new message" popup
import { auth, db as firestore } from "./firebase.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import { collection, doc, getDoc, query, where, onSnapshot }
  from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

// Build elements with textContent, so other people's text can't run as code
function el(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text) node.textContent = text;
  return node;
}
const plain = html => new DOMParser().parseFromString(String(html ?? ""), "text/html").body.textContent;
const photo = (url, id, className) => {
  const img = el("img", className);
  img.src = url || `https://i.pravatar.cc/200?u=${id}`;
  return img;
};

// ---------- PROFILE POPUP ----------
async function showProfile(uid) {
  let data = {};
  try {
    data = (await getDoc(doc(firestore, "users", uid))).data() || {};
  } catch (error) {
    console.error(error);
    return toast("Could not load profile");
  }
  const projects = db.projects.filter(p => p.ownerId === uid);
  const name = data.name || plain(projects[0]?.ownerName) || "User";

  const overlay = el("div", "fixed inset-0 bg-slate-900/70 flex items-center justify-center p-4");
  overlay.style.zIndex = 60;
  const card = el("div", "bg-white dark:bg-[#0F1230] rounded-[24px] p-6 w-full max-w-[420px] max-h-[85vh] overflow-auto");
  overlay.onclick = e => { if (e.target === overlay) overlay.remove(); };

  card.append(
    photo(data.avatar, uid, "w-20 h-20 rounded-2xl object-cover"),
    el("h2", "text-xl font-extrabold mt-3", name),
    el("div", "text-sm text-slate-500", [data.college, data.course, data.year].filter(Boolean).join(" • ")),
    el("p", "text-sm mt-3", data.about || "No bio yet.")
  );
  const skills = el("div", "flex flex-wrap gap-2 mt-3");
  (data.skills || []).forEach(s => skills.append(el("span", "text-xs bg-slate-100 dark:bg-white/10 px-3 py-1 rounded-full", s)));
  card.append(skills, el("h3", "font-bold mt-4", `Projects (${projects.length})`));
  projects.forEach(p => card.append(el("div", "text-sm mt-2", `• ${plain(p.title)}`)));

  const buttons = el("div", "flex gap-2 mt-5");
  if (uid !== auth.currentUser?.uid) {
    const message = el("button", "flex-1 bg-[#7C3AED] text-white py-2 rounded-full font-bold", "Message");
    message.onclick = () => { overlay.remove(); window.startChat(uid); };
    buttons.append(message);
  }
  const close = el("button", "flex-1 bg-slate-900 text-white py-2 rounded-full font-bold", "Close");
  close.onclick = () => overlay.remove();
  buttons.append(close);
  card.append(buttons);
  overlay.append(card);
  document.body.append(overlay);
}

// "View profile" button inside a project popup
const openProjectOriginal = window.openProject;
window.openProject = function (id) {
  openProjectOriginal(id);
  const messageButton = document.querySelector('#modalContent button[onclick^="startChat"]');
  const ownerId = db.projects.find(p => p.id === id)?.ownerId;
  if (!messageButton || !ownerId) return;
  const view = el("button", "mt-2 w-full border border-slate-200 dark:border-white/10 py-2 rounded-full text-sm font-semibold", "View profile");
  view.onclick = () => showProfile(ownerId);
  messageButton.after(view);
};

// Click the name at the top of a chat to see that person's profile
const chatName = document.getElementById("chatName");
chatName.style.cursor = "pointer";
chatName.title = "View profile";
chatName.onclick = () => {
  const other = activeThread?.split("_").find(x => x !== auth.currentUser?.uid);
  if (other) showProfile(other);
};

// "Profile" button in the top menu
const profileNav = el("button", "px-3 py-2 rounded-full hover:bg-slate-100 dark:hover:bg-white/10", "Profile");
profileNav.onclick = () => router("profile");
document.getElementById("nav-messages").after(profileNav);

// ---------- NEW MESSAGE POPUP ----------
function popup(m) {
  document.getElementById("msgPopup")?.remove();
  const box = el("div", "fixed bottom-4 right-4 w-[300px] bg-white dark:bg-[#0F1230] border border-slate-200 dark:border-white/10 rounded-2xl shadow-2xl p-4");
  box.id = "msgPopup";
  box.style.zIndex = 55;
  const open = el("button", "bg-[#7C3AED] text-white px-4 py-1.5 rounded-full text-sm font-bold mt-3 mr-2", "Reply");
  open.onclick = () => { box.remove(); window.startChat(m.from); };
  const dismiss = el("button", "text-sm text-slate-500 mt-3", "Close");
  dismiss.onclick = () => box.remove();
  box.append(
    el("div", "font-bold text-sm", `💬 ${m.fromName || "New message"}`),
    el("div", "text-sm text-slate-500 mt-1 truncate", m.text),
    open, dismiss
  );
  document.body.append(box);
  console.log("New message popup shown");
}

let stop;
onAuthStateChanged(auth, user => {
  stop?.();
  document.getElementById("msgPopup")?.remove();
  if (!user) return;
  let first = true; // don't pop up for old messages
  const mine = query(collection(firestore, "messages"), where("participants", "array-contains", user.uid));
  stop = onSnapshot(mine, snapshot => {
    if (!first) {
      snapshot.docChanges().forEach(change => {
        const m = change.doc.data();
        if (change.type !== "added" || m.from === user.uid) return;
        const thread = [m.from, user.uid].sort().join("_");
        const reading = activeThread === thread
          && !document.getElementById("view-messages").classList.contains("hidden");
        if (!reading) popup(m);
      });
    }
    first = false;
  }, error => console.error("Popup listener:", error));
});
