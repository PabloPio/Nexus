import {criarControlePwa} from './controle.mjs';

// Módulo importado na inicialização do React, inclusive antes do login.
// Não lê sessões, tokens, localStorage ou qualquer dado do Nexus.
export const pwa = criarControlePwa(window,navigator);

async function registrar(){
  if (!window.isSecureContext || !('serviceWorker' in navigator)) {
    pwa.informarWorker('indisponivel');
    return;
  }
  try{
    // BASE_URL do Vite preserva a instalação caso o app use um subdiretório.
    const base = new URL(import.meta.env.BASE_URL,window.location.href);
    const worker = new URL('nexus-sw.js',base);
    const registro = await navigator.serviceWorker.register(worker.href,{
      scope:base.href,
      updateViaCache:'none'
    });
    pwa.informarWorker(registro.active?'ativo':'registrado');
    navigator.serviceWorker.ready.then(r=>{
      if(r.scope===registro.scope) pwa.informarWorker('ativo');
    }).catch(()=>{});
  }catch{
    pwa.informarWorker('erro');
    console.warn('Nexus: não foi possível registrar o recurso de instalação. O sistema online continua disponível.');
  }
}

if(document.readyState==='complete') registrar();
else window.addEventListener('load',registrar,{once:true});

if(import.meta.hot){
  import.meta.hot.dispose(()=>{
    window.removeEventListener('load',registrar);
    pwa.destruir();
  });
}
