const express=require('express');
const {rateLimit}=require('express-rate-limit');
const {pool}=require('../config/database');
const {criarRepositorioRelatorios}=require('../models/relatorioRepositorio');
const {ErroComercial}=require('../utils/comercial');
const router=express.Router();
const repo=criarRepositorioRelatorios(pool);
const limite=rateLimit({windowMs:60000,limit:30,standardHeaders:true,legacyHeaders:false,message:{mensagem:'Muitas consultas. Aguarde um minuto.'}});
router.get('/',limite,async(req,res,next)=>{
    res.set('Cache-Control','no-store');
    try {res.json(await repo.gerar(req.query.inicio,req.query.fim));}
    catch(e){
        if(e instanceof ErroComercial)return res.status(e.status).json({mensagem:e.message});
        next(e);
    }
});
module.exports=router;
