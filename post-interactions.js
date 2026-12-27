import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";
import { getAuth, signInAnonymously } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import {
  getFirestore, collection, doc, getDoc, getDocs, setDoc, deleteDoc,
  addDoc, query, where, serverTimestamp
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyChjppk7sRQ6-43aMPM5OwQjoz5Fno8lCE",
  authDomain: "dar-al-naeem-union.firebaseapp.com",
  projectId: "dar-al-naeem-union",
  storageBucket: "dar-al-naeem-union.firebasestorage.app",
  messagingSenderId: "65313770148",
  appId: "1:65313770148:web:88ea9c89d91b2dada07431"
};
const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
let userPromise = null;
const attached = new WeakSet();

async function currentUser() {
  if (auth.currentUser) return auth.currentUser;
  if (!userPromise) userPromise = signInAnonymously(auth).then(result => result.user).catch(error => {
    userPromise = null;
    throw error;
  });
  return userPromise;
}
function node(tag, cls, text) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text !== undefined) el.textContent = text;
  return el;
}
function setMessage(el, message, error = false) {
  el.textContent = message;
  el.classList.toggle("engagement-error", error);
}
const style = node("style");
style.textContent = `
.post-engagement{border-top:1px solid #e1e9e3;margin-top:14px;padding-top:12px;font-family:Cairo,Tahoma,sans-serif}
.engagement-actions{display:flex;gap:9px;flex-wrap:wrap;align-items:center}
.engagement-btn{border:1px solid #cfe0d3;border-radius:9px;background:#f4f9f5;color:#0d5c28;padding:8px 13px;font:700 13px Cairo,Tahoma,sans-serif;cursor:pointer}
.engagement-btn[aria-pressed="true"]{background:#0d5c28;color:#fff;border-color:#0d5c28}
.engagement-btn:disabled{opacity:.6;cursor:wait}
.engagement-count{font-variant-numeric:tabular-nums;margin-inline-start:4px}
.engagement-form{display:none;margin-top:12px;padding:13px;background:#f7faf7;border:1px solid #e0e9e2;border-radius:10px}
.engagement-form.open{display:block}
.engagement-form input,.engagement-form textarea{display:block;width:100%;box-sizing:border-box;margin:7px 0;padding:10px;border:1px solid #cedbd1;border-radius:8px;font:14px Cairo,Tahoma,sans-serif;background:#fff}
.engagement-form textarea{min-height:85px;resize:vertical}
.engagement-comments{margin-top:12px;display:grid;gap:8px}
.engagement-comment{background:#fbfdfb;border-right:3px solid #d8ad55;border-radius:7px;padding:9px 11px}
.engagement-comment strong{display:block;color:#0d5c28;font-size:13px}
.engagement-comment p{margin:3px 0 0;font-size:13px;white-space:pre-wrap;overflow-wrap:anywhere}
.engagement-status{font-size:12px;color:#607267;margin-top:8px;min-height:20px}
.engagement-error{color:#a52b23}
`;
document.head.appendChild(style);

