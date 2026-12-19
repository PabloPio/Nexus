const test=require('node:test');
const assert=require('node:assert/strict');
const {validarTermo,escaparLike,idVenda,resultados}=require('../src/utils/busca');
const {criarRepositorioBusca,produtosSql,clientesSql,vendasSql,vendaIdSql}=require('../src/models/buscaRepositorio');
const {origemAutorizada}=require('../src/utils/origem');
test('limita busca a 2 a 80 caracteres e valida tipo',()=>{
  assert.equal(validarTermo('  PS4 '),'PS4');
  for(const x of [null,['ps4'],'a','a'.repeat(81),'a\nb',{}])assert.throws(()=>validarTermo(x),{status:400});
});
test('escapa caracteres de LIKE e reconhece id exato',()=>{
  assert.equal(escaparLike('a%_!'),'%a!%!_!!%');
  assert.equal(idVenda('#1'),1);
  assert.equal(idVenda('cliente'),null);
  assert.equal(idVenda('#0'),0);
  assert.equal(idVenda('#9999999999999999'),0);
});
test('busca intercala categorias e restringe resultados a 12',()=>{
  const p=Array.from({length:20},(_,id)=>({id:id+1,nome:'Produto '+id,quantidade:1}));
  const c=[{id:1,nome:'Ana'}],v=[{id:1,cliente:'Ana',tipo:'fiado',status:'ativa',saldo_devedor:'50.00'}];
  const r=resultados(p,c,v);
  assert.equal(r.length,12);assert.deepEqual(r.slice(0,3).map(x=>x.pagina),['Estoque','Clientes','Contas a receber']);
  assert.equal(r[2].termo,'#1');
  assert.equal(resultados([],[],[{...v[0],status:'cancelada'}])[0].pagina,'Vendas');
});
test('busca executa parâmetros SQL e LIMIT fixo, sem concatenar entrada do usuário',async()=>{
  const chamadas=[];const repo=criarRepositorioBusca({execute:async(sql,args)=>{chamadas.push([sql,args]);return [[]];}});
  const q="PS4%' OR 1=1 --";
  assert.deepEqual(await repo.buscar(q),[]);
  assert.equal(chamadas.length,3);
  for(const [sql,args] of chamadas){assert.ok(sql.endsWith('LIMIT 12'));assert.ok(!sql.includes(q));assert.deepEqual(args,[escaparLike(q)]);assert.match(sql,/ESCAPE '!'/);}
  assert.match(produtosSql,/ativo=TRUE/);
  assert.match(vendasSql,/estornos_pagamentos/);
});
test('consulta de venda por #ID é única e não aceita IDs fora do limite',async()=>{
  const chamadas=[];const repo=criarRepositorioBusca({execute:async(sql,args)=>{chamadas.push([sql,args]);return [[{id:2,cliente:'Ana',tipo:'avista',status:'ativa',saldo_devedor:'0'}]];}});
  assert.equal((await repo.buscar('#2'))[0].termo,'#2');
  assert.deepEqual(chamadas,[[vendaIdSql,[2]]]);
  assert.deepEqual(await repo.buscar('#999999999999'),[]);
  assert.equal(chamadas.length,1);
});
const base={metodo:'POST',frontend:'http://localhost:5173'};
test('origem permite frontend configurado em desenvolvimento',()=>{
  assert.equal(origemAutorizada({...base,origin:base.frontend,site:'same-site'}),true);
  assert.equal(origemAutorizada({...base,referer:base.frontend+'/pagina',site:'same-site'}),true);
  assert.equal(origemAutorizada(base),true);
});
test('origem bloqueia site externo, origin nula e referer inválido',()=>{
  for(const d of [{origin:'https://evil.example'},{origin:'null'},{referer:'not-url'},{site:'cross-site'},{site:'cross-site',origin:base.frontend},{site:'same-site'}])assert.equal(origemAutorizada({...base,...d}),false);
});
test('produção exige origem, referer ou contexto same-origin para alterações',()=>{
  const p={...base,frontend:'https://nexus.example',producao:true};
  assert.equal(origemAutorizada(p),false);
  assert.equal(origemAutorizada({...p,origin:p.frontend}),true);
  assert.equal(origemAutorizada({...p,site:'same-origin'}),true);
  assert.equal(origemAutorizada({...p,site:'same-site'}),false);
  for(const metodo of ['GET','HEAD','OPTIONS'])assert.equal(origemAutorizada({...p,metodo}),true);
});
