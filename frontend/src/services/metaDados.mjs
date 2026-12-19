export const tiposMetas={
  faturamento:{nome:'Faturamento',descricao:'Total de vendas do período, à vista e fiado, menos cancelamentos.'},
  lucro:{nome:'Lucro realizado',descricao:'Lucro reconhecido nos recebimentos, ajustado por receitas/despesas operacionais e estornos.'},
  unidades:{nome:'Unidades vendidas',descricao:'Quantidade de produtos vendidos menos itens de vendas canceladas.'}
};
export const situacoesMetas={
  andamento:['Em andamento','azul'],atingida:['Atingida','verde'],planejada:['Planejada','cinza'],
  encerrada:['Encerrada sem atingir','vermelho'],arquivada:['Arquivada','cinza']
};
export const nomeTipo=t=>tiposMetas[t]?.nome||t;
export function valorMeta(tipo,valor){
  const n=Number(valor??0);
  return tipo==='unidades'?n.toLocaleString('pt-BR',{maximumFractionDigits:0})+' un.':n.toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
}
export function percentualMeta(n){
  return Number(n??0).toLocaleString('pt-BR',{maximumFractionDigits:1})+'%';
}
export function larguraProgresso(n){return Math.min(100,Math.max(0,Number(n)||0));}
function dataLocal(data){return [data.getFullYear(),String(data.getMonth()+1).padStart(2,'0'),String(data.getDate()).padStart(2,'0')].join('-');}
export function periodoMes(deslocamento=0,agora=new Date()){
  const ano=agora.getFullYear(),mes=agora.getMonth()+deslocamento;
  return {data_inicio:dataLocal(new Date(ano,mes,1)),data_fim:dataLocal(new Date(ano,mes+1,0))};
}
export function prazoMeta(m){
  if(m.hoje<m.data_inicio)return 'Ainda não iniciada';
  if(m.hoje>m.data_fim)return 'Período encerrado';
  return m.dias_restantes===1?'Último dia':m.dias_restantes+' dias restantes (inclui hoje)';
}
export function contarMetas(metas){
  return {
    vigentes:metas.filter(m=>m.vigente).length,
    atingidas:metas.filter(m=>m.situacao==='atingida').length,
    planejadas:metas.filter(m=>m.situacao==='planejada').length,
    encerradas:metas.filter(m=>m.situacao==='encerrada').length
  };
}
