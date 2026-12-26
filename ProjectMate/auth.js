// auth.js - Firebase Authentication for ProjectMate
import { db as firestore } from "./firebase.js";
import {
  getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword,
  signOut, onAuthStateChanged, sendPasswordResetEmail
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import { doc, setDoc, getDoc } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

// db, saveDB, setSession, toast, etc. come from the main <script> in index.html
const auth = getAuth(firestore.app);
const val = id => document.getElementById(id).value.trim();

// Copy the Firebase user into the local data your UI already reads
function syncUser(fbUser, profile = {}) {
  const i = db.users.findIndex(u => u.id === fbUser.uid);
  const user = {
    name: fbUser.email.split("@")[0], college: "", course: "", year: "",
    skills: [], about: "", avatar: `https://i.pravatar.cc/200?u=${fbUser.uid}`,
    ...(i > -1 ? db.users[i] : {}),
    ...profile,
    id: fbUser.uid, email: fbUser.email
  };
  if (i > -1) db.users[i] = user; else db.users.push(user);
  saveDB(db);
  setSession(user.id);
}

function message(error) {
  const messages = {
    "auth/email-already-in-use": "Email already registered",
    "auth/invalid-credential": "Invalid email or password",
    "auth/invalid-email": "Invalid email address",
    "auth/weak-password": "Password must be 6+ chars",
    "auth/operation-not-allowed": "Enable Email/Password in Firebase console"
  };
  return messages[error.code] || error.message;
}

// SIGN UP: this is what adds the user to Authentication > Users
window.handleSignup = async function (e) {
  e.preventDefault();
  const profile = {
    name: val("suName"), college: val("suCollege"), course: val("suCourse"),
    year: val("suYear"), about: val("suAbout"),
    skills: val("suSkills").split(",").map(s => s.trim()).filter(Boolean)
  };
  let user;
  try {
    ({ user } = await createUserWithEmailAndPassword(auth, val("suEmail"), document.getElementById("suPass").value));
  } catch (error) {
    console.error(error);
    return toast(message(error));
  }
  syncUser(user, profile);
  closeAuth();
  toast("Account created • Welcome to ProjectMate!");
  try {
    await setDoc(doc(firestore, "users", user.uid), profile, { merge: true });
  } catch (error) {
    console.error("Profile not saved to Firestore:", error);
  }
};

// LOGIN
window.handleLogin = async function (e) {
  e.preventDefault();
  try {
    await signInWithEmailAndPassword(auth, val("loginEmail"), document.getElementById("loginPass").value);
    closeAuth();
    toast("Signed in successfully");
  } catch (error) {
    console.error(error);
    toast(message(error));
  }
};

// LOGOUT
window.logout = async function () {
  await signOut(auth);
  toast("Logged out");
  router("landing");
};

// FORGOT PASSWORD
window.forgotPassword = async function () {
  const email = val("loginEmail");
  if (!email) return toast("Enter your email first");
  try {
    await sendPasswordResetEmail(auth, email);
    toast("Reset email sent. Check your inbox");
  } catch (error) {
    toast(message(error));
  }
};

// EDIT PROFILE: also save changes to Firestore
const saveProfileLocally = window.saveProfile;
window.saveProfile = async function (e) {
  saveProfileLocally(e);
  const { name, college, course, year, skills, about, avatar } = currentUser();
  try {
    await setDoc(doc(firestore, "users", auth.currentUser.uid),
      { name, college, course, year, skills, about, avatar }, { merge: true });
  } catch (error) {
    console.error("Profile not saved to Firestore:", error);
  }
};

// Keeps the user signed in after a page refresh
onAuthStateChanged(auth, async fbUser => {
  if (!fbUser) return setSession(null);
  syncUser(fbUser);
  try {
    const snap = await getDoc(doc(firestore, "users", fbUser.uid));
    if (snap.exists() && auth.currentUser?.uid === fbUser.uid) syncUser(fbUser, snap.data());
  } catch (error) {
    console.error("Could not load profile:", error);
  }
});