const express=require('express');
const {rateLimit}=require('express-rate-limit');
const bcrypt=require('bcryptjs');
const {pool}=require('../config/database');
const {enviarEmail}=require('../services/email');
const {COOKIE,opcoesCookie}=require('../utils/auth');
const {ErroComercial}=require('../utils/comercial');
const {empresaValida,preferenciasValidas,nomeValido,senhaNovaValida,emailSolicitacao,emailConfirmacao}=require('../utils/configuracoes');
const {criarRepositorioConfiguracoes}=require('../models/configuracaoRepositorio');
const router=express.Router(),repo=criarRepositorioConfiguracoes(pool,{bcrypt,enviarEmail});
const limite=(max,min)=>rateLimit({windowMs:60000*min,limit:max,standardHeaders:true,legacyHeaders:false,message:{mensagem:'Muitas tentativas. Aguarde alguns minutos.'}});
const geral=limite(45,1),sensivel=limite(10,15),envio=limite(5,15);
const executar=fn=>(req,res,next)=>Promise.resolve().then(()=>fn(req,res)).catch(next);
const id=req=>req.usuario.id,token=req=>req.cookies?.[COOKIE];
router.use((req,res,next)=>{res.set('Cache-Control','no-store');next();});
router.get('/',geral,executar(async(req,res)=>res.json(await repo.ler(id(req)))));
router.put('/empresa',geral,executar(async(req,res)=>res.json({...await repo.salvarEmpresa(id(req),token(req),empresaValida(req.body)),mensagem:'Dados da empresa salvos.'})));
router.put('/preferencias',geral,executar(async(req,res)=>res.json({...await repo.salvarPreferencias(id(req),token(req),preferenciasValidas(req.body)),mensagem:'Preferências salvas.'})));
router.put('/perfil',geral,executar(async(req,res)=>res.json({usuario:await repo.salvarNome(id(req),token(req),nomeValido(req.body)),mensagem:'Nome atualizado.'})));
router.post('/senha',sensivel,executar(async(req,res)=>{
  await repo.alterarSenha(id(req),token(req),senhaNovaValida(req.body));
  res.clearCookie(COOKIE,opcoesCookie());
  res.json({mensagem:'Senha alterada. Entre novamente com a nova senha.'});
}));
router.post('/email/solicitar',envio,executar(async(req,res)=>{
  await repo.solicitarEmail(id(req),token(req),emailSolicitacao(req.body));
  res.json({mensagem:'Códigos enviados aos dois endereços. Eles expiram em 30 minutos.'});
}));
router.post('/email/confirmar',sensivel,executar(async(req,res)=>{
  await repo.confirmarEmail(id(req),token(req),emailConfirmacao(req.body));
  res.clearCookie(COOKIE,opcoesCookie());
  res.json({mensagem:'E-mail alterado. Entre novamente com o novo endereço.'});
}));
router.use((e,req,res,next)=>{
  if(res.headersSent)return next(e);
  if(e instanceof ErroComercial)return res.status(e.status).json({mensagem:e.message});
  if(e.code==='ER_NO_SUCH_TABLE')return res.status(503).json({mensagem:'Execute database/08_configuracoes.sql antes de usar Configurações.'});
  next(e);
});
module.exports=router;
