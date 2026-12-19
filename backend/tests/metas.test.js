const test=require('node:test');
const assert=require('node:assert/strict');
const {metaValida,validarCriacao,validarVersao,progresso}=require('../src/utils/metas');
const {criarRepositorioMetas,listarMetas,consultaMetas}=require('../src/models/metaRepositorio');
const base={titulo:' Meta de dezembro ',tipo:'faturamento',valor_meta:'5000.00',data_inicio:'2026-12-01',data_fim:'2026-12-31',chave:'12345678-1234-1234-1234-123456789abc'};
const linha={id:1,titulo:'Dezembro',tipo:'faturamento',valor_meta:'5000.00',data_inicio:'2026-12-01',data_fim:'2026-12-31',hoje:'2026-12-19',atual:'1300.00',arquivada:0,versao:1};

test('valida objetivos de faturamento, lucro e unidades com precisão, sem valores inválidos',()=>{
  assert.deepEqual(metaValida(base),{titulo:'Meta de dezembro',tipo:'faturamento',valor_meta:'5000.00',data_inicio:'2026-12-01',data_fim:'2026-12-31'});
  assert.equal(metaValida({...base,tipo:'lucro',valor_meta:'0,01'}).valor_meta,'0.01');
  assert.equal(metaValida({...base,tipo:'unidades',valor_meta:'5'}).valor_meta,'5.00');
  for(const b of [
    null,{...base,titulo:' '},{...base,titulo:'a'.repeat(151)},{...base,tipo:'pix'},
    {...base,valor_meta:0},{...base,valor_meta:'-5'},{...base,valor_meta:'5.001'},
    {...base,tipo:'unidades',valor_meta:'1.5'},{...base,tipo:'unidades',valor_meta:1000000000},
    {...base,data_inicio:'2026-02-30'},{...base,data_fim:'2026-11-30'},
    {...base,data_inicio:'2024-01-01',data_fim:'2025-01-01'}
  ])assert.throws(()=>metaValida(b));
  assert.equal(metaValida({...base,data_inicio:'2024-01-01',data_fim:'2024-12-31'}).data_fim,'2024-12-31');
});
test('criação usa chave e hash normalizado; atualização exige versão',()=>{
  const a=validarCriacao(base),b=validarCriacao({...base,valor_meta:'5000,00'});
  assert.equal(a.hash,b.hash);assert.equal(a.chave,base.chave);
  assert.throws(()=>validarCriacao({...base,chave:'invalida'}));
  assert.equal(validarVersao('3'),3);assert.throws(()=>validarVersao(0));
});
test('progresso calcula objetivo, restante, percentual e dias restantes',()=>{
  const r=progresso(linha);
  assert.equal(r.percentual,26);assert.equal(r.restante,'3700.00');assert.equal(r.situacao,'andamento');
  assert.equal(r.dias_restantes,13);assert.equal(r.vigente,true);
});
test('atingida, superada e estornos negativos; 99,99% nunca vira atingida',()=>{
  const a=progresso({...linha,atual:'6000.00'});assert.equal(a.percentual,120);assert.equal(a.restante,'0.00');assert.equal(a.situacao,'atingida');
  const b=progresso({...linha,atual:'4999.99'});assert.equal(b.percentual,99.9);assert.equal(b.atingida,false);
  const c=progresso({...linha,atual:'-450.00'});assert.equal(c.percentual,-9);assert.equal(c.restante,'5450.00');assert.equal(c.situacao,'andamento');
});
test('períodos futuros, encerrados e arquivados são distintos',()=>{
  assert.equal(progresso({...linha,hoje:'2026-11-30',atual:0}).situacao,'planejada');
  const fim=progresso({...linha,hoje:'2027-01-01'});assert.equal(fim.situacao,'encerrada');assert.equal(fim.vigente,false);
  const fechada=progresso({...linha,hoje:'2027-01-01',atual:'5000.00'});assert.equal(fechada.situacao,'atingida');assert.equal(fechada.vigente,false);
  const arquivo=progresso({...linha,arquivada:1});assert.equal(arquivo.situacao,'arquivada');assert.equal(arquivo.vigente,false);
});
test('progresso de unidades mantém quantidade integral e objetivo',()=>{
  const r=progresso({...linha,tipo:'unidades',valor_meta:'5.00',atual:'3.00'});
  assert.equal(r.percentual,60);assert.equal(r.restante,'2.00');
});
function banco({duplicado=null,alterou=1,existe=true}={}){
  const log=[];
  const p={
    async execute(sql,params){
      log.push([sql,params]);
      if(sql.startsWith('INSERT')&&duplicado){const e=new Error('duplicado');e.code='ER_DUP_ENTRY';throw e;}
      if(sql.startsWith('SELECT id,hash'))return [[duplicado]];
      if(sql.startsWith('SELECT id FROM'))return [existe?[{id:1}]:[]];
      return [{insertId:1,affectedRows:alterou}];
    },
    async query(sql){log.push([sql]);return [[linha]];}
  };
  return {p,repo:criarRepositorioMetas(p),log};
}
test('leitura usa as três fontes, estornos, data do evento e filtro vigente',async()=>{
  const {p,log}=banco();const r=await listarMetas(p,true);
  assert.equal(r[0].percentual,26);
  const sql=log[0][0];
  for(const s of ['estornos_pagamentos','estornos_receitas','estornos_despesas','-v.total','-i.quantidade','LEAST(m.data_fim,CURDATE())','m.arquivada=FALSE'])assert.ok(sql.includes(s),s);
  assert.ok(!consultaMetas(false).includes('WHERE m.arquivada=FALSE'));
});
test('criação grava objetivo e usuário; reenvio igual não cria outra meta',async()=>{
  const dados=validarCriacao(base),a=banco();
  assert.deepEqual(await a.repo.criar(dados,2),{id:1,repetido:false});
  assert.deepEqual(a.log[0][1],[dados.meta.titulo,'faturamento','5000.00','2026-12-01','2026-12-31',dados.chave,dados.hash,2,2]);
  const b=banco({duplicado:{id:7,hash_criacao:dados.hash}});
  assert.deepEqual(await b.repo.criar(dados,2),{id:7,repetido:true});
  const c=banco({duplicado:{id:7,hash_criacao:'outro'}});
  await assert.rejects(c.repo.criar(dados,2),e=>e.status===409);
});
test('edição exige versão e meta não arquivada; concorrência e ausência rejeitadas',async()=>{
  const a=banco();await a.repo.editar(1,metaValida(base),3,2);
  assert.match(a.log[0][0],/versao=versao\+1 WHERE id=\? AND versao=\? AND arquivada=FALSE/);
  assert.deepEqual(a.log[0][1].slice(-3),[2,1,3]);
  const b=banco({alterou:0});await assert.rejects(b.repo.editar(1,metaValida(base),1,2),e=>e.status===409);
  const c=banco({alterou:0,existe:false});await assert.rejects(c.repo.editar(1,metaValida(base),1,2),e=>e.status===404);
});
test('arquivar e restaurar não apagam e usam controle de versão',async()=>{
  const a=banco();await a.repo.arquivar(1,true,1,2);await a.repo.arquivar(1,false,2,2);
  assert.deepEqual(a.log[0][1],[1,2,1,1,0]);
  assert.deepEqual(a.log[1][1],[0,2,1,2,1]);
  assert.ok(a.log.every(([sql])=>!sql.includes('DELETE')));
  await assert.rejects(banco({alterou:0}).repo.arquivar(1,true,1,2),e=>e.status===409);
});
