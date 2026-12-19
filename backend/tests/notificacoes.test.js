const test=require('node:test');
const assert=require('node:assert/strict');
const {estoqueEstado,fiadoEstado,metaEstado,reconciliar,evento,paginaValida}=require('../src/utils/notificacoes');
const {criarRepositorioNotificacoes,fiadosSql,eventosSql}=require('../src/models/notificacaoRepositorio');
const p=(q,min=2)=>({id:1,nome:'PS4 Slim',ativo:1,quantidade:q,estoque_minimo:min});
const v=(dias,saldo=100)=>({id:2,tipo:'fiado',status:'ativa',dias,saldo_devedor:saldo,cliente:'Ana',vencimento:'2026-12-20'});
test('estoque zero é crítico, mínimo é atenção e acima do mínimo não alerta',()=>{
  assert.equal(estoqueEstado(p(0)).nivel,'critico');
  assert.equal(estoqueEstado(p(2)).chave,'estoque:baixo:1');
  assert.equal(estoqueEstado(p(3)),null);
  assert.equal(estoqueEstado({...p(0),ativo:0}),null);
});
test('fiado considera saldo líquido, vencimento e situação',()=>{
  assert.equal(fiadoEstado(v(-1)).chave,'fiado:atrasado:2');
  assert.equal(fiadoEstado(v(0)).chave,'fiado:hoje:2');
  assert.equal(fiadoEstado(v(7)).chave,'fiado:proximo:2');
  assert.equal(fiadoEstado(v(8)),null);
  assert.equal(fiadoEstado(v(0,0)),null);
  assert.equal(fiadoEstado({...v(0),status:'cancelada'}),null);
  assert.equal(fiadoEstado({...v(null)}),null);
  assert.match(fiadoEstado(v(3,25)).mensagem,/25,00/);
  assert.match(fiadosSql,/SUM\(p.valor-COALESCE\(e.valor,0\)\)/);
});
test('meta respeita vigência, arquivo e atingimento',()=>{
  const m={id:3,titulo:'Meta',tipo:'unidades',atual:4,valor_meta:4,vigente:true,atingida:true,arquivada:false};
  assert.equal(metaEstado(m).chave,'meta:atingida:3');
  for(const delta of [{vigente:false},{atingida:false},{arquivada:true}])assert.equal(metaEstado({...m,...delta}),null);
});
test('mesma condição não duplica e atualização preserva ID',()=>{
  const a=estoqueEstado(p(1)),antigo={...a,id:20,lida_em:'x'};
  assert.deepEqual(reconciliar([antigo],[a]),{abrir:[],atualizar:[],resolver:[]});
  const plano=reconciliar([antigo],[estoqueEstado(p(2))]);
  assert.equal(plano.atualizar[0].id,20);
  assert.equal(plano.abrir.length,0);
});
test('transição resolve alerta anterior e abre condição nova; retorno é novo ciclo',()=>{
  const a={...estoqueEstado(p(1)),id:20};
  const plano=reconciliar([a],[estoqueEstado(p(0))]);
  assert.deepEqual(plano.resolver,[20]);
  assert.equal(plano.abrir[0].chave,'estoque:zero:1');
  assert.deepEqual(reconciliar([a],[]).resolver,[20]);
  assert.equal(reconciliar([],[estoqueEstado(p(1))]).abrir.length,1);
});
test('todos os eventos têm destino e valor',()=>{
  for(const tipo of ['venda','pagamento','cancelamento','estorno_pagamento','estorno_receita','estorno_despesa']){
    const a=evento({chave:'teste:'+tipo,tipo,referencia_id:1,valor:100,tipo_venda:'fiado'});
    assert.ok(a.destino);assert.match(a.mensagem,/100,00/);assert.equal(a.referencia_id,1);
  }
  assert.throws(()=>evento({tipo:'invalido'}));
  assert.match(eventosSql,/n.usuario_id=\?/);
  assert.match(eventosSql,/cfg.instalado_em/);
});
test('paginação valida filtros e limites',()=>{
  assert.deepEqual(paginaValida({}),{filtro:'todas',categoria:'todas',limite:30,offset:0});
  assert.equal(paginaValida({filtro:'ativas',categoria:'estoque',limite:'100',offset:'30'}).offset,30);
  for(const q of [{limite:101},{offset:-1},{filtro:'DROP'},{categoria:'x'},{offset:'0 OR 1=1'}])assert.throws(()=>paginaValida(q));
});
function simular({erro=false,ativos=[],eventos=[]}={}){
  const chamadas=[];
  const c={
    query:async(sql)=>{chamadas.push([sql]);if(sql.includes('FROM produtos'))return [[p(0)]];if(sql.includes('WITH pagos'))return [[]];return [[]];},
    execute:async(sql,args)=>{
      chamadas.push([sql,args]);
      if(erro&&sql.includes('FOR UPDATE'))throw Error('falhou');
      if(sql.includes('SELECT usuario_id'))return [[{usuario_id:7}]];
      if(sql.includes('SELECT id,chave'))return [ativos];
      if(sql.includes('MAX(ciclo)'))return [[{ciclo:2}]];
      if(sql.includes('WITH eventos'))return [eventos];
      return [{affectedRows:1}];
    },
    beginTransaction:async()=>chamadas.push(['begin']),commit:async()=>chamadas.push(['commit']),
    rollback:async()=>chamadas.push(['rollback']),release:()=>chamadas.push(['release'])
  };
  const pool={getConnection:async()=>c,execute:async(sql,args)=>{chamadas.push([sql,args]);return [{affectedRows:1}];}};
  return {chamadas,repo:criarRepositorioNotificacoes(pool,{consultarMetas:async()=>[]})};
}
test('sincronização trava pelo usuário, cria ciclo e evento e confirma transação',async()=>{
  const ev={chave:'venda:1',tipo:'venda',referencia_id:1,valor:100,tipo_venda:'avista',ocorreu_em:'2026-12-19 10:00:00'};
  const {repo,chamadas}=simular({eventos:[ev]});
  const r=await repo.sincronizar(7);
  assert.equal(r.novas,2);
  assert.deepEqual(chamadas.find(([sql])=>sql.includes('SELECT usuario_id'))[1],[7]);
  const inserts=chamadas.filter(([sql])=>sql.includes('INSERT INTO notificacoes_nexus'));
  assert.deepEqual(inserts[0][1].slice(0,3),[7,'estoque:zero:1',2]);
  assert.deepEqual(inserts[1][1].slice(0,2),[7,'venda:1']);
  assert.deepEqual(chamadas.slice(-2).map(x=>x[0]),['commit','release']);
});
test('sincronização não cria outra notificação de alerta ativo',async()=>{
  const {repo,chamadas}=simular({ativos:[{...estoqueEstado(p(0)),id:1}]});
  assert.equal((await repo.sincronizar(7)).novas,0);
  assert.equal(chamadas.filter(([sql])=>sql.includes('INSERT INTO notificacoes_nexus')).length,0);
});
test('falhas desfazem transação e liberam conexão',async()=>{
  const {repo,chamadas}=simular({erro:true});
  await assert.rejects(repo.sincronizar(7));
  assert.deepEqual(chamadas.slice(-2).map(x=>x[0]),['rollback','release']);
});
test('marcação de leitura restringe usuário e corte máximo',async()=>{
  const {repo,chamadas}=simular();
  await repo.marcarLida(7,10);
  await repo.marcarTodas(7,30);
  assert.match(chamadas[0][0],/WHERE usuario_id=\? AND id=\?/);
  assert.deepEqual(chamadas[0][1],[7,10]);
  assert.match(chamadas[1][0],/id<=\? AND lida_em IS NULL/);
  assert.deepEqual(chamadas[1][1],[7,30]);
});
