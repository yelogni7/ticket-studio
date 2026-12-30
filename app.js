// Refuse l’affichage dans le cadre d’un autre site.
if(window.top!==window.self){document.documentElement.innerHTML="";throw new Error("Affichage en cadre refusé")}
import {initializeAppCheck,ReCaptchaEnterpriseProvider} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-app-check.js";
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-app.js";
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword,sendPasswordResetEmail, createUserWithEmailAndPassword, signOut } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js";
import { getFirestore, collection, doc, addDoc, setDoc, getDoc, getDocs, query, where, serverTimestamp, writeBatch, limit, orderBy, runTransaction, updateDoc, arrayUnion, Timestamp } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js";

/* Configuration Firebase — Yelogni7 Ticket Studio */
const firebaseConfig = {
 apiKey: "AIzaSyCdKXjs4xm2XEelSxukfA1MlsAOXh4wVrQ",
 authDomain: "yelogni7-ticket-studio.firebaseapp.com",
 projectId: "yelogni7-ticket-studio",
 storageBucket: "yelogni7-ticket-studio.firebasestorage.app",
 messagingSenderId: "486778432615",
 appId: "1:486778432615:web:b579f4e97204f1a144f8c2",
 measurementId: "G-YKQLQE29S1"
};

const $ = id => document.getElementById(id);
const state = {app:null,auth:null,db:null,user:null,role:null,agent:null,organizer:null,entitlement:null,ownerUid:null,events:[],batches:[],activeEvent:null,modelUrl:"",modelFile:null,rect:{x:.82,y:.34,w:.14,h:.28},dragging:false,startX:0,startY:0,scanner:null,torchOn: false};
const defaultCategories = [{name:"Standard",price:"",quantity:100}];
let toastTimer;
function formatCfa(value){return `${Number(value||0).toLocaleString("fr-FR")} FCFA`}
function paymentMethodLabel(value){return ({mtn_momo:"MTN Mobile Money",moov_money:"Moov Money",bank_transfer:"Virement bancaire",cash:"Espèces",other:"Autre"})[value]||value||"—"}
function renderOrganizerAccountPanel(){
 const panel=$("organizerAccountPanel");if(!panel)return;
 const visible=state.role==="organizer"&&!!state.user;panel.style.display=visible?"block":"none";if(!visible)return;
 const e=state.entitlement||{},expiry=e.annualExpiresAt?.toDate?.()||null;
 const annual=e.annualActive===true&&expiry instanceof Date&&expiry.getTime()>Date.now();
 const paidIds=Array.isArray(e.paidEventIds)?e.paidEventIds:[];
 const paidNames=paidIds.map(id=>{const ev=state.events.find(x=>x.id===id),end=eventAccessEnd(ev?.date);return `${ev?.name||id} (${Date.now()<end?"jusqu’au "+new Date(end-864e5).toLocaleDateString("fr-FR"):"terminé"})`});
 const box=$("organizerEntitlementSummary");
 if(annual){box.className="notice accepted";box.textContent=`Abonnement actif jusqu’au ${expiry.toLocaleDateString("fr-FR")}. La production est autorisée pour tous vos événements.`;$("organizerAccessLabel").textContent="Abonnement actif";}
 else if(paidIds.length){box.className="notice";box.textContent=`Accès ponctuels : ${paidNames.join(", ")}. Les autres événements restent verrouillés.`;$("organizerAccessLabel").textContent="Accès ponctuel";}
 else{box.className="notice warning";box.textContent="Aucun droit de production actif. Vous pouvez préparer votre espace et vos événements, mais vous devez régler un abonnement ou un accès ponctuel avant de produire des billets.";$("organizerAccessLabel").textContent="En attente de paiement";}
}

$("refreshOrganizerAccessBtn")?.addEventListener("click",async()=>{const btn=$("refreshOrganizerAccessBtn");btn.disabled=true;try{await refreshEntitlement();toast("Statut de votre accès actualisé.")}catch(e){toast("Vérification impossible : "+friendlyError(e))}finally{btn.disabled=false}});

