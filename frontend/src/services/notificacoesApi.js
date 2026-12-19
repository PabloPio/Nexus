import api from './api';
const base='/notificacoes';
export const notificacoesApi={
  listar: (params={})=>api.get(base,{params}).then(r=>r.data),
  sincronizar: ()=>api.post(base+'/sincronizar').then(r=>r.data),
  marcarLida: id=>api.patch(base+'/'+id+'/lida').then(r=>r.data),
  marcarTodas: ate_id=>api.patch(base+'/lidas',{ate_id}).then(r=>r.data)
};
