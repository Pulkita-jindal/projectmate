import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import {
  getFirestore,
  doc,
  setDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyDoXFoHJRdgnQU2Pm32o4J4lj9lDv3cnbQ",
  authDomain: "projectmate-d4599.firebaseapp.com",
  projectId: "projectmate-d4599",
  storageBucket: "projectmate-d4599.firebasestorage.app",
  messagingSenderId: "580223026817",
  appId: "1:580223026817:web:7f3ab6877b75158ba66f80"
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);

// Expose for non-module scripts / existing ProjectMate code
window.auth = auth;
window.db = db;
window.firebaseAuthActions = {
  signUp: (email, password) => createUserWithEmailAndPassword(auth, email, password),
  login: (email, password) => signInWithEmailAndPassword(auth, email, password),
  logout: () => signOut(auth),
  onAuthStateChanged: (callback) => onAuthStateChanged(auth, callback)
};

window.saveProjectToFirebase = async function (project) {
  const user = auth.currentUser;
  if (!user) {
    throw new Error("Please login first");
  }

  await setDoc(doc(db, "projects", String(project.id)), {
    ...project,
    ownerId: user.uid,
    createdAt: serverTimestamp()
  });

  console.log("Project saved to Firebase!");
};
