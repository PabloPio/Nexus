import api from './api';
const base='/configuracoes';
export const configuracoesApi={
  ler:()=>api.get(base).then(r=>r.data),
  empresa:d=>api.put(base+'/empresa',d).then(r=>r.data),
  preferencias:d=>api.put(base+'/preferencias',d).then(r=>r.data),
  perfil:nome=>api.put(base+'/perfil',{nome}).then(r=>r.data),
  senha:d=>api.post(base+'/senha',d).then(r=>r.data),
  solicitarEmail:d=>api.post(base+'/email/solicitar',d,{timeout:90000}).then(r=>r.data),
  confirmarEmail:d=>api.post(base+'/email/confirmar',d).then(r=>r.data)
};
