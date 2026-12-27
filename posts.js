/* قارئ منشورات اتحاد دار النعيم - GitHub Pages / Firestore REST */
(function(){
  "use strict";
  const ENDPOINT="https://firestore.googleapis.com/v1/projects/dar-al-naeem-union/databases/(default)/documents:runQuery";
  function scalar(v){
    if(!v)return "";
    if(v.stringValue!==undefined)return v.stringValue;
    if(v.integerValue!==undefined)return String(v.integerValue);
    if(v.doubleValue!==undefined)return String(v.doubleValue);
    if(v.booleanValue!==undefined)return String(v.booleanValue);
    if(v.timestampValue!==undefined)return v.timestampValue;
    if(v.mapValue&&v.mapValue.fields)return fields(v.mapValue.fields);
    if(v.arrayValue&&Array.isArray(v.arrayValue.values))return v.arrayValue.values.map(scalar).join("، ");
    return "";
  }
  function fields(source){const out={};Object.keys(source||{}).forEach(k=>out[k]=scalar(source[k]));return out;}
  function norm(s){return String(s||"").trim().toLowerCase().replace(/[أإآ]/g,"ا").replace(/ى/g,"ي").replace(/ة/g,"ه");}
  function canonical(s){
    if(window.DAR_NORMALIZE_POST_CATEGORY)return window.DAR_NORMALIZE_POST_CATEGORY(s);
    const value=String(s||"").trim();
    const aliases={"إعلان":"الإعلانات","اعلان":"الإعلانات","إعلانات":"الإعلانات","اعلانات":"الإعلانات","الفرق الرياضية":"الرياضة","الأخبار الرياضية":"الرياضة","اخبار رياضية":"الرياضة","البطولات":"الرياضة","البطولات الرياضية":"الرياضة","المواهب":"الرياضة","المواهب الرياضية":"الرياضة","معرض الصور":"معرض الصور والفيديو"};
    return aliases[value]||value;
  }
  function make(tag,cls,value,parent){const el=document.createElement(tag);if(cls)el.className=cls;if(value!==undefined)el.textContent=value;parent.appendChild(el);return el;}
  function matches(category,filter){
    const c=canonical(category);
    const map={news:"أخبار الاتحاد",education:"التعليم",health:"الصحة",water:"المياه",sports:"الرياضة",competitions:"المسابقات",gallery:"معرض الصور والفيديو",ads:"الإعلانات",projects:"المشروعات",achievements:"الإنجازات"};
    return Boolean(map[filter]&&c===map[filter]);
  }
  const categoryPages={"أخبار الاتحاد":"news.html","التعليم":"education.html","الصحة":"health.html","المياه":"water.html","الرياضة":"sports.html","المسابقات":"competitions.html","معرض الصور والفيديو":"gallery.html","الإعلانات":"ads.html","المشروعات":"projects.html","الإنجازات":"achievements.html"};
  function addPostActions(card,item,category,preview){
    const actions=make("div","post-card-actions",undefined,card);
    if(preview){const more=make("a","post-more-link","عرض المزيد في القسم ←",actions);more.href=categoryPages[category]||"news.html";}
    const share=make("button","post-share-btn","مشاركة",actions);share.type="button";
    share.addEventListener("click",async()=>{
      const url=new URL(categoryPages[category]||"news.html",window.location.href);
      if(item._id)url.hash="post-"+item._id;
      const data={title:item.title||"منشور اتحاد دار النعيم",text:item.summary||item.title||"منشور من اتحاد دار النعيم للتنمية",url:url.href};
      try{if(navigator.share){await navigator.share(data);}else if(navigator.clipboard&&navigator.clipboard.writeText){await navigator.clipboard.writeText(url.href);share.textContent="تم نسخ الرابط";}else{window.prompt("انسخ رابط المنشور:",url.href);}}
      catch(error){if(error&&error.name!=="AbortError")window.prompt("انسخ رابط المنشور:",url.href);}
    });
  }
  const actionStyle=document.createElement("style");
  actionStyle.textContent=".post-card-actions{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-top:12px}.post-more-link,.post-share-btn{font:700 13px Cairo,Tahoma,Arial;border-radius:8px;padding:7px 12px;text-decoration:none;cursor:pointer}.post-more-link{color:#0d5c28;background:#edf6ef;border:1px solid #cfe1d3}.post-share-btn{color:#fff;background:#0d5c28;border:1px solid #0d5c28}.post-share-btn:focus,.post-more-link:focus{outline:3px solid #d8ad55;outline-offset:2px}";
  document.head.appendChild(actionStyle);
  function render(box,items,limit){
    box.replaceChildren();
    const isAdBanner=box.hasAttribute("data-ad-banner");
    if(!items.length){
      make("div",isAdBanner?"home-ad-empty":"posts-empty",isAdBanner?"لا توجد إعلانات منشورة حالياً. ستظهر أحدث الإعلانات هنا تلقائياً عند نشرها من لوحة الإدارة.":"لا توجد منشورات معتمدة في هذا القسم حالياً.",box);
      return;
    }
    items.sort((a,b)=>String(b.date||"").localeCompare(String(a.date||"")));
    if(limit)items=items.slice(0,limit);
    if(isAdBanner){
      const item=items[0];
      const card=make("div","home-ad-card",undefined,box);
      const link=make("a","",undefined,card);link.href="ads.html";link.setAttribute("aria-label","عرض الإعلان: "+(item.title||"إعلان الاتحاد"));
      if(item.imageUrl){const img=make("img","",undefined,link);img.src=item.imageUrl;img.alt=item.title||"صورة الإعلان";img.loading="lazy";img.onerror=()=>img.remove();}
      const copy=make("span","home-ad-card-copy",undefined,link);
      make("strong","",item.title||"إعلان من الاتحاد",copy);
      const summary=item.summary||item.body||"";
      if(summary)make("span","",summary.length>150?summary.slice(0,147)+"...":summary,copy);
      make("span","home-ad-more","تفاصيل الإعلان ←",card);
      return;
    }
    items.forEach(item=>{
      const card=make("article","published-post",undefined,box);
      if(item._id)card.id="post-"+item._id;
      if(item.imageUrl){const img=make("img","published-post-image",undefined,card);img.src=item.imageUrl;img.alt=item.title||"صورة المنشور";img.loading="lazy";img.onerror=()=>img.remove();}
      const content=make("div","published-post-content",undefined,card);
      make("span","published-post-category",canonical(item.category)||"منشور من الاتحاد",content);
      make("h3","",item.title||"منشور من الاتحاد",content);
      const excerpt=item.summary||item.body||"";
      if(excerpt)make("p","published-post-summary",excerpt.length>190?excerpt.slice(0,187)+"...":excerpt,content);
      if(!limit&&item.body)make("p","published-post-body",item.body,content);
      make("div","published-post-meta","تاريخ النشر: "+(item.date||"غير محدد")+" · الناشر: "+(item.publisher||"اتحاد دار النعيم"),content);
      addPostActions(card,item,canonical(item.category),Boolean(limit));
    });
  }
  document.querySelectorAll("[data-post-filter], [data-post-category]").forEach(box=>{
    const exactCategory=box.getAttribute("data-post-category");
    const filter=box.getAttribute("data-post-filter");
    box.textContent="جارٍ تحميل المنشورات المعتمدة...";
    fetch(ENDPOINT,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({structuredQuery:{from:[{collectionId:"posts"}],where:{fieldFilter:{field:{fieldPath:"status"},op:"EQUAL",value:{stringValue:"published"}}}}})}).then(r=>{if(!r.ok)throw new Error("تعذر تحميل المنشورات ("+r.status+"). تحقق من قواعد Firestore.");return r.json();})
    .then(data=>{
      const posts=(data||[]).map(row=>row.document).filter(Boolean).map(d=>({...fields(d.fields),_id:String(d.name||"").split("/").pop()})).filter(p=>exactCategory!==null ? canonical(p.category)===exactCategory : matches(p.category,filter));
      const limit=exactCategory!==null ? Math.max(1,Number(box.getAttribute("data-limit"))||3) : 0;
      render(box,posts,limit);
    }).catch(err=>{box.replaceChildren();make("div","posts-error",err.message||"تعذر تحميل المنشورات حالياً.",box);});
  });
})();