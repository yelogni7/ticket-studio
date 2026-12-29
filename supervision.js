// Supervision administrateur : consultation seule.
import {collection,getDocs,getCountFromServer,query,where} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js";
const page=document.getElementById("page-subscriptions");
page.insertAdjacentHTML("beforeend",`<section class="panel" style="margin-top:16px"><div class="panel-head"><h3>Supervision</h3><button type="button" class="btn secondary small" id="supLoad">Charger les organisateurs</button></div><div class="panel-body stack"><div class="field"><label for="supOrg">Organisateur</label><select id="supOrg"></select></div><div id="supResult"></div></div></section>`);
const $=i=>document.getElementById(i);
const list=async(name,...w)=>(await getDocs(query(collection(window.Y7.state.db,name),...w))).docs.map(d=>({...d.data(),id:d.id,ref:d.data().id}));
const count=async(...w)=>(await getCountFromServer(query(collection(window.Y7.state.db,"tickets"),...w))).data().count;
const fail=e=>{$("supResult").textContent="Lecture impossible : "+window.Y7.friendlyError(e)};
const table=(head,rows)=>rows.length?`<div style="overflow-x:auto"><table><thead><tr>${head.map(t=>`<th>${t}</th>`).join("")}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map(c=>`<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`:'<div class="empty">Aucun résultat.</div>';
const date=v=>v?.toDate?v.toDate().toLocaleString("fr-FR"):"—";
$("supLoad").onclick=async()=>{const {escapeHtml:h}=window.Y7;try{const orgs=await list("organizers");$("supResult").textContent="";
 $("supOrg").innerHTML='<option value="">Choisir…</option>'+orgs.map(o=>`<option value="${h(o.id)}">${h(o.organizationName||o.email)}</option>`).join("")}catch(e){fail(e)}};
$("supOrg").onchange=async()=>{const {escapeHtml:h}=window.Y7,uid=$("supOrg").value,box=$("supResult");if(!uid){box.textContent="";return}box.textContent="Chargement…";
 try{const own=where("ownerUid","==",uid),[events,batches,campaigns]=await Promise.all([list("events",own),list("batches",own),list("badgeCampaigns",own)]);
  const rows=await Promise.all(events.map(async e=>{const w=[own,where("eventId","==",e.id)],[all,used]=await Promise.all([count(...w),count(...w,where("status","==","utilisé"))]);
   return[h(e.name),h(e.date||"—"),all,used,`<button type="button" class="btn secondary small" data-csv="${h(e.id)}">CSV</button>`]}));
  if($("supOrg").value!==uid)return;
  batches.sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0));
  box.innerHTML="<h3>Événements et billets</h3>"+table(["Événement","Date","Billets","Validés","Registre"],rows)
   +"<h3>Lots</h3>"+table(["Produit le","Événement","Quantité","État"],batches.map(b=>[date(b.createdAt),h(b.eventName||"—"),Number(b.quantity)||0,b.status==="en_cours"?"Incomplet":"Produit"]))
   +"<h3>Campagnes de badges</h3>"+table(["Campagne","Événement","État"],campaigns.map(c=>[h(c.name),h(c.eventName||"—"),{draft:"Brouillon",published:"Publiée",disabled:"Désactivée",archived:"Archivée"}[c.status]||"—"]))}
 catch(e){fail(e)}};
$("supResult").onclick=async e=>{const b=e.target.closest("[data-csv]");if(!b)return;b.disabled=true;
 try{const tickets=await list("tickets",where("ownerUid","==",$("supOrg").value),where("eventId","==",b.dataset.csv));
  const cell=v=>{let t=String(v??"");if(/^[=+\-@]/.test(t))t="'"+t;return'"'+t.replace(/"/g,'""')+'"'};
  const lines=[["Référence","Catégorie","Tarif","Statut","Validé le","Validé par"],...tickets.map(t=>[t.ref,t.category,t.price,t.status,t.validatedAt?date(t.validatedAt):"",t.validatedByEmail])];
  const a=document.createElement("a");a.href=URL.createObjectURL(new Blob(["\ufeff"+lines.map(l=>l.map(cell).join(";")).join("\r\n")],{type:"text/csv"}));a.download="billets.csv";a.click()}
 catch(err){fail(err)}finally{b.disabled=false}};
