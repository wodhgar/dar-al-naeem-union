import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import { getFirestore, collection, doc, getDoc, getDocs, addDoc, updateDoc, query, where, serverTimestamp, Timestamp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";
const config={apiKey:"AIzaSyChjppk7sRQ6-43aMPM5OwQjoz5Fno8lCE",authDomain:"dar-al-naeem-union.firebaseapp.com",projectId:"dar-al-naeem-union",storageBucket:"dar-al-naeem-union.firebasestorage.app",messagingSenderId:"65313770148",appId:"1:65313770148:web:88ea9c89d91b2dada07431"};
const app=getApps().length?getApps()[0]:initializeApp(config),auth=getAuth(app),db=getFirestore(app),$=id=>document.getElementById(id);
function status(id,msg){$(id).textContent=msg}
function endDate(id){const v=$(id).value;return v?Timestamp.fromDate(new Date(v+"T23:59:59")):null}
function makeButton(label,style,fn){const b=document.createElement("button");b.type="button";b.textContent=label;if(style)b.className=style;b.onclick=fn;return b}
function makeCard(title,body,buttons){const a=document.createElement("article");a.className="post";const h=document.createElement("h3");h.textContent=title;const p=document.createElement("p");p.textContent=body;const row=document.createElement("div");row.className="actions";buttons.forEach(b=>row.append(b));a.append(h,p,row);return a}
async function refresh(){
 const [polls,contests,submissions,ideas]=await Promise.all([getDocs(collection(db,"polls")),getDocs(collection(db,"contests")),getDocs(query(collection(db,"contestSubmissions"),where("status","==","pending"))),getDocs(query(collection(db,"communityIdeas"),where("status","==","pending")))]);
 const targets=["adminPollList","adminContestList","adminSubmissionList","adminIdeaList"];targets.forEach(id=>$(id).replaceChildren());
 if(polls.empty)status(targets[0],"لا توجد استطلاعات.");
 polls.forEach(d=>{const x=d.data(),b=makeButton(x.status==="active"?"إغلاق":"إعادة فتح","secondary",async()=>{await updateDoc(d.ref,{status:x.status==="active"?"closed":"active"});refresh()});$(targets[0]).append(makeCard(x.question||"استطلاع",String(x.options||[]),[b]))});
 if(contests.empty)status(targets[1],"لا توجد مسابقات.");
 contests.forEach(d=>{const x=d.data(),b=makeButton(x.status==="published"?"إيقاف":"نشر","secondary",async()=>{await updateDoc(d.ref,{status:x.status==="published"?"closed":"published"});refresh()});$(targets[1]).append(makeCard(x.title||"مسابقة",x.category||"",[b]))});
 if(submissions.empty)status(targets[2],"لا توجد مشاركات معلقة.");
 submissions.forEach(d=>{const x=d.data(),a=makeButton("اعتماد","",()=>review(d.ref,"approved")),r=makeButton("رفض","danger",()=>review(d.ref,"rejected"));$(targets[2]).append(makeCard(x.name||"مشارك",x.contestTitle+"\n"+x.answer,[a,r]))});
 if(ideas.empty)status(targets[3],"لا توجد أفكار معلقة.");
 ideas.forEach(d=>{const x=d.data(),a=makeButton("اعتماد","",()=>review(d.ref,"approved")),r=makeButton("رفض","danger",()=>review(d.ref,"rejected"));$(targets[3]).append(makeCard("فكرة مجتمعية",x.text,[a,r]))});
}
async function review(ref,value){await updateDoc(ref,{status:value,reviewedAt:serverTimestamp()});await refresh()}
$("pollAdminForm").addEventListener("submit",async e=>{e.preventDefault();const form=e.currentTarget;const options=$("pollOptions").value.split("\n").map(x=>x.trim()).filter(Boolean);if(options.length<2||options.length>8){status("pollAdminStatus","أدخل من خيارين إلى ثمانية خيارات.");return}const b=form.querySelector("button");b.disabled=true;try{await addDoc(collection(db,"polls"),{question:$("pollQuestion").value.trim(),description:$("pollDescription").value.trim(),options,status:"active",showResults:$("pollShowResults").checked,endAt:endDate("pollEnd"),createdAt:serverTimestamp()});form.reset();status("pollAdminStatus","تم نشر الاستطلاع.");await refresh()}catch(e){status("pollAdminStatus","تعذر النشر: "+(e.code||e.message))}finally{b.disabled=false}});
$("contestAdminForm").addEventListener("submit",async e=>{e.preventDefault();const form=e.currentTarget;const b=form.querySelector("button");b.disabled=true;try{await addDoc(collection(db,"contests"),{title:$("contestTitle").value.trim(),category:$("contestCategory").value,description:$("contestDescription").value.trim(),imageUrl:$("contestImage").value.trim(),status:"published",endAt:endDate("contestEnd"),createdAt:serverTimestamp()});form.reset();status("contestAdminStatus","تم نشر المسابقة.");await refresh()}catch(e){status("contestAdminStatus","تعذر النشر: "+(e.code||e.message))}finally{b.disabled=false}});
$("refreshEngagementAdmin").addEventListener("click",()=>refresh());
onAuthStateChanged(auth,async user=>{if(!user)return;const a=await getDoc(doc(db,"admins",user.uid));if(a.exists()&&a.data().role==="admin")refresh().catch(e=>console.error(e))});
