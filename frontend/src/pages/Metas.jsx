import { useEffect, useMemo, useRef, useState } from 'react';
import { Target, Trophy, CalendarDays, Flag, RefreshCw, Archive, RotateCcw } from 'lucide-react';
import { metasApi } from '../services/metasApi';
import { mensagemErro } from '../services/api';
import { normalizar, novoId } from '../services/comercialApi';
import { tiposMetas, situacoesMetas, periodoMes, contarMetas } from '../services/metaDados.mjs';
import { useConsulta, Cabecalho, Indicadores, Busca, Aviso, Vazio, Editor } from '../components/ComercialUI';
import MetaProgresso from '../components/MetaProgresso';
import '../styles/metas.css';

function MetaForm({meta,aoFechar,aoSalvar}){
    const [dados,setDados]=useState(()=>meta?{
      titulo:meta.titulo,tipo:meta.tipo,valor_meta:meta.tipo==='unidades'?String(Number(meta.valor_meta)):String(meta.valor_meta),
      data_inicio:meta.data_inicio,data_fim:meta.data_fim
    }:{titulo:'',tipo:'faturamento',valor_meta:'',...periodoMes()});
    const [erro,setErro]=useState(''),[ocupado,setOcupado]=useState(false);
    const chave=useRef(novoId());
    const emUnidades=dados.tipo==='unidades';
    function alterar(e){
      const {name,value}=e.target;
      setDados(d=>({...d,[name]:value,...(name==='tipo'&&d.tipo!==value?{valor_meta:''}:{})}));
    }
    async function enviar(e){
      e.preventDefault();setErro('');
      const dias=(Date.parse(dados.data_fim)-Date.parse(dados.data_inicio))/86400000;
      if(!dados.titulo.trim()||!Number.isFinite(dias)||dias<0||dias>=366){
        setErro('Informe o título e um período válido de até 366 dias.');return;
      }
      setOcupado(true);
      try{
        const r=meta?await metasApi.editar(meta.id,{...dados,versao:meta.versao}):await metasApi.criar({...dados,chave:chave.current});
        aoSalvar(r.mensagem);
      }catch(e){setErro(mensagemErro(e));}finally{setOcupado(false);}
    }
    return <Editor titulo={meta?'Editar meta':'Criar nova meta'} subtitulo="O progresso será calculado automaticamente pelas movimentações do Nexus." aoFechar={aoFechar} ocupado={ocupado}>
        <form className="stock-form" onSubmit={enviar}><fieldset disabled={ocupado}>
            <div className="stock-form-grid">
                <label className="stock-label stock-span">Nome da meta<input name="titulo" value={dados.titulo} onChange={alterar} maxLength={150} required placeholder="Ex.: Faturamento de janeiro"/></label>
                <label className="stock-label">Indicador<select name="tipo" value={dados.tipo} onChange={alterar}>{Object.entries(tiposMetas).map(([k,t])=><option key={k} value={k}>{t.nome}</option>)}</select></label>
                <label className="stock-label">{emUnidades?'Quantidade de produtos':'Valor do objetivo (R$)'}<input name="valor_meta" type="number" value={dados.valor_meta} onChange={alterar} required min={emUnidades?'1':'.01'} max={emUnidades?'999999999':'9999999999.99'} step={emUnidades?'1':'.01'}/></label>
                <div className="stock-span meta-info">{tiposMetas[dados.tipo].descricao}</div>
                <label className="stock-label">Data inicial<input name="data_inicio" type="date" value={dados.data_inicio} onChange={alterar} required/></label>
                <label className="stock-label">Data final<input name="data_fim" type="date" value={dados.data_fim} min={dados.data_inicio||undefined} onChange={alterar} required/></label>
                <div className="stock-span meta-preset"><button type="button" className="stock-btn-secondary" onClick={()=>setDados(d=>({...d,...periodoMes()}))}>Este mês</button><button type="button" className="stock-btn-secondary" onClick={()=>setDados(d=>({...d,...periodoMes(1)}))}>Próximo mês</button></div>
            </div>
            <Aviso erro={erro}/>
            <div className="stock-form-actions"><button type="button" className="stock-btn-secondary" onClick={aoFechar}>Voltar</button><button type="submit" className="btn-primary">{ocupado?'Salvando...':meta?'Salvar alterações':'Criar meta'}</button></div>
        </fieldset></form>
    </Editor>;
}

