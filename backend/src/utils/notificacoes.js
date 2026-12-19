const { ErroComercial, inteiro }=require('./comercial');
const categorias=['estoque','fiado','meta','venda','pagamento','cancelamento','estorno'];
const filtros=['todas','nao_lidas','ativas'];
const moeda=v=>Number(v??0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const nome=v=>String(v??'').replace(/[\r\n\t]/g,' ').trim().slice(0,150);
const dataBR=v=>String(v||'').slice(0,10).split('-').reverse().join('/');
function paginaValida(q={}){
    const filtro=q.filtro??'todas',categoria=q.categoria??'todas';
    if(!filtros.includes(filtro)||!(categoria==='todas'||categorias.includes(categoria)))throw new ErroComercial('Filtro de notificações inválido.');
    return {filtro,categoria,limite:inteiro(q.limite??30,'Limite',1,100),offset:inteiro(q.offset??0,'Posição',0,1000000)};
}
function estoqueEstado(p){
    if(Number(p.ativo)!==1)return null;
    const qtd=Number(p.quantidade),min=Number(p.estoque_minimo);
    if(!(qtd>=0&&qtd<=min))return null;
    const zerado=qtd===0;
    return {chave:'estoque:'+(zerado?'zero:':'baixo:')+p.id,categoria:'estoque',nivel:zerado?'critico':'atencao',
        titulo:zerado?'Produto sem estoque':'Estoque baixo',
        mensagem:nome(p.nome)+' · '+qtd+' unidade(s) disponível(is). Estoque mínimo: '+min+'.',
        destino:'Estoque',referencia_id:p.id};
}
function fiadoEstado(v){
    if(v.status!=='ativa'||v.tipo!=='fiado'||!(Number(v.saldo_devedor)>0))return null;
    const dias=Number(v.dias);
    if(v.dias==null||!Number.isFinite(dias)||dias>7)return null;
    const tipo=dias<0?'atrasado':dias===0?'hoje':'proximo';
    return {chave:'fiado:'+tipo+':'+v.id,categoria:'fiado',nivel:dias<0?'critico':'atencao',
        titulo:dias<0?'Fiado atrasado':dias===0?'Fiado vence hoje':'Vencimento próximo',
        mensagem:(nome(v.cliente)||'Cliente')+' · Venda #'+v.id+' · Saldo em aberto: '+moeda(v.saldo_devedor)+' · Vencimento: '+dataBR(v.vencimento)+'.',
        destino:'Contas a receber',referencia_id:v.id};
}
function metaEstado(m){
    if(!m.vigente||!m.atingida||m.arquivada)return null;
    const valor=m.tipo==='unidades'?Number(m.atual).toLocaleString('pt-BR')+' un.':moeda(m.atual);
    const alvo=m.tipo==='unidades'?Number(m.valor_meta).toLocaleString('pt-BR')+' un.':moeda(m.valor_meta);
    return {chave:'meta:atingida:'+m.id,categoria:'meta',nivel:'sucesso',titulo:'Meta atingida',
        mensagem:nome(m.titulo)+' · '+valor+' de '+alvo+'.',destino:'Metas',referencia_id:m.id};
}
function estadosAtuais(produtos,vendas,metas){
    return [...produtos.map(estoqueEstado),...vendas.map(fiadoEstado),...metas.map(metaEstado)].filter(Boolean);
}
function reconciliar(ativos,atuais){
    const antigos=new Map(ativos.map(a=>[a.chave,a])),novos=new Map(atuais.map(a=>[a.chave,a]));
    const abrir=[],atualizar=[],resolver=[];
    for(const a of ativos)if(!novos.has(a.chave))resolver.push(a.id);
    for(const a of novos.values()){
        const antigo=antigos.get(a.chave);
        if(!antigo)abrir.push(a);
        else if(a.titulo!==antigo.titulo||a.mensagem!==antigo.mensagem||a.nivel!==antigo.nivel)atualizar.push({...a,id:antigo.id});
    }
    return {abrir,atualizar,resolver};
}
function evento(e){
    const id=e.referencia_id,valor=moeda(e.valor);
    const base={chave:e.chave,ocorreu_em:e.ocorreu_em,referencia_id:id};
    switch(e.tipo){
      case 'venda':return {...base,categoria:'venda',nivel:'info',titulo:'Nova venda registrada',mensagem:'Venda #'+id+' · '+valor+' · '+(e.tipo_venda==='fiado'?'Fiado':'À vista')+'.',destino:'Vendas'};
      case 'pagamento':return {...base,categoria:'pagamento',nivel:'sucesso',titulo:'Pagamento registrado',mensagem:'Venda #'+id+' · Recebimento de '+valor+'.',destino:'Vendas'};
      case 'cancelamento':return {...base,categoria:'cancelamento',nivel:'atencao',titulo:'Venda cancelada',mensagem:'Venda #'+id+' · Valor original: '+valor+'. Confira o histórico.',destino:'Vendas'};
      case 'estorno_pagamento':return {...base,categoria:'estorno',nivel:'atencao',titulo:'Pagamento estornado',mensagem:'Venda #'+id+' · Estorno registrado de '+valor+'.',destino:'Vendas'};
      case 'estorno_receita':return {...base,categoria:'estorno',nivel:'atencao',titulo:'Receita estornada',mensagem:'Receita #'+id+' · Estorno registrado de '+valor+'.',destino:'Receitas'};
      case 'estorno_despesa':return {...base,categoria:'estorno',nivel:'atencao',titulo:'Despesa estornada',mensagem:'Despesa #'+id+' · Estorno registrado de '+valor+'.',destino:'Despesas'};
      default:throw new Error('Evento desconhecido.');
    }
}
module.exports={categorias,filtros,paginaValida,estoqueEstado,fiadoEstado,metaEstado,estadosAtuais,reconciliar,evento};
