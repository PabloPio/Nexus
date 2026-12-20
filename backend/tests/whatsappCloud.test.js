const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createHmac}=require('node:crypto');
const u=require('../src/utils/whatsappCloud');
const {enviarTemplate}=require('../src/services/whatsappCloudApi');
const {criarMotor}=require('../src/services/whatsappCloudMotor');
const {criarRepositorio}=require('../src/models/whatsappCloudRepositorio');

const dia='2026-12-20',cliente={id:1,nome:'João',numero:'5521999999999'},agora=()=>new Date('2026-12-20T14:00:00Z');
const detalhe={venda:{id:5,cliente_id:1,status:'ativa',tipo:'fiado',total:'1300.00',saldo_devedor:'800.00',vencimento:dia},pagamentos:[{id:9,valor:'500.00',estorno_id:null}]};
const config={pronta:true,phoneId:'123',templates:{venda:'nexus_venda',pagamento:'nexus_pagamento',lembrete:'nexus_lembrete'},limite:25,versao:'v25.0',token:'fake'};
const evento={chave:'lembrete:5:'+dia+':'+dia,cliente_id:1,venda_id:5,tipo:'lembrete'};
test('normaliza número brasileiro, rejeita inválidos/estrangeiros',()=>{
    assert.equal(u.telefoneBR('+55 (21) 99999-9999'),cliente.numero);
    for(const v of ['+1 5559999999','(00) 99999-9999','219999999','21999999999 ramal 2',null])assert.equal(u.telefoneBR(v),null);
});
test('assinatura usa bytes originais e rejeita segredo/corpo/header falso',()=>{
    const raw=Buffer.from('{"a":1}'),secret='secret';
    const h='sha256='+createHmac('sha256',secret).update(raw).digest('hex');
    assert.equal(u.assinatura(raw,h,secret),true);
    assert.equal(u.assinatura(Buffer.from('{"a": 1}'),h,secret),false);
    assert.equal(u.assinatura(raw,h,'outro'),false);
    for(const v of [undefined,'sha256=abc',{},[h]])assert.equal(u.assinatura(raw,v,secret),false);
});
test('configuração falha fechada, segredos jamais retornados pelo painel, limite validado',()=>{
    assert.equal(u.configuracao({}).pronta,false);
    const env={WA_ENABLED:'true',WA_GRAPH_VERSION:'v25.0',WA_PHONE_NUMBER_ID:'1',WA_ACCESS_TOKEN:'test',
        WA_APP_SECRET:'a'.repeat(32),WA_VERIFY_TOKEN:'b'.repeat(32),WA_JOB_TOKEN:'c'.repeat(32),WA_TEMPLATE_LEMBRETE:'nexus_lembrete',WA_MAX_DIA:'10000'};
    assert.equal(u.configuracao(env).pronta,true);assert.equal(u.configuracao(env).limite,25);
    assert.equal(u.configuracao({...env,WA_ENABLED:'false'}).pronta,false);
    assert.equal(u.configuracao({...env,WA_JOB_TOKEN:'abc'}).pronta,false);
    assert.equal(u.configuracao({...env,WA_GRAPH_VERSION:'../x'}).pronta,false);
});
test('datas e horários usam Brasília, não UTC do Render',()=>{
    assert.equal(u.diaBrasil(new Date('2026-12-20T02:59:59Z')),'2026-12-19');
    assert.equal(u.horaBrasil(new Date('2026-12-20T12:00:00Z')),9);
    assert.equal(u.somarDias('2026-12-31',3),'2027-01-03');
});
test('lembrete respeita dias exatos, valor líquido e venda ativa',()=>{
    const p=u.montarParametros('lembrete',detalhe,cliente,null,dia);
    assert.match(p[2],/800,00/);assert.equal(p[3],'20/12/2026');
    for(const v of [{status:'cancelada'},{tipo:'avista'},{saldo_devedor:'0.00'},{vencimento:'2026-12-21'},{cliente_id:2}])
        assert.equal(u.montarParametros('lembrete',{...detalhe,venda:{...detalhe.venda,...v}},cliente,null,dia),null);
});
test('confirma pagamento registrado, nunca estornado e sem divulgar custos/lucro',()=>{
    const p=u.montarParametros('pagamento',detalhe,cliente,9,dia);
    assert.equal(p.length,4);assert.match(p[2],/500,00/);assert.match(p[3],/800,00/);
    assert.equal(u.montarParametros('pagamento',detalhe,cliente,999,dia),null);
    assert.equal(u.montarParametros('pagamento',{...detalhe,pagamentos:[{id:9,valor:500,estorno_id:1}]},cliente,9,dia),null);
});
test('status não regride com webhooks fora de ordem',()=>{
    assert.equal(u.proximoEstado('lido','enviado'),'lido');
    assert.equal(u.proximoEstado('entregue','falhou'),'entregue');
    assert.equal(u.proximoEstado('incerto','entregue'),'entregue');
    assert.equal(u.proximoEstado('falhou','enviado'),'falhou');
    assert.equal(u.proximoEstado('falhou','lido'),'lido');
});
test('opt-out explícito não interpreta texto normal como revogação',()=>{
    for(const s of ['PARAR',' sair ','Não quero receber mais mensagens!','STOP'])assert.equal(u.optOut(s),true);
    assert.equal(u.optOut('Quero pagar amanhã'),false);
});
test('envia somente template oficial com destinatário e chave rastreável',async()=>{
    let chamada;
    const r=await enviarTemplate(config,{...evento,telefone:cliente.numero,parametros:['João','5','R$ 800,00','20/12/2026']},async(url,opts)=>{
        chamada={url,opts};return {ok:true,status:200,json:async()=>({messages:[{id:'wamid.test'}]})};
    });
    assert.equal(chamada.url,'https://graph.facebook.com/v25.0/123/messages');
    assert.equal(chamada.opts.headers.Authorization,'Bearer fake');
    const p=JSON.parse(chamada.opts.body);
    assert.equal(p.template.name,'nexus_lembrete');assert.equal(p.biz_opaque_callback_data,evento.chave);assert.equal(p.to,cliente.numero);
    assert.deepEqual(r,{estado:'aceito',id:'wamid.test'});
});
test('timeout, 429 ou 5xx são incertos; rejeição definitiva vira falha',async()=>{
    const e={...evento,telefone:cliente.numero,parametros:['a','b','c','d']};let n=0;
    const r=await enviarTemplate(config,e,async()=>{n++;throw Error('rede');});
    assert.equal(r.estado,'incerto');assert.equal(n,1);
    for(const status of [429,500,408])assert.equal((await enviarTemplate(config,e,async()=>({ok:false,status,json:async()=>({})}))).estado,'incerto');
    assert.equal((await enviarTemplate(config,e,async()=>({ok:false,status:400,json:async()=>({error:{code:132000}})}))).estado,'falhou');
});
function simulacao(overrides={}){
    const reservas=new Set(),envios=[],resultados=[],entradas=[],status=[];let libera=0;
    const repo={adquirir:async()=>'token',liberar:async()=>{libera++},vigencia:async()=>true,limparAntigos:async()=>{},
        candidatos:async()=>[evento,evento],clienteAutorizado:async()=>cliente,reservar:async e=>{if(reservas.has(e.chave))return false;reservas.add(e.chave);return true;},
        registrarResultado:async(chave,r)=>resultados.push({chave,...r}),entrada:async e=>entradas.push(e),webhookStatus:async s=>status.push(s),...overrides};
    const motor=criarMotor({repo,config,agora,comercial:{detalheVenda:async()=>detalhe},enviar:async(c,e)=>{envios.push(e);return {estado:'aceito',id:'wamid.x'};}});
    return {motor,envios,resultados,entradas,status,liberacoes:()=>libera,repo};
}
test('reserva idempotente impede duplicidade entre lotes',async()=>{
    const s=simulacao();await s.motor.processar();await s.motor.processar();
    assert.equal(s.envios.length,1);assert.equal(s.resultados.length,1);assert.equal(s.liberacoes(),2);
});
test('consentimento ausente não envia; opt-out/telefone alterado durante preparo também não envia',async()=>{
    const s=simulacao({clienteAutorizado:async()=>null});await s.motor.processar();assert.equal(s.envios.length,0);
    let n=0;const t=simulacao({clienteAutorizado:async()=>++n===1?cliente:null});
    await t.motor.processar();assert.equal(t.envios.length,0);assert.equal(t.resultados[0].erro,'DADOS_ALTERADOS');
});
test('pausa, janela noturna e limite do lote',async()=>{
    const s=simulacao({adquirir:async()=>null});assert.equal((await s.motor.processar()).estado,'pausado_ou_ocupado');
    const t=criarMotor({repo:{},comercial:{},config,agora:()=>new Date('2026-12-20T04:00:00Z')});
    assert.equal((await t.processar()).estado,'fora_do_horario');
    const z=simulacao({candidatos:async()=>Array.from({length:40},(_,i)=>({...evento,chave:'teste:'+i}))});
    assert.equal((await z.motor.processar()).tentativas,10);
});
test('webhook valida conta/número, extrai status e pedido de cancelamento sem baixar anexos',async()=>{
    const s=simulacao();
    const value={metadata:{phone_number_id:'123'},statuses:[{id:'wamid.x',recipient_id:cliente.numero,status:'delivered',biz_opaque_callback_data:evento.chave}],
        messages:[{id:'wamid.in',from:cliente.numero,timestamp:String(Math.floor(agora().getTime()/1000)),text:{body:'PARAR'}}]};
    const p=v=>({object:'whatsapp_business_account',entry:[{changes:[{field:'messages',value:v}]}]});
    await s.motor.receber(p({...value,metadata:{phone_number_id:'999'}}));assert.equal(s.status.length,0);
    await s.motor.receber(p(value));assert.equal(s.status[0].status,'delivered');assert.equal(s.entradas[0].revogar,true);
});
test('SQL de reserva é parametrizado, aplica lease, teto diário e teto de lembretes',async()=>{
    const chamadas=[];const repo=criarRepositorio({execute:async(sql,p)=>{chamadas.push({sql,p});return [{affectedRows:1}];}});
    assert.equal(await repo.reservar(evento,cliente.numero,dia,25,'token'),true);
    const {sql,p}=chamadas[0];assert.equal((sql.match(/\?/g)||[]).length,p.length);
    assert.match(sql,/lease_token=\?/);assert.match(sql,/a\.ativo=1/);assert.match(sql,/COUNT\(\*\)/);
    assert.match(sql,/NOT EXISTS/);assert.equal(p.includes(25),true);
});
test('queries de candidatos têm todos os parâmetros preenchidos',async()=>{
    const chamadas=[];const repo=criarRepositorio({execute:async(sql,p)=>{chamadas.push({sql,p});return [[]];}});
    assert.deepEqual(await repo.candidatos(dia,config.templates),[]);
    assert.equal(chamadas.length,3);
    for(const {sql,p} of chamadas)assert.equal((sql.match(/\?/g)||[]).length,p.length);
});
