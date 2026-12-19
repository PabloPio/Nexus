const crypto = require('node:crypto');

const COOKIE = 'nexus_sessao';
const DURACAO_SESSAO = 8 * 60 * 60 * 1000;

function novoToken() {
    return crypto.randomBytes(32).toString('hex');
}

function tokenValido(token) {
    return typeof token === 'string' && /^[a-f0-9]{64}$/.test(token);
}

function hashToken(token) {
    return crypto.createHash('sha256').update(token).digest('hex');
}

function emailNormalizado(valor) {
    if (typeof valor !== 'string') return '';
    const email = valor.trim().toLowerCase();
    return email.length <= 150 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
        ? email : '';
}

function senhaValida(senha) {
    return typeof senha === 'string'
        && senha.length >= 12
        && Buffer.byteLength(senha, 'utf8') <= 72;
}

// Nao incluir expires ou maxAge aqui: clearCookie deve usar as mesmas
// opcoes do cookie original, sem a duracao.
function opcoesCookie() {
    return {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'strict',
        path: '/api'
    };
}

function usuarioPublico(u) {
    return { id: u.id, nome: u.nome, email: u.email, perfil: u.perfil };
}

module.exports = {
    COOKIE, DURACAO_SESSAO, novoToken, tokenValido, hashToken,
    emailNormalizado, senhaValida, opcoesCookie, usuarioPublico
};
