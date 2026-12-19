import {useEffect,useRef,useState} from 'react';
import {Bell,Search,X,CheckCheck,RefreshCw,ArrowRight} from 'lucide-react';
import {useNotificacoes} from './NotificacoesProvider';
import NotificacaoItem from './NotificacaoItem';
import api,{mensagemErro} from '../services/api';
import MobileNavigation from './MobileNavigation';
import '../styles/notificacoes.css';

export default function HeaderNotificacoes({aoNavegar,pagina,menuProps}){
  const n=useNotificacoes();
  const [aberto,setAberto]=useState(false),[busca,setBusca]=useState(''),[foco,setFoco]=useState(false);
  const [resultados,setResultados]=useState([]),[buscando,setBuscando]=useState(false),[erroBusca,setErroBusca]=useState('');
  const area=useRef(null);
  useEffect(()=>{
    const fechar=e=>{if(!area.current?.contains(e.target)){setAberto(false);setFoco(false);}};
    const escape=e=>{if(e.key==='Escape'){setAberto(false);setFoco(false);}};
    document.addEventListener('pointerdown',fechar);document.addEventListener('keydown',escape);
    return()=>{document.removeEventListener('pointerdown',fechar);document.removeEventListener('keydown',escape);};
  },[]);
  useEffect(()=>{setAberto(false);setFoco(false);setBusca('');},[pagina]);
  useEffect(()=>{
    let ativo=true;const controller=new AbortController();setResultados([]);setErroBusca('');
    if(busca.trim().length<2){setBuscando(false);return;}
    setBuscando(true);
    const timer=setTimeout(async()=>{
      try{
        const {data}=await api.get('/busca',{params:{q:busca.trim()},signal:controller.signal});
        if(ativo)setResultados(data.resultados);
      }catch(e){if(ativo)setErroBusca(mensagemErro(e));}
      finally{if(ativo)setBuscando(false);}
    },400);
    return()=>{ativo=false;clearTimeout(timer);controller.abort();};
  },[busca]);
  function navegar(destino,termo=''){setAberto(false);setBusca('');setFoco(false);aoNavegar(destino,termo);}
  return <header ref={area} className="nt-topbar">
    <MobileNavigation {...menuProps}/>
    <div className="nt-search-wrap">
      <div className="nt-search"><Search size={21}/><input type="search" maxLength={80} value={busca} aria-label="Pesquisa global" placeholder="Pesquisar clientes, produtos, vendas, dívidas..." onFocus={()=>{setFoco(true);setAberto(false);}} onChange={e=>{setBusca(e.target.value);setFoco(true);}}/></div>
      {foco&&busca.trim().length>=2&&<div className="nt-dropdown nt-search-results" role="region" aria-label="Resultados da pesquisa">
        {buscando?<p className="nt-empty">Pesquisando...</p>:erroBusca?<p className="nt-error">{erroBusca}</p>:!resultados.length?<p className="nt-empty">Nenhum resultado encontrado.</p>:resultados.map(r=><button type="button" className="nt-result" key={r.id} onClick={()=>navegar(r.pagina,r.termo)}><span><strong>{r.titulo}</strong><small>{r.descricao}</small></span><ArrowRight size={16}/></button>)}
      </div>}
    </div>
    <div className="nt-bell-wrap">
      <button type="button" className="nt-bell" aria-label={'Notificações: '+n.dados.nao_lidas+' não lidas'} aria-expanded={aberto} onClick={()=>{if(!aberto)n.atualizar();setAberto(!aberto);setFoco(false);}}><Bell size={23}/>{n.dados.nao_lidas>0&&<span className="nt-count">{n.dados.nao_lidas>99?'99+':n.dados.nao_lidas}</span>}</button>
      {aberto&&<section className="nt-dropdown nt-bell-menu" aria-label="Notificações recentes">
        <div className="nt-menu-head"><div><h2>Notificações</h2><small>{n.dados.nao_lidas} não lida(s)</small></div><button type="button" className="nt-icon-button" aria-label="Fechar notificações" onClick={()=>setAberto(false)}><X size={19}/></button></div>
        <div className="nt-menu-tools"><button type="button" className="nt-link" onClick={n.atualizar} disabled={n.ocupado}><RefreshCw size={14}/> Atualizar</button><button type="button" className="nt-link" disabled={n.ocupado||!n.dados.nao_lidas} onClick={()=>n.marcarTodas(n.dados.max_id)}><CheckCheck size={16}/> Ler todas</button></div>
        {n.erro&&<p className="nt-error" role="alert">{n.erro}</p>}
        <div className="nt-recent">{n.dados.notificacoes.slice(0,5).map(item=><NotificacaoItem compacto key={item.id} item={item} ocupado={n.ocupado} marcar={n.marcarLida} abrir={navegar}/>)}{!n.dados.notificacoes.length&&<p className="nt-empty">{n.ocupado?'Verificando alertas...':'Você está em dia!'}</p>}</div>
        <button type="button" className="nt-see-all" onClick={()=>navegar('Notificações')}>Ver todas as notificações <ArrowRight size={16}/></button>
      </section>}
    </div>
  </header>;
}
