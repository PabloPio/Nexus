/* Nexus PWA — sempre online, sem armazenamento de dados em Cache Storage.
   O backend continua sendo a única fonte de dados. Este worker intercepta
   APENAS navegação GET para a entrada do frontend; nenhuma rota da API,
   upload, foto, autenticação, consulta ou operação é interceptada. */
'use strict';

const raiz = new URL(self.registration.scope);
const entradaHtml = new URL('index.html', raiz);

const offlineHtml = `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#2858ef"><title>Nexus — Sem conexão</title>
<style>
*{box-sizing:border-box}
body{margin:0;min-height:100vh;min-height:100dvh;padding:18px;display:grid;place-items:center;
font-family:system-ui,-apple-system,sans-serif;background:#eef1ff;color:#142445;}
main{width:100%;max-width:390px;padding:30px 26px;border-radius:24px;background:#fff;
border:1px solid #dce4fa;box-shadow:0 18px 54px #1e3d8618;text-align:center}
.brand{width:65px;height:65px;display:grid;place-items:center;margin:0 auto 20px;color:white;
background:linear-gradient(145deg,#5685ff,#2545e5);border-radius:20px;font-size:38px;font-weight:800}
h1{font-size:25px;letter-spacing:-.5px;margin:0 0 12px}
p{font-size:14px;color:#586989;line-height:1.6;margin:12px 0 22px}
a{display:flex;min-height:48px;justify-content:center;align-items:center;gap:8px;background:#2858ef;
color:white;text-decoration:none;font-weight:650;border-radius:12px;padding:12px 18px}
a:focus-visible{outline:3px solid #2348de;outline-offset:4px}
small{display:block;font-size:12px;color:#64748b;line-height:1.5;margin-top:18px}
</style></head>
<body><main><div class="brand" aria-hidden="true">N</div>
<h1>Sem conexão</h1>
<p>Não foi possível abrir o Nexus. Confira sua conexão e se o servidor está disponível.</p>
<a href="./">Tentar novamente</a>
<small>Os dados financeiros não são armazenados neste modo. Nenhuma operação é enviada em segundo plano.</small>
</main></body></html>`;

self.addEventListener('activate', event => {
  // Apenas assume o controle após a ativação natural do worker.
  // Não força skipWaiting nem recarrega páginas com formulários abertos.
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || req.mode !== 'navigate') return;
  const url = new URL(req.url);
  if (url.origin !== raiz.origin) return;
  if (url.pathname !== raiz.pathname && url.pathname !== entradaHtml.pathname) return;

  // Não grava nem lê Cache Storage. A navegação recebe a versão do servidor;
  // em erro de rede, retorna somente esta tela genérica, sem dados do usuário.
  event.respondWith(
    fetch(req, {cache: 'no-store'}).catch(() => new Response(offlineHtml, {
      status: 503,
      statusText: 'Service Unavailable',
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
        'X-Content-Type-Options': 'nosniff'
      }
    }))
  );
});
