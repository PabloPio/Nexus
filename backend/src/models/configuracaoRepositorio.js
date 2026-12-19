const {ErroComercial}=require('../utils/comercial');
const {hashToken,tokenValido,usuarioPublico}=require('../utils/auth');
const {padraoPreferencias,gerarCodigos,codigosConferem}=require('../utils/configuracoes');
function criarRepositorioConfiguracoes(pool,{bcrypt,enviarEmail,gerador=gerarCodigos}){
  async function transacao(fn){
    const c=await pool.getConnection();
    try{await c.beginTransaction();const r=await fn(c);await c.commit();return r;}
    catch(e){await c.rollback().catch(()=>{});throw e;}finally{c.release();}
  }
  async function bloquearUsuario(c,id,token){
    if(!tokenValido(token))throw new ErroComercial('Sessão inválida. Entre novamente.',401);
    const [rows]=await c.execute("SELECT id,nome,email,senha,perfil FROM usuarios WHERE id=? AND ativo=TRUE AND perfil='admin' FOR UPDATE",[id]);
    const u=rows[0];
    if(!u)throw new ErroComercial('Sessão inválida. Entre novamente.',401);
    const [s]=await c.execute('SELECT usuario_id FROM sessoes_autenticacao WHERE token_hash=? AND usuario_id=? AND expira_em>NOW() FOR UPDATE',[hashToken(token),id]);
    if(!s.length)throw new ErroComercial('Sessão expirada. Entre novamente.',401);
    return u;
  }
  async function conferirSenha(u,senha){
    // 403 (não 401): senha errada não derruba a sessão da interface.
    if(!await bcrypt.compare(senha,u.senha))throw new ErroComercial('A senha atual está incorreta.',403);
  }
  async function invalidar(c,id){
    await c.execute('DELETE FROM alteracoes_email_nexus WHERE usuario_id=?',[id]);
    await c.execute('DELETE FROM recuperacoes_senha WHERE usuario_id=?',[id]);
    await c.execute('DELETE FROM sessoes_autenticacao WHERE usuario_id=?',[id]);
  }
  function avisar(email,assunto,texto){
    Promise.resolve().then(()=>enviarEmail(email,assunto,texto)).catch(()=>console.error('Falha no envio de aviso de segurança.'));
  }
  async function ler(id,executor=pool){
    const [empresas]=await executor.query('SELECT nome,razao_social,email,telefone,endereco,versao FROM empresa_nexus WHERE id=1');
    if(!empresas.length)throw new ErroComercial('Execute novamente database/08_configuracoes.sql.',503);
    const [p]=await executor.execute('SELECT pagina_inicial,densidade,notificacoes_automaticas FROM preferencias_nexus WHERE usuario_id=?',[id]);
    return {empresa:empresas[0],preferencias:p.length?{...p[0],notificacoes_automaticas:!!Number(p[0].notificacoes_automaticas)}:{...padraoPreferencias}};
  }
  async function salvarEmpresa(id,token,e){
    return transacao(async c=>{
      await bloquearUsuario(c,id,token);
      const [r]=await c.execute('UPDATE empresa_nexus SET nome=?,razao_social=?,email=?,telefone=?,endereco=?,versao=versao+1 WHERE id=1 AND versao=?',
        [e.nome,e.razao_social,e.email,e.telefone,e.endereco,e.versao]);
      if(!r.affectedRows)throw new ErroComercial('Os dados foram alterados em outra aba. Recarregue as configurações antes de salvar.',409);
      return ler(id,c);
    });
  }
  async function salvarPreferencias(id,token,p){
    return transacao(async c=>{
      await bloquearUsuario(c,id,token);
      await c.execute(`INSERT INTO preferencias_nexus (usuario_id,pagina_inicial,densidade,notificacoes_automaticas)
        VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE pagina_inicial=?,densidade=?,notificacoes_automaticas=?`,
        [id,p.pagina_inicial,p.densidade,p.notificacoes_automaticas,p.pagina_inicial,p.densidade,p.notificacoes_automaticas]);
      return ler(id,c);
    });
  }
  async function salvarNome(id,token,nome){
    return transacao(async c=>{
      const u=await bloquearUsuario(c,id,token);
      await c.execute('UPDATE usuarios SET nome=? WHERE id=?',[nome,id]);
      return usuarioPublico({...u,nome});
    });
  }
  async function alterarSenha(id,token,d){
    // Hash custoso fora da transação; a senha atual e a sessão serão verificadas sob lock.
    const nova=await bcrypt.hash(d.nova,12);
    const email=await transacao(async c=>{
      const u=await bloquearUsuario(c,id,token);
      await conferirSenha(u,d.atual);
      await c.execute('UPDATE usuarios SET senha=? WHERE id=?',[nova,id]);
      await invalidar(c,id);
      return u.email;
    });
    avisar(email,'Nexus | Senha alterada','A senha da sua conta foi alterada. Todas as sessões anteriores foram encerradas. Se não reconhece a ação, recupere a conta.');
  }
  async function solicitarEmail(id,token,d){
    const codigos=gerador();
    const anterior=await transacao(async c=>{
      const u=await bloquearUsuario(c,id,token);
      await conferirSenha(u,d.atual);
      if(d.novo===u.email)throw new ErroComercial('O novo e-mail deve ser diferente do atual.');
      const [existente]=await c.execute('SELECT id FROM usuarios WHERE email=? AND id<>? LIMIT 1',[d.novo,id]);
      if(existente.length)throw new ErroComercial('Este e-mail já está em uso.',409);
      const [recente]=await c.execute('SELECT usuario_id FROM alteracoes_email_nexus WHERE usuario_id=? AND solicitado_em>DATE_SUB(NOW(),INTERVAL 2 MINUTE)',[id]);
      if(recente.length)throw new ErroComercial('Aguarde dois minutos antes de solicitar novos códigos.',429);
      await c.execute('DELETE FROM alteracoes_email_nexus WHERE usuario_id=?',[id]);
      await c.execute(`INSERT INTO alteracoes_email_nexus (usuario_id,email_atual,novo_email,codigo_atual_hash,codigo_novo_hash,credencial_hash,expira_em)
        VALUES (?,?,?,?,?,?,DATE_ADD(NOW(),INTERVAL 30 MINUTE))`,[id,u.email,d.novo,codigos.hashAtual,codigos.hashNovo,hashToken(u.senha)]);
      return u.email;
    });
    try{
      await Promise.all([
        enviarEmail(anterior,'Nexus | Confirme seu e-mail atual','Foi solicitada a troca do seu e-mail de acesso. Se reconhece a solicitação, copie o código abaixo no Nexus, em Configurações > Segurança. O código expira em 30 minutos. Não compartilhe.\n\n'+codigos.atual),
        enviarEmail(d.novo,'Nexus | Confirme seu novo e-mail','Para confirmar que este endereço é seu, copie o código abaixo no Nexus, em Configurações > Segurança. O código expira em 30 minutos. Não compartilhe.\n\n'+codigos.novo)
      ]);
    }catch(e){
      // Não apaga uma solicitação concorrente mais recente.
      await pool.execute('DELETE FROM alteracoes_email_nexus WHERE usuario_id=? AND codigo_atual_hash=?',[id,codigos.hashAtual]).catch(()=>{});
      throw new ErroComercial('Não foi possível enviar os dois códigos. Confira a configuração SMTP e tente novamente.',503);
    }
  }
  async function confirmarEmail(id,token,d){
    let enderecos;
    try{
      enderecos=await transacao(async c=>{
        const u=await bloquearUsuario(c,id,token);
        await conferirSenha(u,d.atual);
        const [p]=await c.execute('SELECT email_atual,novo_email,codigo_atual_hash,codigo_novo_hash,credencial_hash FROM alteracoes_email_nexus WHERE usuario_id=? AND expira_em>NOW() FOR UPDATE',[id]);
        if(!codigosConferem(p[0],d,u))throw new ErroComercial('Códigos inválidos, expirados ou solicitação substituída. Solicite novos códigos.');
        await c.execute('UPDATE usuarios SET email=? WHERE id=?',[p[0].novo_email,id]);
        await invalidar(c,id);
        return [u.email,p[0].novo_email];
      });
    }catch(e){if(e.code==='ER_DUP_ENTRY')throw new ErroComercial('O novo e-mail já está em uso.',409);throw e;}
    for(const email of enderecos)avisar(email,'Nexus | E-mail de acesso alterado','O e-mail da sua conta Nexus foi alterado. Entre com o novo endereço. Todas as sessões anteriores foram encerradas.');
  }
  return {ler,salvarEmpresa,salvarPreferencias,salvarNome,alterarSenha,solicitarEmail,confirmarEmail};
}
module.exports={criarRepositorioConfiguracoes};
