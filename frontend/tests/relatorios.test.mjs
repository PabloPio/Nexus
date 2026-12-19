import test from 'node:test';
import assert from 'node:assert/strict';
import {agrupar,montarRelatorio,secaoFinanceira} from '../src/services/relatorioDados.mjs';
import {gerarXlsx} from '../src/services/xlsx.mjs';
const d={periodo:{inicio:'2025-12-30',fim:'2026-01-03'},consultado_em:'2026-01-03',
  totais:{faturamento:'0.00',recebimentos:'0.00',lucro:'0.00',saldo_inicial:'0.00',saldo_final:'0.00',vendas:1,cancelamentos:1},
  diario:[
    {dia:'2025-12-31',faturamento:'1300.00',recebimentos:'500.00',lucro:'173.08',vendas:1,cancelamentos:0},
    {dia:'2026-01-02',faturamento:'-1300.00',recebimentos:'-500.00',lucro:'-173.08',vendas:0,cancelamentos:1}
  ],produtos:[{nome:'PS4 Slim & <1TB>',unidades_vendidas:1,unidades_canceladas:1,unidades_liquidas:0,faturamento:'0.00',custo:'0.00',margem:'0.00'}],
  estoque:[{nome:'PS4',quantidade:1,preco_custo:'850.00',capital:'850.00',potencial:'1300.00',situacao:'Baixo'}],
  dividas:[{nome:'=1+1',fiados:1,saldo:'800.00',atrasado:'0.00',vencimento:'2026-01-30'}]};
test('agrupamentos preenchem dias vazios e mantêm estornos em seu mês/ano',()=>{
  const dias=agrupar(d,'dia');
  assert.equal(dias.length,5);assert.equal(dias[0].lucro,0);assert.equal(dias[3].lucro,-173.08);
  assert.deepEqual(agrupar(d,'mes').map(x=>[x.periodo,x.lucro]),[['2025-12',173.08],['2026-01',-173.08]]);
  assert.deepEqual(agrupar(d,'ano').map(x=>[x.periodo,x.faturamento]),[['2025',1300],['2026',-1300]]);
});
test('posição atual independente do filtro e margem sem divisão por zero',()=>{
  const r=montarRelatorio(d);
  assert.equal(r.capital,850);assert.equal(r.aReceber,800);assert.equal(r.produtos.linhas[0][7],null);
});
test('XLSX contém sete abas e textos XML escapados, nunca fórmula para nomes',()=>{
  const r=montarRelatorio(d);
  const zip=gerarXlsx([r.resumo,secaoFinanceira(d,'dia'),secaoFinanceira(d,'mes'),secaoFinanceira(d,'ano'),r.produtos,r.estoque,r.dividas]);
  const texto=new TextDecoder().decode(zip);
  assert.equal(new DataView(zip.buffer).getUint32(0,true),0x04034b50);
  assert.ok(texto.includes('name="Fiados atuais"'));assert.ok(texto.includes('sheet7.xml'));
  assert.ok(texto.includes('PS4 Slim &amp; &lt;1TB&gt;'));
  assert.ok(texto.includes('t="inlineStr"><is><t xml:space="preserve">=1+1</t>'));
  assert.ok(!texto.includes('<f>'));
});
