const crypto = require('node:crypto');
const MAX_CENTAVOS = 999999999999;
const MAX_ESTOQUE = 999999;
const FORMAS = ['pix','dinheiro','cartao_credito','cartao_debito','transferencia'];
const CATEGORIAS = {
    receita: ['Aporte','Receita operacional'],
    despesa: ['Despesa operacional','Compra de estoque','Retirada']
};

class ErroComercial extends Error {
    constructor(mensagem, status = 400) { super(mensagem); this.status = status; }
}
function texto(v, campo, max, obrigatorio = false) {
    if (v == null) v = '';
    if (typeof v !== 'string') throw new ErroComercial(campo + ' inválido.');
    const s = v.trim();
    if (s.length > max || (obrigatorio && !s)) throw new ErroComercial(campo + ': use ' + (obrigatorio ? 'de 1 a ' : 'até ') + max + ' caracteres.');
    return s;
}
function inteiro(v, campo, min = 1, max = 2147483647) {
    if (!['number','string'].includes(typeof v) || !/^\d+$/.test(String(v))) throw new ErroComercial(campo + ' deve ser inteiro.');
    const n = Number(v);
    if (!Number.isSafeInteger(n) || n < min || n > max) throw new ErroComercial(campo + ' fora do limite.');
    return n;
}
function centavos(v, campo = 'Valor') {
    if (!['number','string'].includes(typeof v)) throw new ErroComercial(campo + ' inválido.');
    const s = String(v).trim().replace(',', '.');
    if (!/^\d{1,10}(?:\.\d{1,2})?$/.test(s)) throw new ErroComercial(campo + ': informe valor não negativo com até duas casas decimais.');
    const [inteira, parte = ''] = s.split('.');
    const n = Number(inteira) * 100 + Number(parte.padEnd(2,'0'));
    if (!Number.isSafeInteger(n) || n > MAX_CENTAVOS) throw new ErroComercial(campo + ' acima do limite.');
    return n;
}
function decimal(n) {
    if (!Number.isSafeInteger(n) || Math.abs(n) > MAX_CENTAVOS) throw new ErroComercial('Valor monetário acima do limite.');
    const a = Math.abs(n);
    return (n < 0 ? '-' : '') + Math.floor(a/100) + '.' + String(a%100).padStart(2,'0');
}
function valorLimitado(n) {
    if (!Number.isSafeInteger(n) || n < 0 || n > MAX_CENTAVOS) throw new ErroComercial('Valor total acima do limite.');
    return n;
}
function produtoValor(preco, quantidade) {
    const n = BigInt(preco) * BigInt(quantidade);
    if (n > BigInt(MAX_CENTAVOS)) throw new ErroComercial('Valor total acima do limite.');
    return Number(n);
}
function data(v, campo) {
    if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v) || v < '1000-01-01') throw new ErroComercial(campo + ' inválida.');
    const d = new Date(v + 'T00:00:00Z');
    if (Number.isNaN(d.getTime()) || d.toISOString().slice(0,10) !== v) throw new ErroComercial(campo + ' inválida.');
    return v;
}
function forma(v) {
    if (!FORMAS.includes(v)) throw new ErroComercial('Selecione uma forma de pagamento.');
    return v;
}
function chave(v) {
    if (typeof v !== 'string' || !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v)) throw new ErroComercial('Identificador da operação inválido. Atualize a página.');
    return v.toLowerCase();
}
function hashOperacao(dados) {
    return crypto.createHash('sha256').update(JSON.stringify(dados)).digest('hex');
}
function clienteValido(v) {
    const email = texto(v.email, 'E-mail', 150).toLowerCase();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ErroComercial('E-mail inválido.');
    return {
        nome: texto(v.nome,'Nome',150,true), telefone: texto(v.telefone,'Telefone',20),
        email, endereco: texto(v.endereco,'Endereço',255), observacoes: texto(v.observacoes,'Observações',2000)
    };
}
function vendaValida(v) {
    if (!['avista','fiado'].includes(v.tipo)) throw new ErroComercial('Selecione venda à vista ou fiado.');
    const cliente_id = v.cliente_id == null || v.cliente_id === '' ? null : inteiro(v.cliente_id,'Cliente');
    if (v.tipo === 'fiado' && !cliente_id) throw new ErroComercial('Venda fiado exige cliente cadastrado.');
    if (!Array.isArray(v.itens) || !v.itens.length || v.itens.length > 30) throw new ErroComercial('Informe de 1 a 30 produtos por venda.');
    const itens = v.itens.map(i => {
        if (!i || typeof i !== 'object') throw new ErroComercial('Item inválido.');
        return { produto_id: inteiro(i.produto_id,'Produto'), quantidade: inteiro(i.quantidade,'Quantidade',1,MAX_ESTOQUE), preco: centavos(i.preco_unitario,'Preço unitário') };
    }).sort((a,b) => a.produto_id-b.produto_id);
    if (new Set(itens.map(i => i.produto_id)).size !== itens.length) throw new ErroComercial('Não repita produtos no carrinho; ajuste a quantidade.');
    const desconto = centavos(v.desconto ?? 0,'Desconto');
    const subtotal = itens.reduce((s,i) => valorLimitado(s + produtoValor(i.preco,i.quantidade)),0);
    if (desconto >= subtotal) throw new ErroComercial('O total da venda deve ser maior que zero após o desconto.');
    const total = subtotal-desconto;
    const entrada = v.tipo === 'avista' ? total : centavos(v.entrada ?? 0,'Entrada');
    if (v.tipo === 'fiado' && entrada >= total) throw new ErroComercial('A entrada deve ser menor que o total. Para pagamento integral, use à vista.');
    return {
        cliente_id, tipo: v.tipo, itens, subtotal, desconto, total, entrada,
        forma: entrada > 0 ? forma(v.forma) : null,
        vencimento: v.tipo === 'fiado' ? data(v.vencimento,'Data de vencimento') : null,
        observacoes: texto(v.observacoes,'Observações',500)
    };
}
function pagamentoValido(v) {
    const valor = centavos(v.valor);
    if (valor <= 0) throw new ErroComercial('O pagamento deve ser maior que zero.');
    return { valor, forma: forma(v.forma) };
}
function lancamentoValido(v, tipo) {
    if (!CATEGORIAS[tipo]?.includes(v.categoria)) throw new ErroComercial('Categoria inválida.');
    const valor = centavos(v.valor);
    if (valor <= 0) throw new ErroComercial('O valor deve ser maior que zero.');
    return {
        categoria: v.categoria, descricao: texto(v.descricao,'Descrição',255,true),
        valor, data: data(v.data,'Data do lançamento'), observacoes: texto(v.observacoes,'Observações',2000)
    };
}
// Reconhecimento proporcional em centavos; divide com arredondamento ao centavo mais proximo.
// O ultimo pagamento sempre fecha exatamente o lucro bruto total da venda.
function lucroAcumulado(total, custo, recebido) {
    if (![total,custo,recebido].every(Number.isSafeInteger) || total <= 0 || custo < 0 || recebido < 0 || recebido > total) throw new ErroComercial('Valores de pagamento inconsistentes.',409);
    const num = BigInt(total-custo)*BigInt(recebido);
    const den = BigInt(total);
    const abs = num < 0n ? -num : num;
    const arredondado = (abs*2n+den)/(den*2n);
    return Number(num < 0n ? -arredondado : arredondado);
}
function calcularPagamento(total,custo,pago,valor) {
    if (valor <= 0 || pago + valor > total) throw new ErroComercial('O pagamento ultrapassa o saldo devedor.',409);
    return lucroAcumulado(total,custo,pago+valor)-lucroAcumulado(total,custo,pago);
}
module.exports = { ErroComercial, MAX_ESTOQUE, FORMAS, CATEGORIAS, texto, inteiro, centavos, decimal, valorLimitado, produtoValor, data, chave, hashOperacao, clienteValido, vendaValida, pagamentoValido, lancamentoValido, lucroAcumulado, calcularPagamento };