function toast(message){const t=$("toast");t.textContent=message;t.classList.remove("hidden");clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.add("hidden"),3800)}
function setCloud(ok,label){$("cloudDot").className="dot "+(ok?"ok":"bad");$("cloudLabel").textContent=label}
function escapeHtml(s=""){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function dateLabel(v){if(!v)return "Date non définie";const d=new Date(v+"T00:00:00");return d.toLocaleDateString("fr-FR",{day:"2-digit",month:"short",year:"numeric"})}
function showPage(name){if(state.role==="agent"&&name!=="verification")name="verification";if(state.role==="organizer"&&["saas","organizers","subscriptions","sales"].includes(name))name="dashboard";document.querySelectorAll(".page").forEach(p=>p.classList.toggle("active",p.id==="page-"+name));document.querySelectorAll(".nav button").forEach(b=>b.classList.toggle("active",b.dataset.page===name));const group=state.role==="agent"?"tickets":name==="dashboard"?"home":name==="events"||name==="badges"?"events":name==="studio"?"tickets":name==="registry"?"registry":name==="agents"||name==="verification"?"team":"management";document.querySelectorAll("#mobileDock button").forEach(b=>b.classList.toggle("active",b.dataset.mobileGroup===group));const titles={badges:"Badges « J’y serai »",dashboard:"Vue d’ensemble",events:"Gestion des événements",studio:"Production de billets",registry:"Registres cloud",agents:"Agents de contrôle",saas:"Tableau de bord SaaS",organizers:"Organisateurs",subscriptions:"Abonnements et paiements",sales:"Gestion commerciale des ventes",verification:"Vérification des billets"};$("pageHeading").textContent=titles[name]||"Ticket Studio"}
document.querySelectorAll("[data-page]").forEach(b=>b.addEventListener("click",()=>showPage(b.dataset.page)));
document.querySelectorAll("[data-goto]").forEach(b=>b.addEventListener("click",()=>showPage(b.dataset.goto)));
const mobileGroups={
 home:[{page:"dashboard",label:"Vue d’ensemble"}],
 events:[{page:"events",label:"Gestion des événements"},{page:"badges",label:"Badges « J’y serai »"}],
 tickets:[{page:"studio",label:"Production de billets"}],
 team:[{page:"agents",label:"Agents de contrôle"}],
 registry:[{page:"registry",label:"Registre de production"}],
 management:[{page:"saas",label:"Tableau de bord SaaS"},{page:"organizers",label:"Organisateurs"},{page:"subscriptions",label:"Abonnements"},{page:"sales",label:"Ventes commerciales"}]
};
function closeMobileSubmenu(){$("mobileSubmenu").classList.add("hidden");$("mobileSubmenu").innerHTML=""}
function setupMobileNavigation(){
 document.querySelectorAll("[data-mobile-group]").forEach(btn=>btn.addEventListener("click",()=>{
  const group=btn.dataset.mobileGroup;
  if(state.role==="agent"){showPage("verification");prepareTicketAudio();startScanner();return}
  const items=mobileGroups[group]||[];
  document.querySelectorAll(".mobile-dock button").forEach(b=>b.classList.toggle("active",b===btn));
  if(items.length===1){closeMobileSubmenu();showPage(items[0].page);return}
  const panel=$("mobileSubmenu");
  if(!panel.classList.contains("hidden")&&panel.dataset.group===group){closeMobileSubmenu();return}
  panel.dataset.group=group;
  panel.innerHTML=items.map(item=>`<button type="button" data-mobile-page="${item.page}">${item.label}</button>`).join("");
  panel.classList.remove("hidden");
  panel.querySelectorAll("[data-mobile-page]").forEach(item=>item.addEventListener("click",()=>{closeMobileSubmenu();showPage(item.dataset.mobilePage)}));
 }));
 document.addEventListener("click",e=>{if(!e.target.closest("#mobileDock")&&!e.target.closest("#mobileSubmenu"))closeMobileSubmenu()});
}
function displayAccountName(user,profile={}){
 const full=[profile.firstName,profile.lastName].filter(Boolean).join(" ").trim();
 const name=profile.displayName||profile.fullName||profile.name||profile.username||full||user.displayName||((user.email||"").split("@")[0].replace(/[._-]+/g," ").trim())||"Compte";
 const initials=name.split(/\s+/).filter(Boolean).slice(0,2).map(part=>part[0].toUpperCase()).join("")||"Y7";
 $("userLabel").textContent=name;$("userAvatar").textContent=initials;
}
setupMobileNavigation();
function firebaseConfigured(){return firebaseConfig.apiKey.startsWith("AIza")&&firebaseConfig.projectId!=="REMPLACER_PAR_VOTRE_PROJECT_ID"&&firebaseConfig.appId!=="REMPLACER_PAR_VOTRE_APP_ID"}
function initFirebase(){
 if(!firebaseConfigured()){setCloud(false,"Configuration Firebase à effectuer");$("loginScreen").classList.remove("hidden");$("loginMessage").textContent="Le studio est prêt. Il faut d'abord renseigner la configuration Firebase dans le fichier HTML."; $("loginBtn").disabled=true;return}
 try{state.app=initializeApp(firebaseConfig);initializeAppCheck(state.app,{provider:new ReCaptchaEnterpriseProvider("6Lf4ClUuAAAAAGDi3fsnsnS352VE8-Yv3xiuh_8C"),isTokenAutoRefreshEnabled:true});state.auth=getAuth(state.app);state.db=getFirestore(state.app);
 onAuthStateChanged(state.auth,async user=>{state.user=user;if(user)await resolveUserAccess(user);else{state.entitlement=null;stopScanner();$("app").classList.add("hidden");$("accessScreen").classList.add("hidden");$("loginScreen").classList.remove("hidden");setCloud(false,"Non connecté")}})
 }catch(e){setCloud(false,"Erreur de configuration");$("loginScreen").classList.remove("hidden");$("loginMessage").textContent=e.message}
}
async function resolveUserAccess(user){
 $("loginScreen").classList.add("hidden");$("accessScreen").classList.add("hidden");
 try{
  const adminSnap=await getDoc(doc(state.db,"admins",user.uid));
  if(adminSnap.exists()){
   state.role="admin";state.ownerUid=user.uid;state.agent=null;state.organizer=null;showWorkspace(user,adminSnap.data()||{},true);state.entitlement=null;await refreshData();await loadAgentManagement();await loadOrganizerDirectory();await loadSubscriptionManagement();return;
  }
  const organizerSnap=await getDoc(doc(state.db,"organizers",user.uid));
  if(organizerSnap.exists()&&organizerSnap.data().active===true){
   state.role="organizer";state.ownerUid=user.uid;state.organizer=organizerSnap.data();state.agent=null;await refreshEntitlement();showWorkspace(user,state.organizer,false);await refreshData();await loadAgentManagement();return;
  }
  if(organizerSnap.exists()){$("app").classList.add("hidden");$("accessScreen").classList.remove("hidden");$("accessTitle").textContent="Compte suspendu";$("accessMessage").textContent="Votre espace organisateur est suspendu. Contactez Yelogni7.";setCloud(false,"Compte suspendu");return}
  const [legacySnap,memberSnap]=await Promise.all([getDoc(doc(state.db,"agents",user.uid)),getDocs(query(collection(state.db,"agents"),where("agentUid","==",user.uid)))]);
  const found=new Map(memberSnap.docs.map(d=>[d.id,d.data()]));if(legacySnap.exists())found.set(legacySnap.id,legacySnap.data());
  const memberships=[...found.values()].filter(a=>a.active===true);
  if(memberships.length){
   state.role="agent";state.agent={...memberships[0],eventIds:[...new Set(memberships.flatMap(a=>a.eventIds||[]))]};state.ownerUid=state.agent.ownerUid;state.entitlement=null;
   $("app").classList.remove("hidden");displayAccountName(user,state.agent);
   document.querySelectorAll(".admin-only,.admin-workspace-nav,.organizer-workspace-nav").forEach(el=>el.classList.add("hidden"));document.querySelectorAll("#mobileDock button").forEach((b,i)=>{b.style.display=i===2?"flex":"none";if(i===2){b.querySelector("span:last-child").textContent="Contrôle";b.classList.add("active");b.setAttribute("aria-label","Ouvrir le scanner de billets");}});$("navLabel").textContent="Contrôle des accès";$("appFooter").classList.add("hidden");
   let verifyNav=document.getElementById("verifyNav");if(!verifyNav){verifyNav=document.createElement("button");verifyNav.id="verifyNav";verifyNav.dataset.page="verification";verifyNav.innerHTML="<span class=\"nav-icon\">▣</span>Vérification";document.querySelector(".nav").appendChild(verifyNav);verifyNav.addEventListener("click",()=>showPage("verification"));}
   document.querySelectorAll(".page").forEach(p=>p.classList.remove("active"));$("page-verification").classList.add("active");document.querySelectorAll(".nav button").forEach(b=>b.classList.toggle("active",b.dataset.page==="verification"));$("pageHeading").textContent="Vérification des billets";setCloud(true,"Agent autorisé");await loadAgentEvents();return;
  }
  $("app").classList.add("hidden");$("accessScreen").classList.remove("hidden");
  const req=await getDocs(query(collection(state.db,"agentRequests"),where("uid","==",user.uid)));
  const pending=req.docs.some(d=>d.data().status==="pending");
  $("accessTitle").textContent=pending?"Demande en attente":"Compte non autorisé";
  $("accessMessage").textContent=pending?"Votre demande a bien été transmise à l'organisateur. Il doit encore vous autoriser et vous affecter à un événement.":"Ce compte n'est associé à aucun espace autorisé. Déconnectez-vous et contactez l'organisateur.";setCloud(false,"Accès non autorisé");
 }catch(e){console.error(e);$("app").classList.add("hidden");$("accessScreen").classList.remove("hidden");$("accessTitle").textContent="Erreur d’accès";$("accessMessage").textContent=friendlyError(e);setCloud(false,"Erreur de synchronisation")}
}
function showWorkspace(user,profile,isPlatformAdmin){
 $("app").classList.remove("hidden");displayAccountName(user,profile);
 document.querySelectorAll(".admin-workspace-nav,.organizer-workspace-nav").forEach(el=>el.classList.remove("hidden"));
 document.querySelectorAll(".admin-only").forEach(el=>el.classList.toggle("hidden",!isPlatformAdmin));
 document.querySelectorAll("#mobileDock button").forEach(b=>b.style.display="flex");
 const ticketDock=document.querySelector("#mobileDock [data-mobile-group=tickets]");if(ticketDock)ticketDock.querySelector("span:last-child").textContent="Billetterie";
 const managementDock=document.querySelector('#mobileDock [data-mobile-group="management"],#mobileDock [data-mobile-group="registry"]');if(managementDock){managementDock.style.display="flex";managementDock.dataset.mobileGroup=isPlatformAdmin?"management":"registry";managementDock.querySelector("span:last-child").textContent=isPlatformAdmin?"Pilotage":"Registre";managementDock.querySelector(".dock-icon").textContent=isPlatformAdmin?"◫":"▤";}
 $("navLabel").textContent=isPlatformAdmin?"Administration de la plateforme":"Espace organisateur";$("appFooter").classList.remove("hidden");
 let verifyNav=document.getElementById("verifyNav");if(verifyNav)verifyNav.remove();
 document.querySelectorAll(".page").forEach(p=>p.classList.remove("active"));
 const initial=isPlatformAdmin?"dashboard":"dashboard";$("page-"+initial).classList.add("active");showPage(initial);setCloud(true,isPlatformAdmin?"Administrateur connecté":"Espace organisateur connecté");
}
let loginMode="login";
function setLoginMode(mode){loginMode=mode;$("organizerSignupFields").classList.toggle("hidden",mode!=="organizer");$("agentSignupFields").classList.toggle("hidden",mode!=="agent");$("loginBtn").textContent=mode==="organizer"?"Créer mon espace":mode==="agent"?"Devenir Agent":"Se connecter";$("loginMessage").textContent="";}
$("showOrganizerSignupBtn").addEventListener("click",()=>setLoginMode(loginMode==="organizer"?"login":"organizer"));
$("showAgentSignupBtn").addEventListener("click",()=>setLoginMode(loginMode==="agent"?"login":"agent"));
// Réinitialisation : Firebase envoie un lien à usage unique et à durée limitée.
$("resetBtn").addEventListener("click",async()=>{const email=$("loginEmail").value.trim(),msg=$("loginMessage"),btn=$("resetBtn");
 if(!email){msg.textContent="Saisissez votre adresse e-mail, puis touchez « Mot de passe oublié ? ».";return}
 btn.disabled=true;try{await sendPasswordResetEmail(state.auth,email)}catch(e){if(e.code!=="auth/user-not-found"){msg.textContent="Envoi impossible : "+friendlyError(e);btn.disabled=false;return}}
 msg.textContent="Si un compte existe pour cette adresse, un e-mail de réinitialisation vient d’être envoyé. Vérifiez aussi les indésirables.";setTimeout(()=>btn.disabled=false,60000)});
$("loginBtn").addEventListener("click",async()=>{
 const email=$("loginEmail").value.trim(),password=$("loginPassword").value,btn=$("loginBtn");
 if(loginMode==="login"){$("loginMessage").textContent="Connexion…";try{await signInWithEmailAndPassword(state.auth,email,password)}catch(e){$("loginMessage").textContent="Connexion impossible : "+friendlyError(e)}return}
 if(!email||password.length<(loginMode==="agent"?6:8)){$("loginMessage").textContent="Renseignez une adresse e-mail et un mot de passe d'au moins 8 caractères.";return}
 btn.disabled=true;
 try{
  if(loginMode==="organizer"){
   const organizationName=$("signupOrganizationName").value.trim(),displayName=$("signupDisplayName").value.trim();
   if(!organizationName||!displayName){$("loginMessage").textContent="Renseignez le nom de votre structure et celui du responsable.";return}
   $("loginMessage").textContent="Création de votre espace organisateur…";
   const cred=await createUserWithEmailAndPassword(state.auth,email,password);
   await setDoc(doc(state.db,"organizers",cred.user.uid),{uid:cred.user.uid,email:cred.user.email||email,organizationName,displayName,ownerUid:cred.user.uid,active:true,accountType:"organizer",subscriptionStatus:"unpaid",createdAt:serverTimestamp(),updatedAt:serverTimestamp()});
   await resolveUserAccess(cred.user);
  }else{
   const code=$("agentInvitationCode").value.trim().toUpperCase().replace(/\s+/g,"");
   if(!code){$("loginMessage").textContent="Saisissez le code d'invitation fourni par votre organisateur.";return}
   $("loginMessage").textContent="Vérification du code d'invitation…";
   const inviteRef=doc(state.db,"agentInvitations",code),inviteSnap=await getDoc(inviteRef);
   if(!inviteSnap.exists())throw new Error("Code d'invitation introuvable.");
   const invite=inviteSnap.data();
   if(invite.used===true||invite.revoked===true||(invite.expiresAt?.toDate?.()||new Date(0)).getTime()<=Date.now())throw new Error("Ce code est déjà utilisé, révoqué ou expiré.");
   let cred;
   try{cred=await createUserWithEmailAndPassword(state.auth,email,password)}
   catch(err){
    if(err.code!=="auth/email-already-in-use")throw err;
    try{cred=await signInWithEmailAndPassword(state.auth,email,password)}
    catch{throw new Error("Cette adresse a déjà un compte : saisissez son mot de passe actuel pour rejoindre ce nouvel organisateur.")}
   }
   const uid=cred.user.uid,memberId=uid+"_"+invite.ownerUid;
   if((await getDoc(doc(state.db,"admins",uid))).exists()||(await getDoc(doc(state.db,"organizers",uid))).exists())throw new Error("Cette adresse est celle d’un compte organisateur. Utilisez une autre adresse pour le compte agent.");
   const [member,legacy]=await Promise.all([getDoc(doc(state.db,"agents",memberId)),getDoc(doc(state.db,"agents",uid))]);
   if(member.exists()||(legacy.exists()&&legacy.data().ownerUid===invite.ownerUid))throw new Error("Vous êtes déjà agent de cet organisateur. Demandez-lui de vous réactiver ou de modifier vos affectations.");
   const reqRef=doc(state.db,"agentRequests",memberId);
   if((await getDoc(reqRef)).exists())throw new Error("Une demande existe déjà auprès de cet organisateur.");
   const batch=writeBatch(state.db);
   batch.set(reqRef,{uid,email:cred.user.email||email,ownerUid:invite.ownerUid,invitationCode:code,status:"pending",createdAt:serverTimestamp()});
   batch.update(inviteRef,{used:true,usedBy:uid,usedAt:serverTimestamp()});
   await batch.commit();
   await resolveUserAccess(cred.user);
  }
 }catch(e){$("loginMessage").textContent="Création impossible : "+friendlyError(e);if(state.auth.currentUser)await signOut(state.auth)}finally{btn.disabled=false}
});
$("logoutBtn").addEventListener("click",()=>signOut(state.auth));$("accessLogoutBtn").addEventListener("click",()=>signOut(state.auth));
// Fin de l’accès ponctuel : 14 jours complets après la date de l’événement.
function eventAccessEnd(date){const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(date||"");return m?Date.UTC(+m[1],m[2]-1,+m[3]+15):0}
function entitlementIsValidForEvent(entitlement,eventId){
 if(state.role==="admin")return true;
 if(!entitlement||!eventId)return false;
 const expiry=entitlement.annualExpiresAt?.toDate?.()||null;
 const annual=entitlement.annualActive===true&&expiry instanceof Date&&expiry.getTime()>Date.now();
 const eventAccess=Array.isArray(entitlement.paidEventIds)&&entitlement.paidEventIds.includes(eventId)&&Date.now()<eventAccessEnd(state.events.find(e=>e.id===eventId)?.date);
 return annual||eventAccess;
}
async function refreshEntitlement(){
 if(state.role!=="organizer"||!state.user){state.entitlement=null;renderOrganizerAccountPanel();return null}
 const snap=await getDoc(doc(state.db,"entitlements",state.user.uid));
 state.entitlement=snap.exists()?snap.data():null;
 syncProductionAccessUI();renderOrganizerAccountPanel();
 return state.entitlement;
}
function syncProductionAccessUI(){
 const button=$("generateBtn"),notice=$("productionAccessNotice");if(!button)return;
 const hasModel=!!(state.modelUrl||state.modelFile);
 const allowed=!!state.activeEvent&&entitlementIsValidForEvent(state.entitlement,state.activeEvent.id);
 button.disabled=!(hasModel&&allowed);
 if(notice){
  if(state.role==="admin"){notice.textContent="Accès administrateur : production autorisée.";notice.className="notice"}
  else if(!state.activeEvent){notice.textContent="Sélectionnez un événement pour vérifier vos droits de production.";notice.className="notice"}
  else if(allowed){const expiry=state.entitlement?.annualExpiresAt?.toDate?.();notice.textContent=expiry&&state.entitlement?.annualActive&&expiry.getTime()>Date.now()?`Abonnement actif jusqu’au ${expiry.toLocaleDateString("fr-FR")}. Production autorisée.`:"Droit ponctuel activé pour cet événement. Production autorisée.";notice.className="notice accepted"}
  else{notice.textContent="Production verrouillée : aucun abonnement valide ni droit payé pour cet événement. Le règlement doit être confirmé par Yelogni7.";notice.className="notice warning"}
 }
}
async function loadSubscriptionManagement(){
 if(state.role!=="admin")return;
 const orgSelect=$("billingOrganizer"),overview=$("billingOverview");if(!orgSelect||!overview)return;
 try{
  const [orgSnap,entSnap,paymentSnap,eventSnap]=await Promise.all([
   getDocs(collection(state.db,"organizers")),
   getDocs(collection(state.db,"entitlements")),
   getDocs(query(collection(state.db,"subscriptionPayments"),orderBy("createdAt","desc"),limit(100))),
   getDocs(collection(state.db,"events"))
  ]);
  const eventNames=new Map(eventSnap.docs.map(d=>[d.id,d.data().name||d.id]));
  const orgs=orgSnap.docs.map(d=>({id:d.id,...d.data()}));
  const current=orgSelect.value;
  orgSelect.innerHTML='<option value="">Sélectionner un organisateur…</option>'+orgs.map(o=>`<option value="${escapeHtml(o.id)}">${escapeHtml(o.organizationName||o.email||o.id)}${o.active?'':' · suspendu'}</option>`).join("");
  if(orgs.some(o=>o.id===current))orgSelect.value=current;
  const entMap=new Map(entSnap.docs.map(d=>[d.id,d.data()]));
  overview.innerHTML=orgs.length?`<div class="table-wrap"><table><thead><tr><th>Organisateur</th><th>Abonnement</th><th>Échéance</th><th>Événements payés</th><th>Compte</th><th>Actions</th></tr></thead><tbody>${orgs.map(o=>{const e=entMap.get(o.id)||{};const exp=e.annualExpiresAt?.toDate?.();const active=e.annualActive===true&&exp&&exp.getTime()>Date.now();return `<tr><td>${escapeHtml(o.organizationName||o.email||o.id)}</td><td>${active?'<span class="tag">Actif</span>':'Inactif'}</td><td>${exp?exp.toLocaleDateString("fr-FR"):"—"}</td><td>${(e.paidEventIds||[]).map(id=>`${escapeHtml(eventNames.get(id)||id)} ${rightButton("event",o.id,"Retirer",id)}`).join("<br>")||"—"}</td><td>${o.active?'Actif':'Suspendu'}</td><td>${rightButton(o.active?"suspend":"restore",o.id,o.active?"Suspendre":"Réactiver")}${e.annualActive===true?" "+rightButton("annual",o.id,"Retirer l’abonnement"):""}</td></tr>`}).join("")}</tbody></table></div>`:'<div class="empty">Aucun organisateur inscrit.</div>';
  const byId=new Map(orgs.map(o=>[o.id,o]));
  const payments=paymentSnap.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>(b.createdAt?.toMillis?.()||0)-(a.createdAt?.toMillis?.()||0));
  const log=$("subscriptionPaymentLog");
  log.innerHTML=payments.length?`<div class="table-wrap"><table><thead><tr><th>Date</th><th>Organisateur</th><th>Droit acheté</th><th>Montant</th><th>Moyen</th><th>Référence</th></tr></thead><tbody>${payments.map(p=>{const d=p.createdAt?.toDate?.();const org=byId.get(p.organizerUid);const access=p.accessType==="annual"?"Abonnement annuel":p.accessType==="monthly"?"Abonnement mensuel":`Événement : ${p.eventName||p.eventId||"—"}`;return `<tr><td>${d?d.toLocaleString("fr-FR"):"—"}</td><td>${escapeHtml(org?.organizationName||p.organizerName||p.organizerUid||"—")}</td><td>${escapeHtml(access)}</td><td>${formatCfa(p.amountCfa)}</td><td>${escapeHtml(paymentMethodLabel(p.method))}</td><td>${escapeHtml(p.reference||"—")}</td></tr>`}).join("")}</tbody></table></div>`:'<div class="empty">Aucun paiement enregistré.</div>';
 }catch(e){overview.textContent="Impossible de charger les droits : "+friendlyError(e);const log=$("subscriptionPaymentLog");if(log)log.textContent="Impossible de charger le journal des paiements : "+friendlyError(e)}
}
function rightButton(action,uid,label,eventId=""){return `<button type="button" class="btn secondary small" data-right="${action}" data-uid="${escapeHtml(uid)}" data-event="${escapeHtml(eventId)}">${label}</button>`}
$("billingOverview")?.addEventListener("click",async e=>{
 const b=e.target.closest("[data-right]");if(!b||state.role!=="admin")return;
 const {right,uid,event}=b.dataset;
 const questions={suspend:"Suspendre ce compte ? L’organisateur, ses agents et ses liens de badges seront bloqués.",restore:"Réactiver ce compte ?",annual:"Retirer l’abonnement de cet organisateur ?",event:"Retirer l’accès payé pour cet événement ?"};
 if(!confirm(questions[right]))return;b.disabled=true;
 try{
  if(right==="suspend"||right==="restore")await updateDoc(doc(state.db,"organizers",uid),{active:right==="restore",updatedAt:serverTimestamp()});
  else{
   const ref=doc(state.db,"entitlements",uid),change={updatedAt:serverTimestamp(),updatedBy:state.user.uid};
   if(right==="annual")change.annualActive=false;
   else change.paidEventIds=((await getDoc(ref)).data()?.paidEventIds||[]).filter(id=>id!==event);
   await updateDoc(ref,change);
  }
  toast("Modification enregistrée.");await loadSubscriptionManagement();await loadOrganizerDirectory();
 }catch(err){b.disabled=false;toast("Action impossible : "+friendlyError(err))}
});
async function loadBillingEvents(){
 const uid=$("billingOrganizer")?.value,select=$("billingEvent"),msg=$("billingMessage");
 if(!select)return;
 if(!uid){select.innerHTML='<option value="">Sélectionner d’abord un organisateur…</option>';return}
 const previous=select.value;select.innerHTML='<option value="">Chargement des événements…</option>';
 try{
  const snap=await getDocs(query(collection(state.db,"events"),where("ownerUid","==",uid)));
  const events=snap.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>String(a.name||"").localeCompare(String(b.name||""),"fr"));
  select.innerHTML='<option value="">Sélectionner un événement…</option>'+events.map(e=>`<option value="${escapeHtml(e.id)}" ${Date.now()<eventAccessEnd(e.date)?"":"disabled"}>${escapeHtml(e.name||e.id)} — ${escapeHtml(e.date||"sans date")}</option>`).join("");
  if(events.some(e=>e.id===previous))select.value=previous;
  if(!events.length){select.innerHTML='<option value="">Aucun événement pour cet organisateur</option>';msg.textContent="Cet organisateur n’a encore aucun événement enregistré."}
  else msg.textContent=`${events.length} événement(s) trouvé(s). Enregistre uniquement un règlement effectivement reçu.`;
 }catch(e){
  console.error("Chargement des événements de facturation impossible",e);
  select.innerHTML='<option value="">Événements indisponibles</option>';
  msg.textContent="Impossible de charger les événements : "+friendlyError(e);
 }
}
$("billingType")?.addEventListener("change",async()=>{
 const isEvent=$("billingType").value==="event";
 $("billingAmount").value={annual:60000,monthly:8000,event:5000}[$("billingType").value];
 $("billingEventWrap").classList.toggle("hidden",!isEvent);
 if(isEvent)await loadBillingEvents();
 else $("billingEvent").innerHTML='<option value="">Sélectionner un événement…</option>';
});
$("billingOrganizer")?.addEventListener("change",async()=>{
 const uid=$("billingOrganizer").value;
 $("activateBillingBtn").disabled=!uid;
 if(!uid){$("billingEvent").innerHTML='<option value="">Sélectionner un organisateur…</option>';$("billingMessage").textContent="Sélectionne un organisateur pour commencer.";return}
 await loadBillingEvents();
});
$("activateBillingBtn")?.addEventListener("click",async()=>{
 const uid=$("billingOrganizer").value,type=$("billingType").value,eventId=$("billingEvent").value,amount=Number($("billingAmount").value),method=$("billingMethod").value,reference=$("billingReference").value.trim(),btn=$("activateBillingBtn");
 if(state.role!=="admin"||!uid){toast("Sélectionne un organisateur.");return}
 if(!Number.isSafeInteger(amount)||amount<=0){toast("Saisis un montant reçu valide en FCFA.");$("billingAmount").focus();return}
 if(!method){toast("Sélectionne le moyen de paiement.");$("billingMethod").focus();return}
 if(type==="event"&&!eventId){toast("Sélectionne l’événement payé.");return}
 btn.disabled=true;$("billingMessage").textContent="Vérification du compte et enregistrement sécurisé du paiement…";
 try{
  const orgRef=doc(state.db,"organizers",uid),orgSnap=await getDoc(orgRef);
  if(!orgSnap.exists()||orgSnap.data().active!==true)throw new Error("Cet organisateur n’existe pas ou son compte est suspendu.");
  let eventName="";
  if(type==="event"){
   const ev=await getDoc(doc(state.db,"events",eventId));
   if(!ev.exists()||ev.data().ownerUid!==uid)throw new Error("Cet événement n’appartient pas à l’organisateur sélectionné.");
   eventName=ev.data().name||eventId;
  }
  const entitlementRef=doc(state.db,"entitlements",uid),oldSnap=await getDoc(entitlementRef),old=oldSnap.exists()?oldSnap.data():{};
  const existingEventIds=Array.isArray(old.paidEventIds)?old.paidEventIds:[];
  if(type==="event"&&existingEventIds.includes(eventId))throw new Error("Un droit de production est déjà actif pour cet événement.");
  const paymentRef=doc(collection(state.db,"subscriptionPayments"));
  const now=new Date();
  const entitlement={ownerUid:uid,annualActive:old.annualActive===true,annualStartedAt:old.annualStartedAt||null,annualExpiresAt:old.annualExpiresAt||null,annualPaymentId:old.annualPaymentId||null,paidEventIds:existingEventIds,lastPaymentId:paymentRef.id,updatedAt:serverTimestamp(),updatedBy:state.user.uid};
  if(type!=="event"){
   const previousExpiry=old.annualExpiresAt?.toDate?.()||null;
   const startAt=old.annualActive===true&&previousExpiry instanceof Date&&previousExpiry.getTime()>now.getTime()?previousExpiry:now;
   const expiry=new Date(startAt);if(type==="monthly")expiry.setDate(expiry.getDate()+30);else expiry.setFullYear(expiry.getFullYear()+1);
   entitlement.annualActive=true;entitlement.annualStartedAt=Timestamp.fromDate(startAt);entitlement.annualExpiresAt=Timestamp.fromDate(expiry);entitlement.annualPaymentId=paymentRef.id;
  }else{
   entitlement.paidEventIds=[...new Set([...existingEventIds,eventId])];
  }
  const payment={organizerUid:uid,organizerName:orgSnap.data().organizationName||orgSnap.data().email||uid,accessType:type,amountCfa:amount,method,reference,status:"confirmed",recordedBy:state.user.uid,createdAt:serverTimestamp()};
  if(type==="event"){payment.eventId=eventId;payment.eventName=eventName;}
  const batch=writeBatch(state.db);batch.set(paymentRef,payment);batch.set(entitlementRef,entitlement,{merge:true});await batch.commit();
  $("billingMessage").textContent=type!=="event"?`Paiement enregistré. Abonnement activé jusqu’au ${entitlement.annualExpiresAt.toDate().toLocaleDateString("fr-FR")}.`:`Paiement enregistré. Production autorisée pour « ${eventName} ».`;
  $("billingAmount").value={annual:60000,monthly:8000,event:5000}[type];$("billingMethod").value="";$("billingReference").value="";toast("Paiement enregistré et droit de production activé.");await loadSubscriptionManagement();
 }catch(e){$("billingMessage").textContent="Enregistrement impossible : "+friendlyError(e);toast("Activation impossible : "+friendlyError(e))}finally{btn.disabled=!$("billingOrganizer").value}
});
async function loadOrganizerDirectory(){if(state.role!=="admin")return;const box=$("organizerDirectory");if(!box)return;try{const snap=await getDocs(collection(state.db,"organizers"));const rows=snap.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>(b.createdAt?.toMillis?.()||0)-(a.createdAt?.toMillis?.()||0));box.innerHTML=rows.length?`<div class="table-wrap"><table><thead><tr><th>Structure</th><th>Responsable</th><th>E-mail</th><th>Compte créé</th><th>État</th><th>UID organisateur</th></tr></thead><tbody>${rows.map(o=>{const d=o.createdAt?.toDate?.();return `<tr><td>${escapeHtml(o.organizationName||"—")}</td><td>${escapeHtml(o.displayName||"—")}</td><td>${escapeHtml(o.email||"—")}</td><td>${d?d.toLocaleDateString("fr-FR"):"—"}</td><td>${o.active?"Actif":"Suspendu"}</td><td><code>${escapeHtml(o.id)}</code></td></tr>`}).join("")}</tbody></table></div>`:'<div class="empty">Aucun organisateur inscrit.</div>';}catch(e){box.innerHTML=`<div class="notice">Chargement impossible : ${escapeHtml(friendlyError(e))}</div>`}}
function friendlyError(e){const m=e?.code||e?.message||"Erreur inconnue";const map={"auth/invalid-credential":"E-mail ou mot de passe incorrect.","auth/too-many-requests":"Trop de tentatives. Réessayez plus tard.","permission-denied":"Accès refusé par les règles de sécurité Firebase.","unavailable":"Service temporairement indisponible."};return map[m]||m}
async function refreshData(){
 if(!state.user||!["admin","organizer"].includes(state.role))return;
 try{
  const evSnap=await getDocs(query(collection(state.db,"events"),where("ownerUid","==",state.user.uid)));
  state.events=evSnap.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>(b.createdAt?.toMillis?.()||0)-(a.createdAt?.toMillis?.()||0));
  const batchSnap=await getDocs(query(collection(state.db,"batches"),where("ownerUid","==",state.user.uid)));
  state.batches=batchSnap.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>(b.createdAt?.toMillis?.()||0)-(a.createdAt?.toMillis?.()||0)).slice(0,150);
  renderAll();renderOrganizerAccountPanel();setCloud(true,"Données synchronisées");
 }catch(e){console.error(e);setCloud(false,"Erreur de synchronisation");toast("Chargement cloud impossible : "+friendlyError(e))}
}
async function loadAgentInvitations(){const box=$("agentInvitationList");if(!box||!state.user||!['admin','organizer'].includes(state.role))return;try{const snap=await getDocs(query(collection(state.db,"agentInvitations"),where("ownerUid","==",state.user.uid)));const rows=snap.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>(b.createdAt?.toMillis?.()||0)-(a.createdAt?.toMillis?.()||0));box.innerHTML=rows.length?rows.map(x=>{const exp=x.expiresAt?.toDate?.();const status=x.used?"Utilisé":x.revoked?"Révoqué":exp&&exp.getTime()<Date.now()?"Expiré":"Disponible";return `<div class="agent-card" style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap"><div><b style="letter-spacing:.08em">${escapeHtml(x.code||x.id)}</b><div class="muted">${status}${exp?" · expire le "+exp.toLocaleDateString("fr-FR"):""}</div></div><div style="display:flex;gap:7px"><button type="button" class="btn secondary small" data-copy-invite="${escapeHtml(x.code||x.id)}">Copier</button>${!x.used&&!x.revoked?`<button type="button" class="btn secondary small" data-revoke-invite="${escapeHtml(x.id)}">Révoquer</button>`:""}</div></div>`}).join(""):'<div class="empty">Aucun code généré.</div>';box.querySelectorAll("[data-copy-invite]").forEach(b=>b.onclick=async()=>{try{await navigator.clipboard.writeText(b.dataset.copyInvite);toast("Code d’invitation copié.")}catch(e){toast("Copie impossible : sélectionnez le code.")}});box.querySelectorAll("[data-revoke-invite]").forEach(b=>b.onclick=async()=>{try{await updateDoc(doc(state.db,"agentInvitations",b.dataset.revokeInvite),{revoked:true});toast("Code révoqué.");await loadAgentInvitations()}catch(e){toast("Révocation impossible : "+friendlyError(e))}})}catch(e){box.textContent="Impossible de charger les codes : "+friendlyError(e)}}
async function createAgentInvitation(){const btn=$("createAgentInvitationBtn");if(!btn||!state.user)return;btn.disabled=true;try{const alphabet="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";const bytes=new Uint8Array(8);crypto.getRandomValues(bytes);let raw="";for(const b of bytes)raw+=alphabet[b%alphabet.length];const code="Y7-"+raw.slice(0,4)+"-"+raw.slice(4);const expiresAt=Timestamp.fromDate(new Date(Date.now()+7*24*60*60*1000));await setDoc(doc(state.db,"agentInvitations",code),{code,ownerUid:state.user.uid,createdBy:state.user.uid,createdAt:serverTimestamp(),expiresAt,used:false,usedBy:null,revoked:false});toast("Code créé. Il est valable 7 jours et ne peut servir qu’une fois.");await loadAgentInvitations()}catch(e){toast("Création du code impossible : "+friendlyError(e))}finally{btn.disabled=false}}
$("createAgentInvitationBtn")?.addEventListener("click",createAgentInvitation);
async function loadAgentManagement(){if(!["admin","organizer"].includes(state.role))return;try{await loadAgentInvitations();const requestsQuery=state.role==="admin"?getDocs(collection(state.db,"agentRequests")):getDocs(query(collection(state.db,"agentRequests"),where("ownerUid","==",state.user.uid)));const [reqSnap,agentSnap]=await Promise.all([requestsQuery,getDocs(query(collection(state.db,"agents"),where("ownerUid","==",state.user.uid)))]);const requests=reqSnap.docs.map(d=>({id:d.id,...d.data()})).filter(x=>x.status==="pending"&&(!x.ownerUid||x.ownerUid===state.user.uid));const agents=agentSnap.docs.map(d=>({id:d.id,...d.data()}));
 $("agentRequestsList").innerHTML=requests.length?requests.map(a=>agentCardHtml(a,true)).join(""):'<div class="empty">Aucune demande en attente.</div>';
 $("agentsList").innerHTML=agents.length?agents.map(a=>agentCardHtml(a,false)).join(""):'<div class="empty">Aucun agent autorisé.</div>';
 document.querySelectorAll("[data-agent-save]").forEach(b=>b.onclick=()=>saveAgentAssignment(b.dataset.agentSave,b.dataset.request==="1"));
 document.querySelectorAll("[data-agent-disable]").forEach(b=>b.onclick=()=>disableAgent(b.dataset.agentDisable));
 await loadAgentValidationStats(agents);
 }catch(e){console.error(e);$("agentRequestsList").textContent="Impossible de charger les demandes : "+friendlyError(e);if($("agentValidationStats"))$("agentValidationStats").textContent="Impossible de charger les validations : "+friendlyError(e)}}
