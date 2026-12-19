import api from './api';
export const metasApi={
  listar:()=>api.get('/metas').then(r=>r.data.metas),
  criar:dados=>api.post('/metas',dados).then(r=>r.data),
  editar:(id,dados)=>api.put('/metas/'+id,dados).then(r=>r.data),
  arquivar:(id,arquivada,versao)=>api.patch('/metas/'+id+'/arquivo',{arquivada,versao}).then(r=>r.data)
};
