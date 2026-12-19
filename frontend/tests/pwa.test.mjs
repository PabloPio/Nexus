import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {criarControlePwa} from '../src/pwa/controle.mjs';

function navegadorFalso({seguro=true,online=true,standalone=false}={}){
  const janela = new EventTarget();
  const modo = new EventTarget();
  modo.matches=standalone;
  janela.matchMedia=()=>modo;
  janela.isSecureContext=seguro;
  const nav={onLine:online};
  return {janela,nav,modo,controle:criarControlePwa(janela,nav)};
}
function eventoPrompt(prompt){
  const evento=new Event('beforeinstallprompt',{cancelable:true});
  evento.prompt=prompt;
  evento.userChoice=Promise.resolve({outcome:'accepted'});
  return evento;
}

test('captura prompt antes da tela de configurações e aciona apenas no clique',async()=>{
  const {janela,controle}=navegadorFalso();let chamadas=0,alteracoes=0;
  const sair=controle.subscribe(()=>alteracoes++);
  const evento=eventoPrompt(async()=>{chamadas++;return {outcome:'accepted'};});
  janela.dispatchEvent(evento);
  assert.equal(evento.defaultPrevented,true);
  assert.equal(chamadas,0);
  assert.equal(controle.getSnapshot().disponivel,true);
  assert.equal(await controle.instalar(),'aceito');
  assert.equal(chamadas,1);
  assert.equal(controle.getSnapshot().disponivel,false);
  assert.equal(controle.getSnapshot().instalado,false);
  assert.equal(await controle.instalar(),'indisponivel');
  janela.dispatchEvent(new Event('appinstalled'));
  assert.equal(controle.getSnapshot().instalado,true);
  assert.ok(alteracoes>=4);sair();controle.destruir();
});

test('recusa e falha do prompt não bloqueiam o Nexus',async()=>{
  const {janela,controle}=navegadorFalso();
  janela.dispatchEvent(eventoPrompt(async()=>({outcome:'dismissed'})));
  assert.equal(await controle.instalar(),'cancelado');
  assert.equal(controle.getSnapshot().solicitando,false);
  janela.dispatchEvent(eventoPrompt(async()=>{throw Error('teste');}));
  assert.equal(await controle.instalar(),'erro');
  assert.equal(controle.getSnapshot().instalado,false);
  controle.destruir();
});

test('identifica modo aplicativo e endereço não seguro',async()=>{
  const {janela,controle}=navegadorFalso({standalone:true,seguro:false});
  assert.equal(controle.getSnapshot().standalone,true);
  assert.equal(controle.getSnapshot().seguro,false);
  janela.dispatchEvent(eventoPrompt(async()=>{throw Error('não deveria pedir');}));
  assert.equal(await controle.instalar(),'indisponivel');
  controle.destruir();
});

test('reconexão informa atualização sem enviar operações',()=>{
  const {janela,controle}=navegadorFalso({online:false});
  assert.equal(controle.getSnapshot().rede,'offline');
  janela.dispatchEvent(new Event('online'));
  assert.equal(controle.getSnapshot().rede,'reconectado');
  controle.confirmarReconexao();
  assert.equal(controle.getSnapshot().rede,'online');
  janela.dispatchEvent(new Event('offline'));
  controle.confirmarReconexao();
  assert.equal(controle.getSnapshot().rede,'offline');
  controle.destruir();
});

const sw=fs.readFileSync(new URL('../public/nexus-sw.js',import.meta.url),'utf8');
function montarWorker(scope='https://nexus.example/',responder=async()=>new Response('app')){
  const eventos={};const chamadas=[];
  let claimed=0;
  const self={
    registration:{scope},
    clients:{claim(){claimed++;return Promise.resolve();}},
    addEventListener(nome,fn){eventos[nome]=fn;}
  };
  vm.runInNewContext(sw,{
    self,URL,Response,
    // Não existe Cache Storage disponível nesta simulação. Qualquer acesso
    // de cache falharia imediatamente.
    fetch(req,opts){chamadas.push({req,opts});return responder(req,opts);}
  },{filename:'nexus-sw.js'});
  function request(url,{method='GET',mode='navigate'}={}){
    let resposta;
    eventos.fetch({request:{url,method,mode},respondWith(p){resposta=p;}});
    return resposta;
  }
  return {eventos,chamadas,request,claimed:()=>claimed};
}