async function loadAgentValidationStats(agents){const box=$("agentValidationStats");if(!box||!["admin","organizer"].includes(state.role))return;box.innerHTML='<div class="empty">Chargement des validations…</div>';try{const snap=await getDocs(query(collection(state.db,"tickets"),where("ownerUid","==",state.user.uid),where("status","==","utilisé")));const validated=snap.docs.map(d=>({docId:d.id,...d.data()})).filter(t=>t.status==="utilisé"&&t.validatedBy);const grouped=new Map();for(const a of agents)grouped.set(a.agentUid||a.id,{agent:a,tickets:[]});for(const t of validated){if(!grouped.has(t.validatedBy))grouped.set(t.validatedBy,{agent:{id:t.validatedBy,email:t.validatedByEmail||"Agent"},tickets:[]});grouped.get(t.validatedBy).tickets.push(t)}const rows=[...grouped.values()].sort((a,b)=>String(a.agent.email||a.agent.id).localeCompare(String(b.agent.email||b.agent.id),"fr"));if(!rows.length){box.innerHTML='<div class="empty">Aucun agent autorisé pour le moment.</div>';return}box.innerHTML=rows.map(({agent,tickets})=>{tickets.sort((a,b)=>(b.validatedAt?.toMillis?.()||0)-(a.validatedAt?.toMillis?.()||0));const details=tickets.length?`<details style="margin-top:9px"><summary style="cursor:pointer;color:var(--orange);font-size:11px">Voir les ${tickets.length} référence${tickets.length>1?"s":""}</summary><div class="table-wrap" style="margin-top:10px"><table><thead><tr><th>Référence</th><th>Événement</th><th>Catégorie</th><th>Date de validation</th></tr></thead><tbody>${tickets.map(t=>{const d=t.validatedAt?.toDate?.();return `<tr><td><b>${escapeHtml(t.id||t.docId)}</b></td><td>${escapeHtml(t.eventName||state.events.find(e=>e.id===t.eventId)?.name||"—")}</td><td>${escapeHtml(t.category||"—")}</td><td>${d?d.toLocaleString("fr-FR"):"—"}</td></tr>`}).join("")}</tbody></table></div></details>`:'<div class="muted" style="font-size:11px;margin-top:7px">Aucun billet validé.</div>';return `<div class="agent-card"><div style="display:flex;justify-content:space-between;gap:12px;align-items:center"><div><b>${escapeHtml(agent.email||agent.id)}</b><div class="muted" style="font-size:10px">${agent.active===false?"Agent désactivé":"Agent autorisé"}</div></div><strong style="font-size:22px;color:var(--orange);white-space:nowrap">${tickets.length}</strong></div>${details}</div>`}).join("")}catch(e){console.error(e);box.textContent="Impossible de charger les validations : "+friendlyError(e)}}
$("refreshAgentStats").addEventListener("click",()=>{const btn=$("refreshAgentStats");btn.disabled=true;loadAgentManagement().finally(()=>btn.disabled=false)});
function agentCardHtml(a,isRequest){const selected=new Set(a.eventIds||[]);const checks=state.events.map(e=>`<label><input type="checkbox" value="${escapeHtml(e.id)}" ${selected.has(e.id)?"checked":""}> ${escapeHtml(e.name)}</label>`).join("");return `<div class="agent-card"><div><b>${escapeHtml(a.email||a.id)}</b><div class="muted">UID : ${escapeHtml(a.agentUid||a.uid||a.id)}</div><div class="muted">${isRequest?"Demande à examiner":(a.active?"Actif":"Désactivé")}</div></div><div class="agent-events">${checks||"Aucun événement disponible"}</div><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn small" data-agent-save="${escapeHtml(a.id)}" data-request="${isRequest?"1":"0"}">${isRequest?"Autoriser et affecter":"Enregistrer les affectations"}</button>${!isRequest?`<button class="btn secondary small" data-agent-disable="${escapeHtml(a.id)}">Désactiver l’agent</button>`:""}</div></div>`}
async function saveAgentAssignment(uid,isRequest){const card=document.querySelector(`[data-agent-save="${CSS.escape(uid)}"]`)?.closest(".agent-card");if(!card)return;const eventIds=[...card.querySelectorAll('input[type="checkbox"]:checked')].map(x=>x.value);if(!eventIds.length){toast("Affectez au moins un événement.");return}try{const req=isRequest?await getDoc(doc(state.db,"agentRequests",uid)):null;
const current=req?null:(await getDoc(doc(state.db,"agents",uid))).data();
const email=req?req.data().email:current?.email||"",agentUid=req?req.data().uid:current?.agentUid||uid;
await setDoc(doc(state.db,"agents",uid),{ownerUid:state.user.uid,agentUid,email,eventIds,active:true,updatedAt:serverTimestamp(),...(isRequest?{createdAt:serverTimestamp()}:{})},{merge:true});if(isRequest){const requestData=req.data();const approvalUpdate={status:"approved",approvedAt:serverTimestamp()};if(!requestData.ownerUid&&state.role==="admin")approvalUpdate.ownerUid=state.user.uid;await updateDoc(doc(state.db,"agentRequests",uid),approvalUpdate);}toast("Affectations enregistrées.");await loadAgentManagement()}catch(e){toast("Enregistrement impossible : "+friendlyError(e))}}
async function disableAgent(uid){if(!confirm("Désactiver cet agent ? Il ne pourra plus vérifier de billets."))return;try{await updateDoc(doc(state.db,"agents",uid),{active:false,updatedAt:serverTimestamp()});toast("Agent désactivé.");await loadAgentManagement()}catch(e){toast("Désactivation impossible : "+friendlyError(e))}}
async function loadAgentEvents(){const ids=state.agent?.eventIds||[];state.eventOwners={};const opts=[];for(const id of ids){try{const snap=await getDoc(doc(state.db,"events",id));if(snap.exists()){opts.push({id:snap.id,...snap.data()});state.eventOwners[snap.id]=snap.data().ownerUid}}catch(e){console.warn("Événement non accessible",id,e)}}$("verifyEvent").innerHTML=opts.length?opts.map(e=>`<option value="${escapeHtml(e.id)}">${escapeHtml(e.name)}${e.date?" — "+escapeHtml(e.date):""}</option>`).join(""):'<option value="">Aucun événement affecté</option>';$("startScannerBtn").disabled=!opts.length;$("manualVerifyBtn").disabled=!opts.length;$("scanResult").textContent=opts.length?"Sélectionnez l’événement à contrôler puis ouvrez la caméra.":"Aucun événement accessible. Votre organisateur doit avoir un droit de production actif et vous affecter à cet événement."}
let ticketAudioContext=null;
function prepareTicketAudio(){
 try{const AudioContextClass=window.AudioContext||window.webkitAudioContext;if(!AudioContextClass)return;if(!ticketAudioContext)ticketAudioContext=new AudioContextClass();if(ticketAudioContext.state==="suspended")ticketAudioContext.resume().catch(()=>{})}catch(err){console.warn("Initialisation audio indisponible",err)}
}
function playTicketSound(kind){
 try{
  const AudioContextClass=window.AudioContext||window.webkitAudioContext;
  if(!AudioContextClass)return;
  if(!ticketAudioContext)ticketAudioContext=new AudioContextClass();
  const ctx=ticketAudioContext;
  const play=()=>{
   const accepted=kind==="accepted";
   const tones=accepted?[{f:880,t:0,d:.16},{f:1175,t:.19,d:.2}]:[{f:220,t:0,d:.2},{f:165,t:.25,d:.2},{f:165,t:.5,d:.24}];
   tones.forEach(tone=>{
    const osc=ctx.createOscillator();
    const gain=ctx.createGain();
    const start=ctx.currentTime+tone.t;
    osc.type=accepted?"sine":"sawtooth";
    osc.frequency.setValueAtTime(tone.f,start);
    gain.gain.setValueAtTime(.0001,start);
    gain.gain.linearRampToValueAtTime(.78,start+.012);
    gain.gain.exponentialRampToValueAtTime(.0001,start+tone.d);
    osc.connect(gain);gain.connect(ctx.destination);
    osc.start(start);osc.stop(start+tone.d+.015);
   });
  };
  if(ctx.state==="suspended")ctx.resume().then(play).catch(()=>{});else play();
 }catch(err){console.warn("Lecture du signal sonore impossible",err)}
}
async function validateTicket(rawCode){
 const code=String(rawCode||"").trim();const eventId=$("verifyEvent").value;const box=$("scanResult");
 state.ownerUid=state.eventOwners?.[eventId]||state.ownerUid;
 if(!code||!eventId){box.className="notice refused";box.textContent="REFUSÉ — Code ou événement manquant.";playTicketSound("refused");return}
 box.className="notice";box.textContent="Vérification en cours…";
 try{
  const q=query(collection(state.db,"tickets"),where("ownerUid","==",state.ownerUid),where("eventId","==",eventId),where("id","==",code));
  const found=await getDocs(q);
  if(found.empty){box.className="notice refused";box.textContent="REFUSÉ ❌ — Faux code !";playTicketSound("refused");return}
  if(found.docs.some(d=>d.data().status!=="produit")){box.className="notice refused";box.textContent="REFUSÉ ❌ — Ce billet a déjà été validé.";playTicketSound("refused");return}
  const ticketDoc=found.docs[0];let result="";
  await runTransaction(state.db,async tx=>{const fresh=await tx.get(ticketDoc.ref);if(!fresh.exists()){result="missing";return}const data=fresh.data();if(data.eventId!==eventId||data.ownerUid!==state.ownerUid){result="wrong";return}if(data.status!=="produit"){result="used";return}tx.update(ticketDoc.ref,{status:"utilisé",validatedAt:serverTimestamp(),validatedBy:state.user.uid,validatedByEmail:state.user.email||""});result="accepted"});
  if(result==="accepted"){box.className="notice accepted";box.textContent="ACCEPTÉ ✔️ — Laissez-passer.";playTicketSound("accepted")}
  else if(result==="used"){box.className="notice refused";box.textContent="REFUSÉ ❌ — Ce billet a déjà été validé.";playTicketSound("refused")}
  else{box.className="notice refused";box.textContent="REFUSÉ ❌ — Billet invalide !";playTicketSound("refused")}
 }catch(e){console.error(e);box.className="notice refused";box.textContent="ERREUR DE VÉRIFICATION — "+friendlyError(e);playTicketSound("refused")}
}
async function startScanner() {
    if (typeof prepareTicketAudio === "function") {
        prepareTicketAudio();
    }

    if (!window.Html5Qrcode) {
        toast("Le module de lecture QR n’est pas disponible. Vérifiez Internet.");
        return;
    }

    if (!$("verifyEvent").value) {
        toast("Aucun événement sélectionné.");
        return;
    }

    if (state.scanner) return;

    try {
        state.scanner = new Html5Qrcode("qrReader");

        await state.scanner.start(
            { facingMode: "environment" },
            {
                fps: 10,
                qrbox: { width: 250, height: 250 }
            },
            async decoded => {
                if (state.reading) return;
                state.reading = true;
                try {
                await stopScanner();
                $("manualTicketCode").value = decoded;
                await validateTicket(decoded);
                } finally { state.reading = false; }
            },
            () => {}
        );

        $("startScannerBtn").disabled = true;
        $("stopScannerBtn").disabled = false;

        state.torchOn = false;

        const torchButton = $("torchBtn");
        let torchAvailable = false;

        try {
            const capabilities =
                state.scanner.getRunningTrackCapabilities?.();

            torchAvailable = !!capabilities?.torch;

        } catch (capabilityError) {
            console.info(
                "Détection de la torche indisponible",
                capabilityError
            );
        }

        torchButton.disabled = !torchAvailable;

        torchButton.textContent = torchAvailable
            ? "Torche"
            : "Torche indisponible";

        $("scanResult").className = "notice";
        $("scanResult").textContent =
            "Caméra active. Présentez le QR code du billet.";

    } catch (e) {
        console.error(e);
        state.scanner = null;
        toast("Ouverture de la caméra impossible : " + (e.message || e));
    }
}


