const express=require('express');
const {rateLimit}=require('express-rate-limit');
const {pool}=require('../config/database');
const {criarRepositorioNotificacoes}=require('../models/notificacaoRepositorio');
const {ErroComercial,inteiro}=require('../utils/comercial');
const router=express.Router(),repo=criarRepositorioNotificacoes(pool);
const limite=rateLimit({windowMs:60000,limit:45,standardHeaders:true,legacyHeaders:false,message:{mensagem:'Muitas consultas. Aguarde um minuto.'}});
const executar=fn=>(req,res,next)=>Promise.resolve().then(()=>fn(req,res)).catch(next);
router.use((req,res,next)=>{res.set('Cache-Control','no-store');next();});
router.get('/',limite,executar(async(req,res)=>res.json(await repo.listar(req.usuario.id,req.query))));
router.post('/sincronizar',limite,executar(async(req,res)=>{
    const sync=await repo.sincronizar(req.usuario.id);
    res.json({...sync,...await repo.listar(req.usuario.id,{limite:30})});
}));
router.patch('/lidas',limite,executar(async(req,res)=>{
    const r=await repo.marcarTodas(req.usuario.id,inteiro(req.body?.ate_id,'Última notificação'));
    res.json({...r,mensagem:'Notificações marcadas como lidas.'});
}));
router.patch('/:id/lida',limite,executar(async(req,res)=>{
    await repo.marcarLida(req.usuario.id,inteiro(req.params.id,'Notificação'));
    res.json({mensagem:'Notificação marcada como lida.'});
}));
router.use((e,req,res,next)=>{
    if(res.headersSent)return next(e);
    if(e instanceof ErroComercial)return res.status(e.status).json({mensagem:e.message});
    if(e.code==='ER_NO_SUCH_TABLE')return res.status(503).json({mensagem:'Execute database/07_notificacoes.sql e confira as migrações anteriores.'});
    next(e);
});
module.exports=router;