export default function Metas(){
    const q=useConsulta(metasApi.listar);
    const [painel,setPainel]=useState(null),[busca,setBusca]=useState(''),[filtro,setFiltro]=useState('ativas'),[tipo,setTipo]=useState('todos');
    const [aviso,setAviso]=useState(''),[erro,setErro]=useState(''),[ocupado,setOcupado]=useState(false);
    const anchor=useRef(null);
    useEffect(()=>{if(painel)anchor.current?.scrollIntoView({behavior:'smooth',block:'start'});},[painel]);
    const metas=q.dados||[],contagem=contarMetas(metas);
    const lista=useMemo(()=>metas.filter(m=>{
        if(tipo!=='todos'&&m.tipo!==tipo)return false;
        if(filtro==='ativas'&&!m.vigente)return false;
        if(filtro==='todas'&&m.arquivada)return false;
        if(!['ativas','todas'].includes(filtro)&&m.situacao!==filtro)return false;
        return normalizar(m.titulo+' '+tiposMetas[m.tipo]?.nome).includes(normalizar(busca));
    }),[metas,tipo,filtro,busca]);
    // Quem ainda não tem metas vigentes vê as metas planejadas/encerradas
    // pelo filtro "Todas não arquivadas".
    function abrir(p){setPainel(p);setAviso('');setErro('');}
    function salvar(msg){setPainel(null);setAviso(msg);setErro('');setFiltro('todas');q.recarregar();}
    async function arquivar(){
      const m=painel.meta;const destino=!m.arquivada;
      setOcupado(true);setErro('');
      try{
        const r=await metasApi.arquivar(m.id,destino,m.versao);
        setPainel(null);setAviso(r.mensagem);setFiltro(destino?'arquivada':'todas');q.recarregar();
      }catch(e){setErro(mensagemErro(e));}finally{setOcupado(false);}
    }
    const bloqueado=!!painel||q.carregando||!!q.erro||ocupado;
    return <div className="stock-page meta-page">
        <Cabecalho titulo="Metas financeiras" subtitulo="Defina seus objetivos e acompanhe o progresso real do negócio." botao="Nova meta" aoNovo={()=>abrir({tipo:'novo'})} desabilitado={!!painel||q.carregando||!!q.erro}/>
        <Indicadores itens={[
           {titulo:'Metas vigentes',valor:q.dados?String(contagem.vigentes):'—',descricao:'No período atual, inclusive atingidas',Icone:Target},
           {titulo:'Metas atingidas',valor:q.dados?String(contagem.atingidas):'—',descricao:'Não arquivadas',Icone:Trophy,cor:'verde'},
           {titulo:'Metas planejadas',valor:q.dados?String(contagem.planejadas):'—',descricao:'Com início futuro',Icone:CalendarDays,cor:'azul'},
           {titulo:'Encerradas sem atingir',valor:q.dados?String(contagem.encerradas):'—',descricao:'Período finalizado abaixo da meta',Icone:Flag,cor:'vermelho'}
        ]}/>
        <Aviso erro={q.erro||(!painel?erro:'')} aviso={aviso} aoAtualizar={q.recarregar}/>
        <div ref={anchor} className="com-editor-anchor">
            {painel&&['novo','editar'].includes(painel.tipo)&&<MetaForm key={painel.meta?.id||'nova'} meta={painel.meta} aoFechar={()=>setPainel(null)} aoSalvar={salvar}/>}
            {painel?.tipo==='arquivo'&&<Editor titulo={painel.meta.arquivada?'Restaurar meta':'Arquivar meta'} subtitulo={painel.meta.titulo} aoFechar={()=>setPainel(null)} ocupado={ocupado}>
                <div className="meta-info">{painel.meta.arquivada?'A meta voltará à lista normal e ao Dashboard se estiver vigente.':'A meta sairá da lista principal e do Dashboard. O registro será mantido e poderá ser restaurado.'}</div>
                <Aviso erro={erro}/>
                <div className="stock-form-actions"><button type="button" className="stock-btn-secondary" disabled={ocupado} onClick={()=>setPainel(null)}>Voltar</button><button type="button" className="btn-primary" disabled={ocupado} onClick={arquivar}>{painel.meta.arquivada?<RotateCcw size={17}/>:<Archive size={17}/>} {ocupado?'Salvando...':painel.meta.arquivada?'Restaurar meta':'Arquivar meta'}</button></div>
            </Editor>}
        </div>
        <section className="stock-panel meta-filter">
            <div className="stock-list-header"><div><h2>Minhas metas</h2><p>{lista.length} meta(s) · progresso atualizado ao abrir a página ou atualizar</p></div>
                <div className="meta-filter-actions">
                    <Busca valor={busca} onChange={setBusca} placeholder="Pesquisar metas..."/>
                    <button type="button" className="stock-btn-secondary" disabled={q.carregando||!!painel} onClick={q.recarregar} title="Atualizar metas"><RefreshCw size={16}/> Atualizar</button>
                </div>
            </div>
            <div className="meta-selects">
                <label>Período / situação <select className="com-select" value={filtro} onChange={e=>setFiltro(e.target.value)}>
                    <option value="ativas">Vigentes agora</option><option value="todas">Todas não arquivadas</option>
                    {Object.entries(situacoesMetas).map(([k,s])=><option key={k} value={k}>{s[0]}</option>)}
                </select></label>
                <label>Indicador <select className="com-select" value={tipo} onChange={e=>setTipo(e.target.value)}><option value="todos">Todos os indicadores</option>{Object.entries(tiposMetas).map(([k,t])=><option key={k} value={k}>{t.nome}</option>)}</select></label>
            </div>
        </section>
        {q.carregando?<section className="stock-panel"><Vazio carregando/></section>:q.erro?<section className="stock-panel"><Vazio mensagem="Não foi possível carregar metas."/></section>:
         !lista.length?<section className="stock-panel meta-empty"><Target size={38}/><h2>Nenhuma meta neste filtro</h2><p>Crie um objetivo ou escolha outro período ou situação.</p><button type="button" className="stock-btn-secondary" onClick={()=>setFiltro('todas')}>Ver todas não arquivadas</button></section>:
          <section className="meta-grid">{lista.map(m=><MetaProgresso key={m.id} meta={m} bloqueado={bloqueado} aoEditar={m=>abrir({tipo:'editar',meta:m})} aoArquivar={m=>abrir({tipo:'arquivo',meta:m})}/>)}</section>}
        <p className="meta-ajuda">Metas são objetivos gerenciais. Estornos e cancelamentos são considerados no período em que ocorrem. O progresso não é uma transferência de dinheiro.</p>
    </div>;
}
