// chat.js - real person-to-person messages through Firestore
import { auth, db as firestore } from "./firebase.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import { collection, addDoc, query, where, onSnapshot } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

const safe = v => String(v ?? "").replace(/[&<>"']/g,
  c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const validId = v => /^[A-Za-z0-9]+$/.test(v);

// Make sure the other person exists locally so the chat UI can show them
function remember(id, name, avatar) {
  if (!validId(id) || id === auth.currentUser?.uid) return;
  let u = db.users.find(x => x.id === id);
  if (!u) {
    u = { id, name: "User", email: "", college: "", course: "", year: "", skills: [], about: "",
          avatar: `https://i.pravatar.cc/200?u=${id}` };
    db.users.push(u);
  }
  if (name) u.name = safe(name);
  if (avatar) u.avatar = safe(avatar);
}

function refresh() {
  saveDB(db);
  renderMessagesList();
  renderThread();
}

let stop = [];
onAuthStateChanged(auth, user => {
  stop.forEach(unsubscribe => unsubscribe());
  stop = [];
  activeThread = null;
  document.getElementById("chatMessages").innerHTML = "";
  document.getElementById("chatName").textContent = "Select a conversation";
  db.messages = [];
  saveDB(db);
  if (!user) return;

  stop.push(onSnapshot(collection(firestore, "users"), snapshot => {
    snapshot.docs.forEach(d => remember(d.id, d.data().name, d.data().avatar));
    refresh();
  }, error => console.error("Could not load users:", error)));

  const mine = query(collection(firestore, "messages"), where("participants", "array-contains", user.uid));
  stop.push(onSnapshot(mine, snapshot => {
    db.messages = snapshot.docs.map(d => ({ id: d.id, ...d.data() }))
      .filter(m => validId(m.from) && validId(m.to))
      .map(m => {
        remember(m.from, m.fromName);
        remember(m.to);
        return { id: m.id, from: m.from, to: m.to, time: Number(m.time) || 0,
                 text: safe(m.text), threadId: [m.from, m.to].sort().join("_") };
      });
    refresh();
  }, error => console.error("Could not load messages:", error)));
});

window.sendMessage = async function () {
  const user = auth.currentUser;
  if (!user) return openAuth("login");
  if (!activeThread) return toast("Select a conversation");
  const input = document.getElementById("chatInput");
  const text = input.value.trim().slice(0, 1000);
  if (!text) return;
  const to = activeThread.split("_").find(x => x !== user.uid);
  input.value = "";
  try {
    await addDoc(collection(firestore, "messages"), {
      from: user.uid, to, participants: [user.uid, to],
      fromName: currentUser().name, text, time: Date.now()
    });
  } catch (error) {
    console.error(error);
    input.value = text;
    toast("Message not sent");
  }
};

// "Message" button on a project: close the popup, then open that chat
const openChat = window.startChat;
window.startChat = function (otherId) {
  remember(otherId, db.projects.find(p => p.ownerId === otherId)?.ownerName);
  closeProjectModal();
  openChat(otherId);
};
