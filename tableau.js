// Tableau de bord SaaS et journal des paiements (administrateur, lecture seule).
import {collection,getDocs} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js";
const $=i=>document.getElementById(i);
const METHODS={mtn_momo:"MTN Mobile Money",moov_money:"Moov Money",bank_transfer:"Virement",cash:"Espèces",other:"Autre"};
const fcfa=n=>n.toLocaleString("fr-FR")+" FCFA";
const read=async n=>(await getDocs(collection(window.Y7.state.db,n))).docs.map(d=>({id:d.id,...d.data()}));
const tile=(t,v,p)=>`<div class="saas-tile"><span class="tile-kicker">${t}</span><strong>${v}</strong><p>${p}</p></div>`;
const table=(head,rows)=>rows.length?`<div style="overflow-x:auto"><table><thead><tr>${head.map(t=>`<th>${t}</th>`).join("")}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map(c=>`<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`:'<div class="saas-empty">Aucune donnée.</div>';
const panel=(t,body)=>`<section class="panel" style="margin-top:16px"><div class="panel-head"><h3>${t}</h3></div><div class="panel-body">${body}</div></section>`;
const when=p=>p.createdAt?.toDate?.()||new Date(0);
const total=l=>l.reduce((n,p)=>n+(Number(p.amountCfa)||0),0);
const monthKey=d=>d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0");
let payments=[];
function mount(id){const page=$("page-"+id);[...page.children].forEach(c=>{if(!c.classList.contains("hero"))c.remove()});const box=document.createElement("div");page.append(box);
 let open=false;new MutationObserver(()=>{const now=page.classList.contains("active");if(now&&!open)render(id,box);open=now}).observe(page,{attributes:true,attributeFilter:["class"]})}
async function render(id,box){const {state,escapeHtml:h,friendlyError}=window.Y7;if(state.role!=="admin"){box.textContent="";return}box.textContent="Chargement…";
 try{payments=(await read("subscriptionPayments")).filter(p=>p.status==="confirmed").sort((a,b)=>when(b)-when(a));
  const months={};payments.forEach(p=>(months[monthKey(when(p))]||=[]).push(p));
  const byMonth=table(["Mois","Paiements","Montant"],Object.keys(months).sort().reverse().map(k=>[k.split("-").reverse().join("/"),months[k].length,fcfa(total(months[k]))]));
  if(id==="saas"){const [orgs,rights]=await Promise.all([read("organizers"),read("entitlements")]),now=Date.now(),names=new Map(orgs.map(o=>[o.id,o.organizationName||o.email||o.id]));
   const annual=rights.filter(r=>r.annualActive===true&&(r.annualExpiresAt?.toMillis?.()||0)>now).sort((a,b)=>a.annualExpiresAt.toMillis()-b.annualExpiresAt.toMillis());
   const soon=annual.filter(r=>r.annualExpiresAt.toMillis()-now<7*864e5),active=orgs.filter(o=>o.active===true).length;
   box.innerHTML='<div class="saas-grid">'+tile("Organisateurs actifs",active,(orgs.length-active)+" suspendu(s)")+tile("Abonnements en cours",annual.length,soon.length+" expirant sous 7 jours")+tile("Encaissé ce mois",fcfa(total(months[monthKey(new Date())]||[])),"Paiements confirmés")+tile("Encaissé au total",fcfa(total(payments)),payments.length+" paiement(s)")+"</div>"
    +panel("Abonnements à renouveler (7 jours)",table(["Organisateur","Expire le"],soon.map(r=>[h(names.get(r.id)||r.id),r.annualExpiresAt.toDate().toLocaleDateString("fr-FR")])))+panel("Encaissements par mois",byMonth)}
  else{box.innerHTML='<div class="saas-grid">'+tile("Ventes enregistrées",payments.length,"Abonnements et accès ponctuels")+tile("Montant encaissé",fcfa(total(payments)),"Paiements confirmés")+tile("Accès ponctuels",payments.filter(p=>p.accessType==="event").length,"Événements vendus")+"</div>"
    +panel("Journal commercial",'<button type="button" class="btn secondary small" data-export style="margin-bottom:12px">Exporter en CSV</button>'+table(["Date","Organisateur","Offre","Montant","Moyen","Référence"],payments.map(p=>[when(p).toLocaleDateString("fr-FR"),h(p.organizerName),p.accessType==="annual"?"Annuel":p.accessType==="monthly"?"Mensuel":h(p.eventName||"Événement"),fcfa(Number(p.amountCfa)||0),METHODS[p.method]||"Autre",h(p.reference||"—")])))}}
 catch(e){box.textContent="Lecture impossible : "+friendlyError(e)}}
$("page-sales").addEventListener("click",e=>{if(!e.target.closest("[data-export]"))return;
 const cell=v=>{let t=String(v??"");if(/^[=+\-@]/.test(t))t="'"+t;return'"'+t.replace(/"/g,'""')+'"'};
 const lines=[["Date","Organisateur","Offre","Événement","Montant FCFA","Moyen","Référence"],...payments.map(p=>[when(p).toLocaleDateString("fr-FR"),p.organizerName,p.accessType==="annual"?"Annuel":p.accessType==="monthly"?"Mensuel":"Ponctuel",p.eventName,p.amountCfa,METHODS[p.method],p.reference])];
 const a=document.createElement("a");a.href=URL.createObjectURL(new Blob(["\ufeff"+lines.map(l=>l.map(cell).join(";")).join("\r\n")],{type:"text/csv"}));a.download="paiements.csv";a.click()});
mount("saas");mount("sales");
