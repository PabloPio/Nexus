const { ErroEstoque, saldoMovimentacao } = require('../utils/estoque');

function criarRepositorio(pool) {
const campos = `p.id, p.nome, p.descricao, p.categoria, p.preco_custo,
    p.preco_venda, p.quantidade, p.estoque_minimo, p.ativo, p.criado_em,
    EXISTS (SELECT 1 FROM produtos_fotos f WHERE f.produto_id = p.id) AS tem_foto`;

async function transacao(fn) {
    const conexao = await pool.getConnection();
    try {
        await conexao.beginTransaction();
        const resultado = await fn(conexao);
        await conexao.commit();
        return resultado;
    } catch (erro) {
        await conexao.rollback().catch(() => {});
        throw erro;
    } finally {
        conexao.release();
    }
}

async function listar() {
    const [linhas] = await pool.query(`SELECT ${campos} FROM produtos p ORDER BY p.ativo DESC, p.nome, p.id`);
    return linhas;
}

async function resumo() {
    const [linhas] = await pool.query(`SELECT
        COUNT(*) AS total_produtos,
        COALESCE(SUM(quantidade), 0) AS total_unidades,
        COALESCE(SUM(preco_custo * quantidade), 0) AS valor_estoque,
        COALESCE(SUM(preco_venda * quantidade), 0) AS valor_venda_potencial,
        COALESCE(SUM((preco_venda - preco_custo) * quantidade), 0) AS lucro_potencial,
        COALESCE(SUM(quantidade = 0), 0) AS sem_estoque,
        COALESCE(SUM(quantidade > 0 AND quantidade <= estoque_minimo), 0) AS estoque_baixo
        FROM produtos WHERE ativo = TRUE`);
    return linhas[0];
}

async function bloquearProduto(c, id, permitirArquivado = false) {
    const [linhas] = await c.execute('SELECT id, nome, quantidade, ativo FROM produtos WHERE id = ? FOR UPDATE', [id]);
    if (!linhas.length) throw new ErroEstoque('Produto não encontrado.', 404);
    if (!permitirArquivado && !linhas[0].ativo) throw new ErroEstoque('Este produto está arquivado.', 409);
    return linhas[0];
}

async function salvarFoto(c, id, foto) {
    if (!foto) return;
    // O produto ja esta bloqueado; a exclusao e insercao fazem parte da mesma transacao.
    await c.execute('DELETE FROM produtos_fotos WHERE produto_id = ?', [id]);
    await c.execute('INSERT INTO produtos_fotos (produto_id, mime, conteudo) VALUES (?, ?, ?)',
        [id, foto.mime, foto.conteudo]);
}

async function registrarMovimento(c, produtoId, usuarioId, tipo, quantidade, anterior, posterior, motivo) {
    await c.execute(`INSERT INTO movimentacoes_estoque
        (produto_id, usuario_id, tipo, quantidade, quantidade_anterior, quantidade_posterior, motivo)
        VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [produtoId, usuarioId, tipo, quantidade, anterior, posterior, motivo]);
}

async function criar(p, foto, usuarioId) {
    return transacao(async c => {
        const [resultado] = await c.execute(`INSERT INTO produtos
            (nome, descricao, categoria, preco_custo, preco_venda, quantidade, estoque_minimo)
            VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [p.nome, p.descricao, p.categoria, p.preco_custo, p.preco_venda, p.quantidade, p.estoque_minimo]);
        const id = resultado.insertId;
        if (p.quantidade > 0) {
            await registrarMovimento(c, id, usuarioId, 'inicial', p.quantidade, 0, p.quantidade, 'Estoque inicial');
        }
        await salvarFoto(c, id, foto);
        return id;
    });
}

async function editar(id, p, foto, removerFoto) {
    return transacao(async c => {
        await bloquearProduto(c, id);
        await c.execute(`UPDATE produtos SET nome=?, descricao=?, categoria=?, preco_custo=?,
            preco_venda=?, estoque_minimo=? WHERE id=?`,
            [p.nome, p.descricao, p.categoria, p.preco_custo, p.preco_venda, p.estoque_minimo, id]);
        if (removerFoto) await c.execute('DELETE FROM produtos_fotos WHERE produto_id = ?', [id]);
        await salvarFoto(c, id, foto);
    });
}

async function movimentar(id, mov, usuarioId) {
    return transacao(async c => {
        const produto = await bloquearProduto(c, id);
        const anterior = Number(produto.quantidade);
        const posterior = saldoMovimentacao(anterior, mov);
        await c.execute('UPDATE produtos SET quantidade = ? WHERE id = ?', [posterior, id]);
        await registrarMovimento(c, id, usuarioId, mov.tipo, mov.quantidade, anterior, posterior, mov.motivo);
        return { quantidade_anterior: anterior, quantidade_posterior: posterior };
    });
}

async function arquivar(id) {
    return transacao(async c => {
        const produto = await bloquearProduto(c, id);
        if (Number(produto.quantidade) !== 0) {
            throw new ErroEstoque('Só é possível arquivar um produto com estoque zerado.', 409);
        }
        await c.execute('UPDATE produtos SET ativo = FALSE WHERE id = ?', [id]);
    });
}

async function restaurar(id) {
    return transacao(async c => {
        await bloquearProduto(c, id, true);
        await c.execute('UPDATE produtos SET ativo = TRUE WHERE id = ?', [id]);
    });
}

async function historico(id) {
    const [produtos] = await pool.execute('SELECT id FROM produtos WHERE id = ?', [id]);
    if (!produtos.length) throw new ErroEstoque('Produto não encontrado.', 404);
    const [linhas] = await pool.execute(`SELECT m.id, m.tipo, m.quantidade, m.quantidade_anterior,
        m.quantidade_posterior, m.motivo, m.criado_em, u.nome AS usuario
        FROM movimentacoes_estoque m LEFT JOIN usuarios u ON u.id = m.usuario_id
        WHERE m.produto_id = ? ORDER BY m.id DESC LIMIT 100`, [id]);
    return linhas;
}

async function obterFoto(id) {
    const [linhas] = await pool.execute('SELECT mime, conteudo FROM produtos_fotos WHERE produto_id = ?', [id]);
    if (!linhas.length) throw new ErroEstoque('Foto não encontrada.', 404);
    return linhas[0];
}

return { listar, resumo, criar, editar, movimentar, arquivar, restaurar, historico, obterFoto };
}

module.exports = { criarRepositorio };
