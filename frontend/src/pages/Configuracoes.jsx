import {useEffect,useRef,useState} from 'react';
import {User,Building2,Shield,Settings2,Database,Save,Mail,Lock,CheckCircle,AlertTriangle,RefreshCw,KeyRound} from 'lucide-react';
import {configuracoesApi as api} from '../services/configuracoesApi';
import {mensagemErro} from '../services/api';
import {configPadrao,normalizarConfiguracao,paginasIniciais} from '../services/configuracoesDados.mjs';
import '../styles/configuracoes.css';
import {Download} from 'lucide-react';
import PwaPainel from '../pwa/PwaPainel';

const abas=[['perfil','Minha conta',User],['empresa','Empresa',Building2],['seguranca','Segurança',Shield],['preferencias','Preferências',Settings2],['backup','Backup e restauração',Database],['app','Instalar aplicativo',Download]];
const senhaVazia={senha_atual:'',nova_senha:'',confirmacao:''};
const pedidoVazio={novo_email:'',senha_atual:''};
const confirmacaoVazia={codigo_atual:'',codigo_novo:'',senha_atual:''};
function Campo({label,value,onChange,type='text',required=false,maxLength,autoComplete,placeholder,disabled=false}){
  return <label className="cfg-field"><span>{label}</span><input type={type} value={value??''} required={required} maxLength={maxLength} autoComplete={autoComplete} placeholder={placeholder} disabled={disabled} onChange={e=>onChange(e.target.value)}/></label>;
}
function Salvar({ocupado,children='Salvar alterações',disabled=false,Icone=Save}){
  return <button type="submit" className="cfg-primary" disabled={ocupado||disabled}><Icone size={17}/>{ocupado?'Aguarde...':children}</button>;
}
function Painel({titulo,descricao,Icone,children}){
  return <section className="cfg-panel"><div className="cfg-panel-head"><span className="cfg-panel-icon"><Icone size={21}/></span><div><h2>{titulo}</h2>{descricao&&<p>{descricao}</p>}</div></div>{children}</section>;
}
function Backup(){
  return <div className="cfg-stack">
    <Painel titulo="Criar backup" descricao="Exporte a estrutura e todos os registros do banco usando o MySQL Workbench." Icone={Database}>
      <ol className="cfg-steps">
        <li>Pare os dois servidores no VS Code e abra o MySQL Workbench.</li>
        <li>Na conexão local, abra <strong>Server → Data Export</strong>.</li>
        <li>Selecione o esquema Nexus e todas as tabelas. Escolha <strong>Dump Structure and Data</strong> e <strong>Export to Self-Contained File</strong>.</li>
        <li>Desmarque <strong>Include Create Schema</strong>. Salve o arquivo SQL em uma pasta privada e clique em <strong>Start Export</strong>.</li>
        <li>Verifique se a operação terminou sem erros. Guarde também uma cópia da pasta do projeto, com acesso restrito.</li>
      </ol>
      <div className="cfg-notice"><Shield size={19}/><p>O backup contém dados privados, inclusive registros financeiros e informações de autenticação. Guarde-o em local protegido; não compartilhe o arquivo ou o .env.</p></div>
    </Painel>
    <Painel titulo="Restaurar com segurança" descricao="Primeiro teste a cópia, sem sobrescrever o banco que você usa." Icone={RefreshCw}>
      <ol className="cfg-steps">
        <li>Antes de importar, confirme que o SQL foi gerado por você, não contém USE ou CREATE DATABASE apontando para o banco original nem nomes de tabelas qualificados com o esquema original.</li>
        <li>No Workbench abra <strong>Server → Data Import</strong>, escolha o arquivo e use <strong>New</strong> para criar um esquema vazio e exclusivo chamado nexus_restauracao.</li>
        <li>Confira o esquema de destino e inicie a importação. Se ocorrer qualquer erro, não mude a conexão do Nexus.</li>
        <li>Execute os scripts de verificação e revogação de sessões da cópia incluídos na atualização. Compare os registros com seu backup.</li>
        <li>Somente após validar, ajuste o nome do banco no .env de uma cópia do projeto, reinicie e teste com a senha válida na data do backup.</li>
      </ol>
      <div className="cfg-warning"><AlertTriangle size={20}/><p>Não importe por cima do banco original. O Nexus não executa restaurações pelo navegador. Leia o guia do ZIP para evitar perda de dados.</p></div>
    </Painel>
  </div>;
}
export default function Configuracoes({usuario,aoPerfil,aoConfig,aoEncerrar}){
  const [aba,setAba]=useState('perfil'),[nome,setNome]=useState(usuario.nome);
  const [dados,setDados]=useState(configPadrao);
  const [pronto,setPronto]=useState(false),[carregando,setCarregando]=useState(true),[erroCarga,setErroCarga]=useState('');
  const [ocupado,setOcupado]=useState(false),[aviso,setAviso]=useState(''),[erro,setErro]=useState('');
  const [senha,setSenha]=useState(senhaVazia),[pedido,setPedido]=useState(pedidoVazio),[confirmacao,setConfirmacao]=useState(confirmacaoVazia);
  const trava=useRef(false),geracao=useRef(0);
  async function carregar(){
    const g=++geracao.current;
    setCarregando(true);setErroCarga('');
    try{const r=normalizarConfiguracao(await api.ler());if(g===geracao.current){setDados(r);setPronto(true);aoConfig(r);}}
    catch(e){if(g===geracao.current){setPronto(false);setErroCarga(mensagemErro(e));}}
    finally{if(g===geracao.current)setCarregando(false);}
  }
  useEffect(()=>{carregar();return()=>{geracao.current++;};},[]);
  async function executar(fn){
    if(trava.current)return;
    trava.current=true;setOcupado(true);setAviso('');setErro('');
    try{await fn();}catch(e){setErro(mensagemErro(e));}
    finally{trava.current=false;setOcupado(false);}
  }
  function trocar(id){if(ocupado)return;setAba(id);setAviso('');setErro('');setSenha(senhaVazia);setPedido(pedidoVazio);setConfirmacao(confirmacaoVazia);}
  function atualizarEmpresa(chave,v){setDados(d=>({...d,empresa:{...d.empresa,[chave]:v}}));}
  function atualizarPreferencia(chave,v){setDados(d=>({...d,preferencias:{...d.preferencias,[chave]:v}}));}
  function salvarDados(r){const d=normalizarConfiguracao(r);setDados(d);aoConfig(d);setAviso(r.mensagem);}
  const desabilitar=ocupado||carregando||!pronto;
  return <section className="cfg-page">
    <header className="cfg-heading"><div><span>ADMINISTRAÇÃO</span><h1>Configurações</h1><p>Gerencie sua conta, empresa e preferências do Nexus.</p></div><div className="cfg-admin"><Shield size={17}/> Administrador</div></header>
    <nav className="cfg-tabs" aria-label="Seções de configurações">{abas.map(([id,label,Icone])=><button key={id} type="button" disabled={ocupado} aria-current={aba===id?'page':undefined} className={aba===id?'cfg-tab-active':''} onClick={()=>trocar(id)}><Icone size={18}/>{label}</button>)}</nav>
    {erroCarga&&<div className="cfg-error" role="alert">{erroCarga}<button type="button" disabled={carregando||ocupado} onClick={carregar}>Tentar novamente</button></div>}
    {erro&&<div className="cfg-error" role="alert">{erro}</div>}
    {aviso&&<div className="cfg-success" role="status"><CheckCircle size={18}/>{aviso}</div>}
    {aba==='perfil'&&<Painel titulo="Meu perfil" descricao="Atualize seu nome de exibição." Icone={User}>
      <form onSubmit={e=>{e.preventDefault();executar(async()=>{const r=await api.perfil(nome);aoPerfil(r.usuario);setNome(r.usuario.nome);setAviso(r.mensagem);});}} className="cfg-form">
        <div className="cfg-profile"><div className="cfg-avatar">{(usuario.nome||'N').charAt(0).toUpperCase()}</div><div><strong>{usuario.nome}</strong><small>{usuario.email}</small><span>Administrador</span></div></div>
        <div className="cfg-fields"><Campo label="Nome completo" value={nome} onChange={setNome} required maxLength={100} autoComplete="name" disabled={ocupado}/><Campo label="E-mail de acesso" value={usuario.email} onChange={()=>{}} type="email" disabled/></div>
        <p className="cfg-help">Para trocar o e-mail de acesso, use a aba Segurança.</p>
        <Salvar ocupado={ocupado}/>
      </form>
    </Painel>}
    {aba==='empresa'&&<Painel titulo="Dados da empresa" descricao="O nome da empresa aparece na barra lateral e nos relatórios PDF e Excel." Icone={Building2}>
      <form className="cfg-form" onSubmit={e=>{e.preventDefault();if(!desabilitar)executar(async()=>salvarDados(await api.empresa(dados.empresa)));}}>
        {carregando?<p role="status">Carregando dados...</p>:<div className="cfg-fields">
          <Campo label="Nome fantasia" placeholder="Ex.: Pio Finds" maxLength={120} value={dados.empresa.nome} onChange={v=>atualizarEmpresa('nome',v)} disabled={desabilitar}/>
          <Campo label="Razão social (opcional)" maxLength={160} value={dados.empresa.razao_social} onChange={v=>atualizarEmpresa('razao_social',v)} disabled={desabilitar}/>
          <Campo label="E-mail comercial (opcional)" type="email" maxLength={150} value={dados.empresa.email} onChange={v=>atualizarEmpresa('email',v)} disabled={desabilitar}/>
          <Campo label="Telefone comercial (opcional)" type="tel" maxLength={30} value={dados.empresa.telefone} onChange={v=>atualizarEmpresa('telefone',v)} disabled={desabilitar}/>
          <div className="cfg-span"><Campo label="Endereço (opcional)" maxLength={240} value={dados.empresa.endereco} onChange={v=>atualizarEmpresa('endereco',v)} disabled={desabilitar}/></div>
        </div>}
        <Salvar ocupado={ocupado} disabled={desabilitar}/>
      </form>
    </Painel>}
    {aba==='seguranca'&&<div className="cfg-stack">
      <Painel titulo="Alterar senha" descricao="Após a mudança, sua conta será desconectada de todas as sessões." Icone={Lock}>
        <form className="cfg-form" onSubmit={e=>{e.preventDefault();executar(async()=>{try{const r=await api.senha(senha);aoEncerrar(r.mensagem);}finally{setSenha(senhaVazia);}});}}>
          <div className="cfg-fields">
            <Campo label="Senha atual" type="password" autoComplete="current-password" required value={senha.senha_atual} onChange={v=>setSenha(d=>({...d,senha_atual:v}))} disabled={ocupado}/>
            <Campo label="Nova senha" type="password" autoComplete="new-password" required value={senha.nova_senha} onChange={v=>setSenha(d=>({...d,nova_senha:v}))} disabled={ocupado}/>
            <Campo label="Confirmar nova senha" type="password" autoComplete="new-password" required value={senha.confirmacao} onChange={v=>setSenha(d=>({...d,confirmacao:v}))} disabled={ocupado}/>
          </div>
          <p className="cfg-help">Use pelo menos 12 caracteres e até 72 bytes. Não reutilize a senha anterior.</p>
          <Salvar ocupado={ocupado} Icone={KeyRound}>Alterar senha</Salvar>
        </form>
      </Painel>
      <Painel titulo="Alterar e-mail de acesso" descricao="Confirme a senha atual e a propriedade dos dois endereços." Icone={Mail}>
        <div className="cfg-notice"><Shield size={19}/><p>Seu e-mail atual continuará funcionando até que você confirme os dois códigos. Eles expiram em 30 minutos. Em modo de teste local, os códigos aparecem no terminal do backend; para o envio real, configure SMTP.</p></div>
        <form className="cfg-form cfg-divider" onSubmit={e=>{e.preventDefault();executar(async()=>{try{const r=await api.solicitarEmail(pedido);setAviso(r.mensagem);setConfirmacao(confirmacaoVazia);}finally{setPedido(d=>({...d,senha_atual:''}));}});}}>
          <h3>1. Solicitar códigos</h3>
          <div className="cfg-fields"><Campo label="Novo e-mail" type="email" autoComplete="email" required maxLength={150} value={pedido.novo_email} onChange={v=>setPedido(d=>({...d,novo_email:v}))} disabled={ocupado}/>
          <Campo label="Senha atual" type="password" autoComplete="current-password" required value={pedido.senha_atual} onChange={v=>setPedido(d=>({...d,senha_atual:v}))} disabled={ocupado}/></div>
          <Salvar ocupado={ocupado} Icone={Mail}>Enviar códigos</Salvar>
        </form>
        <form className="cfg-form cfg-divider" onSubmit={e=>{e.preventDefault();executar(async()=>{try{const r=await api.confirmarEmail({...confirmacao,codigo_atual:confirmacao.codigo_atual.trim(),codigo_novo:confirmacao.codigo_novo.trim()});aoEncerrar(r.mensagem);}finally{setConfirmacao(d=>({...d,senha_atual:''}));}});}}>
          <h3>2. Confirmar alteração</h3>
          <div className="cfg-fields">
            <Campo label="Código do e-mail atual" type="password" autoComplete="off" required maxLength={64} value={confirmacao.codigo_atual} onChange={v=>setConfirmacao(d=>({...d,codigo_atual:v}))} disabled={ocupado}/>
            <Campo label="Código do novo e-mail" type="password" autoComplete="off" required maxLength={64} value={confirmacao.codigo_novo} onChange={v=>setConfirmacao(d=>({...d,codigo_novo:v}))} disabled={ocupado}/>
            <Campo label="Sua senha atual" type="password" autoComplete="current-password" required value={confirmacao.senha_atual} onChange={v=>setConfirmacao(d=>({...d,senha_atual:v}))} disabled={ocupado}/>
          </div>
          <Salvar ocupado={ocupado} Icone={CheckCircle}>Confirmar novo e-mail</Salvar>
        </form>
      </Painel>
    </div>}
    {aba==='preferencias'&&<Painel titulo="Personalizar o Nexus" descricao="Essas preferências são salvas na sua conta." Icone={Settings2}>
      <form className="cfg-form" onSubmit={e=>{e.preventDefault();if(!desabilitar)executar(async()=>salvarDados(await api.preferencias(dados.preferencias)));}}>
        {carregando?<p role="status">Carregando preferências...</p>:<>
          <div className="cfg-fields">
            <label className="cfg-field"><span>Página inicial após entrar</span><select disabled={desabilitar} value={dados.preferencias.pagina_inicial} onChange={e=>atualizarPreferencia('pagina_inicial',e.target.value)}>{paginasIniciais.map(p=><option key={p}>{p}</option>)}</select></label>
            <label className="cfg-field"><span>Espaçamento das tabelas e do menu</span><select disabled={desabilitar} value={dados.preferencias.densidade} onChange={e=>atualizarPreferencia('densidade',e.target.value)}><option value="normal">Confortável</option><option value="compacta">Compacto</option></select></label>
          </div>
          <label className="cfg-toggle"><div><strong>Sincronização automática de notificações</strong><span>Verifica alertas a cada 45 segundos quando a aba do Nexus está visível e conectada. Desligar mantém a atualização manual.</span></div><input type="checkbox" role="switch" disabled={desabilitar} checked={dados.preferencias.notificacoes_automaticas} onChange={e=>atualizarPreferencia('notificacoes_automaticas',e.target.checked)}/></label>
        </>}
        <Salvar ocupado={ocupado} disabled={desabilitar}/>
      </form>
    </Painel>}
    {aba==='backup'&&<Backup/>}
    {aba==='app'&&<PwaPainel/>}
  </section>;
}
