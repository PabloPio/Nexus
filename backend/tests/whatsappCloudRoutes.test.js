const {test}=require('node:test');
const assert=require('node:assert/strict');
const express=require('express');
const {createHmac}=require('node:crypto');
const {criarRotas}=require('../src/routes/whatsappCloudRoutes');

test('HTTP: bloqueia chamadas não autenticadas; aceita webhook assinado e job com segredo distinto',async()=>{
    const config={pronta:true,phoneId:'123',templates:{lembrete:'nexus'},limite:25,appSecret:'app secret mock',verifyToken:'verify token mock',jobToken:'job secret mock'};
    const chamadas=[];
    const repo={controle:async()=>({ativo:0}),contatos:async()=>[],historico:async()=>[],entradas:async()=>[],
        ativar:async a=>chamadas.push(['ativar',a]),consentir:async(...args)=>chamadas.push(['consentir',...args])};
    const motor={processar:async()=>{chamadas.push(['job']);return {estado:'concluido',tentativas:0};},receber:async p=>chamadas.push(['webhook',p])};
    const rotas=criarRotas({repo,motor,config});
    const app=express();app.use('/integracoes/whatsapp',rotas.externa);app.use(express.json());
    app.use('/api/whatsapp-cloud',(req,res,next)=>{if(req.get('x-test-auth')!=='admin')return res.sendStatus(401);req.usuario={id:7};next();},rotas.privada);
    app.use((e,req,res,next)=>res.sendStatus(500));
    const server=app.listen(0,'127.0.0.1');
    await new Promise(r=>server.once('listening',r));
    const base='http://127.0.0.1:'+server.address().port;
    try{
        const root='/integracoes/whatsapp';
        let r=await fetch(base+root+'/webhook?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=123');assert.equal(r.status,403);
        r=await fetch(base+root+'/webhook?hub.mode=subscribe&hub.verify_token='+encodeURIComponent(config.verifyToken)+'&hub.challenge=123');assert.equal(r.status,200);assert.equal(await r.text(),'123');
        const raw='{"object":"whatsapp_business_account", "entry":[]}';
        const assinatura='sha256='+createHmac('sha256',config.appSecret).update(raw).digest('hex');
        r=await fetch(base+root+'/webhook',{method:'POST',headers:{'content-type':'application/json'},body:raw});assert.equal(r.status,401);
        r=await fetch(base+root+'/webhook',{method:'POST',headers:{'content-type':'application/json','x-hub-signature-256':assinatura},body:raw});assert.equal(r.status,200);
        r=await fetch(base+root+'/processar',{method:'POST',headers:{Authorization:'Bearer '+config.verifyToken}});assert.equal(r.status,403);
        r=await fetch(base+root+'/processar',{method:'POST',headers:{Authorization:'Bearer '+config.jobToken}});assert.equal(r.status,200);
        const api=base+'/api/whatsapp-cloud';
        r=await fetch(api+'/painel');assert.equal(r.status,401);
        r=await fetch(api+'/painel',{headers:{'x-test-auth':'admin'}});assert.equal(r.status,200);
        const painel=await r.text();for(const s of [config.appSecret,config.verifyToken,config.jobToken])assert.equal(painel.includes(s),false);
        const put=(path,body)=>fetch(api+path,{method:'PUT',headers:{'x-test-auth':'admin','content-type':'application/json'},body:JSON.stringify(body)});
        r=await put('/automacao',{ativo:true});assert.equal(r.status,409);
        r=await put('/automacao',{ativo:true,confirmado:true});assert.equal(r.status,200);
        r=await put('/consentimento/1',{ativo:true,numero:'5521999999999'});assert.equal(r.status,400);
        r=await put('/consentimento/1',{ativo:true,numero:'5521999999999',confirmado:true});assert.equal(r.status,200);
        assert.deepEqual(chamadas.map(c=>c[0]),['webhook','job','ativar','consentir']);
    }finally{await new Promise(r=>server.close(r));}
});
