import api from './api';
const base = '/comercial';
export const comercialApi = {
  clientes: ()=>api.get(base+'/clientes').then(r=>r.data.clientes),
  criarCliente: dados=>api.post(base+'/clientes',dados).then(r=>r.data),
  editarCliente: (id,dados)=>api.put(base+'/clientes/'+id,dados).then(r=>r.data),
  historicoCliente: id=>api.get(base+'/clientes/'+id+'/historico').then(r=>r.data.vendas),
  vendas: ()=>api.get(base+'/vendas').then(r=>r.data.vendas),
  detalhe: id=>api.get(base+'/vendas/'+id).then(r=>r.data),
  criarVenda: dados=>api.post(base+'/vendas',dados).then(r=>r.data),
  pagar: (id,dados)=>api.post(base+'/vendas/'+id+'/pagamentos',dados).then(r=>r.data),
  cancelar: (id,dados)=>api.post(base+'/vendas/'+id+'/cancelar',dados).then(r=>r.data),
  estornarPagamento: (id,pagamentoId,dados)=>api.post(base+'/vendas/'+id+'/pagamentos/'+pagamentoId+'/estornar',dados).then(r=>r.data),
  estornarLancamento: (tipo,id,dados)=>api.post(base+'/financeiro/'+(tipo==='receita'?'receitas':'despesas')+'/'+id+'/estornar',dados).then(r=>r.data),
  financeiro: ()=>api.get(base+'/financeiro/resumo').then(r=>r.data),
  lancamentos: tipo=>api.get(base+'/financeiro/'+(tipo==='receita'?'receitas':'despesas')).then(r=>r.data.lancamentos),
  criarLancamento: (tipo,dados)=>api.post(base+'/financeiro/'+(tipo==='receita'?'receitas':'despesas'),dados).then(r=>r.data)
};
export const formas = [
  ['pix','PIX'],['dinheiro','Dinheiro'],['cartao_credito','Cartão de crédito'],
  ['cartao_debito','Cartão de débito'],['transferencia','Transferência']
];
export const formaNome = f=>formas.find(x=>x[0]===f)?.[1]||f;
export const dataBR = s=>s?String(s).slice(0,10).split('-').reverse().join('/'):'—';
export const dataHora = s=>s?new Date(s).toLocaleString('pt-BR'):'—';
export function hoje(maisDias=0) {
  const d=new Date();
  d.setDate(d.getDate()+maisDias);
  return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
}
export const real = v=>Number(v||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
export const normalizar = v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
export const centavosTela = v=>Math.round(Number(v||0)*100);
export const novoId = ()=>crypto.randomUUID();
export const situacoes = {
  paga:['Pago','verde'],aberta:['Em aberto','amarelo'],parcial:['Parcial','azul'],
  atrasada:['Atrasado','vermelho'],cancelada:['Cancelada','cinza']
};
