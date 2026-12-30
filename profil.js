// Profil organisateur : nom de la structure et nom d'affichage.
import {doc,getDoc,updateDoc,serverTimestamp} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js";
const $=i=>document.getElementById(i);
$("organizerAccountPanel").querySelector(".panel-body").insertAdjacentHTML("beforeend",`<button type="button" class="btn secondary" id="pfOpen">Modifier mon profil</button>
<div id="pfForm" class="stack hidden"><div class="field"><label for="pfOrg">Nom de la structure</label><input id="pfOrg" maxlength="80"></div>
<div class="field"><label for="pfName">Nom d’affichage</label><input id="pfName" maxlength="80"></div>
<div class="muted" id="pfMail"></div><button type="button" class="btn" id="pfSave">Enregistrer le profil</button></div>`);
let owner=null;
const hide=()=>{owner=null;$("pfForm").classList.add("hidden")};
// Le formulaire se referme à la déconnexion, pour ne pas passer d'un compte à l'autre.
new MutationObserver(()=>{if($("app").classList.contains("hidden"))hide()}).observe($("app"),{attributes:true,attributeFilter:["class"]});
$("pfOpen").onclick=async()=>{const {state,toast,friendlyError}=window.Y7;if(!$("pfForm").classList.contains("hidden")){hide();return}
 const uid=state.user.uid;
 try{const data=(await getDoc(doc(state.db,"organizers",uid))).data();if(state.user?.uid!==uid)return;owner=uid;
  $("pfOrg").value=data.organizationName||"";$("pfName").value=data.displayName||"";$("pfMail").textContent="Adresse de connexion : "+(data.email||"—");$("pfForm").classList.remove("hidden")}
 catch(e){toast("Profil illisible : "+friendlyError(e))}};
$("pfSave").onclick=async()=>{const {state,toast,friendlyError}=window.Y7,organizationName=$("pfOrg").value.trim(),displayName=$("pfName").value.trim();
 if(!owner||owner!==state.user?.uid){hide();return}
 if(!organizationName||!displayName){toast("Renseignez les deux noms.");return}
 $("pfSave").disabled=true;
 try{await updateDoc(doc(state.db,"organizers",owner),{organizationName,displayName,updatedAt:serverTimestamp()});
  Object.assign(state.organizer||{},{organizationName,displayName});$("userLabel").textContent=displayName;
  $("userAvatar").textContent=displayName.split(/\s+/).slice(0,2).map(w=>w[0]).join("").toUpperCase();
  hide();toast("Profil enregistré.")}
 catch(e){toast("Enregistrement impossible : "+friendlyError(e))}finally{$("pfSave").disabled=false}};