async function toggleTorch() {

    if (!state.scanner || !state.scanner.isScanning) {
        return;
    }

    const button = $("torchBtn");
    const nextState = !state.torchOn;

    try {

        await state.scanner.applyVideoConstraints({
            advanced: [
                { torch: nextState }
            ]
        });

        state.torchOn = nextState;

        button.textContent = nextState
            ? "Éteindre"
            : "Allumer";

    } catch (e) {

        console.warn("Commande de torche non prise en charge", e);

        toast(
            "La lampe torche n’est pas prise en charge par cet appareil ou ce navigateur."
        );

        button.disabled = true;
        button.textContent = "Torche indisponible";
    }
}
async function stopScanner() {

    if (state.scanner) {

        try {

            if (state.scanner.isScanning) {
                await state.scanner.stop();
            }

            state.scanner.clear();

        } catch (e) {
            console.warn(e);
        }

        state.scanner = null;
    }

    state.torchOn = false;

    if ($("torchBtn")) {
        $("torchBtn").disabled = true;
        $("torchBtn").textContent = "Torche";
    }

    if ($("startScannerBtn")) {
        $("startScannerBtn").disabled = !$("verifyEvent")?.value;
    }

    if ($("stopScannerBtn")) {
        $("stopScannerBtn").disabled = true;
    }
}
$("startScannerBtn").addEventListener("click",startScanner);$("torchBtn").addEventListener("click", toggleTorch);$("stopScannerBtn").addEventListener("click",stopScanner);$("manualVerifyBtn").addEventListener("click",()=>{prepareTicketAudio();validateTicket($("manualTicketCode").value)});$("verifyEvent").addEventListener("change",()=>{$("scanResult").className="notice";$("scanResult").textContent="Événement sélectionné. Vous pouvez scanner un billet."});
function renderAll(){
 $("statEvents").textContent=state.events.length;
 $("statTickets").textContent=state.batches.filter(b=>b.status!=="en_cours").reduce((n,b)=>n+(Number(b.quantity)||0),0).toLocaleString("fr-FR");
 $("statBatches").textContent=state.batches.length;
 const latest=state.batches[0]?.createdAt?.toDate?.();$("statLast").textContent=latest?latest.toLocaleDateString("fr-FR",{day:"2-digit",month:"short"}):"—";
 renderEventCards();populateEventSelects();renderBatches();
}
function eventCard(e){return `<article class="event-card"><div><span class="tag">${escapeHtml(e.prefix||"Y7")}</span></div><h3>${escapeHtml(e.name)}</h3><div class="event-meta">${dateLabel(e.date)}${e.time?" · "+escapeHtml(e.time):""}<br>${escapeHtml(e.place||"Lieu à préciser")}</div><div class="event-actions"><button class="btn small" data-produce="${escapeHtml(e.id)}">Produire</button><button class="btn secondary small" data-edit="${escapeHtml(e.id)}">Modifier</button><button class="btn secondary small" data-delete="${escapeHtml(e.id)}">Supprimer</button></div></article>`}
function renderEventCards(){
 $("eventCount").textContent=state.events.length+" événement"+(state.events.length>1?"s":"");
 $("eventList").innerHTML=state.events.length?state.events.map(eventCard).join(""):`<div class="empty">Aucun événement. Créez votre premier événement ci-dessus.</div>`;
 $("recentEvents").innerHTML=state.events.length?state.events.slice(0,4).map(eventCard).join(""):`<div class="empty">Aucun événement enregistré pour le moment.</div>`;
 document.querySelectorAll("[data-produce]").forEach(b=>b.onclick=()=>{openStudio(b.dataset.produce);showPage("studio")});
 document.querySelectorAll("[data-edit]").forEach(b=>b.onclick=()=>editEvent(b.dataset.edit));
 document.querySelectorAll("[data-delete]").forEach(b=>b.onclick=()=>deleteEvent(b.dataset.delete));
}
function populateEventSelects(){
 const options=state.events.map(e=>`<option value="${escapeHtml(e.id)}">${escapeHtml(e.name)}</option>`).join("");
 const current=$("studioEvent").value;
 $("studioEvent").innerHTML='<option value="">Sélectionnez un événement…</option>'+options;
 if(state.events.some(e=>e.id===current))$("studioEvent").value=current;
 $("registryFilter").innerHTML='<option value="">Tous les événements</option>'+options;
}
$("newEventBtn").onclick=()=>{clearEventForm();$("eventName").focus()};
function isLockedEvent(id){return state.role==="organizer"&&!!state.entitlement?.paidEventIds?.includes(id)}
function clearEventForm(){$("eventName").readOnly=false;$("eventDate").readOnly=false;$("eventForm").reset();$("eventId").value="";$("saveEventBtn").textContent="Enregistrer l'événement"}
function editEvent(id){const e=state.events.find(x=>x.id===id);if(!e)return;$("eventId").value=e.id;$("eventName").value=e.name||"";$("eventDate").value=e.date||"";$("eventTime").value=e.time||"";$("eventPlace").value=e.place||"";$("eventPrefix").value=e.prefix||"";$("eventDescription").value=e.description||"";$("saveEventBtn").textContent="Enregistrer les modifications";$("eventName").readOnly=isLockedEvent(id);$("eventDate").readOnly=isLockedEvent(id)&&!!e.date;if(isLockedEvent(id))toast("Événement payé : le nom et la date sont verrouillés. Contactez Yelogni7 pour un report.");window.scrollTo({top:0,behavior:"smooth"})}
$("cancelEventBtn").onclick=clearEventForm;
$("eventForm").addEventListener("submit",async e=>{
 e.preventDefault();if(!state.user)return;
 const id=$("eventId").value;const payload={name:$("eventName").value.trim(),date:$("eventDate").value,time:$("eventTime").value,place:$("eventPlace").value.trim(),prefix:($("eventPrefix").value.trim().toUpperCase().replace(/[^A-Z0-9]/g,"").slice(0,8)||"Y7"),description:$("eventDescription").value.trim(),updatedAt:serverTimestamp(),ownerUid:state.user.uid};
 if(!payload.name){toast("Le nom de l'événement est obligatoire.");return}
 try{if(id)await setDoc(doc(state.db,"events",id),payload,{merge:true});else await addDoc(collection(state.db,"events"),{...payload,createdAt:serverTimestamp()});clearEventForm();await refreshData();toast("Événement enregistré dans le cloud.")}catch(err){toast("Enregistrement impossible : "+friendlyError(err))}
});
async function deleteEvent(id){if(isLockedEvent(id)){toast("Un événement payé ne peut pas être supprimé.");return}const e=state.events.find(x=>x.id===id);if(!e||!confirm(`Supprimer l'événement « ${e.name} » ? Les lots et registres déjà produits ne seront pas supprimés.`))return;try{await import("https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js").then(({deleteDoc})=>deleteDoc(doc(state.db,"events",id)));await refreshData();toast("Événement supprimé.")}catch(err){toast("Suppression impossible : "+friendlyError(err))}}

