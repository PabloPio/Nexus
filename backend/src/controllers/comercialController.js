const model = require('../models/comercialModel');
const financeiro = require('../models/financeiroModel');
const u = require('../utils/comercial');
const { estornoValido } = require('../utils/estornos');

async function listarClientes(req,res) { res.json({ clientes:await model.listarClientes() }); }
async function criarCliente(req,res) {
    const b=req.body||{};
    const r=await model.criarCliente(u.clienteValido(b),u.chave(b.chave));
    res.status(r.repetido?200:201).json({...r,mensagem:'Cliente cadastrado com sucesso.'});
}
async function editarCliente(req,res) {
    await model.editarCliente(u.inteiro(req.params.id,'Cliente'),u.clienteValido(req.body||{}));
    res.json({mensagem:'Cliente atualizado.'});
}
async function historicoCliente(req,res) { res.json({ vendas:await model.historicoCliente(u.inteiro(req.params.id,'Cliente')) }); }
async function listarVendas(req,res) { res.json({ vendas:await model.listarVendas() }); }
async function detalheVenda(req,res) { res.json(await model.detalheVenda(u.inteiro(req.params.id,'Venda'))); }
async function criarVenda(req,res) {
    const b=req.body||{};
    const r=await model.criarVenda(u.vendaValida(b),u.chave(b.chave),req.usuario.id);
    res.status(r.repetido?200:201).json({...r,mensagem:'Venda registrada com sucesso.'});
}
async function pagar(req,res) {
    const b=req.body||{};
    const r=await model.pagar(u.inteiro(req.params.id,'Venda'),u.pagamentoValido(b),u.chave(b.chave),req.usuario.id);
    res.status(r.repetido?200:201).json({...r,mensagem:'Pagamento registrado com sucesso.'});
}
async function cancelar(req,res) {
    await model.cancelar(u.inteiro(req.params.id,'Venda'),estornoValido(req.body||{},true),req.usuario.id);
    res.json({mensagem:'Venda cancelada. Estoque devolvido e recebimentos compensados.'});
}
async function listarReceitas(req,res) { res.json({ lancamentos:await model.listarLancamentos('receita') }); }
async function listarDespesas(req,res) { res.json({ lancamentos:await model.listarLancamentos('despesa') }); }
async function criarReceita(req,res) {
    const b=req.body||{};
    const r=await model.criarLancamento('receita',u.lancamentoValido(b,'receita'),u.chave(b.chave));
    res.status(r.repetido?200:201).json({...r,mensagem:'Receita registrada.'});
}
async function criarDespesa(req,res) {
    const b=req.body||{};
    const r=await model.criarLancamento('despesa',u.lancamentoValido(b,'despesa'),u.chave(b.chave));
    res.status(r.repetido?200:201).json({...r,mensagem:'Despesa registrada.'});
}
async function resumo(req,res) { res.json(await financeiro.resumo()); }
async function estornarPagamento(req,res) {
    await model.estornarPagamento(u.inteiro(req.params.id,'Venda'),u.inteiro(req.params.pagamentoId,'Pagamento'),estornoValido(req.body||{}),req.usuario.id);
    res.json({mensagem:'Pagamento estornado. Saldo devedor e financeiro atualizados.'});
}
async function estornarReceita(req,res) {
    await model.estornarLancamento('receita',u.inteiro(req.params.id,'Receita'),estornoValido(req.body||{}),req.usuario.id);
    res.json({mensagem:'Receita estornada. Histórico preservado.'});
}
async function estornarDespesa(req,res) {
    await model.estornarLancamento('despesa',u.inteiro(req.params.id,'Despesa'),estornoValido(req.body||{}),req.usuario.id);
    res.json({mensagem:'Despesa estornada. Histórico preservado.'});
}
module.exports = { estornarPagamento,estornarReceita,estornarDespesa, listarClientes,criarCliente,editarCliente,historicoCliente,listarVendas,detalheVenda,criarVenda,pagar,cancelar,listarReceitas,listarDespesas,criarReceita,criarDespesa,resumo };