async function loadEngagement(postId, panel, likeButton, commentCount, commentsHost) {
  try {
    const likesRef = collection(db, "posts", postId, "likes");
    const commentsRef = collection(db, "posts", postId, "comments");
    const [likes, approvedComments, user] = await Promise.all([
      getDocs(likesRef),
      getDocs(query(commentsRef, where("status", "==", "approved"))),
      currentUser()
    ]);
    const ownLike = await getDoc(doc(db, "posts", postId, "likes", user.uid));
    likeButton.querySelector(".engagement-count").textContent = String(likes.size);
    likeButton.setAttribute("aria-pressed", ownLike.exists() ? "true" : "false");
    commentCount.textContent = String(approvedComments.size);
    commentsHost.replaceChildren();
    approvedComments.docs
      .sort((a,b) => (a.data().createdAt?.seconds || 0) - (b.data().createdAt?.seconds || 0))
      .forEach(snapshot => {
        const data = snapshot.data();
        const item = node("article", "engagement-comment");
        node("strong", "", data.name || "مشارك من أبناء دار النعيم").appendTo?.(item);
        const author = node("strong", "", data.name || "مشارك من أبناء دار النعيم");
        const body = node("p", "", data.text || "");
        item.append(author, body);
        commentsHost.appendChild(item);
      });
  } catch (error) {
    setMessage(panel.querySelector(".engagement-status"), "التفاعل غير متاح حالياً. قد تحتاج الصفحة إلى تفعيل تسجيل الدخول وقواعد التفاعل.", true);
  }
}
function attach(card) {
  if (attached.has(card) || !card.id || !card.id.startsWith("post-")) return;
  attached.add(card);
  const postId = card.id.slice(5);
  if (!postId) return;
  const panel = node("section", "post-engagement");
  const actions = node("div", "engagement-actions");
  const like = node("button", "engagement-btn", "👍 أعجبني ");
  like.type = "button";
  const likeCount = node("span", "engagement-count", "…");
  like.appendChild(likeCount);
  const commentsButton = node("button", "engagement-btn", "💬 التعليقات ");
  commentsButton.type = "button";
  const commentCount = node("span", "engagement-count", "…");
  commentsButton.appendChild(commentCount);
  actions.append(like, commentsButton);
  const form = node("form", "engagement-form");
  const name = node("input");
  name.type = "text"; name.maxLength = 80; name.placeholder = "اسمك (اختياري)";
  const text = node("textarea");
  text.maxLength = 800; text.required = true; text.placeholder = "اكتب تعليقك...";
  const submit = node("button", "engagement-btn", "إرسال التعليق للمراجعة");
  submit.type = "submit";
  form.append(name, text, submit);
  const status = node("div", "engagement-status", "التعليقات الجديدة تُراجع قبل ظهورها للجميع.");
  const comments = node("div", "engagement-comments");
  panel.append(actions, form, status, comments);
  card.appendChild(panel);

  like.addEventListener("click", async () => {
    like.disabled = true;
    try {
      const user = await currentUser();
      const ref = doc(db, "posts", postId, "likes", user.uid);
      const existing = await getDoc(ref);
      if (existing.exists()) await deleteDoc(ref);
      else await setDoc(ref, { uid: user.uid, createdAt: serverTimestamp() });
      await loadEngagement(postId, panel, like, commentCount, comments);
    } catch (error) {
      setMessage(status, "تعذر تسجيل الإعجاب. تحقق من إعدادات التفاعل.", true);
    } finally { like.disabled = false; }
  });
  commentsButton.addEventListener("click", () => {
    form.classList.toggle("open");
    if (form.classList.contains("open")) text.focus();
  });
  form.addEventListener("submit", async event => {
    event.preventDefault();
    const commentText = text.value.trim();
    if (commentText.length < 2) { setMessage(status, "اكتب تعليقاً لا يقل عن حرفين.", true); return; }
    submit.disabled = true;
    try {
      const user = await currentUser();
      await addDoc(collection(db, "posts", postId, "comments"), {
        uid: user.uid,
        name: name.value.trim().slice(0,80),
        text: commentText.slice(0,800),
        status: "pending",
        createdAt: serverTimestamp()
      });
      text.value = "";
      setMessage(status, "وصل تعليقك وأُرسل للمراجعة. سيظهر بعد اعتماد الإدارة.");
    } catch (error) {
      setMessage(status, "تعذر إرسال التعليق. قد تحتاج قواعد Firestore إلى التحديث.", true);
    } finally { submit.disabled = false; }
  });
  loadEngagement(postId, panel, like, commentCount, comments);
}
function scan(root) {
  if (root.nodeType !== 1 && root.nodeType !== 9) return;
  if (root.matches?.(".published-post")) attach(root);
  root.querySelectorAll?.(".published-post").forEach(attach);
}
const observer = new MutationObserver(records => records.forEach(record => record.addedNodes.forEach(scan)));
observer.observe(document.documentElement, { childList: true, subtree: true });
scan(document);
