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
  function make(tag,cls,value,parent){const el=document.createElement(tag);if(cls)el.className=cls;if(value!==undefined)el.textContent=value;parent.appendChild(el);return el;}
  function matches(category,filter){
    const c=norm(category);
    const rules={
      news:/اخبار الاتحاد|الاعلانات|اعلانات/,
      projects:/مشروع|مشروعات|مشاريع|تنميه/,
      achievements:/انجاز|مبادره|خدمات|مرافق|تكافل/,
      sports:/رياضه|رياضي|فريق|فرق|بطوله|بطولات|موهبه|مواهب|لاعب/,
      "sports-news":/ال?اخبار.*رياض|رياض.*اخبار|نتائج.*مباريات|مباريات/,
      "sports-teams":/فريق|فرق|نادي|انديه|اندية/,
      "sports-tournaments":/بطوله|بطولات|دوره.*رياض|دورات.*رياض/,
      "sports-talents":/موهبه|مواهب|لاعبين|لاعبات|رياضيين/
    };
    return Boolean(rules[filter] && rules[filter].test(c));
  }
  function render(box,items,limit){
    box.replaceChildren();
    if(!items.length){make("div","posts-empty","لا توجد منشورات معتمدة في هذا القسم حالياً.",box);return;}
    items.sort((a,b)=>String(b.date||"").localeCompare(String(a.date||"")));
    if(limit)items=items.slice(0,limit);
    items.forEach(p=>{
      const card=make("article","published-post",undefined,box);
      if(p.imageUrl){const img=make("img","published-post-image",undefined,card);img.src=p.imageUrl;img.alt=p.title||"صورة المنشور";img.loading="lazy";img.onerror=()=>img.remove();}
      const content=make("div","published-post-content",undefined,card);
      make("span","published-post-category",p.category||"منشور من الاتحاد",content);
      make("h3","",p.title||"منشور من الاتحاد",content);
      const excerpt=p.summary||p.body||"";
      if(excerpt)make("p","published-post-summary",excerpt.length>190?excerpt.slice(0,187)+"...":excerpt,content);
      if(!limit&&p.body)make("p","published-post-body",p.body,content);
      make("div","published-post-meta","تاريخ النشر: "+(p.date||"غير محدد")+" · الناشر: "+(p.publisher||"اتحاد دار النعيم"),content);
    });
  }
  document.querySelectorAll("[data-post-filter], [data-post-category]").forEach(box=>{
    const exactCategory=box.getAttribute("data-post-category");
    const filter=box.getAttribute("data-post-filter");
    box.textContent="جارٍ تحميل المنشورات المعتمدة...";
    fetch(ENDPOINT,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({structuredQuery:{from:[{collectionId:"posts"}],where:{fieldFilter:{field:{fieldPath:"status"},op:"EQUAL",value:{stringValue:"published"}}}}})}).then(r=>{if(!r.ok)throw new Error("تعذر تحميل المنشورات ("+r.status+"). تحقق من قواعد Firestore.");return r.json();})
    .then(data=>{
      const posts=(data||[]).map(row=>row.document).filter(Boolean).map(d=>fields(d.fields)).filter(p=>exactCategory!==null ? String(p.category||"").trim()===exactCategory : matches(p.category,filter));
      const limit=exactCategory!==null ? Math.max(1,Number(box.getAttribute("data-limit"))||3) : 0;
      render(box,posts,limit);
    }).catch(err=>{box.replaceChildren();make("div","posts-error",err.message||"تعذر تحميل المنشورات حالياً.",box);});
  });
})();