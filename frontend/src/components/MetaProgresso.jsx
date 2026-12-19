import { TrendingUp, Coins, Package, CheckCircle2, CalendarDays, Pencil, Archive, RotateCcw } from 'lucide-react';
import { dataBR } from '../services/comercialApi';
import { nomeTipo, situacoesMetas, valorMeta, percentualMeta, larguraProgresso, prazoMeta } from '../services/metaDados.mjs';
import '../styles/metas.css';

const icones={faturamento:TrendingUp,lucro:Coins,unidades:Package};
export default function MetaProgresso({meta,compacto=false,aoEditar,aoArquivar,bloqueado=false}){
    const Icone=icones[meta.tipo]||TrendingUp;
    const [rotulo,cor]=situacoesMetas[meta.situacao]||['—','cinza'];
    const atingida=meta.atingida&&!meta.arquivada;
    const largura=larguraProgresso(meta.percentual);
    return <article className={'meta-card-nexus'+(compacto?' meta-compacto':'')+(meta.arquivada?' meta-arquivada':'')}>
        <div className="meta-card-top">
            <span className={'meta-icon meta-tipo-'+meta.tipo}><Icone size={compacto?17:22}/></span>
            <div className="meta-identidade"><small>{nomeTipo(meta.tipo)}</small><h3>{meta.titulo}</h3></div>
            <span className={'stock-badge '+cor}>{atingida&&<CheckCircle2 size={13}/>} {rotulo}</span>
        </div>
        {!compacto&&<div className="meta-periodo"><CalendarDays size={15}/>{dataBR(meta.data_inicio)} — {dataBR(meta.data_fim)}</div>}
        <div className="meta-numeros">
            <div><span>Realizado</span><strong className={Number(meta.atual)<0?'meta-negativo':''}>{valorMeta(meta.tipo,meta.atual)}</strong></div>
            <div><span>Objetivo</span><strong>{valorMeta(meta.tipo,meta.valor_meta)}</strong></div>
        </div>
        <div className="meta-bar-label"><span>Progresso</span><strong className={atingida?'meta-positivo':Number(meta.percentual)<0?'meta-negativo':''}>{percentualMeta(meta.percentual)}</strong></div>
        <div className="meta-track" role="progressbar" aria-label={'Progresso de '+meta.titulo} aria-valuemin={0} aria-valuemax={100} aria-valuenow={largura} aria-valuetext={percentualMeta(meta.percentual)}>
            <div className={atingida?'meta-fill meta-fill-success':'meta-fill'} style={{width:largura+'%'}}/>
        </div>
        <div className="meta-card-footer">
            <span>{meta.atingida?'Objetivo alcançado':'Faltam '+valorMeta(meta.tipo,meta.restante)}</span>
            {!compacto&&<span>{prazoMeta(meta)}</span>}
        </div>
        {!compacto&&<div className="meta-card-actions">
            {!meta.arquivada&&<button type="button" className="stock-btn-secondary" disabled={bloqueado} onClick={()=>aoEditar(meta)}><Pencil size={15}/> Editar</button>}
            <button type="button" className="stock-btn-secondary" disabled={bloqueado} onClick={()=>aoArquivar(meta)}>{meta.arquivada?<RotateCcw size={15}/>:<Archive size={15}/>} {meta.arquivada?'Restaurar':'Arquivar'}</button>
        </div>}
    </article>;
}
