const path = require('node:path');

require('dotenv').config();

if (!process.env.FRONTEND_URL && process.env.RENDER_EXTERNAL_URL) {
    process.env.FRONTEND_URL = process.env.RENDER_EXTERNAL_URL;
}

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const { pool, testarConexao } = require('./config/database');
const { validarEmailConfig } = require('./services/email');
const authRoutes = require('./routes/authRoutes');
const produtoRoutes = require('./routes/produtoRoutes');
const comercialRoutes = require('./routes/comercialRoutes');
const relatorioRoutes = require('./routes/relatorioRoutes');
const metaRoutes = require('./routes/metaRoutes');
const notificacaoRoutes = require('./routes/notificacaoRoutes');
const configuracaoRoutes = require('./routes/configuracaoRoutes');
const buscaRoutes = require('./routes/buscaRoutes');
const {origemAutorizada} = require('./utils/origem');
const { exigirAutenticacao } = require('./middlewares/autenticacao');
const comercialModel = require('./models/comercialModel');
const whatsappCloud = require('./routes/whatsappCloudRoutes').criarRotas({pool,comercial:comercialModel});

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || (
    process.env.NODE_ENV === 'production'
        ? '0.0.0.0'
        : '127.0.0.1'
);
const FRONTEND_URL = new URL(process.env.FRONTEND_URL || 'http://localhost:5173').origin;

app.disable('x-powered-by');
app.use(helmet());
// Integrações externas: sem cookie; HMAC da Meta ou segredo exclusivo do agendador.
// O webhook precisa dos bytes originais, antes do parser JSON e da proteção de origem do navegador.
app.use('/integracoes/whatsapp', whatsappCloud.externa);
// Não permita armazenamento de respostas privadas, inclusive erros de autenticação.
app.use('/api', (req,res,next)=>{
    res.set('Cache-Control','no-store');
    if(!origemAutorizada({metodo:req.method,origin:req.get('origin'),referer:req.get('referer'),
        site:req.get('sec-fetch-site'),frontend:FRONTEND_URL,producao:process.env.NODE_ENV==='production'})){
        return res.status(403).json({mensagem:'Origem não autorizada.'});
    }
    next();
});
app.use(cors({ origin: FRONTEND_URL, credentials: true }));
app.use(express.json({ limit: '16kb' }));
app.use(cookieParser());

app.get(
    process.env.NODE_ENV === 'production'
        ? '/api/info'
        : '/',
    (req, res) => {
    res.json({
        sucesso: true,
        sistema: 'Nexus - Finanças & Estoque',
        mensagem: 'Backend funcionando!',
        versao: '1.0.0'
    });
});

app.get('/api/status', async (req, res) => {
    try {
        await pool.query('SELECT 1');
        res.json({ sucesso: true, backend: 'Online', banco_de_dados: 'Conectado', sistema: 'Nexus' });
    } catch {
        res.status(503).json({ sucesso: false, mensagem: 'Banco indisponível.' });
    }
});

app.use('/api/auth', authRoutes);
app.use('/api/produtos', exigirAutenticacao, produtoRoutes);
app.use('/api/comercial', exigirAutenticacao, comercialRoutes);
app.use('/api/relatorios', exigirAutenticacao, relatorioRoutes);
app.use('/api/metas', exigirAutenticacao, metaRoutes);
app.use('/api/notificacoes', exigirAutenticacao, notificacaoRoutes);
app.use('/api/configuracoes', exigirAutenticacao, configuracaoRoutes);
app.use('/api/busca', exigirAutenticacao, buscaRoutes);
app.use('/api/whatsapp-cloud', exigirAutenticacao, whatsappCloud.privada);

// As futuras rotas de dados devem usar exigirAutenticacao.
// Exemplo: app.use('/api/produtos', exigirAutenticacao, produtosRoutes);
if (process.env.NODE_ENV === 'production') {
    const frontend = path.resolve(
        __dirname,
        '../../frontend/dist'
    );

    app.use(express.static(frontend, {
        setHeaders(res, arquivo) {
            if (
                arquivo.endsWith('index.html') ||
                arquivo.endsWith('nexus-sw.js')
            ) {
                res.setHeader('Cache-Control', 'no-store');
            }
        }
    }));
}

