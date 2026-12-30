
// Masque l'écran de lancement après le chargement de l'application.
(function(){
  const launchScreen=document.getElementById("launchScreen");
  if(!launchScreen)return;
  let hidden=false;
  const hideLaunchScreen=()=>{
    if(hidden)return;
    hidden=true;
    launchScreen.classList.add("is-hidden");
    window.setTimeout(()=>launchScreen.remove(),450);
  };
  window.addEventListener("load",()=>window.setTimeout(hideLaunchScreen,700),{once:true});
  window.setTimeout(hideLaunchScreen,5000);
})();
