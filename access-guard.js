import{initializeApp,getApps,getApp}from"https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";
import{getAuth}from"https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import{getFirestore,doc,getDoc}from"https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";
const cfg={apiKey:"AIzaSyChjppk7sRQ6-43aMPM5OwQjoz5Fno8lCE",authDomain:"dar-al-naeem-union.firebaseapp.com",projectId:"dar-al-naeem-union",storageBucket:"dar-al-naeem-union.firebasestorage.app",messagingSenderId:"65313770148",appId:"1:65313770148:web:88ea9c89d91b2dada07431"};
const app=getApps().length?getApp():initializeApp(cfg),auth=getAuth(app),db=getFirestore(app);
const current=(location.pathname.split("/").pop()||"index.html").toLowerCase();
const openPages=new Set(["login.html","terms.html","suspended.html"]);
if(!openPages.has(current)){
 (async()=>{
  let stage="استعادة جلسة تسجيل الدخول";
  try{
   await auth.authStateReady();
   const user=auth.currentUser;
   if(!user){location.replace("login.html");return;}
   stage="قراءة سجل الإيقاف";
   const ban=await getDoc(doc(db,"userBans",user.uid));
   if(ban.exists()&&ban.data().active===true&&["site","all"].includes(ban.data().scope)){
    location.replace("suspended.html");return;
   }
   stage="قراءة سجل الموافقة على الشروط";
   const agreement=await getDoc(doc(db,"userAgreements",user.uid));
   if(!agreement.exists()||agreement.data().version!=="2027-01-02-v1"){
    location.replace("terms.html");return;
   }
  }catch(error){
   console.error("تعذر التحقق:",stage,error);
   const code=error?.code||"غير متاح";
   document.documentElement.innerHTML='<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>تعذر التحقق</title></head><body style="font-family:Tahoma,Arial;text-align:center;padding:35px;line-height:2;color:#173d24"><h2>تعذر التحقق من صلاحية الدخول</h2><p id="diagnostic"></p><p>لا تسجل الخروج ولا تغيّر قواعد Firebase الآن. أرسل للإدارة رمز الخطأ والمرحلة الظاهرين أدناه.</p><button onclick="location.reload()">إعادة المحاولة</button><p><a href="login.html">العودة إلى تسجيل الدخول</a></p></body>';
   document.getElementById("diagnostic").textContent="مرحلة الفشل: "+stage+" — رمز الخطأ: "+code;
  }
 })();
}
