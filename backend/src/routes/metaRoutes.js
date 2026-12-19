const express=require('express');
const {rateLimit}=require('express-rate-limit');
const {pool}=require('../config/database');
const {criarRepositorioMetas}=require('../models/metaRepositorio');
const {metaValida,validarCriacao,validarVersao}=require('../utils/metas');
const {ErroComercial,inteiro}=require('../utils/comercial');
const router=express.Router();
const repo=criarRepositorioMetas(pool);
const limite=rateLimit({windowMs:60000,limit:40,standardHeaders:true,legacyHeaders:false,message:{mensagem:'Muitas alterações. Aguarde um minuto.'}});
const executar=fn=>(req,res,next)=>Promise.resolve().then(()=>fn(req,res)).catch(next);
router.use((req,res,next)=>{res.set('Cache-Control','no-store');next();});
router.get('/',executar(async(req,res)=>res.json({metas:await repo.listar()})));
router.post('/',limite,executar(async(req,res)=>{
    const r=await repo.criar(validarCriacao(req.body),req.usuario.id);
    res.status(r.repetido?200:201).json({...r,mensagem:'Meta cadastrada com sucesso.'});
}));
router.put('/:id',limite,executar(async(req,res)=>{
    const id=inteiro(req.params.id,'Meta');
    const meta=metaValida(req.body);
    await repo.editar(id,meta,validarVersao(req.body.versao),req.usuario.id);
    res.json({mensagem:'Meta atualizada.'});
}));
router.patch('/:id/arquivo',limite,executar(async(req,res)=>{
    const id=inteiro(req.params.id,'Meta');
    if(typeof req.body?.arquivada!=='boolean')throw new ErroComercial('Informe se deseja arquivar ou restaurar.');
    await repo.arquivar(id,req.body.arquivada,validarVersao(req.body.versao),req.usuario.id);
    res.json({mensagem:req.body.arquivada?'Meta arquivada. Histórico preservado.':'Meta restaurada.'});
}));
router.use((e,req,res,next)=>{
    if(res.headersSent)return next(e);
    if(e instanceof ErroComercial)return res.status(e.status).json({mensagem:e.message});
    if(e.code==='ER_NO_SUCH_TABLE')return res.status(503).json({mensagem:'Execute a migração database/06_metas.sql e confira os módulos anteriores.'});
    next(e);
});
module.exports=router;
