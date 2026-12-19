const test=require('node:test');
const assert=require('node:assert/strict');
const {empresaValida,preferenciasValidas,nomeValido,senhaNovaValida,emailSolicitacao,emailConfirmacao,gerarCodigos,codigosConferem,padraoPreferencias}=require('../src/utils/configuracoes');
const {hashToken}=require('../src/utils/auth');
const {criarRepositorioConfiguracoes}=require('../src/models/configuracaoRepositorio');
const user={id:7,nome:'Pablo',email:'pablo@example.test',senha:'hash-atual',perfil:'admin'};
const sessao='a'.repeat(64);
const empresa={nome:' Pio Finds ',razao_social:'',email:' Comercial@Example.test ',telefone:'(21) 99999-9999',endereco:'Rua teste',versao:1};
const codigos=gerarCodigos();
const pedido={novo:'novo@example.test',atual:'senha-correta'};
const confirmacao={atual:'senha-correta',codigoAtual:codigos.atual,codigoNovo:codigos.novo};
const pendente={email_atual:user.email,novo_email:pedido.novo,codigo_atual_hash:codigos.hashAtual,codigo_novo_hash:codigos.hashNovo,credencial_hash:hashToken(user.senha)};

test('empresa valida e normaliza dados sem aceitar entradas indevidas',()=>{
  const d=empresaValida(empresa);
  assert.equal(d.nome,'Pio Finds');assert.equal(d.email,'comercial@example.test');
  assert.equal(d.versao,1);assert.equal(empresaValida({versao:1}).nome,'');
  for(const alteracao of [{versao:0},{email:'invalido'},{telefone:'abc123'},{nome:'a'.repeat(121)},{endereco:'a\nb'},{razao_social:[]}])assert.throws(()=>empresaValida({...empresa,...alteracao}));
});
test('preferências com lista permitida e booleano real',()=>{
  assert.deepEqual(preferenciasValidas(padraoPreferencias),padraoPreferencias);
  for(const d of [{pagina_inicial:'https://exemplo.test'},{densidade:'outro'},{notificacoes_automaticas:'false'}])assert.throws(()=>preferenciasValidas({...padraoPreferencias,...d}));
});
test('nome pessoal e senha validam comprimento, confirmação e mudança',()=>{
  assert.equal(nomeValido({nome:' Pablo '}),'Pablo');
  assert.throws(()=>nomeValido({nome:'  '}));
  const d={senha_atual:'senha-antiga',nova_senha:'nova-senha-longa!',confirmacao:'nova-senha-longa!'};
  assert.equal(senhaNovaValida(d).nova,d.nova_senha);
  for(const x of [{nova_senha:'curta'},{confirmacao:'different'},{senha_atual:d.nova_senha},{senha_atual:'a'.repeat(73)},{nova_senha:'😀'.repeat(19),confirmacao:'😀'.repeat(19)}])assert.throws(()=>senhaNovaValida({...d,...x}));
});
test('solicitação e confirmação validam e-mail e códigos completos',()=>{
  assert.equal(emailSolicitacao({novo_email:' NOVO@Example.test ',senha_atual:'x'}).novo,pedido.novo);
  assert.throws(()=>emailSolicitacao({novo_email:'x',senha_atual:'x'}));
  assert.equal(emailConfirmacao({codigo_atual:codigos.atual,codigo_novo:codigos.novo,senha_atual:'x'}).codigoAtual,codigos.atual);
  assert.throws(()=>emailConfirmacao({codigo_atual:'123',codigo_novo:codigos.novo,senha_atual:'x'}));
});
test('dois códigos aleatórios e hashes distintos; credencial alterada invalida pedido',()=>{
  assert.notEqual(codigos.atual,codigos.novo);
  assert.equal(codigos.hashAtual,hashToken(codigos.atual));
  assert.ok(codigosConferem(pendente,confirmacao,user));
  assert.equal(codigosConferem(pendente,{...confirmacao,codigoAtual:codigos.novo},user),false);
  assert.equal(codigosConferem(pendente,confirmacao,{...user,senha:'novo-hash'}),false);
  assert.equal(codigosConferem(pendente,confirmacao,{...user,email:'outro@example.test'}),false);
});
function mock(opcoes={}){
  const chamadas=[],emails=[];
  async function query(sql,args){
    chamadas.push([sql,args]);
    if(sql.includes('FROM usuarios WHERE id='))return [[user]];
    if(sql.includes('FROM sessoes_autenticacao WHERE token_hash'))return [opcoes.semSessao?[]:[{usuario_id:user.id}]];
    if(sql.includes('FROM usuarios WHERE email='))return [opcoes.jaExiste?[{id:2}]:[]];
    if(sql.includes('FROM alteracoes_email_nexus WHERE usuario_id=? AND solicitado_em'))return [opcoes.recente?[{usuario_id:user.id}]:[]];
    if(sql.includes('FROM alteracoes_email_nexus WHERE usuario_id=? AND expira_em'))return [opcoes.expirado?[]:[pendente]];
    if(sql.includes('FROM empresa_nexus'))return [[{...empresa}]];
    if(sql.includes('FROM preferencias_nexus'))return [opcoes.preferencias?[{...padraoPreferencias,notificacoes_automaticas:0}]:[]];
    if(sql.includes('UPDATE empresa_nexus'))return [{affectedRows:opcoes.conflito?0:1}];
    if(sql.includes('UPDATE usuarios SET email')&&opcoes.duplicado)throw Object.assign(new Error('duplicado'),{code:'ER_DUP_ENTRY'});
    return [{affectedRows:1}];
  }
  const c={query,execute:query,beginTransaction:async()=>chamadas.push(['begin']),commit:async()=>chamadas.push(['commit']),rollback:async()=>chamadas.push(['rollback']),release:()=>chamadas.push(['release'])};
  const pool={query,execute:query,getConnection:async()=>c};
  const bcrypt={compare:async(s,h)=>s==='senha-correta'&&h===user.senha,hash:async(s,c)=>'novo-hash:'+c};
  const enviarEmail=async(...args)=>{emails.push(args);if(opcoes.smtpErro)throw Error('SMTP indisponível');};
  const r=criarRepositorioConfiguracoes(pool,{bcrypt,enviarEmail,gerador:()=>codigos});
  return {r,chamadas,emails};
}
test('leitura retorna valores padrão e normaliza booleano do mysql',async()=>{
  assert.deepEqual((await mock().r.ler(7)).preferencias,padraoPreferencias);
  assert.equal((await mock({preferencias:true}).r.ler(7)).preferencias.notificacoes_automaticas,false);
});
test('salvar empresa exige sessão e versão, não altera outros registros',async()=>{
  const {r,chamadas}=mock();
  await r.salvarEmpresa(7,sessao,empresaValida(empresa));
  assert.deepEqual(chamadas.find(([x])=>x.includes('FROM sessoes_autenticacao'))[1],[hashToken(sessao),7]);
  assert.equal(chamadas.find(([x])=>x.includes('UPDATE empresa_nexus'))[1].at(-1),1);
  assert.deepEqual(chamadas.slice(-2).map(x=>x[0]),['commit','release']);
  const m=mock({conflito:true});
  await assert.rejects(m.r.salvarEmpresa(7,sessao,empresaValida(empresa)),{status:409});
  assert.deepEqual(m.chamadas.slice(-2).map(x=>x[0]),['rollback','release']);
});
test('perfil não devolve hash de senha e preferências limitam usuário',async()=>{
  const {r,chamadas}=mock();
  assert.deepEqual(await r.salvarNome(7,sessao,'Novo'),{id:7,nome:'Novo',email:user.email,perfil:'admin'});
  await r.salvarPreferencias(7,sessao,padraoPreferencias);
  assert.deepEqual(chamadas.find(([x])=>x.includes('INSERT INTO preferencias_nexus'))[1].slice(0,4),[7,'Dashboard','normal',true]);
});
test('sessão inválida impede alterações mesmo se middleware já aceitou',async()=>{
  const {r,chamadas}=mock({semSessao:true});
  await assert.rejects(r.salvarNome(7,sessao,'Novo'),{status:401});
  assert.equal(chamadas.some(([x])=>x.includes('UPDATE usuarios')),false);
  assert.deepEqual(chamadas.slice(-2).map(x=>x[0]),['rollback','release']);
});
test('senha errada não modifica dados; senha correta invalida sessões e recuperações',async()=>{
  const m=mock();
  await assert.rejects(m.r.alterarSenha(7,sessao,{atual:'incorreta',nova:'nova'}),{status:403});
  assert.equal(m.chamadas.some(([x])=>x.includes('UPDATE usuarios')),false);
  const {r,chamadas}=mock();
  await r.alterarSenha(7,sessao,{atual:'senha-correta',nova:'nova'});
  assert.deepEqual(chamadas.find(([x])=>x.includes('UPDATE usuarios SET senha'))[1],['novo-hash:12',7]);
  assert.equal(chamadas.filter(([x])=>x.startsWith('DELETE FROM')).length,3);
  assert.ok(chamadas.filter(([x])=>x.startsWith('DELETE FROM')).every(x=>x[1][0]===7));
});
test('pedido envia códigos separados apenas após persistir hashes',async()=>{
  const {r,chamadas,emails}=mock();
  await r.solicitarEmail(7,sessao,pedido);
  const args=chamadas.find(([x])=>x.includes('INSERT INTO alteracoes_email_nexus'))[1];
  assert.deepEqual(args,[7,user.email,pedido.novo,codigos.hashAtual,codigos.hashNovo,hashToken(user.senha)]);
  assert.equal(chamadas.some(([x])=>x.includes('UPDATE usuarios SET email')),false);
  assert.equal(emails.length,2);assert.equal(emails[0][0],user.email);assert.equal(emails[1][0],pedido.novo);
  assert.match(emails[0][2],new RegExp(codigos.atual));assert.ok(!emails[0][2].includes(codigos.novo));
});
test('pedido bloqueia e-mail existente, repetido e intervalo de reenvio',async()=>{
  await assert.rejects(mock({jaExiste:true}).r.solicitarEmail(7,sessao,pedido),{status:409});
  await assert.rejects(mock({recente:true}).r.solicitarEmail(7,sessao,pedido),{status:429});
  await assert.rejects(mock().r.solicitarEmail(7,sessao,{...pedido,novo:user.email}),{status:400});
});
test('falha SMTP elimina somente pedido correspondente e mantém acesso anterior',async()=>{
  const {r,chamadas}=mock({smtpErro:true});
  await assert.rejects(r.solicitarEmail(7,sessao,pedido),{status:503});
  const apagar=chamadas.find(([x])=>x.includes('DELETE FROM alteracoes_email_nexus WHERE usuario_id=? AND codigo_atual_hash=?'));
  assert.deepEqual(apagar[1],[7,codigos.hashAtual]);
  assert.equal(chamadas.some(([x])=>x.includes('UPDATE usuarios SET email')),false);
});
test('confirmação exige os dois códigos e pedido válido; encerra sessões',async()=>{
  const m=mock();
  await assert.rejects(m.r.confirmarEmail(7,sessao,{...confirmacao,codigoNovo:codigos.atual}),{status:400});
  assert.equal(m.chamadas.some(([x])=>x.includes('UPDATE usuarios SET email')),false);
  await assert.rejects(mock({expirado:true}).r.confirmarEmail(7,sessao,confirmacao),{status:400});
  const {r,chamadas}=mock();
  await r.confirmarEmail(7,sessao,confirmacao);
  assert.deepEqual(chamadas.find(([x])=>x.includes('UPDATE usuarios SET email'))[1],[pedido.novo,7]);
  assert.equal(chamadas.filter(([x])=>x.startsWith('DELETE FROM')).length,3);
});
test('e-mail ocupado durante confirmação gera conflito e rollback',async()=>{
  const {r,chamadas}=mock({duplicado:true});
  await assert.rejects(r.confirmarEmail(7,sessao,confirmacao),{status:409});
  assert.deepEqual(chamadas.slice(-2).map(x=>x[0]),['rollback','release']);
  assert.equal(chamadas.some(([x])=>x.startsWith('DELETE FROM')),false);
});
