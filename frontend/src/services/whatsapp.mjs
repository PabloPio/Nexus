// Recurso "clique para conversa": não consulta API do WhatsApp, não envia
// mensagens e não registra status de entrega. Dados só saem no clique explícito.
const ddds = new Set('11 12 13 14 15 16 17 18 19 21 22 24 27 28 31 32 33 34 35 37 38 41 42 43 44 45 46 47 48 49 51 53 54 55 61 62 63 64 65 66 67 68 69 71 73 74 75 77 79 81 82 83 84 85 86 87 88 89 91 92 93 94 95 96 97 98 99'.split(' '));
export const LIMITE_MENSAGEM=1200;
export const tiposMensagem={
    contato:'Conversa com cliente',
    cobranca:'Cobrança de fiado',
    lembrete:'Lembrete de vencimento',
    venda:'Resumo da venda',
    pagamento:'Confirmação de pagamento'
};
const texto=v=>String(v??'').replace(/[\u0000-\u001f\u007f\u2028\u2029]/g,' ').replace(/\s+/g,' ').trim();
const moeda=v=>Number(v??0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const formas={pix:'PIX',dinheiro:'Dinheiro',cartao_credito:'Cartão de crédito',cartao_debito:'Cartão de débito',transferencia:'Transferência'};
const dataBR=v=>{
    const s=String(v??'');
    if(/^\d{4}-\d{2}-\d{2}$/.test(s))return s.split('-').reverse().join('/');
    if(!s)return 'não informado';
    const d=new Date(s);
    return Number.isFinite(d.getTime())?d.toLocaleDateString('pt-BR'):'não informado';
};

export function normalizarTelefoneBR(valor){
    if(typeof valor!=='string')throw new Error('Cadastre um telefone brasileiro com DDD.');
    const limpo=valor.trim();
    if(!/^\+?[0-9()\s-]+$/.test(limpo))throw new Error('Telefone inválido. Informe DDD e número, sem ramal.');
    let digitos=limpo.replace(/\D/g,'');
    const mais=limpo.startsWith('+');
    if(mais||digitos.length===12||digitos.length===13){
        if(!digitos.startsWith('55')||![12,13].includes(digitos.length))throw new Error('Use o código do Brasil (+55), DDD e número válido.');
        digitos=digitos.slice(2);
    }
    if(![10,11].includes(digitos.length)||!ddds.has(digitos.slice(0,2)))throw new Error('Informe um DDD brasileiro válido e o número completo.');
    const numero=digitos.slice(2);
    if(!/^(?:9\d{8}|[2-5]\d{7})$/.test(numero))throw new Error('Informe celular de 9 dígitos (começando por 9) ou telefone fixo de 8 dígitos.');
    return '55'+digitos;
}
export function telefoneValido(valor){try{normalizarTelefoneBR(valor);return true;}catch{return false;}}
export function montarLinkWhatsApp(telefone,mensagem){
    const n=normalizarTelefoneBR(telefone);
    if(typeof mensagem!=='string'||!mensagem.trim()||mensagem.length>LIMITE_MENSAGEM)throw new Error('Informe uma mensagem de 1 a '+LIMITE_MENSAGEM+' caracteres.');
    // toWellFormed (quando disponível) evita URIError com um surrogate isolado.
    const msg=typeof mensagem.toWellFormed==='function'?mensagem.toWellFormed():mensagem;
    return 'https://wa.me/'+n+'?text='+encodeURIComponent(msg.trim());
}
export function fiadoPendente(v){
    return !!v&&v.status==='ativa'&&v.tipo==='fiado'&&Number(v.saldo_devedor)>0;
}
export function podeGerar(tipo,cliente,detalhe,pagamentoId){
    if(!cliente?.id)throw new Error('Venda sem cliente cadastrado. Cadastre o cliente na próxima venda para usar o WhatsApp.');
    if(tipo==='contato')return;
    const v=detalhe?.venda;
    if(!v||String(v.cliente_id)!==String(cliente.id))throw new Error('Cliente da venda não localizado. Atualize os dados.');
    if(v.status!=='ativa')throw new Error('Venda cancelada. Não é possível gerar cobrança ou confirmação de venda ativa.');
    if(['cobranca','lembrete'].includes(tipo)&&!fiadoPendente(v))throw new Error('Esta venda não possui saldo devedor de fiado em aberto.');
    if(tipo==='pagamento'){
        const p=detalhe.pagamentos?.find(p=>String(p.id)===String(pagamentoId));
        if(!p||p.estorno_id!=null)throw new Error('Pagamento não encontrado ou já estornado.');
    }
    if(!Object.hasOwn(tiposMensagem,tipo))throw new Error('Tipo de mensagem inválido.');
}
export function criarMensagem({tipo,cliente,detalhe,pagamentoId}){
    podeGerar(tipo,cliente,detalhe,pagamentoId);
    const nome=texto(cliente.nome).split(' ')[0].slice(0,60);
    const saudacao=nome?'Olá, '+nome+'!':'Olá!';
    if(tipo==='contato')return saudacao+' Tudo bem? Como posso ajudar?';
    const v=detalhe.venda,ref='#'+v.id;
    const saldo=moeda(v.saldo_devedor),recebido=moeda(v.recebido),total=moeda(v.total);
    const vencimento=dataBR(v.vencimento);
    if(tipo==='cobranca'){
        return saudacao+' Tudo bem? Estou entrando em contato sobre a venda '+ref+'.\n\nSaldo em aberto: '+saldo+'\nVencimento: '+vencimento+'\n\nPodemos combinar a regularização? Se você já realizou o pagamento, por favor me avise para que eu possa conferir. Obrigado!';
    }
    if(tipo==='lembrete'){
        return saudacao+' Passando para lembrar da venda '+ref+'.\n\nSaldo em aberto: '+saldo+'\nVencimento: '+vencimento+'\n\nSe precisar combinar algum detalhe, estou à disposição. Obrigado!';
    }
    if(tipo==='pagamento'){
        const p=detalhe.pagamentos.find(p=>String(p.id)===String(pagamentoId));
        return saudacao+' Confirmamos o registro do seu pagamento referente à venda '+ref+'.\n\nValor recebido: '+moeda(p.valor)+'\nForma: '+(formas[p.forma]||'Não informada')+'\nData: '+dataBR(p.criado_em)+'\nSaldo restante desta venda: '+saldo+'\n\nObrigado pela preferência!';
    }
    // Resumo gerencial para o cliente, sem custo, lucro ou informações fiscais.
    const itens=detalhe.itens||[];
    const visiveis=itens.slice(0,8).map(i=>'• '+texto(i.nome_produto).slice(0,70)+' × '+Number(i.quantidade));
    if(itens.length>visiveis.length)visiveis.push('• Mais '+(itens.length-visiveis.length)+' item(ns)');
    return saudacao+' Segue o resumo da venda '+ref+' (controle interno, não é documento fiscal).\n\n'+
      (visiveis.length?visiveis.join('\n')+'\n\n':'')+
      'Total: '+total+'\nRecebido: '+recebido+'\nSaldo em aberto: '+saldo+
      (v.tipo==='fiado'?'\nVencimento: '+vencimento:'')+'\n\nObrigado pela preferência!';
}
// Compara datas ISO sem chutar vencimentos. O prazo usa dias corridos.
export function classificacaoVencimento(vencimento,hoje){
    if(typeof vencimento!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(vencimento))return 'sem_data';
    const dias=(Date.parse(vencimento)-Date.parse(hoje))/86400000;
    if(!Number.isFinite(dias))return 'sem_data';
    return dias<0?'atrasado':dias===0?'hoje':dias<=7?'proximos':'futuro';
}
export function listarPendente(vendas,clientes,hoje){
    const mapa=new Map(clientes.map(c=>[String(c.id),c]));
    return vendas.filter(fiadoPendente).map(v=>({...v,contato:mapa.get(String(v.cliente_id)),prazo:classificacaoVencimento(v.vencimento,hoje)}))
        .sort((a,b)=>String(a.vencimento||'9999-12-31').localeCompare(String(b.vencimento||'9999-12-31'))||Number(a.id)-Number(b.id));
}
