const { pool } = require('../config/database');
const { criarRepositorio } = require('./produtoRepositorio');
module.exports = criarRepositorio(pool);
