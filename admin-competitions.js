import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import { getFirestore, collection, doc, getDoc, getDocs, addDoc, updateDoc, deleteDoc, query, where, serverTimestamp, Timestamp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";

const config={apiKey:"AIzaSyChjppk7sRQ6-43aMPM5OwQjoz5Fno8lCE",authDomain:"dar-al-naeem-union.firebaseapp.com",projectId:"dar-al-naeem-union",storageBucket:"dar-al-naeem-union.firebasestorage.app",messagingSenderId:"65313770148",appId:"1:65313770148:web:88ea9c89d91b2dada07431"};
const app=getApps().length?getApps()[0]:initializeApp(config),auth=getAuth(app),db=getFirestore(app),$=id=>document.getElementById(id);
function status(id,msg){$(id).textContent=msg}
function endDate(id){const v=$(id).value;return v?Timestamp.fromDate(new Date(v+"T23:59:59")):null}
function makeButton(label,style,fn){const b=document.createElement("button");b.type="button";b.textContent=label;if(style)b.className=style;b.onclick=fn;return b}
function makeCard(title,body,buttons=[]){const a=document.createElement("article");a.className="post engagement-card";const h=document.createElement("h3");h.className="engagement-title";h.textContent=title;const p=document.createElement("p");p.className="engagement-body";p.textContent=body;p.style.whiteSpace="pre-line";p.style.overflowWrap="anywhere";const row=document.createElement("div");row.className="actions engagement-actions";buttons.forEach(b=>row.append(b));a.append(h,p);if(buttons.length)a.append(row);return a}
function makePollResultCard(title,total,options,counts){
 const a=document.createElement("article");a.className="post engagement-card poll-result-card";
 const h=document.createElement("h3");h.className="engagement-title";h.textContent=title;
 const meta=document.createElement("div");meta.className="engagement-meta";meta.textContent="إجمالي الأصوات: "+total;
 const list=document.createElement("div");list.className="poll-result-options";
 options.forEach((label,i)=>{const count=counts[i]||0,pct=total?Math.round(count/total*100):0;
  const item=document.createElement("div");item.className="poll-result-option";
  const top=document.createElement("div");top.className="poll-result-label";
  const name=document.createElement("strong");name.textContent=String(label);
  const value=document.createElement("span");value.textContent=count+" صوت · "+pct+"%";top.append(name,value);
  const track=document.createElement("div");track.className="poll-result-track";
  const bar=document.createElement("div");bar.className="poll-result-bar";bar.style.width=pct+"%";track.append(bar);
  item.append(top,track);list.append(item);
 });
 a.append(h,meta,list);return a;
}
function clearList(id,message){const el=$(id);el.replaceChildren();if(message)el.textContent=message}
async function refresh(){
 const [polls,contests,submissions,ideas]=await Promise.all([getDocs(collection(db,"polls")),getDocs(collection(db,"contests")),getDocs(query(collection(db,"contestSubmissions"),where("status","==","pending"))),getDocs(query(collection(db,"communityIdeas"),where("status","==","pending")))]);
 ["adminPollList","adminPollResultsList","adminContestList","adminSubmissionList","adminIdeaList"].forEach(id=>clearList(id));
 if(polls.empty){clearList("adminPollList","لا توجد استطلاعات.");clearList("adminPollResultsList","لا توجد نتائج حتى الآن.");}
 for(const d of polls.docs){
  const x=d.data(),options=Array.isArray(x.options)?x.options:[],voteSnap=await getDocs(collection(db,"polls",d.id,"votes")),counts=options.map(()=>0);
  voteSnap.forEach(v=>{const i=Number(v.data().optionIndex);if(Number.isInteger(i)&&i>=0&&i<counts.length)counts[i]++});
  const total=voteSnap.size,lines=options.map((label,i)=>String(label)+" — "+counts[i]+" صوت ("+(total?Math.round(counts[i]/total*100):0)+"%)").join("\n");
  const toggle=makeButton(x.status==="active"?"إغلاق الاستطلاع":"إعادة فتح الاستطلاع","secondary",async()=>{toggle.disabled=true;try{await updateDoc(d.ref,{status:x.status==="active"?"closed":"active"});await refresh()}catch(e){alert("تعذر تغيير حالة الاستطلاع: "+(e.code||e.message));toggle.disabled=false}});
  const del=makeButton("حذف الاستطلاع","danger",async()=>{if(!confirm("سيتم حذف الاستطلاع وجميع أصواته المسجلة نهائياً. هل تريد المتابعة؟"))return;del.disabled=true;try{const votes=await getDocs(collection(db,"polls",d.id,"votes"));for(const v of votes.docs)await deleteDoc(v.ref);await deleteDoc(d.ref);await refresh();alert("تم حذف الاستطلاع وأصواته.");}catch(e){alert("تعذر الحذف: "+(e.code||e.message));del.disabled=false}});
  $("adminPollList").append(makeCard(x.question||"استطلاع دون عنوان","الحالة: "+(x.status==="active"?"نشط":"مغلق")+"\nالخيارات: "+options.join("، "),[toggle,del]));
  $("adminPollResultsList").append(makePollResultCard(x.question||"استطلاع دون عنوان",total,options,counts));
 }
 if(contests.empty)clearList("adminContestList","لا توجد مسابقات.");
 contests.forEach(d=>{const x=d.data(),toggle=makeButton(x.status==="published"?"إيقاف المسابقة":"إعادة نشر المسابقة","secondary",async()=>{toggle.disabled=true;try{await updateDoc(d.ref,{status:x.status==="published"?"closed":"published"});await refresh()}catch(e){alert("تعذر تغيير حالة المسابقة: "+(e.code||e.message));toggle.disabled=false}}),del=makeButton("حذف المسابقة","danger",async()=>{if(!confirm("سيتم حذف المسابقة وجميع المشاركات المرتبطة بها نهائياً. هل تريد المتابعة؟"))return;del.disabled=true;try{const related=await getDocs(query(collection(db,"contestSubmissions"),where("contestId","==",d.id)));for(const s of related.docs)await deleteDoc(s.ref);await deleteDoc(d.ref);await refresh();alert("تم حذف المسابقة ومشاركاتها المرتبطة.");}catch(e){alert("تعذر الحذف: "+(e.code||e.message));del.disabled=false}});$("adminContestList").append(makeCard(x.title||"مسابقة دون عنوان","النوع: "+(x.category||"غير محدد")+"\nالحالة: "+(x.status==="published"?"منشورة":"متوقفة"),[toggle,del]))});
 if(submissions.empty)clearList("adminSubmissionList","لا توجد مشاركات معلقة.");
 submissions.forEach(d=>{const x=d.data(),a=makeButton("اعتماد","",()=>review(d.ref,"approved")),r=makeButton("رفض","danger",()=>review(d.ref,"rejected"));$("adminSubmissionList").append(makeCard(x.name||"مشارك",String(x.contestTitle||"مسابقة")+"\n"+String(x.answer||""),[a,r]))});
 if(ideas.empty)clearList("adminIdeaList","لا توجد أفكار معلقة.");
 ideas.forEach(d=>{const x=d.data(),a=makeButton("اعتماد","",()=>review(d.ref,"approved")),r=makeButton("رفض","danger",()=>review(d.ref,"rejected"));$("adminIdeaList").append(makeCard("فكرة مجتمعية",x.text||"",[a,r]))});
}
async function review(ref,value){try{await updateDoc(ref,{status:value,reviewedAt:serverTimestamp()});await refresh()}catch(e){alert("تعذر تحديث المشاركة: "+(e.code||e.message))}}
$("pollAdminForm").addEventListener("submit",async e=>{e.preventDefault();const form=e.currentTarget,options=$("pollOptions").value.split("\n").map(x=>x.trim()).filter(Boolean);if(options.length<2||options.length>8){status("pollAdminStatus","أدخل من خيارين إلى ثمانية خيارات.");return}const b=form.querySelector("button");b.disabled=true;try{await addDoc(collection(db,"polls"),{question:$("pollQuestion").value.trim(),description:$("pollDescription").value.trim(),options,status:"active",showResults:$("pollShowResults").checked,endAt:endDate("pollEnd"),createdAt:serverTimestamp()});form.reset();status("pollAdminStatus","تم نشر الاستطلاع.");await refresh()}catch(e){status("pollAdminStatus","تعذر النشر: "+(e.code||e.message))}finally{b.disabled=false}});
$("contestAdminForm").addEventListener("submit",async e=>{e.preventDefault();const form=e.currentTarget,b=form.querySelector("button");b.disabled=true;try{await addDoc(collection(db,"contests"),{title:$("contestTitle").value.trim(),category:$("contestCategory").value,description:$("contestDescription").value.trim(),imageUrl:$("contestImage").value.trim(),status:"published",endAt:endDate("contestEnd"),createdAt:serverTimestamp()});form.reset();status("contestAdminStatus","تم نشر المسابقة.");await refresh()}catch(e){status("contestAdminStatus","تعذر النشر: "+(e.code||e.message))}finally{b.disabled=false}});
$("refreshEngagementAdmin").addEventListener("click",()=>refresh().catch(e=>alert("تعذر تحديث البيانات: "+(e.code||e.message))));
onAuthStateChanged(auth,async user=>{
 if(!user)return;
 try{
  let staff=null;try{staff=await getDoc(doc(db,"staffRoles",user.uid));}catch(_){staff=null;}
  if(staff&&staff.exists()&&staff.data().active===true)return;
  const manager=await getDoc(doc(db,"admins",user.uid));
  if(manager.exists()&&manager.data().role==="admin")await refresh();
 }catch(e){console.error("تعذر تحميل إدارة المسابقات والاستطلاعات:",e)}
});
