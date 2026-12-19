const test = require('node:test');
const assert = require('node:assert/strict');
const {
    produtoValido, dinheiro, inteiro, movimentacaoValida, saldoMovimentacao, fotoValida
} = require('../src/utils/estoque');
const { criarRepositorio } = require('../src/models/produtoRepositorio');

const produto = {
    nome: '  PS4 Slim  ', categoria: 'Consoles', descricao: '1 TB',
    preco_custo: '850,50', preco_venda: '1300', quantidade: '2', estoque_minimo: '1'
};

test('valida e normaliza dados e valores em reais sem arredondar centavos', () => {
    const p = produtoValido(produto, true);
    assert.equal(p.nome, 'PS4 Slim');
    assert.equal(p.preco_custo, '850.50');
    assert.equal(p.preco_venda, '1300.00');
    assert.equal(p.quantidade, 2);
    assert.throws(() => dinheiro('5.123', 'Preço'));
    assert.throws(() => dinheiro('-3', 'Preço'));
    assert.throws(() => dinheiro('10000000000.00', 'Preço'));
    assert.throws(() => inteiro('', 'Quantidade'));
    assert.throws(() => inteiro('1.1', 'Quantidade'));
});
test('bloqueia edicao direta da quantidade', () => {
    assert.throws(() => produtoValido(produto, false), /movimentação/);
    const { quantidade, ...semQuantidade } = produto;
    assert.equal(produtoValido(semQuantidade, false).nome, 'PS4 Slim');
});
test('entrada e saida; saldo negativo e motivos invalidos bloqueados', () => {
    assert.equal(saldoMovimentacao(2, movimentacaoValida({ tipo:'entrada', quantidade:'3', motivo:'compra' })), 5);
    assert.equal(saldoMovimentacao(2, movimentacaoValida({ tipo:'saida', quantidade:'2', motivo:'ajuste' })), 0);
    assert.throws(() => saldoMovimentacao(2, { tipo:'saida', quantidade:3 }), /insuficiente/);
    assert.throws(() => saldoMovimentacao(999999, { tipo:'entrada', quantidade:1 }), /máxima/);
    assert.throws(() => movimentacaoValida({ tipo:'entrada', quantidade:0, motivo:'compra' }));
    assert.throws(() => movimentacaoValida({ tipo:'saida', quantidade:1, motivo:' ' }));
});
test('upload limitado: aceita assinatura PNG e rejeita tipo falso e SVG', () => {
    const png = Buffer.alloc(16);
    Buffer.from([137,80,78,71,13,10,26,10]).copy(png);
    assert.equal(fotoValida({ buffer:png, mimetype:'image/png' }).mime, 'image/png');
    assert.throws(() => fotoValida({ buffer:png, mimetype:'image/jpeg' }));
    assert.throws(() => fotoValida({ buffer:Buffer.from('<svg></svg>texto'), mimetype:'image/svg+xml' }));
    assert.throws(() => fotoValida({ buffer:Buffer.alloc(2*1024*1024+1), mimetype:'image/png' }));
});

function bancoSimulado({ quantidade = 2, ativo = 1, falharMovimento = false } = {}) {
    const log = [];
    const c = {
        async beginTransaction() { log.push(['begin']); },
        async commit() { log.push(['commit']); },
        async rollback() { log.push(['rollback']); },
        release() { log.push(['release']); },
        async execute(sql, params) {
            log.push([sql, params]);
            if (sql.includes('FOR UPDATE')) return [[{ id: 1, quantidade, ativo }]];
            if (sql.includes('INSERT INTO produtos\n')) return [{ insertId: 1 }];
            if (falharMovimento && sql.includes('INSERT INTO movimentacoes_estoque')) throw new Error('simulacao');
            return [{ affectedRows:1 }];
        }
    };
    const repo = criarRepositorio({ getConnection: async () => c });
    return { repo, log };
}
test('registra movimentacao dentro da mesma transacao da atualizacao', async () => {
    const { repo, log } = bancoSimulado();
    const r = await repo.movimentar(1, { tipo:'entrada', quantidade:3, motivo:'compra' }, 7);
    assert.equal(r.quantidade_posterior, 5);
    assert.ok(log[1][0].includes('FOR UPDATE'));
    assert.deepEqual(log[2][1], [5,1]);
    assert.deepEqual(log[3][1], [1,7,'entrada',3,2,5,'compra']);
    assert.deepEqual(log.slice(-2), [['commit'],['release']]);
});
test('se o historico falhar, executa rollback em vez de commit', async () => {
    const { repo, log } = bancoSimulado({ falharMovimento:true });
    await assert.rejects(repo.movimentar(1,{tipo:'entrada',quantidade:1,motivo:'teste'},7),/simulacao/);
    assert.deepEqual(log.slice(-2), [['rollback'],['release']]);
});
test('recusa saida maior que estoque e nao atualiza quantidade', async () => {
    const { repo, log } = bancoSimulado();
    await assert.rejects(repo.movimentar(1,{tipo:'saida',quantidade:3,motivo:'ajuste'},7),/insuficiente/);
    assert.ok(!log.some(([sql]) => sql.startsWith('UPDATE')));
    assert.deepEqual(log.slice(-2), [['rollback'],['release']]);
});
test('arquiva apenas produtos sem estoque e preserva as linhas de historico', async () => {
    const comEstoque = bancoSimulado();
    await assert.rejects(comEstoque.repo.arquivar(1),/zerado/);
    const zerado = bancoSimulado({ quantidade:0 });
    await zerado.repo.arquivar(1);
    assert.ok(zerado.log.some(([sql]) => sql.startsWith('UPDATE produtos SET ativo')));
    assert.ok(!zerado.log.some(([sql]) => sql.startsWith('DELETE')));
});