function openStudio(id){$("studioEvent").value=id;loadEventModel(id)}
$("studioEvent").addEventListener("change",()=>loadEventModel($("studioEvent").value));
const LOCAL_MODEL_DB = "yelogni7-ticket-studio-local";
function openModelDB(){return new Promise((resolve,reject)=>{const req=indexedDB.open(LOCAL_MODEL_DB,1);req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains("models"))req.result.createObjectStore("models")};req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)})}
async function saveLocalModel(key,blob){const db=await openModelDB();return new Promise((resolve,reject)=>{const tx=db.transaction("models","readwrite");tx.objectStore("models").put(blob,key);tx.oncomplete=()=>{db.close();resolve()};tx.onerror=()=>{db.close();reject(tx.error)}})}
async function readLocalModel(key){const db=await openModelDB();return new Promise((resolve,reject)=>{const tx=db.transaction("models","readonly");const req=tx.objectStore("models").get(key);req.onsuccess=()=>{const value=req.result;db.close();resolve(value||null)};req.onerror=()=>{db.close();reject(req.error)}})}
function localModelKey(eventId){return `${state.user.uid}:${eventId}`}
async function loadEventModel(id){
 state.activeEvent=state.events.find(e=>e.id===id)||null;state.modelUrl="";state.modelFile=null;state.rect={x:.82,y:.34,w:.14,h:.28};
 $("ticketImg").removeAttribute("src");$("previewImg").removeAttribute("src");$("selection").style.display="none";
 $("generateBtn").disabled=true;syncProductionAccessUI();$("modelStatus").textContent="Aucun modèle enregistré.";$("previewCaption").textContent="Aucun modèle chargé.";$("selectionInfo").textContent="Aucun visuel chargé.";
 if(!state.activeEvent){$("productionLog").textContent="Sélectionnez un événement.";return}
 const m=state.activeEvent.model;
 if(m){
  state.rect=m.rect||state.rect;
  try{const blob=await readLocalModel(localModelKey(id));if(blob){state.modelUrl=URL.createObjectURL(blob);$("ticketImg").src=state.modelUrl;$("previewImg").src=state.modelUrl;$("modelStatus").textContent="Modèle disponible sur cet appareil (stockage local).";$("previewCaption").textContent="Modèle de "+state.activeEvent.name;$("generateBtn").disabled=false}else{$("modelStatus").textContent="Modèle enregistré sur un autre appareil ou navigateur. Réimportez-le ici pour produire les billets."}}catch(err){console.error(err);$("modelStatus").textContent="Impossible de lire le modèle local. Réimportez le fichier."}
 }
 renderRect();renderCategories();renderLayoutSettings();
}
$("ticketFile").addEventListener("change",async e=>{
 const file=e.target.files?.[0];if(!file||!state.activeEvent)return;
 if(!["image/png","image/jpeg","image/webp"].includes(file.type)){toast("Format accepté : PNG, JPEG ou WebP.");return}
 if(file.size>12*1024*1024){toast("Le fichier dépasse la limite de 12 Mo.");return}
 state.modelFile=file;const url=URL.createObjectURL(file);$("ticketImg").src=url;$("previewImg").src=url;$("modelStatus").textContent="Nouveau visuel prêt. Il sera conservé sur cet appareil.";$("previewCaption").textContent=file.name;
 state.rect={x:.82,y:.34,w:.14,h:.28};syncProductionAccessUI();renderRect();$("productionLog").textContent="Visuel chargé. Ajustez la zone QR puis lancez la production.";
});
const stage=$("ticketStage"),img=$("ticketImg"),sel=$("selection");
function renderRect(){if(!state.modelUrl&&!state.modelFile)return;sel.style.display="block";sel.style.left=(state.rect.x*100)+"%";sel.style.top=(state.rect.y*100)+"%";sel.style.width=(state.rect.w*100)+"%";sel.style.height=(state.rect.h*100)+"%";$("selectionInfo").textContent=`Zone QR : ${Math.round(state.rect.w*100)} % × ${Math.round(state.rect.h*100)} % du visuel.`}
function pointerPoint(e){const b=stage.getBoundingClientRect();return{x:Math.max(0,Math.min(1,(e.clientX-b.left)/b.width)),y:Math.max(0,Math.min(1,(e.clientY-b.top)/b.height))}}
stage.addEventListener("pointerdown",e=>{if(!img.src||!img.naturalWidth)return;state.dragging=true;stage.setPointerCapture(e.pointerId);const p=pointerPoint(e);state.startX=p.x;state.startY=p.y;state.rect={x:p.x,y:p.y,w:0,h:0};renderRect()});
stage.addEventListener("pointermove",e=>{if(!state.dragging)return;const p=pointerPoint(e);state.rect={x:Math.min(state.startX,p.x),y:Math.min(state.startY,p.y),w:Math.abs(p.x-state.startX),h:Math.abs(p.y-state.startY)};renderRect()});
stage.addEventListener("pointerup",()=>{if(!state.dragging)return;state.dragging=false;if(state.rect.w<.015||state.rect.h<.025){state.rect={x:.82,y:.34,w:.14,h:.28}}renderRect()});
$("resetRectBtn").onclick=()=>{state.rect={x:.82,y:.34,w:.14,h:.28};renderRect()};
function renderCategories(){const cats=state.activeEvent?.categories?.length?state.activeEvent.categories:defaultCategories;$("categories").innerHTML=cats.map((c,i)=>categoryRow(c,i)).join("");wireCategoryRows()}
function categoryRow(c,i){return `<div class="category-row"><div class="field"><label>Catégorie ${i+1}</label><input class="cat-name" maxlength="50" value="${escapeHtml(c.name||"")}" placeholder="Ex. Pass standard"></div><div class="field"><label>Quantité</label><input class="cat-qty" type="number" min="1" max="500" value="${Number(c.quantity)||1}"></div><div class="field"><label>Prix (FCFA)</label><input class="cat-price" type="number" min="0" step="1" inputmode="numeric" value="${escapeHtml(c.price??"")}"></div><button class="remove" type="button" title="Retirer cette catégorie" aria-label="Retirer">×</button></div>`}
function wireCategoryRows(){document.querySelectorAll(".category-row .remove").forEach(b=>b.onclick=()=>{if(document.querySelectorAll(".category-row").length===1){toast("Conservez au moins une catégorie.");return}b.closest(".category-row").remove()})}
$("addCategoryBtn").onclick=()=>{const rows=readCategories();rows.push({name:"",quantity:50});$("categories").insertAdjacentHTML("beforeend",categoryRow(rows[rows.length-1],rows.length-1));wireCategoryRows()};
function readCategories(){return [...document.querySelectorAll(".category-row")].map(r=>({name:r.querySelector(".cat-name").value.trim(),quantity:Number(r.querySelector(".cat-qty").value),price:r.querySelector(".cat-price").value.trim()}))}

