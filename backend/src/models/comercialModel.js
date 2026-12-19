const { pool } = require('../config/database');
const { criarRepositorio } = require('./comercialRepositorio');
module.exports = criarRepositorio(pool);
