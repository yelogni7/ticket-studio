
// Enregistrement PWA : le périmètre relatif fonctionne aussi sur GitHub Pages.
if ("serviceWorker" in navigator && location.protocol === "https:") {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./service-worker.js", { scope: "./" })
      .catch(error => console.warn("Service worker non enregistré :", error));
  });
}
