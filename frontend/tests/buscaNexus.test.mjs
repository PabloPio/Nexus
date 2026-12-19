import test from 'node:test';
import assert from 'node:assert/strict';
import {buscarNexus} from '../src/utils/buscaNexus.mjs';
test('busca produto por nome sem acentos, ignora arquivado',()=>{
  assert.deepEqual(buscarNexus('console',[{id:1,nome:'Cônsole',ativo:1,quantidade:1},{id:2,nome:'Console antigo',ativo:0}]).map(x=>x.id),['p1']);
});
test('busca cliente por nome ou contato',()=>{
  assert.equal(buscarNexus('9999',[],[{id:3,nome:'Ana',telefone:'21999999999'}])[0].termo,'Ana');
});
test('fiado pendente navega para cobrança, venda paga para vendas',()=>{
  const v={id:10,cliente:'Ana',tipo:'fiado',status:'ativa',saldo_devedor:'200'};
  assert.equal(buscarNexus('#10',[],[],[v])[0].pagina,'Contas a receber');
  assert.equal(buscarNexus('Ana',[],[],[{...v,saldo_devedor:'0'}])[0].pagina,'Vendas');
});
test('busca exige dois caracteres e limita a lista',()=>{
  const produtos=Array.from({length:20},(_,i)=>({id:i,nome:'Produto '+i,ativo:1}));
  assert.equal(buscarNexus('p',produtos).length,0);
  assert.equal(buscarNexus('produto',produtos).length,12);
});
