async function enviarTemplate(config,{chave,telefone,tipo,parametros},fetcher=globalThis.fetch){
    // Sem retry automático: timeout ou 5xx podem significar que a Meta aceitou o envio.
    const payload={messaging_product:'whatsapp',recipient_type:'individual',to:telefone,type:'template',
        biz_opaque_callback_data:chave,
        template:{name:config.templates[tipo],language:{code:'pt_BR'},
            components:[{type:'body',parameters:parametros.map(text=>({type:'text',text}))}]}};
    try{
        const response=await fetcher('https://graph.facebook.com/'+config.versao+'/'+config.phoneId+'/messages',{
            method:'POST',redirect:'error',headers:{Authorization:'Bearer '+config.token,'Content-Type':'application/json'},
            body:JSON.stringify(payload),signal:AbortSignal.timeout(10000)
        });
        const data=await response.json();
        const id=data?.messages?.[0]?.id;
        if(response.ok&&typeof id==='string'&&id.length<=255&&id.length>0)return {estado:'aceito',id};
        // Apenas rejeições definitivas, sem imprimir corpo, número nem token.
        if(response.status>=400&&response.status<500&&response.status!==408&&response.status!==429)
            return {estado:'falhou',erro:'META_'+(Number.isSafeInteger(data?.error?.code)?data.error.code:response.status)};
        return {estado:'incerto',erro:'RESPOSTA_INDEFINIDA'};
    }catch{return {estado:'incerto',erro:'COMUNICACAO_INDEFINIDA'};}
}
module.exports={enviarTemplate};
