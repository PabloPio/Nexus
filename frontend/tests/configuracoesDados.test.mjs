import test from 'node:test';
import assert from 'node:assert/strict';
import {configPadrao,normalizarConfiguracao,nomeEmpresa,resumoEmpresa} from '../src/services/configuracoesDados.mjs';
test('configuração ausente mantém comportamento anterior',()=>assert.deepEqual(normalizarConfiguracao(null),configPadrao()));
test('preferências válidas persistem e valores arbitrários não viram páginas',()=>{
  const p=normalizarConfiguracao({preferencias:{pagina_inicial:'Estoque',densidade:'compacta',notificacoes_automaticas:false}}).preferencias;
  assert.deepEqual(p,{pagina_inicial:'Estoque',densidade:'compacta',notificacoes_automaticas:false});
  assert.deepEqual(normalizarConfiguracao({preferencias:{pagina_inicial:'javascript:alert(1)',densidade:'x',notificacoes_automaticas:'false'}}).preferencias,configPadrao().preferencias);
});
test('empresa usa fantasia, razão social ou nome padrão vazio',()=>{
  assert.equal(nomeEmpresa({nome:' Loja ',razao_social:'Empresa'}),'Loja');
  assert.equal(nomeEmpresa({nome:'',razao_social:'Empresa'}),'Empresa');
  assert.equal(nomeEmpresa(null),'');
});
test('relatório preserva indicadores e acrescenta identificação sem alterar original',()=>{
  const r={nome:'Resumo',linhas:[['Saldo',100]]};
  assert.deepEqual(resumoEmpresa({nome:'Loja'},r).linhas,[['Empresa','Loja'],['Saldo',100]]);
  assert.deepEqual(r.linhas,[['Saldo',100]]);
  assert.equal(resumoEmpresa({},r),r);
});
