const express=require('express');
const {configuracao,assinatura,seguro}=require('../utils/whatsappCloud');
const {inteiro,ErroComercial}=require('../utils/comercial');
const {criarRepositorio}=require('../models/whatsappCloudRepositorio');
const {criarMotor}=require('../services/whatsappCloudMotor');

function criarRotas({pool,comercial,config=configuracao(),repo=criarRepositorio(pool),motor=criarMotor({repo,comercial,config})}){
    const privada=express.Router(),externa=express.Router();
    const proteger=fn=>async(req,res,next)=>{
        try{await fn(req,res);}
        catch(e){
            if(e instanceof ErroComercial)return res.status(e.status).json({mensagem:e.message});
            if(e.code==='ER_NO_SUCH_TABLE')return res.status(503).json({mensagem:'Execute o arquivo database/09_whatsapp_cloud.sql no TiDB.'});
            return next(e);
        }
    };
    privada.get('/painel',proteger(async(req,res)=>{
        const [controle,contatos,mensagens,entradas]=await Promise.all([repo.controle(),repo.contatos(),repo.historico(),repo.entradas()]);
        if(!controle)return res.status(503).json({mensagem:'Inicialize as tabelas do WhatsApp.'});
        res.json({pronta:config.pronta,ativo:!!Number(controle.ativo),ultima_execucao:controle.ultima_execucao,
            tipos:Object.keys(config.templates).filter(t=>!!config.templates[t]),limite:config.limite,contatos,mensagens,entradas});
    }));
    privada.put('/automacao',proteger(async(req,res)=>{
        if(typeof req.body?.ativo!=='boolean')throw new ErroComercial('Informe o estado desejado.');
        if(req.body.ativo&&(!config.pronta||req.body.confirmado!==true))
            throw new ErroComercial('Configure a API e confirme que deseja habilitar envios automáticos.',409);
        await repo.ativar(req.body.ativo);
        res.json({mensagem:req.body.ativo?'Automação ativada. A próxima execução enviará apenas mensagens elegíveis.':'Novos envios automáticos pausados.'});
    }));
    privada.put('/consentimento/:id',proteger(async(req,res)=>{
        const {ativo,numero,confirmado}=req.body||{};
        if(typeof ativo!=='boolean'||(ativo&&confirmado!==true))throw new ErroComercial('Registre o consentimento explícito do cliente.');
        await repo.consentir(inteiro(req.params.id,'Cliente'),numero,ativo,req.usuario.id);
        res.json({mensagem:ativo?'Autorização registrada para este número.':'Autorização revogada.'});
    }));
    // A chamada do agendador não usa sessão de navegador. Só um segredo distinto
    // permite executar o lote; sem dados financeiros ou credenciais na resposta.
    externa.post('/processar',(req,res,next)=>{
        res.set('Cache-Control','no-store');
        if(!config.pronta||!seguro(req.get('authorization'),'Bearer '+config.jobToken))return res.sendStatus(403);
        next();
    },proteger(async(req,res)=>res.json(await motor.processar())));
    // Meta verifica a URL e envia eventos assinados (app secret, bytes originais).
    externa.get('/webhook',(req,res)=>{
        res.set('Cache-Control','no-store');
        if(req.query['hub.mode']!=='subscribe'||!seguro(req.query['hub.verify_token'],config.verifyToken)||
            typeof req.query['hub.challenge']!=='string'||req.query['hub.challenge'].length>256)return res.sendStatus(403);
        res.type('text/plain').send(req.query['hub.challenge']);
    });
    externa.post('/webhook',express.raw({type:'application/json',limit:'256kb'}),proteger(async(req,res)=>{
        res.set('Cache-Control','no-store');
        if(!config.phoneId||!assinatura(req.body,req.get('x-hub-signature-256'),config.appSecret))return res.sendStatus(401);
        let payload;
        try{payload=JSON.parse(req.body.toString('utf8'));}catch{return res.sendStatus(400);}
        await motor.receber(payload);
        res.sendStatus(200);
    }));
    return {privada,externa};
}
module.exports={criarRotas};
