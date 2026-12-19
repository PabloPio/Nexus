const model = require('../models/produtoModel');
const { ErroEstoque, idProduto, produtoValido, movimentacaoValida, fotoValida } = require('../utils/estoque');

async function listar(req, res) {
    const produtos = await model.listar();
    res.json({ produtos, resumo: await model.resumo() });
}
async function resumo(req, res) {
    res.json({ resumo: await model.resumo() });
}
async function criar(req, res) {
    const produto = produtoValido(req.body || {}, true);
    const foto = fotoValida(req.file);
    const id = await model.criar(produto, foto, req.usuario.id);
    res.status(201).json({ id, mensagem: 'Produto cadastrado com sucesso.' });
}
async function editar(req, res) {
    const id = idProduto(req.params.id);
    const foto = fotoValida(req.file);
    const remover = req.body?.remover_foto === 'true' || req.body?.remover_foto === true;
    if (foto && remover) throw new ErroEstoque('Escolha substituir ou remover a foto.');
    await model.editar(id, produtoValido(req.body || {}), foto, remover);
    res.json({ mensagem: 'Produto atualizado com sucesso.' });
}
async function movimentar(req, res) {
    const resultado = await model.movimentar(idProduto(req.params.id), movimentacaoValida(req.body || {}), req.usuario.id);
    res.json({ ...resultado, mensagem: 'Movimentação registrada com sucesso.' });
}
async function arquivar(req, res) {
    await model.arquivar(idProduto(req.params.id));
    res.json({ mensagem: 'Produto arquivado. O histórico foi preservado.' });
}
async function restaurar(req, res) {
    await model.restaurar(idProduto(req.params.id));
    res.json({ mensagem: 'Produto restaurado.' });
}
async function historico(req, res) {
    res.json({ movimentacoes: await model.historico(idProduto(req.params.id)) });
}
async function foto(req, res) {
    const imagem = await model.obterFoto(idProduto(req.params.id));
    res.set('Cross-Origin-Resource-Policy', 'same-site');
    res.set('X-Content-Type-Options', 'nosniff');
    res.type(imagem.mime).send(imagem.conteudo);
}

module.exports = { listar, resumo, criar, editar, movimentar, arquivar, restaurar, historico, foto };
