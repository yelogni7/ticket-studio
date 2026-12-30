// Refuse l’affichage dans le cadre d’un autre site.
if(window.top!==window.self){document.documentElement.innerHTML="";throw new Error("Affichage en cadre refusé")}
import {initializeAppCheck,ReCaptchaEnterpriseProvider} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-app-check.js";
import {initializeApp} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-app.js";
import {getFirestore,doc,getDoc} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js";
const app=initializeApp({apiKey:"AIzaSyCdKXjs4xm2XEelSxukfA1MlsAOXh4wVrQ",projectId:"yelogni7-ticket-studio",appId:"1:486778432615:web:b579f4e97204f1a144f8c2"});
initializeAppCheck(app,{provider:new ReCaptchaEnterpriseProvider("6Lf4ClUuAAAAAGDi3fsnsnS352VE8-Yv3xiuh_8C"),isTokenAutoRefreshEnabled:true});
const db=getFirestore(app);
const $=i=>document.getElementById(i),cv=$("cv"),x=cv.getContext("2d");let c,bg,photo,dx=0,dy=0,last;
const load=b=>new Promise((ok,ko)=>{const i=new Image(),u=URL.createObjectURL(b);i.onload=()=>{URL.revokeObjectURL(u);ok(i)};i.onerror=ko;i.src=u});
function draw(){x.drawImage(bg,0,0,cv.width,cv.height);const z=c.zone,X=z.x*cv.width,Y=z.y*cv.height,W=z.w*cv.width,H=z.h*cv.height;if(!photo)return;
 x.save();x.beginPath();if(c.shape==="circle")x.ellipse(X+W/2,Y+H/2,W/2,H/2,0,0,7);else if(c.shape==="round"&&x.roundRect)x.roundRect(X,Y,W,H,Math.min(W,H)*.12);else x.rect(X,Y,W,H);x.clip();
 const k=(c.fit==="contain"?Math.min:Math.max)(W/photo.width,H/photo.height)*$("zoom").value,w=photo.width*k,h=photo.height*k,mx=Math.abs(w-W)/2,my=Math.abs(h-H)/2;
 dx=Math.max(-mx,Math.min(mx,dx));dy=Math.max(-my,Math.min(my,dy));x.drawImage(photo,X+(W-w)/2+dx,Y+(H-h)/2+dy,w,h);x.restore()}
cv.onpointerdown=e=>{last=e;cv.setPointerCapture(e.pointerId)};cv.onpointerup=cv.onpointercancel=()=>last=null;
cv.onpointermove=e=>{if(!last||!photo)return;const k=cv.width/cv.clientWidth;dx+=(e.clientX-last.clientX)*k;dy+=(e.clientY-last.clientY)*k;last=e;draw()};
$("zoom").oninput=()=>photo&&draw();
$("file").onchange=async e=>{const f=e.target.files[0];if(!f)return;if(!f.type.startsWith("image/")||f.size>15*1024*1024){alert("Choisissez une photo de 15 Mo maximum.");return}try{photo=await load(f);dx=dy=0;$("zoom").value=c.zoom||1;$("dl").disabled=false;draw()}catch{alert("Cette image ne peut pas être lue. Essayez une photo JPEG ou PNG.")}};
$("dl").onclick=()=>cv.toBlob(b=>{const a=document.createElement("a");a.href=URL.createObjectURL(b);a.download="mon-badge-j-y-serai.jpg";document.body.append(a);a.click();a.remove()},"image/jpeg",.95);
try{const id=new URLSearchParams(location.search).get("campaign");c=(await getDoc(doc(db,"badgeCampaigns",id))).data();
 bg=await load(new Blob([(await getDoc(doc(db,"badgeCampaigns",id,"assets","visual"))).data().image.toUint8Array()]));
 cv.width=bg.width;cv.height=bg.height;$("title").textContent=c.name;$("msg").textContent=c.eventName;$("tool").hidden=false;draw()}
catch(e){console.error(e);$("msg").textContent="Ce lien n’est pas disponible. Vérifiez votre connexion ou contactez l’organisateur."}
