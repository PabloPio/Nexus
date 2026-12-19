const bcrypt = require('bcryptjs');
const { pool } = require('../config/database');
const { enviarEmail } = require('../services/email');
const {
    COOKIE, DURACAO_SESSAO, novoToken, tokenValido, hashToken,
    emailNormalizado, senhaValida, opcoesCookie, usuarioPublico
} = require('../utils/auth');

const CUSTO_BCRYPT = 12;
// Evita pular a verificacao de bcrypt quando o email nao existe.
const hashFicticio = bcrypt.hashSync(novoToken(), CUSTO_BCRYPT);
const erroLogin = { mensagem: 'E-mail ou senha inválidos.' };
const mensagemRecuperacao = 'Se este e-mail estiver cadastrado, você receberá as instruções de recuperação.';

async function login(req, res, next) {
    const email = emailNormalizado(req.body?.email);
    const senha = req.body?.senha;
    if (!email || typeof senha !== 'string' || !senha.length ||
        Buffer.byteLength(senha, 'utf8') > 72) {
        return res.status(401).json(erroLogin);
    }

    let conexao;
    try {
        const [linhas] = await pool.execute(
            `SELECT id, nome, email, senha, perfil, ativo
             FROM usuarios WHERE email = ? LIMIT 1`, [email]
        );
        const usuario = linhas[0];
        const correta = await bcrypt.compare(senha, usuario?.senha || hashFicticio);
        if (!usuario || !correta || !usuario.ativo || usuario.perfil !== 'admin') {
            return res.status(401).json(erroLogin);
        }

        const token = novoToken();
        conexao = await pool.getConnection();
        await conexao.beginTransaction();

        // Confirma que a senha nao foi trocada durante a verificacao.
        const [atuais] = await conexao.execute(
            `SELECT id, nome, email, perfil, senha
             FROM usuarios WHERE id = ? AND ativo = TRUE AND perfil = 'admin'
             FOR UPDATE`, [usuario.id]
        );
        if (!atuais.length || atuais[0].senha !== usuario.senha || atuais[0].email !== usuario.email) {
            await conexao.rollback();
            return res.status(401).json(erroLogin);
        }

        await conexao.execute(
            'DELETE FROM sessoes_autenticacao WHERE usuario_id = ? AND expira_em <= NOW()',
            [usuario.id]
        );
        const tokenAnterior = req.cookies?.[COOKIE];
        if (tokenValido(tokenAnterior)) {
            await conexao.execute(
                'DELETE FROM sessoes_autenticacao WHERE token_hash = ?',
                [hashToken(tokenAnterior)]
            );
        }
        await conexao.execute(
            `INSERT INTO sessoes_autenticacao (token_hash, usuario_id, expira_em)
             VALUES (?, ?, DATE_ADD(NOW(), INTERVAL 8 HOUR))`,
            [hashToken(token), usuario.id]
        );
        await conexao.commit();

        res.cookie(COOKIE, token, { ...opcoesCookie(), maxAge: DURACAO_SESSAO });
        return res.json({ usuario: usuarioPublico(atuais[0]) });
    } catch (erro) {
        if (conexao) await conexao.rollback().catch(() => {});
        next(erro);
    } finally {
        conexao?.release();
    }
}

function meuPerfil(req, res) {
    res.json({ usuario: req.usuario });
}

async function logout(req, res, next) {
    try {
        const token = req.cookies?.[COOKIE];
        if (tokenValido(token)) {
            await pool.execute('DELETE FROM sessoes_autenticacao WHERE token_hash = ?', [hashToken(token)]);
        }
        res.clearCookie(COOKIE, opcoesCookie());
        res.json({ mensagem: 'Sessão encerrada.' });
    } catch (erro) {
        next(erro);
    }
}

