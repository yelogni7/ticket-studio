// Présentation seule : étiquette les cellules pour afficher les tableaux en cartes sur petit écran.
const set=(e,n,v)=>e.setAttribute(n,v);
function decorate(table){
 const heads=[...table.querySelectorAll(":scope > thead th")].map(th=>{set(th,"role","columnheader");return th.textContent.trim()});
 if(!heads.length)return; // Sans en-têtes, le tableau reste un tableau qui glisse.
 table.classList.add("cartes");table.parentElement?.classList.add("cartes-wrap");
 // Les rôles gardent la structure lisible par les lecteurs d'écran malgré l'affichage en blocs.
 set(table,"role","table");
 table.querySelectorAll(":scope > thead,:scope > tbody").forEach(g=>set(g,"role","rowgroup"));
 table.querySelectorAll(":scope > * > tr").forEach(tr=>{set(tr,"role","row");
  [...tr.children].forEach((td,i)=>{if(td.tagName!=="TD")return;set(td,"role","cell");
   if(td.colSpan>1){td.classList.add("large");return}
   set(td,"data-label",heads[i]||"");
   if(/statut|état|^compte$/i.test(heads[i]))td.classList.add("statut");
   if(td.querySelector("button"))td.classList.add("actions")})});
}
let queued=false;
const run=()=>{queued=false;document.querySelectorAll("table").forEach(decorate)};
new MutationObserver(()=>{if(!queued){queued=true;requestAnimationFrame(run)}}).observe(document.body,{childList:true,subtree:true});
run();
