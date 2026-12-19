require('dotenv').config();
const bcrypt = require('bcryptjs');
const { pool } = require('../src/config/database');
const { emailNormalizado, senhaValida } = require('../src/utils/auth');

async function criarAdmin() {
    const { input, password } = await import('@inquirer/prompts');
    const nome = (await input({
        message: 'Seu nome:',
        validate: valor => (valor.trim().length > 0 && valor.trim().length <= 100)
            || 'Informe um nome com até 100 caracteres.'
    })).trim();

    const email = emailNormalizado(await input({
        message: 'Seu e-mail (use um endereço ao qual você tem acesso):',
        validate: valor => !!emailNormalizado(valor) || 'E-mail inválido.'
    }));

    const senha = await password({
        message: 'Sua senha (mínimo 12 caracteres):',
        mask: '*',
        validate: valor => senhaValida(valor) || 'Use pelo menos 12 caracteres e até 72 bytes.'
    });
    await password({
        message: 'Confirme sua senha:',
        mask: '*',
        validate: valor => valor === senha || 'As senhas não coincidem.'
    });

    const hash = await bcrypt.hash(senha, 12);
    await pool.execute(
        `INSERT INTO usuarios (nome, email, senha, perfil, ativo)
         VALUES (?, ?, ?, 'admin', TRUE)`, [nome, email, hash]
    );

    console.log('Administrador criado com sucesso! Você já pode fazer login.');
}

criarAdmin()
    .catch(erro => {
        if (erro.code === 'ER_DUP_ENTRY') console.error('Este e-mail já existe. Nenhuma conta foi alterada.');
        else console.error('Não foi possível criar o administrador:', erro.code || erro.name);
        process.exitCode = 1;
    })
    .finally(() => pool.end());