async function gerarRecuperacao(email) {
    const conexao = await pool.getConnection();
    let emailDestino;
    let token;

    try {
        await conexao.beginTransaction();
        const [usuarios] = await conexao.execute(
            `SELECT id, email FROM usuarios
             WHERE email = ? AND ativo = TRUE AND perfil = 'admin' FOR UPDATE`, [email]
        );
        if (!usuarios.length) {
            await conexao.rollback();
            return;
        }
        const usuario = usuarios[0];
        const [recentes] = await conexao.execute(
            `SELECT usuario_id FROM recuperacoes_senha WHERE usuario_id = ?
             AND solicitado_em > DATE_SUB(NOW(), INTERVAL 2 MINUTE)`, [usuario.id]
        );
        if (recentes.length) {
            await conexao.rollback();
            return;
        }

        token = novoToken();
        await conexao.execute('DELETE FROM recuperacoes_senha WHERE usuario_id = ?', [usuario.id]);
        await conexao.execute(
            `INSERT INTO recuperacoes_senha (usuario_id, token_hash, expira_em)
             VALUES (?, ?, DATE_ADD(NOW(), INTERVAL 30 MINUTE))`,
            [usuario.id, hashToken(token)]
        );
        await conexao.commit();
        emailDestino = usuario.email;
    } catch (erro) {
        await conexao.rollback().catch(() => {});
        throw erro;
    } finally {
        conexao.release();
    }

    // O fragmento da URL nao e enviado ao servidor HTTP.
    const link = new URL('/', process.env.FRONTEND_URL || 'http://localhost:5173');
    link.hash = 'redefinir-senha?token=' + token;
    await enviarEmail(emailDestino, 'Nexus | Redefinição de senha',
        'Para escolher uma nova senha, acesse:\n' + link.toString()
        + '\n\nO link expira em 30 minutos e só pode ser usado uma vez.'
        + '\nSe você não solicitou a recuperação, ignore esta mensagem.');
}

function esqueciSenha(req, res) {
    const email = emailNormalizado(req.body?.email);
    // A resposta nao informa se a conta existe; SMTP nao bloqueia a resposta.
    res.json({ mensagem: mensagemRecuperacao });
    if (email) {
        gerarRecuperacao(email).catch(() => {
            console.error('Falha no processamento da recuperação. Confira o banco e o SMTP.');
        });
    }
}

async function redefinirSenha(req, res, next) {
    const { token, senha, confirmacao } = req.body || {};
    const invalido = { mensagem: 'Link inválido ou expirado. Solicite uma nova recuperação.' };
    if (!tokenValido(token)) return res.status(400).json(invalido);
    if (!senhaValida(senha)) {
        return res.status(400).json({ mensagem: 'Use uma senha de pelo menos 12 caracteres e até 72 bytes.' });
    }
    if (senha !== confirmacao) {
        return res.status(400).json({ mensagem: 'As senhas não coincidem.' });
    }

    let conexao;
    try {
        const hash = hashToken(token);
        const [candidatos] = await pool.execute(
            'SELECT usuario_id FROM recuperacoes_senha WHERE token_hash = ? AND expira_em > NOW()', [hash]
        );
        if (!candidatos.length) return res.status(400).json(invalido);

        const usuarioId = candidatos[0].usuario_id;
        const novoHash = await bcrypt.hash(senha, CUSTO_BCRYPT);
        conexao = await pool.getConnection();
        await conexao.beginTransaction();
        // Todas as operacoes de recuperacao bloqueiam primeiro o usuario.
        const [usuarios] = await conexao.execute(
            `SELECT id, email FROM usuarios WHERE id = ?
             AND ativo = TRUE AND perfil = 'admin' FOR UPDATE`, [usuarioId]
        );
        const [tokens] = await conexao.execute(
            `SELECT usuario_id FROM recuperacoes_senha
             WHERE usuario_id = ? AND token_hash = ? AND expira_em > NOW() FOR UPDATE`,
            [usuarioId, hash]
        );
        if (!usuarios.length || !tokens.length) {
            await conexao.rollback();
            return res.status(400).json(invalido);
        }
        await conexao.execute('UPDATE usuarios SET senha = ? WHERE id = ?', [novoHash, usuarioId]);
        // Uma recuperação concluída invalida a troca de e-mail pendente.
        try { await conexao.execute('DELETE FROM alteracoes_email_nexus WHERE usuario_id = ?', [usuarioId]); }
        catch (e) { if (e.code !== 'ER_NO_SUCH_TABLE') throw e; }
        await conexao.execute('DELETE FROM recuperacoes_senha WHERE usuario_id = ?', [usuarioId]);
        await conexao.execute('DELETE FROM sessoes_autenticacao WHERE usuario_id = ?', [usuarioId]);
        await conexao.commit();

        res.clearCookie(COOKIE, opcoesCookie());
        res.json({ mensagem: 'Senha alterada. Entre novamente com a nova senha.' });
        enviarEmail(usuarios[0].email, 'Nexus | Senha alterada',
            'A senha da sua conta Nexus foi alterada. Se você não realizou esta ação, revise a segurança da sua conta. Ative a recuperação novamente se necessário.')
            .catch(() => console.error('Não foi possível enviar o aviso de alteração de senha.'));
    } catch (erro) {
        if (conexao) await conexao.rollback().catch(() => {});
        next(erro);
    } finally {
        conexao?.release();
    }
}

module.exports = { login, meuPerfil, logout, esqueciSenha, redefinirSenha };
