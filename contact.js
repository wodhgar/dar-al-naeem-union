/* نموذج التواصل: لا يرسل أو يخزن بيانات قبل إعداد قناة إرسال آمنة. */
(function(){
 const form=document.getElementById("contactForm");
 if(!form)return;
 form.addEventListener("submit",function(event){
  event.preventDefault();
  alert("نموذج الإرسال الإلكتروني غير مفعل حالياً. لم يتم إرسال رسالتك أو حفظ بياناتك. يرجى التواصل مع إدارة الاتحاد عبر وسيلة التواصل الرسمية عند إعلانها.");
 });
})();