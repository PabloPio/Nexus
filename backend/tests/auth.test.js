const test = require('node:test');
const assert = require('node:assert/strict');
const {
    novoToken, tokenValido, hashToken, emailNormalizado, senhaValida,
    opcoesCookie, DURACAO_SESSAO, usuarioPublico
} = require('../src/utils/auth');

test('tokens aleatorios com formato correto e hash consistente', () => {
    const a = novoToken();
    const b = novoToken();
    assert.ok(tokenValido(a));
    assert.ok(tokenValido(b));
    assert.notEqual(a, b);
    assert.ok(!tokenValido(a.slice(1)));
    assert.match(hashToken(a), /^[0-9a-f]{64}$/);
    assert.equal(hashToken(a), hashToken(a));
    assert.notEqual(hashToken(a), a);
});
test('normalizacao e validacao de e-mail', () => {
    assert.equal(emailNormalizado('  ADMIN@EXEMPLO.COM '), 'admin@exemplo.com');
    assert.equal(emailNormalizado('invalido'), '');
    assert.equal(emailNormalizado(null), '');
    assert.equal(emailNormalizado('a'.repeat(150) + '@exemplo.com'), '');
});
test('validacao de senha em caracteres e bytes', () => {
    assert.equal(senhaValida('curta'), false);
    assert.equal(senhaValida('a'.repeat(12)), true);
    assert.equal(senhaValida('a'.repeat(73)), false);
    assert.equal(senhaValida('💙'.repeat(19)), false);
    assert.equal(senhaValida(null), false);
});
test('cookie protegido e duracao de oito horas', () => {
    const antigo = process.env.NODE_ENV;
    try {
        process.env.NODE_ENV = 'development';
        assert.deepEqual(opcoesCookie(), { httpOnly: true, secure: false, sameSite: 'strict', path: '/api' });
        process.env.NODE_ENV = 'production';
        assert.equal(opcoesCookie().secure, true);
        assert.equal(DURACAO_SESSAO, 28800000);
    } finally {
        if (antigo === undefined) delete process.env.NODE_ENV;
        else process.env.NODE_ENV = antigo;
    }
});
test('a resposta publica nunca expoe a senha', () => {
    const u = { id: 1, nome: 'Admin', email: 'admin@exemplo.com', perfil: 'admin', senha: 'hash' };
    assert.deepEqual(usuarioPublico(u), { id: 1, nome: 'Admin', email: 'admin@exemplo.com', perfil: 'admin' });
});
