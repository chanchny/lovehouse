// Firebase 연결 (익명 로그인 + Firestore). 아래 설정값은 웹앱에 공개되는 값이며, 접근은 보안 규칙이 막는다.
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import { getAuth, signInAnonymously, signOut } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, collection, doc, getDocFromServer,
  setDoc, deleteDoc, writeBatch, onSnapshot } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

const app = initializeApp({
  apiKey: "AIzaSyD6IvNRjxhamW0vTFHdapnWPiIERdcehhc",
  authDomain: "lovehouse-97711.firebaseapp.com",
  projectId: "lovehouse-97711",
  storageBucket: "lovehouse-97711.firebasestorage.app",
  messagingSenderId: "438701627418",
  appId: "1:438701627418:web:6befc1d3d9f35ced6159a3"
});
const auth = getAuth(app);
const db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
const uid = () => auth.currentUser.uid;

window.Cloud = {
  async signIn() { await auth.authStateReady(); if (!auth.currentUser) await signInAnonymously(auth); },
  signOut() { return signOut(auth); },
  async roomExists() { return (await getDocFromServer(doc(db, "rooms", "main"))).exists(); },
  async createRoom(key) {   // 방, 비밀번호, 첫 멤버를 한 번에
    const batch = writeBatch(db);
    batch.set(doc(db, "rooms", "main"), { createdAt: Date.now() });
    batch.set(doc(db, "secrets", "main"), { key });
    batch.set(doc(db, "members", uid()), { key });
    await batch.commit();
  },
  async joinRoom(key) { await setDoc(doc(db, "members", uid()), { key }); },
  listen(onChanges, onError) {
    return onSnapshot(collection(db, "items"),
      snap => onChanges(snap.docChanges().map(c => ({ type: c.type, id: c.doc.id, data: c.doc.data() }))), onError);
  },
  set(id, data) { return setDoc(doc(db, "items", id), data); },
  del(id) { return deleteDoc(doc(db, "items", id)); }
};
window.startApp();
