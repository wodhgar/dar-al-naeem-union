import{initializeApp,getApps,getApp}from"https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";
import{getAuth,onAuthStateChanged}from"https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import{getFirestore,doc,getDoc}from"https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";
const cfg={apiKey:"AIzaSyChjppk7sRQ6-43aMPM5OwQjoz5Fno8lCE",authDomain:"dar-al-naeem-union.firebaseapp.com",projectId:"dar-al-naeem-union",storageBucket:"dar-al-naeem-union.firebasestorage.app",messagingSenderId:"65313770148",appId:"1:65313770148:web:88ea9c89d91b2dada07431"};
const app=getApps().length?getApp():initializeApp(cfg),auth=getAuth(app),db=getFirestore(app);
const current=(location.pathname.split("/").pop()||"index.html");
if(current!=="suspended.html"){
 onAuthStateChanged(auth,async user=>{
  if(!user)return;
  try{
   const admin=await getDoc(doc(db,"admins",user.uid));
   if(admin.exists()&&admin.data().role==="admin")return;
   const ban=await getDoc(doc(db,"userBans",user.uid));
   if(ban.exists()&&ban.data().active===true&&ban.data().scope==="site"){
    location.replace("suspended.html");
   }
  }catch(error){
   console.error("تعذر التحقق من حالة الحساب:",error);
   document.dispatchEvent(new CustomEvent("account-access-check-error"));
  }
 });
}
