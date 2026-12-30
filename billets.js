// Registre : consultation des billets (lecture seule).
import {collection,getDocs,query,where} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js";
const $=i=>document.getElementById(i),page=$("page-registry"),SIZE=100;
page.insertAdjacentHTML("beforeend",`<section class="panel" style="margin-top:16px"><div class="panel-head"><h3>Consulter les billets</h3></div><div class="panel-body stack">
<div class="field"><label for="tkRef">Rechercher une référence</label><input id="tkRef" autocomplete="off" autocapitalize="characters" placeholder="Référence complète"></div>
<button type="button" class="btn" id="tkFind">Rechercher</button>
<div class="field"><label for="tkEvent">Ou afficher un événement</label><select id="tkEvent"></select></div>
<div class="field"><label for="tkStatus">Statut</label><select id="tkStatus"><option value="">Tous</option><option value="produit">Non utilisés</option><option value="utilisé">Utilisés</option></select></div>
<button type="button" class="btn secondary" id="tkShow">Afficher les billets</button>
<div id="tkResult"></div></div></section>`);
let tickets=[],shown=SIZE,request=0,owner=null,open=false;
const read=async(...w)=>(await getDocs(query(collection(window.Y7.state.db,"tickets"),where("ownerUid","==",window.Y7.state.user.uid),...w))).docs.map(d=>d.data());
function render(){const {escapeHtml:h,state}=window.Y7,status=$("tkStatus").value,list=tickets.filter(t=>!status||t.status===status),used=tickets.filter(t=>t.status==="utilisé").length;
 $("tkResult").innerHTML=list.length?`<p class="muted">${tickets.length} billet(s), dont ${used} utilisé(s). ${list.length} affiché(s) par ce filtre.</p><div class="table-wrap"><table><thead><tr><th>Référence</th><th>Statut</th><th>Événement</th><th>Catégorie</th><th>Tarif</th><th>Validé le</th><th>Validé par</th></tr></thead><tbody>${list.slice(0,shown).map(t=>`<tr><td><b>${h(t.id||"—")}</b></td><td>${t.status==="utilisé"?"Utilisé":"Non utilisé"}</td><td>${h(t.eventName||state.events.find(e=>e.id===t.eventId)?.name||"—")}</td><td>${h(t.category||"—")}</td><td>${t.price?h(Number(t.price).toLocaleString("fr-FR"))+" FCFA":"—"}</td><td>${t.validatedAt?.toDate?t.validatedAt.toDate().toLocaleString("fr-FR"):"—"}</td><td>${h(t.validatedByEmail||"—")}</td></tr>`).join("")}</tbody></table></div>${list.length>shown?'<button type="button" class="btn secondary small" data-more>Voir plus</button>':""}`:'<div class="empty">Aucun billet trouvé.</div>'}
async function load(fn){const n=++request;shown=SIZE;$("tkResult").textContent="Chargement…";
 try{const found=await fn();if(n!==request)return;tickets=found.sort((a,b)=>String(a.id).localeCompare(String(b.id),"fr",{numeric:true}));render()}
 catch(e){if(n===request)$("tkResult").textContent="Lecture impossible : "+window.Y7.friendlyError(e)}}
function search(){const ref=$("tkRef").value.trim();if(!ref){window.Y7.toast("Saisissez une référence.");return}$("tkStatus").value="";
 load(async()=>{const exact=await read(where("id","==",ref));return exact.length?exact:read(where("id","==",ref.toUpperCase()))})}
$("tkFind").onclick=search;$("tkRef").onkeydown=e=>{if(e.key==="Enter")search()};
$("tkShow").onclick=()=>{const id=$("tkEvent").value;if(!id){window.Y7.toast("Choisissez un événement.");return}load(()=>read(where("eventId","==",id)))};
$("tkStatus").onchange=()=>{shown=SIZE;if(tickets.length)render()};
$("tkResult").onclick=e=>{if(e.target.closest("[data-more]")){shown+=SIZE;render()}};
new MutationObserver(()=>{const now=page.classList.contains("active");if(now&&!open){const {state,escapeHtml:h}=window.Y7;
 if(owner!==state.user?.uid){owner=state.user?.uid;tickets=[];request++;$("tkRef").value="";$("tkResult").textContent=""}
 const cur=$("tkEvent").value;$("tkEvent").innerHTML='<option value="">Choisir…</option>'+state.events.map(e=>`<option value="${h(e.id)}">${h(e.name)}</option>`).join("");if(state.events.some(e=>e.id===cur))$("tkEvent").value=cur}open=now}).observe(page,{attributes:true,attributeFilter:["class"]});
