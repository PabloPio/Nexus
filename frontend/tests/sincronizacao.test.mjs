import test from 'node:test';
import assert from 'node:assert/strict';
import {deveSincronizar} from '../src/utils/sincronizacao.mjs';
const base={automaticas:true,visivel:true,online:true,agora:100000,ultima:null};
test('primeira abertura visível e conectada sincroniza imediatamente',()=>assert.equal(deveSincronizar(base),true));
test('aba oculta, sem internet ou modo manual não dispara consulta automática',()=>{
  for(const p of [{visivel:false},{online:false},{automaticas:false}])assert.equal(deveSincronizar({...base,...p}),false);
});
test('evita chamadas duplicadas antes do intervalo e permite a próxima',()=>{
  assert.equal(deveSincronizar({...base,ultima:99999}),false);
  assert.equal(deveSincronizar({...base,ultima:55000}),true);
  assert.equal(deveSincronizar({...base,ultima:55001}),false);
});
