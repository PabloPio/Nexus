const {diaBrasil,horaBrasil,montarParametros,telefoneBR,limpar,optOut}=require('../utils/whatsappCloud');
const {enviarTemplate}=require('./whatsappCloudApi');

function criarMotor({repo,comercial,config,enviar=enviarTemplate,agora=()=>new Date()}){
    async function processar(){
        if(!config.pronta)return {estado:'desconfigurado',tentativas:0};
        const hora=horaBrasil(agora());
        if(hora<9||hora>=20)return {estado:'fora_do_horario',tentativas:0};
        const token=await repo.adquirir();
        if(!token)return {estado:'pausado_ou_ocupado',tentativas:0};
        let tentativas=0;
        try{
            await repo.limparAntigos();
            const dia=diaBrasil(agora());
            const eventos=await repo.candidatos(dia,config.templates);
            for(const evento of eventos){
                if(tentativas>=10||dia!==diaBrasil(agora())||horaBrasil(agora())>=20||!await repo.vigencia(token))break;
                const cliente=await repo.clienteAutorizado(evento.cliente_id);
                if(!cliente)continue;
                const detalhe=await comercial.detalheVenda(evento.venda_id);
                const parametros=montarParametros(evento.tipo,detalhe,cliente,evento.pagamento_id,dia);
                if(!parametros)continue;
                if(!await repo.reservar(evento,cliente.numero,dia,config.limite,token))continue;
                tentativas++;
                // Reconsulta depois de reservar; evita enviar com número/consentimento ou
                // saldo obsoleto quando alterações ocorreram durante a preparação.
                const atual=await repo.clienteAutorizado(evento.cliente_id);
                const dados=await comercial.detalheVenda(evento.venda_id);
                const finais=atual&&atual.numero===cliente.numero&&await repo.vigencia(token)&&montarParametros(evento.tipo,dados,atual,evento.pagamento_id,dia);
                if(!finais){
                    await repo.registrarResultado(evento.chave,{estado:'falhou',erro:'DADOS_ALTERADOS'});continue;
                }
                const resultado=await enviar(config,{...evento,telefone:atual.numero,parametros:finais});
                await repo.registrarResultado(evento.chave,resultado);
            }
            return {estado:'concluido',tentativas};
        }finally{await repo.liberar(token);}
    }
    async function receber(payload){
        if(payload?.object!=='whatsapp_business_account')return;
        for(const entry of Array.isArray(payload.entry)?payload.entry:[]){
            for(const change of Array.isArray(entry.changes)?entry.changes:[]){
                const value=change.value;
                if(change.field!=='messages'||String(value?.metadata?.phone_number_id)!==String(config.phoneId))continue;
                for(const s of Array.isArray(value.statuses)?value.statuses:[]){
                    const telefone=telefoneBR(s.recipient_id);
                    if(!telefone||typeof s.id!=='string'||!s.id||s.id.length>255)continue;
                    await repo.webhookStatus({id:s.id,chave:typeof s.biz_opaque_callback_data==='string'&&s.biz_opaque_callback_data.length<=100?s.biz_opaque_callback_data:'',
                        status:s.status,telefone,erro:Number.isSafeInteger(s.errors?.[0]?.code)?'META_'+s.errors[0].code:null});
                }
                for(const m of Array.isArray(value.messages)?value.messages:[]){
                    const telefone=telefoneBR(m.from),epoch=Number(m.timestamp),now=Math.floor(agora().getTime()/1000);
                    if(!telefone||typeof m.id!=='string'||!m.id||m.id.length>255||!Number.isInteger(epoch)||epoch>now+300||epoch<now-30*86400)continue;
                    const raw=m.text?.body||m.button?.text||m.interactive?.button_reply?.title||'';
                    const texto=limpar(raw,1000)||'[Mensagem não textual]';
                    await repo.entrada({id:m.id,telefone,texto,epoch,revogar:optOut(raw)});
                }
            }
        }
    }
    return {processar,receber};
}
module.exports={criarMotor};