test('worker usa rede no documento e não salva resposta',async()=>{
  const w=montarWorker();
  assert.equal(await (await w.request('https://nexus.example/')).text(),'app');
  assert.equal(w.chamadas[0].opts.cache,'no-store');
  assert.equal(await (await w.request('https://nexus.example/index.html')).text(),'app');
  assert.equal(w.chamadas.length,2);
});

test('worker ignora rotas privadas, arquivos, uploads e mutações',()=>{
  const w=montarWorker();
  for(const url of ['https://nexus.example/api/auth/me','https://nexus.example/api/relatorios',
    'https://nexus.example/api/produtos/1/foto','https://nexus.example/assets/app.js',
    'https://api.example/api/comercial/vendas','https://nexus.example/qualquer-rota']){
    assert.equal(w.request(url),undefined);
  }
  assert.equal(w.request('https://nexus.example/',{method:'POST'}),undefined);
  assert.equal(w.request('https://nexus.example/',{mode:'cors'}),undefined);
  assert.equal(w.chamadas.length,0);
});

test('offline devolve tela genérica 503 e não faz segunda tentativa ou leitura de cache',async()=>{
  const w=montarWorker('https://nexus.example/',async()=>{throw Error('offline');});
  const r=await w.request('https://nexus.example/');
  assert.equal(r.status,503);
  assert.equal(r.headers.get('cache-control'),'no-store');
  assert.ok(r.headers.get('content-security-policy').includes("default-src 'none'"));
  const html=await r.text();
  assert.match(html,/Sem conexão/);
  assert.match(html,/Tentar novamente/);
  assert.doesNotMatch(html,/api\/auth|localStorage|indexedDB|<script/i);
  assert.equal(w.chamadas.length,1);
});

test('erros HTTP do servidor são preservados, sem mascarar a autenticação',async()=>{
  const w=montarWorker('https://nexus.example/',async()=>new Response('original',{status:401}));
  const r=await w.request('https://nexus.example/');
  assert.equal(r.status,401);
  assert.equal(await r.text(),'original');
});

test('worker respeita escopo de subpasta e ativa sem recarregar janelas',async()=>{
  const w=montarWorker('https://example.test/nexus/');
  assert.equal(w.request('https://example.test/'),undefined);
  assert.equal(w.request('https://example.test/nexus/api/auth/me'),undefined);
  assert.equal(await (await w.request('https://example.test/nexus/')).text(),'app');
  let tarefa;
  w.eventos.activate({waitUntil(p){tarefa=p;}});
  await tarefa;
  assert.equal(w.claimed(),1);
  assert.equal(w.eventos.install,undefined);
});

test('manifesto relativo ao escopo e ícones PNG nas dimensões declaradas',()=>{
  const manifesto=JSON.parse(fs.readFileSync(new URL('../public/nexus.webmanifest',import.meta.url),'utf8'));
  assert.equal(manifesto.short_name,'Nexus');
  assert.equal(manifesto.display,'standalone');
  assert.equal(manifesto.scope,'./');
  assert.equal(manifesto.start_url,'./');
  assert.equal(manifesto.id,'./');
  assert.equal(manifesto.prefer_related_applications,false);
  for(const icon of manifesto.icons){
    const buf=fs.readFileSync(new URL('../public/'+icon.src,import.meta.url));
    assert.equal(buf.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
    const [w,h]=icon.sizes.split('x').map(Number);
    assert.equal(buf.readUInt32BE(16),w);
    assert.equal(buf.readUInt32BE(20),h);
  }
  assert.ok(manifesto.icons.some(i=>i.purpose==='maskable'&&i.sizes==='512x512'));
  for(const [file,n] of [['apple-touch-icon.png',180],['favicon-48.png',48]]){
    const buf=fs.readFileSync(new URL('../public/nexus-icons/'+file,import.meta.url));
    assert.equal(buf.readUInt32BE(16),n);assert.equal(buf.readUInt32BE(20),n);
  }
});
