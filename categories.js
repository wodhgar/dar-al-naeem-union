/* المصدر الموحد لتصنيفات منشورات اتحاد دار النعيم */
(function(){
 "use strict";
 const categories=[
  {name:"أخبار الاتحاد",icon:"📰"},
  {name:"التعليم",icon:"📚"},
  {name:"الصحة",icon:"🏥"},
  {name:"المياه",icon:"💧"},
  {name:"الرياضة",icon:"⚽"},
  {name:"المسابقات",icon:"🏅"},
  {name:"معرض الصور والفيديو",icon:"🖼️"},
  {name:"الإعلانات",icon:"📢"},
  {name:"المشروعات",icon:"🏗️",internal:true},
  {name:"الإنجازات",icon:"🏆",internal:true}
 ];
 const aliases={
  "إعلان":"الإعلانات","اعلان":"الإعلانات","إعلانات":"الإعلانات","اعلانات":"الإعلانات",
  "الفرق الرياضية":"الرياضة","الأخبار الرياضية":"الرياضة","اخبار رياضية":"الرياضة",
  "البطولات":"الرياضة","البطولات الرياضية":"الرياضة","المواهب":"الرياضة",
  "المواهب الرياضية":"الرياضة","الرياضة والفرق":"الرياضة",
  "معرض الصور":"معرض الصور والفيديو","الصور والفيديو":"معرض الصور والفيديو"
 };
 window.DAR_POST_CATEGORIES=categories;
 window.DAR_POST_CATEGORY_ALIASES=aliases;
 window.DAR_NORMALIZE_POST_CATEGORY=function(value){const v=String(value||"").trim();return aliases[v]||v;};
})();