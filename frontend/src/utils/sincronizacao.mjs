// Pequena proteção para evitar consultas repetidas ao voltar para uma aba.
export function deveSincronizar({automaticas,visivel,online,agora,ultima,intervalo=45000}){
  return automaticas&&visivel&&online&&(ultima===null||agora-ultima>=intervalo);
}
