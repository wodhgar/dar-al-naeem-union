/* القائمة الموحدة لموقع اتحاد دار النعيم للتنمية */
(function () {
  "use strict";
  const groups = [
    { label: "الرئيسية", href: "index.html", single: true },
    { label: "عن الاتحاد", links: [
      ["نبذة عن الاتحاد","about.html"],["الأهداف","goals.html"],["تاريخ الاتحاد","history.html"],
      ["أعضاء الاتحاد","members.html"],["مجلس الشيوخ","senate.html"],["الهيكل التنظيمي","structure.html"],
      ["المكتب التنفيذي","executive.html"]
    ]},
    { label: "القطاعات", links: [
      ["التعليم","education.html"],["الصحة","health.html"],["المياه","water.html"],["الرياضة","sports.html"]
    ]},
    { label: "المشروعات", href: "projects.html", single: true },
    { label: "المركز الإعلامي", links: [
      ["أخبار الاتحاد","news.html"],["الإنجازات","achievements.html"],
      ["المسابقات","competitions.html"],["معرض الصور والفيديو","gallery.html"],["الإعلانات","ads.html"]
    ]},
    { label: "المساهمات", href: "donations.html", single: true },
    { label: "شخصيات دار النعيم", href: "figures.html", single: true },
    { label: "الغرف والمنتديات", links: [
      ["الغرف","rooms.html"],["المنتديات","forums.html"],["آخر المواضيع","topics.html"]
    ]},
    { label: "المقترحات والشكاوى", href: "suggestions.html", single: true },
    { label: "اتصل بنا", href: "contact.html", single: true },
    { label: "مركز القيادة", href: "admin-center.html", single: true, admin: true }
  ];
  const visual = document.createElement("link");
  visual.rel = "stylesheet";
  visual.href = "visual-system.css";
  document.head.appendChild(visual);
  const style = document.createElement("style");
  style.textContent = `
    #siteNavigation{position:sticky;top:0;z-index:1000;background:#0d5c28;border-bottom:4px solid #d8ad55;padding:8px 10px;display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:5px;font-family:Cairo,Tahoma,Arial,sans-serif;direction:rtl}
    #siteNavigation a,#siteNavigation summary{display:block;color:#fff;text-decoration:none;font-size:14px;font-weight:700;padding:7px 10px;border-radius:7px;cursor:pointer;white-space:nowrap}
    #siteNavigation a:hover,#siteNavigation summary:hover,#siteNavigation a[aria-current=page]{background:#ffffff24;color:#ffe4a6}
    #siteNavigation details{position:relative}
    #siteNavigation .nav-menu{position:absolute;right:0;top:100%;min-width:190px;background:#fff;border:1px solid #d8ad55;border-radius:9px;box-shadow:0 8px 22px #0002;padding:6px;display:none;max-height:70vh;overflow:auto}
    #siteNavigation details[open] .nav-menu{display:block}
    #siteNavigation .nav-menu a{color:#174b28;border-radius:6px;white-space:normal}
    #siteNavigation .nav-menu a:hover{background:#eaf5ee;color:#0d5c28}
    #siteNavigation a.nav-admin{background:#d8ad55;color:#173b20}
    @media(max-width:700px){#siteNavigation{justify-content:flex-start;gap:2px;padding:6px}#siteNavigation a,#siteNavigation summary{font-size:12px;padding:6px 8px}#siteNavigation .nav-menu{position:fixed;right:8px;left:8px;top:auto;max-height:60vh}}
  `;
  document.head.appendChild(style);
  // فحص الإيقاف المركزي للحسابات المسجلة
  if (!document.querySelector('script[data-access-guard], script[src*="access-guard.js"]')) {
    const guard = document.createElement("script");
    guard.type = "module";
    guard.src = "access-guard.js";
    guard.dataset.accessGuard = "true";
    document.head.appendChild(guard);
  }
  const nav = document.getElementById("siteNavigation");
  if (!nav) return;
  groups.forEach(group => {
    if (group.single) {
      const a = document.createElement("a");
      a.href = group.href;
      a.textContent = group.label;
      if (group.admin) a.className = "nav-admin";
      nav.appendChild(a);
      return;
    }
    const details = document.createElement("details");
    const summary = document.createElement("summary");
    summary.textContent = group.label;
    details.appendChild(summary);
    const menu = document.createElement("div");
    menu.className = "nav-menu";
    group.links.forEach(([label, href]) => {
      const a = document.createElement("a");
      a.href = href;
      a.textContent = label;
      menu.appendChild(a);
    });
    details.appendChild(menu);
    nav.appendChild(details);
  });
  const current = location.pathname.split("/").pop() || "index.html";
  nav.querySelectorAll("a[href]").forEach(a => {
    if (a.getAttribute("href") === current) a.setAttribute("aria-current", "page");
  });
})();