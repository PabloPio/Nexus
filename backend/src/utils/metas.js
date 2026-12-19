const { ErroComercial, texto, centavos, decimal, data, inteiro, chave, hashOperacao } = require('./comercial');
const { centavosRelatorio, valorDecimal } = require('./relatorios');
const tipos = ['faturamento','lucro','unidades'];

function metaValida(b) {
    if (!b || typeof b !== 'object' || Array.isArray(b)) throw new ErroComercial('Dados da meta inválidos.');
    const titulo=texto(b.titulo,'Título',150,true);
    const tipo=b.tipo;
    if(!tipos.includes(tipo))throw new ErroComercial('Escolha faturamento, lucro ou unidades vendidas.');
    const valor=tipo==='unidades'?inteiro(b.valor_meta,'Unidades',1,999999999)*100:centavos(b.valor_meta,'Valor da meta');
    if(valor<=0)throw new ErroComercial('A meta deve ser maior que zero.');
    const data_inicio=data(b.data_inicio,'Data inicial');
    const data_fim=data(b.data_fim,'Data final');
    const dias=(Date.parse(data_fim)-Date.parse(data_inicio))/86400000;
    if(dias<0||dias>=366)throw new ErroComercial('Informe um período válido de até 366 dias, incluindo início e fim.');
    return {titulo,tipo,valor_meta:decimal(valor),data_inicio,data_fim};
}
function validarCriacao(b) {
    const meta=metaValida(b);
    return {meta,chave:chave(b.chave),hash:hashOperacao(meta)};
}
function validarVersao(v){return inteiro(v,'Versão',1,2147483647);}
function progresso(row) {
    const alvo=centavosRelatorio(row.valor_meta),atual=centavosRelatorio(row.atual),hoje=row.hoje;
    if(alvo<=0n)throw new Error('Meta sem valor positivo.');
    const arquivada=Boolean(Number(row.arquivada));
    const futura=hoje<row.data_inicio,encerrada=hoje>row.data_fim;
    // Uma meta atingida pode voltar a ficar abaixo do objetivo após um estorno.
    const atingida=atual>=alvo&&!futura;
    const situacao=arquivada?'arquivada':futura?'planejada':atingida?'atingida':encerrada?'encerrada':'andamento';
    // Truncamento a 1 casa: 99,99% nunca é exibido como meta já alcançada.
    const percentual=Number(atual*1000n/alvo)/10;
    const dias_restantes=futura?null:Math.max(0,Math.round((Date.parse(row.data_fim)-Date.parse(hoje))/86400000)+1);
    return {...row,arquivada,atual:valorDecimal(atual),valor_meta:valorDecimal(alvo),
      restante:valorDecimal(atual>=alvo?0n:alvo-atual),percentual,
      atingida,situacao,dias_restantes,vigente:!arquivada&&!futura&&!encerrada};
}
module.exports={metaValida,validarCriacao,validarVersao,progresso,tipos};
