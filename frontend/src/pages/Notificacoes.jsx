import {useEffect,useState} from 'react';
import {Bell,CheckCheck,RefreshCw,AlertTriangle,ChevronLeft,ChevronRight} from 'lucide-react';
import {useNotificacoes} from '../components/NotificacoesProvider';
import NotificacaoItem,{categorias} from '../components/NotificacaoItem';
import {notificacoesApi} from '../services/notificacoesApi';
import {mensagemErro} from '../services/api';
import '../styles/notificacoes.css';
const limite=30;
export default function Notificacoes({aoNavegar}){
  const n=useNotificacoes();
  const [filtro,setFiltro]=useState('todas'),[categoria,setCategoria]=useState('todas'),[offset,setOffset]=useState(0);
  const [lista,setLista]=useState(null),[erro,setErro]=useState(''),[carregando,setCarregando]=useState(true),[tentativa,setTentativa]=useState(0);
  useEffect(()=>{
    let vivo=true;setCarregando(true);setErro('');
    notificacoesApi.listar({filtro,categoria,limite,offset}).then(r=>{
      if(!vivo)return;
      if(offset>0&&offset>=r.total){setOffset(Math.max(0,Math.floor((r.total-1)/limite)*limite));return;}
      setLista(r);
    }).catch(e=>{if(vivo)setErro(mensagemErro(e));}).finally(()=>{if(vivo)setCarregando(false);});
    return()=>{vivo=false;};
  },[filtro,categoria,offset,n.revisao,tentativa]);
  return <section className="nt-page">
    <div className="nt-page-head"><div><small>CRÉDITO E GESTÃO</small><h1>Notificações</h1><p>Acompanhe os alertas e as atividades do seu negócio.</p></div><button type="button" className="nt-primary" disabled={n.ocupado} onClick={n.atualizar}><RefreshCw size={17}/> {n.ocupado?'Atualizando...':'Atualizar alertas'}</button></div>
    <div className="nt-summary"><div><span className="nt-icon nt-info"><Bell size={22}/></span><div><small>Não lidas</small><strong>{n.dados.nao_lidas}</strong></div></div><div><span className="nt-icon nt-atencao"><AlertTriangle size={22}/></span><div><small>Alertas ativos</small><strong>{n.dados.ativas}</strong></div></div><div><span className="nt-icon nt-sucesso"><CheckCheck size={22}/></span><div><small>Total no histórico</small><strong>{n.dados.total}</strong></div></div></div>
    {n.erro&&<p className="nt-error" role="alert">{n.erro}</p>}
    <div className="nt-panel">
      <div className="nt-toolbar"><div className="nt-tabs" aria-label="Filtrar notificações">{[['todas','Todas'],['nao_lidas','Não lidas'],['ativas','Alertas ativos']].map(([id,label])=><button type="button" key={id} aria-pressed={filtro===id} className={filtro===id?'nt-selected':''} onClick={()=>{setFiltro(id);setOffset(0);}}>{label}</button>)}</div><div className="nt-filter"><select aria-label="Categoria" value={categoria} onChange={e=>{setCategoria(e.target.value);setOffset(0);}}><option value="todas">Todas as categorias</option>{Object.entries(categorias).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select><button type="button" className="nt-link" disabled={n.ocupado||!n.dados.nao_lidas} onClick={()=>n.marcarTodas(n.dados.max_id)}><CheckCheck size={16}/> Marcar todas como lidas</button></div></div>
      {erro?<div className="nt-empty" role="alert">{erro} <button type="button" className="nt-link" onClick={()=>setTentativa(t=>t+1)}>Tentar novamente</button></div>:carregando?<p className="nt-empty" role="status">Carregando notificações...</p>:!lista?.notificacoes.length?<p className="nt-empty">Nenhuma notificação neste filtro.</p>:lista.notificacoes.map(item=><NotificacaoItem key={item.id} item={item} ocupado={n.ocupado} marcar={n.marcarLida} abrir={aoNavegar}/>)}
      {lista&&lista.total>0&&!carregando&&!erro&&<div className="nt-pagination"><small>{offset+1}–{Math.min(offset+limite,lista.total)} de {lista.total}</small><div><button type="button" disabled={offset===0} onClick={()=>setOffset(v=>Math.max(0,v-limite))}><ChevronLeft size={16}/>Anterior</button><button type="button" disabled={offset+limite>=lista.total} onClick={()=>setOffset(v=>v+limite)}>Próxima<ChevronRight size={16}/></button></div></div>}
    </div>
    <p className="nt-note">{n.automaticas?'Conferência automática a cada 45 segundos enquanto a aba do Nexus está visível e conectada.':'Sincronização manual: clique em Atualizar alertas para conferir as condições.'} Vencimentos são exibidos com até 7 dias de antecedência.</p>
  </section>;
}
