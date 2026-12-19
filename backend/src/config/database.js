const mysql = require('mysql2/promise');
const path = require('path');

require('dotenv').config({
    path: path.resolve(__dirname, '../../.env')
});

const usarSSL = process.env.DB_SSL === 'true';

const pool = mysql.createPool({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME || 'nexus_db',

    ssl: usarSSL ? {
        minVersion: 'TLSv1.2',
        rejectUnauthorized: true,
        verifyIdentity: true
    } : undefined,

    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
});

async function testarConexao() {
    const conexao = await pool.getConnection();

    try {
        await conexao.query('SELECT 1');
        console.log('Banco de dados conectado com sucesso!');
    } finally {
        conexao.release();
    }
}

module.exports = { pool, testarConexao };