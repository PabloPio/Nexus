// Proteção complementar a cookies SameSite, sessão privada e CORS.
const seguros=new Set(['GET','HEAD','OPTIONS']);
function origemAutorizada({metodo,origin,referer,site,frontend,producao=false}){
  if(seguros.has(String(metodo).toUpperCase()))return true;
  if(site==='cross-site')return false;
  if(origin)return origin===frontend;
  if(referer){
    try{return new URL(referer).origin===frontend;}
    catch{return false;}
  }
  if(site==='same-origin')return true;
  // Conserva os testes locais por PowerShell/Postman sem Origin.
  // Produção exige evidencia de origem para métodos de alteração.
  return !producao&&(!site||site==='none');
}
module.exports={origemAutorizada};
