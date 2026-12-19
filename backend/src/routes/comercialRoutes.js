const express = require('express');
const { rateLimit } = require('express-rate-limit');
const c = require('../controllers/comercialController');
const { ErroComercial } = require('../utils/comercial');

const router = express.Router();
const limite = rateLimit({
    windowMs: 60*1000, limit:60, standardHeaders:true, legacyHeaders:false,
    message:{mensagem:'Muitas alterações. Aguarde um minuto.'}
});
const executar = fn => (req,res,next) => Promise.resolve().then(()=>fn(req,res)).catch(next);
router.use((req,res,next)=>{ res.set('Cache-Control','no-store'); next(); });
router.get('/clientes',executar(c.listarClientes));
router.post('/clientes',limite,executar(c.criarCliente));
router.put('/clientes/:id',limite,executar(c.editarCliente));
router.get('/clientes/:id/historico',executar(c.historicoCliente));
router.get('/vendas',executar(c.listarVendas));
router.post('/vendas',limite,executar(c.criarVenda));
router.get('/vendas/:id',executar(c.detalheVenda));
router.post('/vendas/:id/pagamentos',limite,executar(c.pagar));
router.post('/vendas/:id/cancelar',limite,executar(c.cancelar));
router.post('/vendas/:id/pagamentos/:pagamentoId/estornar',limite,executar(c.estornarPagamento));
router.get('/financeiro/resumo',executar(c.resumo));
router.get('/financeiro/receitas',executar(c.listarReceitas));
router.post('/financeiro/receitas',limite,executar(c.criarReceita));
router.get('/financeiro/despesas',executar(c.listarDespesas));
router.post('/financeiro/despesas',limite,executar(c.criarDespesa));
router.post('/financeiro/receitas/:id/estornar',limite,executar(c.estornarReceita));
router.post('/financeiro/despesas/:id/estornar',limite,executar(c.estornarDespesa));
router.use((e,req,res,next)=>{
    if (res.headersSent) return next(e);
    if (e instanceof ErroComercial) return res.status(e.status).json({mensagem:e.message});
    next(e);
});
module.exports = router;
