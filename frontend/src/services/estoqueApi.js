import api from './api';

export const estoqueApi = {
  listar: () => api.get('/produtos').then(r => r.data),
  resumo: () => api.get('/produtos/resumo').then(r => r.data.resumo),
  criar: dados => api.post('/produtos', dados, {
    headers: { 'Content-Type': 'multipart/form-data' }
  }).then(r => r.data),
  editar: (id, dados) => api.put('/produtos/' + id, dados, {
    headers: { 'Content-Type': 'multipart/form-data' }
  }).then(r => r.data),
  movimentar: (id, dados) => api.post('/produtos/' + id + '/movimentacoes', dados).then(r => r.data),
  historico: id => api.get('/produtos/' + id + '/movimentacoes').then(r => r.data.movimentacoes),
  arquivar: id => api.delete('/produtos/' + id).then(r => r.data),
  restaurar: id => api.patch('/produtos/' + id + '/restaurar').then(r => r.data),
  urlFoto: (id, revisao = 0) => api.getUri({ url: '/produtos/' + id + '/foto', params: { v: revisao } })
};

export const real = valor => Number(valor || 0).toLocaleString('pt-BR', {
  style: 'currency', currency: 'BRL'
});

export function situacao(p) {
  if (!Number(p.ativo)) return { nome: 'Arquivado', cor: 'cinza' };
  if (Number(p.quantidade) === 0) return { nome: 'Sem estoque', cor: 'vermelho' };
  if (Number(p.quantidade) <= Number(p.estoque_minimo)) return { nome: 'Estoque baixo', cor: 'laranja' };
  return { nome: 'Disponível', cor: 'verde' };
}
