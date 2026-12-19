import test from 'node:test';
import assert from 'node:assert/strict';
import {periodoMes,larguraProgresso,valorMeta,contarMetas,prazoMeta,percentualMeta} from '../src/services/metaDados.mjs';
test('barra de progresso limita a largura sem esconder o percentual real',()=>{
    assert.equal(larguraProgresso(-50),0);assert.equal(larguraProgresso(125),100);assert.equal(larguraProgresso(42.5),42.5);
    assert.equal(percentualMeta(125.5),'125,5%');
});
test('formatacao de quantidade e dinheiro é distinta',()=>{
    assert.equal(valorMeta('unidades','5.00'),'5 un.');assert.match(valorMeta('faturamento','1300.00'),/1\.300,00/);
});
test('meses seguintes e fim de ano corretos',()=>{
    assert.deepEqual(periodoMes(0,new Date(2024,1,10)),{data_inicio:'2024-02-01',data_fim:'2024-02-29'});
    assert.deepEqual(periodoMes(1,new Date(2026,11,19)),{data_inicio:'2027-01-01',data_fim:'2027-01-31'});
});
test('contagem e prazo distinguem metas vigentes, futuras, atingidas e arquivadas',()=>{
    assert.deepEqual(contarMetas([{vigente:true,situacao:'andamento'},{vigente:true,situacao:'atingida'},{vigente:false,situacao:'arquivada'},{vigente:false,situacao:'planejada'},{vigente:false,situacao:'encerrada'}]),{vigentes:2,atingidas:1,planejadas:1,encerradas:1});
    assert.equal(prazoMeta({hoje:'2026-12-19',data_inicio:'2026-12-01',data_fim:'2026-12-19',dias_restantes:1}),'Último dia');
});
