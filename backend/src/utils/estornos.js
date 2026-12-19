const { ErroComercial, texto, centavos, lucroAcumulado } = require('./comercial');

function estornoValido(b, cancelarVenda=false) {
    if (b.confirmado !== true) throw new ErroComercial('Confirme a devolução efetiva ou a correção de um registro indevido.');
    const motivo = texto(b.motivo,'Motivo',255,true);
    if (motivo.length < 5) throw new ErroComercial('Explique o motivo em pelo menos cinco caracteres.');
    const r = { motivo };
    if (cancelarVenda) {
        if (b.estoque_confirmado !== true) throw new ErroComercial('Confirme que os produtos retornaram ou que a venda foi lançada por engano.');
        r.valor_confirmado = centavos(b.valor_confirmado,'Valor a estornar');
    }
    return r;
}

// A margem a reverter é a diferença entre os lucros acumulados antes e depois.
// Funciona inclusive com perdas e preserva o fechamento em centavos.
function lucroParaEstornar(total,custo,recebido,valor) {
    if (![total,custo,recebido,valor].every(Number.isSafeInteger) || valor<=0 || valor>recebido) {
        throw new ErroComercial('Valor do estorno incompatível com o recebido.',409);
    }
    return lucroAcumulado(total,custo,recebido)-lucroAcumulado(total,custo,recebido-valor);
}

module.exports = { estornoValido, lucroParaEstornar };
