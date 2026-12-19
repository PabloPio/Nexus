import { useEffect, useState } from 'react';
import { Plus, X, Search } from 'lucide-react';
import { mensagemErro } from '../services/api';
import { formas, situacoes } from '../services/comercialApi';
import '../styles/comercial.css';

export function useConsulta(buscar, dependencias=[]) {
  const [dados,setDados]=useState(null);
  const [erro,setErro]=useState('');
  const [carregando,setCarregando]=useState(true);
  const [revisao,setRevisao]=useState(0);
  useEffect(()=>{
    let ativo=true;
    setCarregando(true); setErro('');
    Promise.resolve().then(buscar).then(d=>{if(ativo)setDados(d);})
      .catch(e=>{if(ativo)setErro(mensagemErro(e));})
      .finally(()=>{if(ativo)setCarregando(false);});
    return ()=>{ativo=false;};
    // As dependencias sao explicitadas nos componentes consumidores.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[revisao,...dependencias]);
  return {dados,erro,carregando,recarregar:()=>setRevisao(r=>r+1)};
}

export function Cabecalho({titulo,subtitulo,botao,aoNovo,desabilitado=false}) {
  return <section className="dashboard-header"><div><h1>{titulo}</h1><p className="dashboard-subtitulo">{subtitulo}</p></div>
    {botao&&<button type="button" className="btn-primary" onClick={aoNovo} disabled={desabilitado}><Plus size={21}/>{botao}</button>}
  </section>;
}
export function Editor({titulo,subtitulo,aoFechar,ocupado,children}) {
  return <section className="stock-panel com-editor"><div className="stock-panel-head">
    <div><h2>{titulo}</h2>{subtitulo&&<p>{subtitulo}</p>}</div>
    <button type="button" className="stock-icon-btn" onClick={aoFechar} disabled={ocupado} aria-label="Fechar"><X size={20}/></button>
  </div>{children}</section>;
}
export function Aviso({erro,aviso,aoAtualizar}) {
  return <>{erro&&<div className="stock-feedback stock-error" role="alert">{erro}{aoAtualizar&&<button type="button" onClick={aoAtualizar}>Atualizar</button>}</div>}
    {aviso&&<div className="stock-feedback stock-success" role="status">{aviso}</div>}</>;
}
export function Busca({valor,onChange,placeholder='Pesquisar...'}) {
  return <div className="stock-search"><Search size={18}/><input aria-label={placeholder} value={valor} onChange={e=>onChange(e.target.value)} placeholder={placeholder}/></div>;
}
export function Formacoes({valor,onChange}) {
  return <select value={valor} onChange={e=>onChange(e.target.value)} required>{formas.map(([id,nome])=><option key={id} value={id}>{nome}</option>)}</select>;
}
export function Situacao({valor}) {
  const [nome,cor]=situacoes[valor]||[valor,'cinza'];
  return <span className={'stock-badge '+cor}>{nome}</span>;
}
export function Vazio({carregando,mensagem='Nenhum registro encontrado.'}) {
  return <div className="com-empty" role="status">{carregando?'Carregando...':mensagem}</div>;
}
export function Indicadores({itens}) {
  return <div className="com-indicadores">{itens.map(({titulo,valor,descricao,Icone,cor='azul'})=><div className="stock-summary-card" key={titulo}>
    <div><h3>{titulo}</h3>{Icone&&<span className={'stat-icon '+cor}><Icone size={21}/></span>}</div><strong>{valor}</strong>{descricao&&<small>{descricao}</small>}
  </div>)}</div>;
}
