const { pool } = require('../config/database');
const { COOKIE, tokenValido, hashToken, usuarioPublico } = require('../utils/auth');

async function exigirAutenticacao(req, res, next) {
    const token = req.cookies?.[COOKIE];
    if (!tokenValido(token)) {
        return res.status(401).json({ mensagem: 'Faça login para continuar.' });
    }
    try {
        const [linhas] = await pool.execute(
            `SELECT u.id, u.nome, u.email, u.perfil
             FROM sessoes_autenticacao s
             JOIN usuarios u ON u.id = s.usuario_id
             WHERE s.token_hash = ? AND s.expira_em > NOW()
               AND u.ativo = TRUE AND u.perfil = 'admin'`,
            [hashToken(token)]
        );
        if (!linhas.length) {
            return res.status(401).json({ mensagem: 'Sessão expirada ou inválida.' });
        }
        req.usuario = usuarioPublico(linhas[0]);
        next();
    } catch (erro) {
        next(erro);
    }
}

module.exports = { exigirAutenticacao };
