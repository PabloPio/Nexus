import { useEffect, useState } from 'react';
import Sidebar from './components/Sidebar';
import Header from './components/HeaderNotificacoes';
import { NotificacoesProvider } from './components/NotificacoesProvider';
import Notificacoes from './pages/Notificacoes';
import Dashboard from './pages/Dashboard';
import Login from './pages/Login';
import Estoque from './pages/Estoque';
import Clientes from './pages/Clientes';
import Vendas from './pages/Vendas';
import Lancamentos from './pages/Lancamentos';
import Relatorios from './pages/Relatorios';
import Metas from './pages/Metas';
import WhatsApp from './pages/WhatsApp';
import Configuracoes from './pages/Configuracoes';
import {configuracoesApi} from './services/configuracoesApi';
import {configPadrao,normalizarConfiguracao,nomeEmpresa} from './services/configuracoesDados.mjs';
import './styles/configuracoes.css';
import api, { mensagemErro } from './services/api';
import './styles/global.css';
import './styles/revisao.css';
import './styles/responsividade.css';
import PwaConexao from './pwa/PwaConexao';

function obterTokenReset() {
  const prefixo = '#redefinir-senha?';
  const hash = window.location.hash;
  return hash.startsWith(prefixo)
    ? new URLSearchParams(hash.slice(prefixo.length)).get('token') : null;
}

