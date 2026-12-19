const express=require('express');
const {rateLimit}=require('express-rate-limit');
const {pool}=require('../config/database');
const {ErroComercial}=require('../utils/comercial');
const {criarRepositorioBusca}=require('../models/buscaRepositorio');
const router=express.Router(),repo=criarRepositorioBusca(pool);
const limite=rateLimit({windowMs:60000,limit:90,standardHeaders:true,legacyHeaders:false,message:{mensagem:'Muitas pesquisas. Aguarde um minuto.'}});
router.get('/',limite,async(req,res,next)=>{
  try{res.json({resultados:await repo.buscar(req.query.q)});}
  catch(e){if(e instanceof ErroComercial)return res.status(e.status).json({mensagem:e.message});next(e);}
});
module.exports=router;
