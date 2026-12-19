// Controlador independente do React, para capturar beforeinstallprompt
// antes de o usuário abrir Configurações e permitir testes automatizados.
export function criarControlePwa(janela, navegador) {
  const modo = janela.matchMedia('(display-mode: standalone)');
  const assinantes = new Set();
  let eventoInstalacao = null;
  let snapshot = Object.freeze({
    seguro: janela.isSecureContext === true,
    standalone: modo.matches || navegador.standalone === true,
    disponivel: false,
    instalado: false,
    solicitando: false,
    worker: 'aguardando',
    rede: navegador.onLine === false ? 'offline' : 'online'
  });
  function alterar(patch) {
    snapshot = Object.freeze({...snapshot,...patch});
    for (const fn of assinantes) fn();
  }
  function guardar(evento) {
    evento.preventDefault();
    if (snapshot.standalone || snapshot.instalado) return;
    eventoInstalacao = evento;
    alterar({disponivel:true});
  }
  function instalado() {
    eventoInstalacao = null;
    alterar({instalado:true,disponivel:false,solicitando:false});
  }
  function modoMudou() {
    alterar({standalone:modo.matches || navegador.standalone === true});
  }
  function caiu() { alterar({rede:'offline'}); }
  function voltou() { alterar({rede:'reconectado'}); }
  janela.addEventListener('beforeinstallprompt',guardar);
  janela.addEventListener('appinstalled',instalado);
  janela.addEventListener('offline',caiu);
  janela.addEventListener('online',voltou);
  if (modo.addEventListener) modo.addEventListener('change',modoMudou);
  else modo.addListener(modoMudou);

  return {
    getSnapshot: () => snapshot,
    subscribe(fn) {
      assinantes.add(fn);
      return () => assinantes.delete(fn);
    },
    informarWorker(worker) { alterar({worker}); },
    confirmarReconexao() { if (snapshot.rede==='reconectado') alterar({rede:'online'}); },
    async instalar() {
      if (!eventoInstalacao || snapshot.solicitando || snapshot.standalone || snapshot.instalado) return 'indisponivel';
      const evento = eventoInstalacao;
      // O mesmo evento só pode ser usado uma vez; nenhum prompt automático.
      eventoInstalacao = null;
      alterar({disponivel:false,solicitando:true});
      try {
        const resultado = await evento.prompt();
        const escolha = resultado?.outcome ? resultado : await evento.userChoice;
        return escolha?.outcome === 'accepted' ? 'aceito' : 'cancelado';
      } catch {
        return 'erro';
      } finally {
        alterar({solicitando:false});
      }
    },
    destruir() {
      janela.removeEventListener('beforeinstallprompt',guardar);
      janela.removeEventListener('appinstalled',instalado);
      janela.removeEventListener('offline',caiu);
      janela.removeEventListener('online',voltou);
      if (modo.removeEventListener) modo.removeEventListener('change',modoMudou);
      else modo.removeListener(modoMudou);
      assinantes.clear();
      eventoInstalacao=null;
    }
  };
}
