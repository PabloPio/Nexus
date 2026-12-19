const test=require('node:test');
const assert=require('node:assert/strict');
const {periodoValido,centavosRelatorio,valorDecimal,totalizar}=require('../src/utils/relatorios');
const {criarRepositorioRelatorios}=require('../src/models/relatorioRepositorio');

test('filtros aceitam um dia e ano bissexto; bloqueiam datas inválidas, futuras, invertidas e mais de 366 dias',()=>{
  assert.deepEqual(periodoValido('2024-01-01','2024-12-31','2026-12-19'),{inicio:'2024-01-01',fim:'2024-12-31'});
  assert.deepEqual(periodoValido('2026-12-19','2026-12-19','2026-12-19'),{inicio:'2026-12-19',fim:'2026-12-19'});
  for(const p of [['2026-02-30','2026-03-01'],['2026-12-20','2026-12-21'],['2026-12-19','2026-12-18'],['2024-01-01','2025-01-01'],[['2026-12-19'],'2026-12-19']]){
    assert.throws(()=>periodoValido(...p,'2026-12-19'));
  }
});
test('totais acumulam centavos negativos e positivos sem ponto flutuante',()=>{
  assert.equal(centavosRelatorio('-0.01'),-1n);
  assert.equal(valorDecimal(-17308n),'-173.08');
  assert.equal(totalizar([], '25.99').saldo_final,'25.99');
  const r=totalizar([
    {faturamento:'1300.00',recebimentos:'500.00',entradas:'500.00',lucro_vendas:'173.08',lucro:'173.08',movimento_caixa:'500.00',vendas:1,cancelamentos:0},
    {faturamento:'0.00',recebimentos:'-500.00',saidas:'500.00',lucro_vendas:'-173.08',lucro:'-173.08',movimento_caixa:'-500.00',vendas:0,cancelamentos:0},
    {faturamento:'-1300.00',vendas:0,cancelamentos:1}
  ],'4250.00');
  assert.equal(r.faturamento,'0.00');assert.equal(r.recebimentos,'0.00');assert.equal(r.saldo_final,'4250.00');assert.equal(r.lucro,'0.00');
  assert.equal(r.entradas,'500.00');assert.equal(r.saidas,'500.00');assert.equal(r.vendas,1);assert.equal(r.cancelamentos,1);
});
test('correção posterior mantém evento negativo no dia do estorno, não reescreve período anterior',()=>{
  const r=totalizar([{recebimentos:'-500.00',saidas:'500.00',lucro_vendas:'-173.08',lucro:'-173.08',movimento_caixa:'-500.00',faturamento:'-1300.00',vendas:0,cancelamentos:1}],'500.00');
  assert.equal(r.faturamento,'-1300.00');assert.equal(r.saldo_final,'0.00');assert.equal(r.lucro,'-173.08');
});
function banco(falha=false){
  const log=[];
  const c={
    async query(sql){
      log.push([sql]);
      if(sql.includes('CURDATE(),'))return [[{hoje:'2026-12-19'}]];
      if(sql.includes('FROM produtos WHERE ativo'))return [[{id:1,nome:'PS4',capital:'850.00'}]];
      if(sql.includes('WITH recebidos'))return [[{id:3,nome:'Ana',saldo:'800.00'}]];
      return [[]];
    },
    async execute(sql,p){
      log.push([sql,p]);
      if(sql.includes(' abertura'))return [[{abertura:'4250.00'}]];
      if(sql.includes('vendas_eventos'))return [[{dia:'2026-12-19',faturamento:'1300.00',vendas:1,cancelamentos:0,recebimentos:'500.00',lucro:'173.08',lucro_vendas:'173.08',movimento_caixa:'500.00',entradas:'500.00'}]];
      if(falha)throw new Error('simulada');
      return [[{nome:'PS4',unidades_liquidas:1,margem:'450.00'}]];
    },
    async commit(){log.push(['commit']);},async rollback(){log.push(['rollback']);},release(){log.push(['release']);}
  };
  return {repo:criarRepositorioRelatorios({getConnection:async()=>c}),log};
}
test('consulta protegida usa parâmetros e snapshot somente leitura; fecha conexão',async()=>{
  const {repo,log}=banco();
  const r=await repo.gerar('2026-12-01','2026-12-19');
  assert.equal(r.totais.saldo_final,'4750.00');assert.equal(r.totais.lucro,'173.08');assert.equal(r.produtos[0].margem,'450.00');
  assert.deepEqual(log[1],['START TRANSACTION READ ONLY']);
  assert.deepEqual(log.filter(x=>x[1]).map(x=>x[1]),[['2026-12-01'],['2026-12-01','2026-12-19'],['2026-12-01','2026-12-19']]);
  assert.deepEqual(log.slice(-2),[['commit'],['release']]);
});
test('erro na consulta ou filtro inválido faz rollback e libera conexão',async()=>{
  const a=banco(true);
  await assert.rejects(a.repo.gerar('2026-12-01','2026-12-19'),/simulada/);
  assert.deepEqual(a.log.slice(-2),[['rollback'],['release']]);
  const b=banco();await assert.rejects(b.repo.gerar("2026-12-01' OR 1=1",'2026-12-19'));
  assert.equal(b.log.filter(x=>x[1]).length,0);
  assert.deepEqual(b.log.slice(-2),[['rollback'],['release']]);
});