const DEFAULT_PRINT_LAYOUT={widthCm:21,heightCm:4.95,columns:1,rows:6,marginMm:0,gapMm:0,paper:"a4",orientation:"portrait"};
const PAPERS={a4:[210,297,"A4"],a3:[297,420,"A3"],sra3:[320,450,"SRA3"],a5:[148,210,"A5"],letter:[215.9,279.4,"Lettre US"]};
function sheetSize(layout){const [w,h,name]=PAPERS[layout.paper]||PAPERS.a4,land=layout.orientation==="landscape";return{w:land?h:w,h:land?w:h,name:name+(land?" paysage":" portrait")}}
const layoutInputIds=["layoutPaper","layoutOrientation","layoutWidth","layoutHeight","layoutColumns","layoutRows","layoutMargin","layoutGap"];
function readPrintLayout(){return {widthCm:Number($("layoutWidth").value),heightCm:Number($("layoutHeight").value),columns:Number($("layoutColumns").value),rows:Number($("layoutRows").value),marginMm:Number($("layoutMargin").value),gapMm:Number($("layoutGap").value),paper:$("layoutPaper").value,orientation:$("layoutOrientation").value}}
function setPrintLayoutInputs(layout={}){const v={...DEFAULT_PRINT_LAYOUT,...layout};$("layoutWidth").value=v.widthCm;$("layoutHeight").value=v.heightCm;$("layoutColumns").value=v.columns;$("layoutRows").value=v.rows;$("layoutMargin").value=v.marginMm;$("layoutGap").value=v.gapMm;$("layoutPaper").value=v.paper;$("layoutOrientation").value=v.orientation;updateLayoutSummary()}
function validatePrintLayout(layout){
 const values=[layout.widthCm,layout.heightCm,layout.columns,layout.rows,layout.marginMm,layout.gapMm];
 if(values.some(v=>!Number.isFinite(v))||layout.widthCm<=0||layout.heightCm<=0||!Number.isInteger(layout.columns)||!Number.isInteger(layout.rows)||layout.columns<1||layout.rows<1||layout.marginMm<0||layout.gapMm<0)return "Renseignez des dimensions et un nombre de rangées/colonnes valides.";
 const usedW=layout.marginMm*2+layout.columns*layout.widthCm*10+(layout.columns-1)*layout.gapMm;
 const usedH=layout.marginMm*2+layout.rows*layout.heightCm*10+(layout.rows-1)*layout.gapMm;
 const sheet=sheetSize(layout);
 if(usedW>sheet.w+.001||usedH>sheet.h+.001)return `Cette disposition dépasse la feuille ${sheet.name} (largeur utilisée : ${usedW.toFixed(1)} mm / ${sheet.w} mm ; hauteur : ${usedH.toFixed(1)} mm / ${sheet.h} mm).`;
 return "";
}
function updateLayoutSummary(){
 const layout=readPrintLayout(),error=validatePrintLayout(layout),summary=$("layoutSummary");
 if(error){summary.textContent=error;summary.style.borderColor="#a64b40";return}
 const count=layout.columns*layout.rows;
 summary.textContent=`${count} ticket${count>1?"s":""} par feuille ${sheetSize(layout).name} · ${layout.widthCm} × ${layout.heightCm} cm · ${layout.columns} colonne${layout.columns>1?"s":""} × ${layout.rows} rangée${layout.rows>1?"s":""}.`;
 summary.style.borderColor="";
}
function renderLayoutSettings(){setPrintLayoutInputs(state.activeEvent?.printLayout||DEFAULT_PRINT_LAYOUT)}
layoutInputIds.forEach(id=>$(id).addEventListener("input",updateLayoutSummary));
$("resetLayoutBtn").addEventListener("click",()=>{setPrintLayoutInputs(DEFAULT_PRINT_LAYOUT);toast("Réglages par défaut restaurés. Enregistrez-les pour cet événement.")});
$("saveLayoutBtn").addEventListener("click",async()=>{
 if(!state.activeEvent||!state.user){toast("Sélectionnez d'abord un événement.");return}
 const layout=readPrintLayout(),error=validatePrintLayout(layout);if(error){toast(error);return}
 try{await setDoc(doc(state.db,"events",state.activeEvent.id),{printLayout:layout,updatedAt:serverTimestamp()},{merge:true});state.activeEvent.printLayout=layout;state.events=state.events.map(e=>e.id===state.activeEvent.id?{...e,printLayout:layout}:e);toast("Mise en page enregistrée pour cet événement.")}
 catch(err){toast("Impossible d'enregistrer les réglages : "+friendlyError(err))}
});
async function uploadModelIfNeeded(){
 if(!state.modelFile)return state.activeEvent.model;
 const file=state.modelFile;
 await saveLocalModel(localModelKey(state.activeEvent.id),file);
 const model={name:file.name,contentType:file.type,rect:state.rect,storage:"browser-local"};
 await setDoc(doc(state.db,"events",state.activeEvent.id),{model,updatedAt:serverTimestamp()},{merge:true});
 if(state.modelUrl&&state.modelUrl.startsWith("blob:"))URL.revokeObjectURL(state.modelUrl);
 state.modelUrl=URL.createObjectURL(file);state.modelFile=null;state.activeEvent.model=model;
 $("modelStatus").textContent="Modèle conservé sur cet appareil. Aucune facturation Storage.";return model;
}
function randomId(prefix,used){const alphabet="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";const bytes=new Uint8Array(12);crypto.getRandomValues(bytes);let suffix=[...bytes].map(b=>alphabet[b%alphabet.length]).join("");let id=prefix+"-"+suffix;while(used.has(id)){crypto.getRandomValues(bytes);suffix=[...bytes].map(b=>alphabet[b%alphabet.length]).join("");id=prefix+"-"+suffix}used.add(id);return id}
const wait=ms=>new Promise(r=>setTimeout(r,ms));
function drawQR(pdf,value,x,y,side){const worker=$("qrWorker");worker.innerHTML="";const m=new QRCode(worker,{text:value,width:256,height:256,correctLevel:QRCode.CorrectLevel.M})._oQRCode,n=m.getModuleCount(),u=side/n;pdf.setFillColor("#ffffff");pdf.rect(x,y,side,side,"F");pdf.setFillColor("#120B09");for(let r=0;r<n;r++){for(let c=0;c<n;c++){if(!m.isDark(r,c))continue;let e=c;while(e+1<n&&m.isDark(r,e+1))e++;pdf.rect(x+c*u,y+r*u,(e-c+1)*u,u,"F");c=e}}}
function csvEscape(v){let t=String(v??"");if(/^[=+\-@\t\r]/.test(t))t="'"+t;return '"'+t.replace(/"/g,'""')+'"'}
$("generateBtn").addEventListener("click",async()=>{
 const event=state.activeEvent;if(!event||!state.user){toast("Connectez-vous et sélectionnez un événement.");return}
 if(state.role==="organizer"){
  try{await refreshEntitlement()}catch(e){syncProductionAccessUI();toast("Impossible de vérifier votre droit de production. Réessayez.");return}
  if(!entitlementIsValidForEvent(state.entitlement,event.id)){syncProductionAccessUI();$("productionLog").textContent="Production bloquée : aucun droit payant valide pour cet événement.";toast("Production verrouillée. Le règlement doit être confirmé par Yelogni7.");return}
 }
 if(!navigator.onLine){toast("Connexion Internet requise pour produire des billets.");return}
 if(!window.jspdf||!window.QRCode){toast("Les bibliothèques PDF/QR ne sont pas disponibles. Vérifiez Internet.");return}
 if(!img.naturalWidth){toast("Importez un modèle de billet valide.");return}
 const categories=readCategories();
 if(!categories.length||categories.some(c=>!c.name||!Number.isInteger(c.quantity)||c.quantity<1||c.quantity>500)){toast("Vérifiez les noms et quantités des catégories (1 à 500 par catégorie).");return}
 if(categories.some(c=>c.price&&!(Number(c.price)>=0))){toast("Vérifiez les prix des catégories.");return}
  const total=categories.reduce((n,c)=>n+c.quantity,0);if(total>500){toast("Le total d'un lot ne peut pas dépasser 500 billets.");return}
 const layout=readPrintLayout(),layoutError=validatePrintLayout(layout);if(layoutError){toast(layoutError);return}
 if(state.rect.w<.015||state.rect.h<.025){toast("Définissez une zone QR suffisamment grande.");return}
 const btn=$("generateBtn");btn.disabled=true;$("progressBar").style.width="0%";$("productionLog").textContent="Préparation du modèle et sauvegarde…";
 try{
  const model=await uploadModelIfNeeded();
  await setDoc(doc(state.db,"events",event.id),{categories,printLayout:layout,updatedAt:serverTimestamp()},{merge:true});
  state.activeEvent.printLayout=layout;state.activeEvent.categories=categories;
  const used=new Set();const all=[];const batchRef=doc(collection(state.db,"batches"));const batchId=batchRef.id;
  const {jsPDF}=window.jspdf;const ticketW=img.naturalWidth/5,ticketH=img.naturalHeight/5;
  // Mise en page réglable et enregistrée par événement.
  const sheet=sheetSize(layout),columns=layout.columns,rowsPerPage=layout.rows;
  const ticketsPerPage=columns*rowsPerPage,boxW=layout.widthCm*10,boxH=layout.heightCm*10;
  const margin=layout.marginMm,gap=layout.gapMm;
  const scale=Math.min(boxW/ticketW,boxH/ticketH);
  const drawW=ticketW*scale,drawH=ticketH*scale;
  const docPdf=new jsPDF({orientation:layout.orientation,unit:"mm",format:[sheet.w,sheet.h],compress:true});
  const imageFormat=model?.contentType==="image/png"?"PNG":"JPEG";
  const canvas=document.createElement("canvas");canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;canvas.getContext("2d").drawImage(img,0,0);
  const modelData=canvas.toDataURL(imageFormat==="PNG"?"image/png":"image/jpeg",.95);
  const qx=state.rect.x*ticketW,qy=state.rect.y*ticketH,qw=state.rect.w*ticketW,qh=state.rect.h*ticketH;let index=0;
  const prefix=(event.prefix||"Y7").replace(/[^A-Z0-9]/gi,"").slice(0,8)||"Y7";
  for(const cat of categories){
   for(let j=0;j<cat.quantity;j++){
    const ticketId=randomId(prefix,used);all.push({id:ticketId,category:cat.name,price:cat.price||"",eventId:event.id,eventName:event.name,batchId,status:"produit"});
    if(index>0&&index%ticketsPerPage===0)docPdf.addPage([sheet.w,sheet.h],layout.orientation);
    const slot=index%ticketsPerPage,col=slot%columns,row=Math.floor(slot/columns);
    const cellX=margin+col*(boxW+gap),cellY=margin+row*(boxH+gap);
    const ticketX=cellX+(boxW-drawW)/2,ticketY=cellY+(boxH-drawH)/2;
    docPdf.addImage(modelData,imageFormat,ticketX,ticketY,drawW,drawH,"modele","FAST");
    const side=Math.min(qw,qh)*scale*.88;
    drawQR(docPdf,ticketId,ticketX+(qx+qw/2)*scale-side/2,ticketY+(qy+qh/2)*scale-side/2,side);
    index++;$("progressBar").style.width=(index/total*100)+"%";$("productionLog").textContent=`Création du billet ${index} / ${total} · ${cat.name}`;
    if(index%10===0)await wait(0);
   }
  }
  // Le lot est déclaré « en cours » avant les billets, puis confirmé.
  await setDoc(batchRef,{eventId:event.id,eventName:event.name,quantity:total,categories:categories.map(c=>({name:c.name,quantity:c.quantity,price:c.price||""})),note:$("batchNote").value.trim(),modelName:model?.name||"",createdAt:serverTimestamp(),ownerUid:state.user.uid,status:"en_cours"});
  for(let i=0;i<all.length;i+=450){const wb=writeBatch(state.db);all.slice(i,i+450).forEach(t=>{const ticketRef=doc(collection(state.db,"tickets"));wb.set(ticketRef,{...t,ownerUid:state.user.uid,createdAt:serverTimestamp()})});await wb.commit()}
  await setDoc(batchRef,{status:"produit"},{merge:true});
  docPdf.save(`${safeFile(event.name)}-${total}-billets.pdf`);
  const rows=[["Identifiant","Catégorie","Tarif","Événement","Date de production"],...all.map(t=>[t.id,t.category,t.price,t.eventName,new Date().toISOString()])];
  const csv="\uFEFF"+rows.map(r=>r.map(csvEscape).join(";")).join("\r\n");
  downloadBlob(new Blob([csv],{type:"text/csv;charset=utf-8"}),`${safeFile(event.name)}-registre-${batchId.slice(0,8)}.csv`);
  $("productionLog").textContent=`Terminé : ${total} billets PDF produits. Le registre a été sauvegardé dans le cloud et téléchargé en CSV.`;$("batchNote").value="";await refreshData();toast(`${total} billets produits et registre sauvegardé dans le cloud.`);
 }catch(err){console.error(err);$("productionLog").textContent="Erreur : "+friendlyError(err);toast("La production n'a pas pu aboutir : "+friendlyError(err))}
 finally{syncProductionAccessUI()}
});
function safeFile(s){return String(s||"evenement").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-zA-Z0-9_-]+/g,"-").replace(/^-|-$/g,"").slice(0,70)||"evenement"}
function downloadBlob(blob,name){const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),3000)}
async function downloadBatchCsv(batchId,button){
 const batch=state.batches.find(b=>b.id===batchId);
 if(!batch||!state.user||!state.db){toast("Lot introuvable ou session expirée.");return}
 const previousText=button.textContent;
 button.disabled=true;button.textContent="Préparation…";
 try{
  // La requête est limitée au propriétaire connecté et au lot sélectionné.
  const ticketsSnap=await getDocs(query(collection(state.db,"tickets"),where("ownerUid","==",state.user.uid),where("batchId","==",batchId)));
  const tickets=ticketsSnap.docs.map(d=>d.data()).sort((a,b)=>String(a.id||"").localeCompare(String(b.id||""),"fr",{numeric:true}));
  if(!tickets.length){toast("Aucun billet enregistré pour ce lot.");return}
  const rows=[["Identifiant","Catégorie","Tarif","Événement","Date de production"],...tickets.map(t=>{
   const stamp=t.createdAt?.toDate?.();
   const date=stamp?stamp.toLocaleString("fr-FR"):(batch.createdAt?.toDate?.()?batch.createdAt.toDate().toLocaleString("fr-FR"):"");
   return [t.id||"",t.category||"",t.price||"",t.eventName||batch.eventName||"",date];
  })];
  const csv="\uFEFF"+rows.map(r=>r.map(csvEscape).join(";")).join("\r\n");
  downloadBlob(new Blob([csv],{type:"text/csv;charset=utf-8"}),`${safeFile(batch.eventName)}-registre-${batchId.slice(0,8)}.csv`);
  toast(`${tickets.length} billet${tickets.length>1?"s":""} exporté${tickets.length>1?"s":""} en CSV.`);
 }catch(err){
  console.error("Export CSV du lot impossible :",err);
  toast("Téléchargement CSV impossible : "+friendlyError(err));
 }finally{button.disabled=false;button.textContent=previousText}
}
function renderBatches(){
 const filter=$("registryFilter").value;const list=state.batches.filter(b=>!filter||b.eventId===filter);
 $("batchList").innerHTML=list.length?`<div class="table-wrap"><table><thead><tr><th>Événement</th><th>Date</th><th>Billets</th><th>Catégories</th><th>Note</th><th>Registre CSV</th></tr></thead><tbody>${list.map(b=>{const d=b.createdAt?.toDate?.();return `<tr><td>${escapeHtml(b.eventName||"—")}${b.status==="en_cours"?"<br><b>⚠ Lot incomplet, ne pas utiliser</b>":""}</td><td>${d?d.toLocaleDateString("fr-FR"):"—"}</td><td>${Number(b.quantity)||0}</td><td>${(b.categories||[]).map(c=>escapeHtml(c.name)+" ("+c.quantity+(c.price?" · "+escapeHtml(formatCfa(c.price)):"")+")").join(", ")}</td><td>${escapeHtml(b.note||"—")}</td><td><button type="button" class="btn secondary small" data-download-batch="${escapeHtml(b.id)}">Télécharger CSV</button></td></tr>`}).join("")}</tbody></table></div>`:`<div class="empty">Aucun lot ne correspond à ce filtre.</div>`;
 document.querySelectorAll("[data-download-batch]").forEach(button=>button.addEventListener("click",()=>downloadBatchCsv(button.dataset.downloadBatch,button)));
}
$("registryFilter").addEventListener("change",renderBatches);
window.Y7={state,toast,friendlyError,escapeHtml,entitlementIsValidForEvent};
initFirebase();
