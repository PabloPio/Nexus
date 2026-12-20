import api from './api';
export const whatsappCloudApi={
    painel:()=>api.get('/whatsapp-cloud/painel').then(r=>r.data),
    automacao:(ativo,confirmado)=>api.put('/whatsapp-cloud/automacao',{ativo,confirmado}).then(r=>r.data),
    consentimento:(id,ativo,numero,confirmado)=>api.put('/whatsapp-cloud/consentimento/'+id,{ativo,numero,confirmado}).then(r=>r.data)
};
