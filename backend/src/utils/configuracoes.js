const {ErroComercial,inteiro,texto}=require('./comercial');
const {emailNormalizado,senhaValida,novoToken,hashToken,tokenValido}=require('./auth');
const {timingSafeEqual}=require('node:crypto');
const padraoPreferencias=Object.freeze({pagina_inicial:'Dashboard',densidade:'normal',notificacoes_automaticas:true});
const paginas=['Dashboard','Estoque','Vendas','Clientes','Contas a receber'];
function corpo(d){if(!d||typeof d!=='object'||Array.isArray(d))throw new ErroComercial('Dados inválidos.');return d;}
function campo(v,n,max,obrigatorio=false){
  const s=texto(v,n,max,obrigatorio);
  if(/[\x00-\x1f\x7f]/.test(s))throw new ErroComercial(n+' contém caracteres inválidos.');
  return s;
}
function email(v,obrigatorio=true){
  if(!obrigatorio&&(v==null||typeof v==='string'&&!v.trim()))return '';
  const e=emailNormalizado(v);
  if(!e)throw new ErroComercial('Informe um e-mail válido.');
  return e;
}
function empresaValida(d){
  corpo(d);
  const telefone=campo(d.telefone,'Telefone',30);
  if(telefone&&!/^\+?[0-9 ()-]{7,30}$/.test(telefone))throw new ErroComercial('Informe um telefone válido, com DDD.');
  if(telefone&&telefone.replace(/\D/g,'').length<8)throw new ErroComercial('Informe um telefone válido.');
  return {nome:campo(d.nome,'Nome da empresa',120),razao_social:campo(d.razao_social,'Razão social',160),email:email(d.email,false),telefone,
    endereco:campo(d.endereco,'Endereço',240),versao:inteiro(d.versao,'Versão')};
}
function preferenciasValidas(d){
  corpo(d);
  if(!paginas.includes(d.pagina_inicial)||!['normal','compacta'].includes(d.densidade)||typeof d.notificacoes_automaticas!=='boolean')
    throw new ErroComercial('Preferências inválidas.');
  return {pagina_inicial:d.pagina_inicial,densidade:d.densidade,notificacoes_automaticas:d.notificacoes_automaticas};
}
function nomeValido(d){return campo(corpo(d).nome,'Nome',100,true);}
function senhaAtualValida(v){
  if(typeof v!=='string'||!v.length||Buffer.byteLength(v,'utf8')>72)throw new ErroComercial('Informe a senha atual.');
  return v;
}
function senhaNovaValida(d){
  corpo(d);
  const atual=senhaAtualValida(d.senha_atual);
  if(!senhaValida(d.nova_senha))throw new ErroComercial('Use uma nova senha de pelo menos 12 caracteres e até 72 bytes.');
  if(d.nova_senha!==d.confirmacao)throw new ErroComercial('As senhas não coincidem.');
  if(d.nova_senha===atual)throw new ErroComercial('A nova senha deve ser diferente da atual.');
  return {atual,nova:d.nova_senha};
}
function emailSolicitacao(d){corpo(d);return {novo:email(d.novo_email),atual:senhaAtualValida(d.senha_atual)};}
function emailConfirmacao(d){
  corpo(d);
  if(!tokenValido(d.codigo_atual)||!tokenValido(d.codigo_novo))throw new ErroComercial('Copie integralmente os dois códigos de confirmação.');
  return {codigoAtual:d.codigo_atual,codigoNovo:d.codigo_novo,atual:senhaAtualValida(d.senha_atual)};
}
function gerarCodigos(){
  const atual=novoToken(),novo=novoToken();
  return {atual,novo,hashAtual:hashToken(atual),hashNovo:hashToken(novo)};
}
function iguaisHash(a,b){
  return typeof a==='string'&&typeof b==='string'&&/^[a-f0-9]{64}$/.test(a)&&/^[a-f0-9]{64}$/.test(b)&&timingSafeEqual(Buffer.from(a,'hex'),Buffer.from(b,'hex'));
}
function codigosConferem(pendente,codigos,usuario){
  return !!pendente&&pendente.email_atual===usuario.email&&
    iguaisHash(pendente.credencial_hash,hashToken(usuario.senha))&&
    iguaisHash(pendente.codigo_atual_hash,hashToken(codigos.codigoAtual))&&iguaisHash(pendente.codigo_novo_hash,hashToken(codigos.codigoNovo));
}
module.exports={padraoPreferencias,paginas,empresaValida,preferenciasValidas,nomeValido,senhaNovaValida,emailSolicitacao,emailConfirmacao,gerarCodigos,codigosConferem};