export default function App() {
  const [usuario, setUsuario] = useState(null);
  const [configConta,setConfigConta]=useState(null);
  const config=configConta&&usuario&&configConta.id===usuario.id?configConta.dados:configPadrao();
  const [pagina, setPagina] = useState('Dashboard');
  const [buscaDestino, setBuscaDestino] = useState({termo:'',rev:0});
  function navegar(destino,termo='') { setPagina(destino); setBuscaDestino(anterior=>({termo,rev:anterior.rev+1})); }
  const [carregando, setCarregando] = useState(true);
  const [aviso, setAviso] = useState('');
  const [erroInicial, setErroInicial] = useState('');
  const [erroSaida, setErroSaida] = useState('');
  const [saindo, setSaindo] = useState(false);
  const [tokenReset, setTokenReset] = useState(obterTokenReset);

  useEffect(() => {
    let ativo = true;
    api.get('/auth/me')
      .then(({ data }) => { if (ativo) setUsuario(data.usuario); })
      .catch(erro => {
        if (ativo && erro.response?.status !== 401) setErroInicial(mensagemErro(erro));
      })
      .finally(() => { if (ativo) setCarregando(false); });
    return () => { ativo = false; };
  }, []);

  useEffect(()=>{
    let ativo=true;
    if(!usuario?.id){setConfigConta(null);return;}
    const id=usuario.id;
    configuracoesApi.ler().then(d=>{
      if(ativo){
        const dados=normalizarConfiguracao(d);
        setConfigConta({id,dados});
        navegar(dados.preferencias.pagina_inicial);
      }
    }).catch(()=>{
      // Não bloqueia os módulos anteriores se a configuração não estiver instalada.
      if(ativo){setConfigConta({id,dados:configPadrao()});navegar('Dashboard');}
    });
    return()=>{ativo=false;};
  },[usuario?.id]);

  function atualizarConfig(dados){if(usuario)setConfigConta({id:usuario.id,dados});}
  function encerrarPorSeguranca(mensagem){
    setUsuario(null);setConfigConta(null);navegar('Dashboard');setAviso(mensagem);setErroInicial('');
  }

  useEffect(() => {
    function aoTrocarHash() {
      setTokenReset(obterTokenReset());
      setAviso('');
    }
    window.addEventListener('hashchange', aoTrocarHash);
    return () => window.removeEventListener('hashchange', aoTrocarHash);
  }, []);

  useEffect(() => {
    // Quando uma rota privada retornar 401, volta para o login.
    const interceptor = api.interceptors.response.use(
      resposta => resposta,
      erro => {
        if (erro.response?.status === 401 &&
            !String(erro.config?.url || '').startsWith('/auth/')) {
          setUsuario(null);
          setPagina('Dashboard');
          setAviso(anterior=>anterior||'Sua sessão expirou. Entre novamente.');
        }
        return Promise.reject(erro);
      }
    );
    return () => api.interceptors.response.eject(interceptor);
  }, []);

  function entrar(novoUsuario) {
    setConfigConta(null);
    setUsuario(novoUsuario);
    navegar('Dashboard');
    setAviso('');
    setErroInicial('');
    setErroSaida('');
  }

  function limparToken(mensagem = '') {
    // Limpa a URL e volta para a tela de login.
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    setTokenReset(null);
    if (mensagem) setUsuario(null);
    setAviso(mensagem);
    setErroInicial('');
  }

  async function sair() {
    setSaindo(true);
    setErroSaida('');
    try {
      await api.post('/auth/logout');
      setUsuario(null);
      setConfigConta(null);
      setPagina('Dashboard');
    } catch (erro) {
      setErroSaida(mensagemErro(erro));
    } finally {
      setSaindo(false);
    }
  }

  if (carregando) {
    return <main className="auth-loading" role="status">Carregando Nexus...</main>;
  }
  if (tokenReset || !usuario) {
    return <Login
      key={tokenReset || 'login'}
      aoEntrar={entrar}
      tokenReset={tokenReset}
      aoLimparToken={limparToken}
      avisoInicial={aviso}
      erroInicial={erroInicial}
    />;
  }
  if(configConta?.id!==usuario.id)return <main className="auth-loading" role="status">Carregando suas preferências...</main>;
  return (
    <NotificacoesProvider key={usuario.id} automaticas={config.preferencias.notificacoes_automaticas}>
    <div className={'app'+(config.preferencias.densidade==='compacta'?' cfg-compact':'')}>
      <Sidebar pagina={pagina === 'Nova venda' ? 'Vendas' : pagina} setPagina={navegar} usuario={usuario} empresaNome={nomeEmpresa(config.empresa)}
        aoSair={sair} saindo={saindo} />
      <main className="main-content">
        <Header aoNavegar={navegar} pagina={pagina} menuProps={{pagina:pagina==='Nova venda'?'Vendas':pagina,setPagina:navegar,usuario,empresaNome:nomeEmpresa(config.empresa),aoSair:sair,saindo}} />
        <PwaConexao/>
        {erroSaida && <p className="auth-feedback auth-error" role="alert">{erroSaida}</p>}
        {pagina === 'Dashboard' ? (
          <Dashboard setPagina={navegar} />
        ) : pagina === 'Estoque' ? (
          <Estoque key={buscaDestino.rev} buscaInicial={buscaDestino.termo} />
        ) : pagina === 'Clientes' ? (
          <Clientes key={buscaDestino.rev} buscaInicial={buscaDestino.termo} />
        ) : pagina === 'Vendas' || pagina === 'Nova venda' ? (
          <Vendas key={pagina+buscaDestino.rev} buscaInicial={buscaDestino.termo} iniciarNova={pagina === 'Nova venda'} />
        ) : pagina === 'Contas a receber' ? (
          <Vendas key={'fiados'+buscaDestino.rev} buscaInicial={buscaDestino.termo} modo="fiados" />
        ) : pagina === 'Histórico' ? (
          <Vendas key={'historico'+buscaDestino.rev} buscaInicial={buscaDestino.termo} modo="historico" />
        ) : pagina === 'Receitas' ? (
          <Lancamentos key="receita" tipo="receita" />
        ) : pagina === 'Relatórios' ? (
          <Relatorios empresa={config.empresa} />
        ) : pagina === 'WhatsApp' ? (
          <WhatsApp setPagina={navegar} />
        ) : pagina === 'Notificações' ? (
          <Notificacoes aoNavegar={navegar} />
        ) : pagina === 'Metas' ? (
          <Metas />
        ) : pagina === 'Configurações' ? (
          <Configuracoes usuario={usuario} aoPerfil={setUsuario} aoConfig={atualizarConfig} aoEncerrar={encerrarPorSeguranca} />
        ) : pagina === 'Despesas' ? (
          <Lancamentos key="despesa" tipo="despesa" />
        ) : (
          <section className="painel pagina-vazia">
            <h1>{pagina}</h1>
            <p>Esta funcionalidade será desenvolvida em breve.</p>
          </section>
        )}
      </main>
    </div>
    </NotificacoesProvider>
  );
}
