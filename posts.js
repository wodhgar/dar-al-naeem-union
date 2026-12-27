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
      if(item.imageUrl){const img=make("img","published-post-image",undefined,card);img.src=item.imageUrl;img.alt=item.title||"صورة المنشور";img.loading="lazy";img.onerror=()=>img.remove();}
      const content=make("div","published-post-content",undefined,card);
      make("span","published-post-category",canonical(item.category)||"منشور من الاتحاد",content);
      make("h3","",item.title||"منشور من الاتحاد",content);
      const excerpt=item.summary||item.body||"";
      if(excerpt)make("p","published-post-summary",excerpt.length>190?excerpt.slice(0,187)+"...":excerpt,content);
      if(!limit&&item.body)make("p","published-post-body",item.body,content);
      make("div","published-post-meta","تاريخ النشر: "+(item.date||"غير محدد")+" · الناشر: "+(item.publisher||"اتحاد دار النعيم"),content);
    });
  }
  document.querySelectorAll("[data-post-filter], [data-post-category]").forEach(box=>{
    const exactCategory=box.getAttribute("data-post-category");
    const filter=box.getAttribute("data-post-filter");
    box.textContent="جارٍ تحميل المنشورات المعتمدة...";
    fetch(ENDPOINT,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({structuredQuery:{from:[{collectionId:"posts"}],where:{fieldFilter:{field:{fieldPath:"status"},op:"EQUAL",value:{stringValue:"published"}}}}})}).then(r=>{if(!r.ok)throw new Error("تعذر تحميل المنشورات ("+r.status+"). تحقق من قواعد Firestore.");return r.json();})
    .then(data=>{
      const posts=(data||[]).map(row=>row.document).filter(Boolean).map(d=>fields(d.fields)).filter(p=>exactCategory!==null ? canonical(p.category)===exactCategory : matches(p.category,filter));
      const limit=exactCategory!==null ? Math.max(1,Number(box.getAttribute("data-limit"))||3) : 0;
      render(box,posts,limit);
    }).catch(err=>{box.replaceChildren();make("div","posts-error",err.message||"تعذر تحميل المنشورات حالياً.",box);});
  });
})();