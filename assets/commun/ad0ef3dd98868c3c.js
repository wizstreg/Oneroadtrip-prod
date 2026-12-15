
(function(){try{
  var T={"titre":"Bildnachweise","modif":"zugeschnitten und konvertiert","source":"Quelle","par":"von","ia":"Für diesen Ort ist kein schönes lizenzfreies Foto verfügbar. Wir haben eine KI genutzt, um Ihnen ein Bild zu zeigen, das dem, was Sie entdecken werden, so genau wie möglich entspricht. Es ist kein Foto.","badge":"KI-Bild"},box=document.getElementById("ort-credits");if(!box)return;var ul=box.querySelector("ul");
  var RE=/photos\.oneroadtrip\.com(?:\/|%2F)([A-Za-z0-9_-]+)(?:\/|%2F)((?:[A-Za-z0-9._~-]+(?:\/|%2F))*[A-Za-z0-9._~-]+?\.(?:webp|jpe?g|png))/i;
  var faits={},pays={};
  [].forEach.call(ul.querySelectorAll("li[data-u]"),function(li){faits[li.getAttribute("data-u")]=1;});
  function e(s){return String(s==null?"":s).replace(/[&<>"]/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c];});}
  var IA={};[].forEach.call(ul.querySelectorAll("li[data-ia]"),function(li){IA[li.getAttribute("data-u")]=1;});
  function badge(el){try{if(el.getAttribute("data-ia-done"))return;el.setAttribute("data-ia-done","1");var p=el.parentNode;if(!p)return;if(getComputedStyle(p).position==="static")p.classList.add("ort-ia-wrap");var b=document.createElement("span");b.className="ort-ia-badge";b.textContent=T.badge;p.appendChild(b);}catch(x){}}
  function ajoute(u,c){if(faits[u]||!c)return;faits[u]=1;var li=document.createElement("li");li.setAttribute("data-u",u);
    if(c.ia){IA[u]=1;li.setAttribute("data-ia","1");li.textContent=u.split("/").pop()+" : "+T.ia;ul.appendChild(li);box.hidden=false;return;}
    var lic=c.licence_url?'<a href="'+e(c.licence_url)+'" rel="license noopener" target="_blank">'+e(c.licence)+'</a>':e(c.licence);
    var src=c.page?' · <a href="'+e(c.page)+'" rel="noopener" target="_blank">'+T.source+'</a>':"";
    li.innerHTML=e(u.split("/").pop())+" : "+T.par+" "+e(c.auteur||"?")+", "+lic+src+" · "+T.modif;ul.appendChild(li);box.hidden=false;}
  function charge(cc,cb){if(pays[cc]){pays[cc].then(cb);return;}pays[cc]=fetch("/credits-photos/"+cc+".json").then(function(r){return r.ok?r.json():{};}).catch(function(){return {};});pays[cc].then(cb);}
  function voit(s,el){if(!s)return;var m=RE.exec(s);if(!m)return;var f=m[2].replace(/%2F/gi,"/"),u="https://photos.oneroadtrip.com/"+m[1]+"/"+f;
    if(IA[u]){if(el&&el.tagName==="IMG")badge(el);return;}
    if(faits[u])return;charge(m[1],function(d){ajoute(u,d[f]);if(IA[u]&&el&&el.tagName==="IMG")badge(el);});}
  function scan(n){try{(n.querySelectorAll?[n].concat([].slice.call(n.querySelectorAll("img,[style]"))):[]).forEach(function(el){if(el.getAttribute){voit(el.getAttribute("src"),el);voit(el.getAttribute("style"),el);}});}catch(x){}}
  scan(document.body);
  if(window.MutationObserver)new MutationObserver(function(ms){ms.forEach(function(m){if(m.type==="attributes")scan(m.target);else [].forEach.call(m.addedNodes,scan);});}).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:["src","style"]});
}catch(e){}})();