app.use((req, res) => {
    res.status(404).json({ mensagem: 'Rota não encontrada.' });
});

app.use((erro, req, res, next) => {
    if (res.headersSent) return next(erro);
    console.error('Erro interno:', erro.code || erro.name || 'desconhecido');
    if (erro.status === 400) return res.status(400).json({ mensagem: 'Requisição inválida.' });
    if (erro.status === 413) return res.status(413).json({ mensagem: 'Requisição muito grande.' });
    res.status(500).json({ mensagem: 'Ocorreu um erro no servidor. Tente novamente.' });
});

async function iniciarServidor() {
    try {
        if (process.env.NODE_ENV === 'production' && !FRONTEND_URL.startsWith('https://')) {
            throw new Error('Em produção, FRONTEND_URL deve utilizar HTTPS.');
        }
        validarEmailConfig();
        await testarConexao();
        // Confirma que a migracao de autenticacao foi executada.
        await pool.query('SELECT token_hash FROM sessoes_autenticacao LIMIT 0');
        await pool.query('SELECT token_hash FROM recuperacoes_senha LIMIT 0');
        try {
            await pool.query('SELECT id FROM movimentacoes_estoque LIMIT 0');
            await pool.query('SELECT produto_id FROM produtos_fotos LIMIT 0');
        } catch {
            console.warn('Estoque: confira se database/03_estoque.sql foi executado.');
        }
        try {
            await pool.query('SELECT id FROM vendas LIMIT 0');
            await pool.query('SELECT id FROM pagamentos LIMIT 0');
            await pool.query('SELECT id FROM itens_venda LIMIT 0');
            await pool.query('SELECT chave FROM operacoes_nexus LIMIT 0');
        } catch {
            console.warn('Comercial: confira se database/04_clientes_vendas_financeiro.sql foi executado.');
        }
        try {
            await pool.query('SELECT id FROM estornos_pagamentos LIMIT 0');
            await pool.query('SELECT venda_id FROM cancelamentos_venda LIMIT 0');
            await pool.query('SELECT id FROM estornos_receitas LIMIT 0');
            await pool.query('SELECT id FROM estornos_despesas LIMIT 0');
        } catch {
            console.warn('Estornos: confira se database/05_estornos.sql foi executado.');
        }
        try {
            await pool.query('SELECT id,versao FROM metas_nexus LIMIT 0');
        } catch {
            console.warn('Metas: confira se database/06_metas.sql foi executado.');
        }
        try {
            await pool.query('SELECT id FROM notificacoes_nexus LIMIT 0');
            await pool.query('SELECT instalado_em FROM notificacoes_config WHERE id=1');
            await pool.query('SELECT usuario_id FROM notificacoes_controle LIMIT 0');
        } catch { console.warn('Notificações: execute database/07_notificacoes.sql.'); }
        try {
            await pool.query('SELECT versao FROM empresa_nexus WHERE id=1');
            await pool.query('SELECT usuario_id FROM preferencias_nexus LIMIT 0');
            await pool.query('SELECT usuario_id FROM alteracoes_email_nexus LIMIT 0');
        } catch { console.warn('Configurações: execute database/08_configuracoes.sql.'); }
        const servidor = app.listen(PORT, HOST, () => {
            console.log('NEXUS - FINANÇAS & ESTOQUE');
            console.log('Servidor: http://localhost:' + PORT);
            console.log('Banco de dados conectado. Autenticação disponível.');
        });
        servidor.on('error', (erro) => {
            console.error('Erro de servidor:', erro.code || erro.message);
            process.exit(1);
        });
    } catch (erro) {
        console.error('Erro ao iniciar o Nexus:', erro.message);
        process.exit(1);
    }
}

iniciarServidor();

