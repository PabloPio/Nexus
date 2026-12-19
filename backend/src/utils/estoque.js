const LIMITE_ESTOQUE = 999999;
const LIMITE_FOTO = 2 * 1024 * 1024;

class ErroEstoque extends Error {
    constructor(mensagem, status = 400) {
        super(mensagem);
        this.status = status;
    }
}

function texto(valor, campo, max, obrigatorio = false) {
    if (valor == null) valor = '';
    if (typeof valor !== 'string') throw new ErroEstoque(campo + ' inválido.');
    const s = valor.trim();
    if ((obrigatorio && !s) || s.length > max) {
        throw new ErroEstoque(campo + ': informe ' +
            (obrigatorio ? 'de 1 a ' : 'até ') + max + ' caracteres.');
    }
    return s;
}

function inteiro(valor, campo, min = 0, max = LIMITE_ESTOQUE) {
    if (typeof valor !== 'number' && typeof valor !== 'string') {
        throw new ErroEstoque(campo + ' inválido.');
    }
    if (!/^\d+$/.test(String(valor))) throw new ErroEstoque(campo + ' deve ser um número inteiro.');
    const n = Number(valor);
    if (!Number.isSafeInteger(n) || n < min || n > max) {
        throw new ErroEstoque(campo + ' deve estar entre ' + min + ' e ' + max + '.');
    }
    return n;
}

function idProduto(valor) {
    return inteiro(valor, 'Identificador do produto', 1, 2147483647);
}

function dinheiro(valor, campo) {
    if (typeof valor !== 'string' && typeof valor !== 'number') {
        throw new ErroEstoque(campo + ' inválido.');
    }
    const s = String(valor).trim().replace(',', '.');
    if (!/^\d{1,10}(?:\.\d{1,2})?$/.test(s)) {
        throw new ErroEstoque(campo + ': use um valor não negativo com até duas casas decimais.');
    }
    const [real, centavo = ''] = s.split('.');
    return Number(real) + '.' + centavo.padEnd(2, '0');
}

function produtoValido(body, novo = false) {
    const p = {
        nome: texto(body.nome, 'Nome', 150, true),
        descricao: texto(body.descricao, 'Descrição', 2000),
        categoria: texto(body.categoria, 'Categoria', 100),
        preco_custo: dinheiro(body.preco_custo, 'Preço de custo'),
        preco_venda: dinheiro(body.preco_venda, 'Preço de venda'),
        estoque_minimo: inteiro(body.estoque_minimo ?? 1, 'Estoque mínimo')
    };
    if (novo) p.quantidade = inteiro(body.quantidade ?? 0, 'Quantidade inicial');
    else if (body.quantidade !== undefined) {
        throw new ErroEstoque('Altere quantidades pela movimentação de estoque.');
    }
    return p;
}

function movimentacaoValida(body) {
    if (!['entrada','saida'].includes(body.tipo)) {
        throw new ErroEstoque('Selecione entrada ou saída.');
    }
    return {
        tipo: body.tipo,
        quantidade: inteiro(body.quantidade, 'Quantidade', 1),
        motivo: texto(body.motivo, 'Motivo', 255, true)
    };
}

function saldoMovimentacao(atual, mov) {
    const saldo = mov.tipo === 'entrada' ? atual + mov.quantidade : atual - mov.quantidade;
    if (saldo < 0) throw new ErroEstoque('Estoque insuficiente para esta saída.', 409);
    if (saldo > LIMITE_ESTOQUE) throw new ErroEstoque('Quantidade máxima de estoque excedida.', 409);
    return saldo;
}

function fotoValida(file) {
    if (!file) return null;
    const b = file.buffer;
    if (!Buffer.isBuffer(b) || b.length > LIMITE_FOTO || b.length < 12) {
        throw new ErroEstoque('Foto inválida ou maior que 2 MB.');
    }
    let mime;
    if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) mime = 'image/jpeg';
    else if (b.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) mime = 'image/png';
    else if (b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') mime = 'image/webp';
    if (!mime || mime !== file.mimetype) throw new ErroEstoque('Envie uma imagem JPG, PNG ou WebP válida.');
    return { mime, conteudo: b };
}

module.exports = {
    LIMITE_FOTO, LIMITE_ESTOQUE, ErroEstoque, idProduto, produtoValido,
    movimentacaoValida, saldoMovimentacao, fotoValida, dinheiro, inteiro
};
