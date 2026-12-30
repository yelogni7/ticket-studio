import {collection,doc,getDoc,getDocs,query,where,writeBatch,updateDoc,serverTimestamp,Bytes} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js";
const $=i=>document.getElementById(i),cv=$("bCanvas"),x=cv.getContext("2d");
let id=null,status="draft",bg=null,bytes=null,zone,start=null,rows=[],sample=null;
const load=b=>new Promise((ok,ko)=>{const i=new Image(),u=URL.createObjectURL(b);i.onload=()=>{URL.revokeObjectURL(u);ok(i)};i.onerror=ko;i.src=u});
const link=i=>new URL("badge.html?campaign="+i,location.href.split(/[?#]/)[0]).href;
function draw(){if(!bg){cv.width=cv.height=0;return}cv.width=bg.width;cv.height=bg.height;x.drawImage(bg,0,0);
 const X=zone.x*cv.width,Y=zone.y*cv.height,W=zone.w*cv.width,H=zone.h*cv.height,s=$("bShape").value;x.beginPath();
 if(s==="circle")x.ellipse(X+W/2,Y+H/2,W/2,H/2,0,0,7);else if(s==="round"&&x.roundRect)x.roundRect(X,Y,W,H,Math.min(W,H)*.12);else x.rect(X,Y,W,H);
 if(!sample){x.fillStyle="rgba(255,121,46,.55)";x.fill();return}
 // Même calcul que la page publique : photo centrée, au zoom initial.
 const k=($("bFit").value==="contain"?Math.min:Math.max)(W/sample.width,H/sample.height)*Math.min(3,Math.max(1,Number($("bZoom").value)||1)),w=sample.width*k,ht=sample.height*k;
 x.save();x.clip();x.drawImage(sample,X+(W-w)/2,Y+(H-ht)/2,w,ht);x.restore()}
function reset(){sample=null;$("bTest").value="";id=null;status="draft";bg=bytes=null;zone={x:.25,y:.25,w:.5,h:.4};$("bName").value=$("bFile").value="";$("bShape").value="rect";$("bFit").value="cover";$("bZoom").value=1;draw()}
const point=e=>{const r=cv.getBoundingClientRect();return{x:Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)),y:Math.max(0,Math.min(1,(e.clientY-r.top)/r.height))}};
cv.onpointerdown=e=>{start=point(e);cv.setPointerCapture(e.pointerId)};cv.onpointerup=cv.onpointercancel=()=>start=null;
cv.onpointermove=e=>{if(!start)return;const p=point(e),w=Math.abs(p.x-start.x),h=Math.abs(p.y-start.y);if(w<.05||h<.05)return;zone={x:Math.min(p.x,start.x),y:Math.min(p.y,start.y),w,h};draw()};
cv.insertAdjacentHTML("beforebegin",'<div class="field"><label for="bTest">Photo d’essai (facultatif, non enregistrée)</label><input id="bTest" type="file" accept="image/*"></div>');
$("bTest").onchange=async e=>{const f=e.target.files[0];try{sample=f?await load(f):null;draw()}catch{window.Y7.toast("Image illisible.")}};
$("bShape").onchange=$("bFit").onchange=$("bZoom").oninput=draw;$("bNew").onclick=reset;
// Le visuel est compressé sous 700 Ko pour tenir dans un document Firestore.
$("bFile").onchange=async e=>{const f=e.target.files[0];if(!f)return;try{const img=await load(f);let side=1600,q=.92,blob;const c=document.createElement("canvas");
 do{const k=Math.min(1,side/Math.max(img.width,img.height));c.width=Math.round(img.width*k);c.height=Math.round(img.height*k);const g=c.getContext("2d");g.fillStyle="#fff";g.fillRect(0,0,c.width,c.height);g.drawImage(img,0,0,c.width,c.height);
  blob=await new Promise(r=>c.toBlob(r,"image/jpeg",q));if(q>.8)q-=.04;else side-=200}while(blob.size>700000);
 bytes=new Uint8Array(await blob.arrayBuffer());bg=await load(blob);draw()}catch{window.Y7.toast("Image illisible.")}};
async function save(publish){const {state,toast,friendlyError,entitlementIsValidForEvent}=window.Y7,eventId=$("bEvent").value,name=$("bName").value.trim();
 if(!eventId||!name||!bg){toast("Choisissez un événement, un nom et un visuel.");return}
 const next=publish?"published":status;
 if(next==="published"&&!entitlementIsValidForEvent(state.entitlement,eventId)){toast("Publication réservée à un événement avec un droit actif.");return}
 $("bSave").disabled=$("bPublish").disabled=true;
 try{const ref=id?doc(state.db,"badgeCampaigns",id):doc(collection(state.db,"badgeCampaigns")),b=writeBatch(state.db);
  const data={ownerUid:state.user.uid,eventId,eventName:state.events.find(e=>e.id===eventId)?.name||"",name,status:next,zone,shape:$("bShape").value,fit:$("bFit").value,zoom:Math.min(3,Math.max(1,Number($("bZoom").value)||1)),updatedAt:serverTimestamp()};
  b.set(ref,data,{merge:true});if(bytes)b.set(doc(ref,"assets","visual"),{image:Bytes.fromUint8Array(bytes)});await b.commit();
  id=ref.id;status=next;bytes=null;toast(next==="published"?"Campagne publiée.":"Campagne enregistrée.");await list()}
 catch(e){toast("Enregistrement impossible : "+friendlyError(e))}finally{$("bSave").disabled=$("bPublish").disabled=false}}
$("bSave").onclick=()=>save(false);$("bPublish").onclick=()=>save(true);
async function list(){const {state,escapeHtml:h,friendlyError}=window.Y7,box=$("bList");box.textContent="Chargement…";
 try{rows=(await getDocs(query(collection(state.db,"badgeCampaigns"),where("ownerUid","==",state.user.uid)))).docs.map(d=>({id:d.id,...d.data()}));
  const label={draft:"Brouillon",published:"Publiée",disabled:"Désactivée",archived:"Archivée"},btn=(a,i,t)=>`<button type="button" class="btn secondary small" data-a="${a}" data-i="${i}">${t}</button>`;
  box.innerHTML=rows.length?rows.map(r=>`<div class="agent-card"><b>${h(r.name)}</b><div class="muted">${h(r.eventName)} · ${label[r.status]}</div><div style="display:flex;gap:7px;flex-wrap:wrap;margin-top:8px">${btn("edit",r.id,"Modifier / voir")}${r.status==="published"?btn("copy",r.id,"Copier le lien")+btn("disabled",r.id,"Désactiver"):btn("published",r.id,"Publier")}${r.status!=="archived"?btn("archived",r.id,"Archiver"):""}</div></div>`).join(""):'<div class="empty">Aucune campagne.</div>'}
 catch(e){box.textContent="Impossible de charger les campagnes : "+friendlyError(e)}}
$("bList").onclick=async e=>{const b=e.target.closest("[data-a]");if(!b)return;const {state,toast,friendlyError}=window.Y7,{a,i}=b.dataset,r=rows.find(v=>v.id===i);
 try{if(a==="copy"){await navigator.clipboard.writeText(link(i));toast("Lien copié.");return}
  if(a==="edit"){const v=(await getDoc(doc(state.db,"badgeCampaigns",i,"assets","visual"))).data();reset();id=i;status=r.status;zone=r.zone;$("bEvent").value=r.eventId;$("bName").value=r.name;$("bShape").value=r.shape;$("bFit").value=r.fit;$("bZoom").value=r.zoom;bg=await load(new Blob([v.image.toUint8Array()]));draw();$("bName").scrollIntoView({behavior:"smooth"});return}
  await updateDoc(doc(state.db,"badgeCampaigns",i),{status:a,updatedAt:serverTimestamp()});if(id===i)status=a;await list()}
 catch(err){toast("Action impossible : "+friendlyError(err))}};
let owner=null;const page=$("page-badges");let open=false;
new MutationObserver(()=>{const now=page.classList.contains("active");if(now&&!open){const {state,escapeHtml:h}=window.Y7;if(owner!==state.user.uid){owner=state.user.uid;reset()}
 const cur=$("bEvent").value;$("bEvent").innerHTML=state.events.map(e=>`<option value="${e.id}">${h(e.name)}</option>`).join("");if(state.events.some(e=>e.id===cur))$("bEvent").value=cur;list()}open=now}).observe(page,{attributes:true,attributeFilter:["class"]});
