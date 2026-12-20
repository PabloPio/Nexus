import { useEffect, useMemo, useRef, useState } from 'react';
import { MessageCircle, Clock, Wallet, CalendarDays, AlertTriangle, RefreshCw } from 'lucide-react';
import { comercialApi, dataBR, hoje, normalizar, real } from '../services/comercialApi';
import { useConsulta, Indicadores, Busca, Aviso, Vazio } from '../components/ComercialUI';
import CompositorWhatsApp from '../components/CompositorWhatsApp';
import WhatsAppAutomacao from '../components/WhatsAppAutomacao';
import { listarPendente, telefoneValido } from '../services/whatsapp.mjs';
import '../styles/whatsapp.css';

const prazos={atrasado:['Em atraso','vermelho'],hoje:['Vence hoje','amarelo'],proximos:['Próximos 7 dias','azul'],futuro:['Futuro','cinza'],sem_data:['Sem data','cinza']};
export default function WhatsApp({setPagina}){
    const q=useConsulta(()=>Promise.all([comercialApi.vendas(),comercialApi.clientes()]).then(([vendas,clientes])=>({vendas,clientes})));
    const [filtro,setFiltro]=useState('todos'),[busca,setBusca]=useState(''),[painel,setPainel]=useState(null);
    const anchor=useRef(null);
    useEffect(()=>{if(painel)anchor.current?.scrollIntoView({behavior:'smooth',block:'start'});},[painel]);
    const pendentes=useMemo(()=>q.dados?listarPendente(q.dados.vendas,q.dados.clientes,hoje()):[],[q.dados]);
    const lista=useMemo(()=>pendentes.filter(v=>{
        if(filtro==='sem_telefone'&&telefoneValido(v.contato?.telefone))return false;
        if(!['todos','sem_telefone'].includes(filtro)&&v.prazo!==filtro)return false;
        return normalizar([v.cliente,'#'+v.id,v.contato?.telefone].join(' ')).includes(normalizar(busca));
    }),[pendentes,filtro,busca]);
    const atrasados=pendentes.filter(v=>v.prazo==='atrasado');
    const vencendo=pendentes.filter(v=>['hoje','proximos'].includes(v.prazo));
    const semTelefone=pendentes.filter(v=>!telefoneValido(v.contato?.telefone));
    const disponivel=!q.carregando&&!q.erro&&!!q.dados;
    return <div className="stock-page wa-page">
        <section className="dashboard-header wa-page-header">
            <div><span className="sobretitulo">CRÉDITO E GESTÃO</span><h1>WhatsApp</h1><p className="dashboard-subtitulo">Organize seus contatos e lembretes de fiados em aberto.</p></div>
            <button type="button" className="stock-btn-secondary" disabled={q.carregando||!!painel} onClick={q.recarregar}><RefreshCw size={17}/> Atualizar</button>
        </section>
        <WhatsAppAutomacao/>
        <Indicadores itens={[
          {titulo:'Fiados em aberto',valor:disponivel?String(pendentes.length):'—',descricao:disponivel?real(pendentes.reduce((s,v)=>s+Number(v.saldo_devedor),0))+' a receber':'',Icone:Wallet},
          {titulo:'Fiados atrasados',valor:disponivel?String(atrasados.length):'—',descricao:disponivel?real(atrasados.reduce((s,v)=>s+Number(v.saldo_devedor),0))+' vencidos':'',Icone:Clock,cor:'vermelho'},
          {titulo:'Vencem em até 7 dias',valor:disponivel?String(vencendo.length):'—',descricao:'Incluindo vencimentos de hoje',Icone:CalendarDays,cor:'amarelo'},
          {titulo:'Fiados sem telefone válido',valor:disponivel?String(semTelefone.length):'—',descricao:'Confira o cadastro dos clientes',Icone:AlertTriangle,cor:'laranja'}
        ]}/>
        <Aviso erro={q.erro} aoAtualizar={q.recarregar}/>
        <div ref={anchor} className="com-editor-anchor">{painel&&<CompositorWhatsApp key={painel.tipo+painel.id} vendaId={painel.id} tipo={painel.tipo} aoFechar={()=>{setPainel(null);q.recarregar();}}/>}</div>
        <div className="wa-info-panel"><div className="wa-heading"><span className="wa-icon"><MessageCircle size={23}/></span><div><h3>Contatos e comprovantes</h3><p>Abra Clientes para conversar diretamente ou Vendas para preparar um resumo da venda e confirmar recebimentos.</p></div></div><div className="wa-actions"><button type="button" className="stock-btn-secondary" onClick={()=>setPagina('Clientes')}>Ver clientes</button><button type="button" className="stock-btn-secondary" onClick={()=>setPagina('Vendas')}>Ver vendas</button></div></div>
        <section className="stock-panel"><div className="stock-list-header"><div><h2>Fiados para acompanhar</h2><p>{lista.length} registro(s) · mensagens individuais</p></div><div className="stock-filtros"><Busca valor={busca} onChange={setBusca} placeholder="Pesquisar cliente ou venda..."/>
          <select className="com-select" aria-label="Filtrar prazos" value={filtro} onChange={e=>setFiltro(e.target.value)}>
            <option value="todos">Todos os fiados em aberto</option><option value="atrasado">Em atraso</option><option value="hoje">Vencem hoje</option><option value="proximos">Próximos 7 dias (amanhã em diante)</option><option value="futuro">Prazo superior a 7 dias</option><option value="sem_telefone">Sem telefone válido</option>
          </select></div></div>
            {!disponivel?<Vazio carregando={q.carregando} mensagem="Dados indisponíveis."/>:!lista.length?<Vazio mensagem="Nenhum fiado em aberto neste filtro."/>:
             <div className="stock-table-wrap" tabIndex={0} role="region" aria-label="Registros (tabela ou cartões conforme a tela)"><table className="stock-table nx-responsive-cards" role="table"><thead role="rowgroup"><tr role="row"><th role="columnheader" scope="col">Cliente / venda</th><th role="columnheader" scope="col">Telefone</th><th role="columnheader" scope="col">Saldo em aberto</th><th role="columnheader" scope="col">Vencimento</th><th role="columnheader" scope="col">Situação</th><th role="columnheader" scope="col">Ações</th></tr></thead><tbody role="rowgroup">
                {lista.map(v=>{
                    const [rotulo,cor]=prazos[v.prazo]||prazos.sem_data;
                    const valido=telefoneValido(v.contato?.telefone);
                    return <tr key={v.id} role="row"><td data-nx-primary="true" role="cell"><span className="nx-card-label" aria-hidden="true">Cliente / venda</span><div className="nx-card-value"><div className="com-nome"><strong>{v.cliente||'Cliente não identificado'}</strong><small>Venda #{v.id}</small></div></div></td><td role="cell"><span className="nx-card-label" aria-hidden="true">Telefone</span><div className="nx-card-value"><div className="com-nome">{v.contato?.telefone||'—'}{!valido&&<small className="wa-invalid">Corrija o cadastro</small>}</div></div></td><td role="cell"><span className="nx-card-label" aria-hidden="true">Saldo em aberto</span><div className="nx-card-value">{real(v.saldo_devedor)}</div></td><td role="cell"><span className="nx-card-label" aria-hidden="true">Vencimento</span><div className="nx-card-value">{dataBR(v.vencimento)}</div></td><td role="cell"><span className="nx-card-label" aria-hidden="true">Situação</span><div className="nx-card-value"><span className={'stock-badge '+cor}>{rotulo}</span></div></td>
                        <td data-nx-actions="true" role="cell"><span className="nx-card-label" aria-hidden="true">Ações</span><div className="nx-card-value"><div className="wa-table-actions"><button type="button" className="wa-secondary" disabled={!!painel} onClick={()=>setPainel({id:v.id,tipo:'cobranca'})}><MessageCircle size={15}/> Cobrança</button><button type="button" className="stock-btn-secondary com-row-btn" disabled={!!painel} onClick={()=>setPainel({id:v.id,tipo:'lembrete'})}><CalendarDays size={15}/> Lembrete</button></div></div></td>
                    </tr>;
                })}
             </tbody></table></div>}
        </section>
        <p className="wa-note">Os botões de cobrança e lembrete acima abrem mensagens manuais. A automação e seus status são gerenciados no painel WhatsApp automático.</p>
    </div>;
}

