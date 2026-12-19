import { useMemo, useState } from 'react';
import useTelaEstreita from '../utils/useTelaEstreita';
import { FileText, Download, CalendarDays, BarChart3, Wallet, TrendingUp, Coins, Package, Clock, ArrowDown, ArrowUp, Users } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ReferenceLine } from 'recharts';
import api from '../services/api';
import { hoje } from '../services/comercialApi';
import { useConsulta, Aviso, Indicadores, Vazio } from '../components/ComercialUI';
import { agrupar, rotuloPeriodo, montarRelatorio, secaoFinanceira, real, dataBR, numero } from '../services/relatorioDados.mjs';
import { baixarXlsx } from '../services/xlsx.mjs';
import '../styles/relatorios.css';
import {nomeEmpresa,resumoEmpresa} from '../services/configuracoesDados.mjs';

function dataLocal(d){return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');}
function preset(tipo){
    const d=new Date(),y=d.getFullYear(),m=d.getMonth();
    if(tipo==='hoje')return {inicio:hoje(),fim:hoje()};
    if(tipo==='ano')return {inicio:y+'-01-01',fim:hoje()};
    if(tipo==='anterior')return {inicio:dataLocal(new Date(y,m-1,1)),fim:dataLocal(new Date(y,m,0))};
    return {inicio:dataLocal(new Date(y,m,1)),fim:hoje()};
}
function formato(v,tipo){
    if(v===null||v===undefined||v==='')return '—';
    if(tipo==='money')return real(v);
    if(tipo==='percent')return numero(v).toLocaleString('pt-BR',{style:'percent',maximumFractionDigits:2});
    if(tipo==='number')return numero(v).toLocaleString('pt-BR');
    return String(v);
}
function Tabela({secao,extra}){
    return <section className="stock-panel rel-section">
        <div className="rel-section-head"><div><h2>{secao.titulo}</h2>{secao.descricao&&<p>{secao.descricao}</p>}</div>{extra}</div>
        {!secao.linhas.length?<Vazio mensagem="Nenhum registro encontrado."/>:<div className="stock-table-wrap rel-table-wrap" tabIndex={0} role="region" aria-label="Tabela do relatório com rolagem horizontal">
            <table className="stock-table rel-table"><thead><tr>{secao.colunas.map(c=><th key={c.label} className={c.tipo==='text'?'':'rel-num'}>{c.label}</th>)}</tr></thead>
                <tbody>{secao.linhas.map((l,i)=><tr key={i}>{secao.colunas.map((c,j)=><td key={c.label} className={(j===0?'rel-first ': '')+(c.tipo!=='text'?'rel-num ':'')+(typeof l[j]==='number'&&l[j]<0?'rel-negative':'')}>{formato(l[j],c.tipo)}</td>)}</tr>)}</tbody>
            </table>
        </div>}
    </section>;
}
export default function Relatorios({empresa}){
    const telaEstreita=useTelaEstreita();
    const [filtro,setFiltro]=useState(()=>preset('mes'));
    const [aplicado,setAplicado]=useState(()=>preset('mes'));
    const [agrupamento,setAgrupamento]=useState('dia');
    const [erro,setErro]=useState('');
    const [aviso,setAviso]=useState('');
    const q=useConsulta(()=>api.get('/relatorios',{params:aplicado}).then(r=>r.data),[aplicado]);
    const atual=q.dados?.periodo.inicio===aplicado.inicio&&q.dados?.periodo.fim===aplicado.fim;
    const dados=atual&&!q.carregando&&!q.erro?q.dados:null;
    const rel=useMemo(()=>dados?montarRelatorio(dados,agrupamento):null,[dados,agrupamento]);
    const grafico=useMemo(()=>dados?agrupar(dados,agrupamento).map(r=>({...r,rotulo:rotuloPeriodo(r.periodo)})):[],[dados,agrupamento]);
    const t=dados?.totais;
    function aplicar(f){
        setErro('');setAviso('');
        if(!f.inicio||!f.fim||f.inicio>f.fim||f.fim>hoje()||(Date.parse(f.fim)-Date.parse(f.inicio))/86400000>=366){
            setErro('Escolha um período válido de até 366 dias, sem datas futuras.');return;
        }
        setAplicado({...f});
        setAgrupamento((Date.parse(f.fim)-Date.parse(f.inicio))/86400000>=45?'mes':'dia');
    }
    function rapido(tipo){const f=preset(tipo);setFiltro(f);aplicar(f);}
    function excel(){
        if(!rel)return;
        setErro('');setAviso('');
        try {
            const secoes=[resumoEmpresa(empresa,rel.resumo),secaoFinanceira(dados,'dia'),secaoFinanceira(dados,'mes'),secaoFinanceira(dados,'ano'),rel.produtos,rel.estoque,rel.dividas];
            baixarXlsx(secoes,'Nexus-relatorio-'+dados.periodo.inicio+'-a-'+dados.periodo.fim+'.xlsx');
            setAviso('Arquivo Excel gerado.');
        } catch(e){setErro('Não foi possível gerar o Excel. '+(e.message||''));}
    }
    const desabilitado=!dados||q.carregando;
    return <div className="stock-page rel-page">
        <div className="rel-print-brand"><strong>Nexus</strong><span>{nomeEmpresa(empresa)||"Finanças & Estoque"}</span></div>
        <section className="dashboard-header rel-header"><div><span className="sobretitulo rel-no-print">CRÉDITO E GESTÃO</span><h1>Relatórios</h1><p className="dashboard-subtitulo">Acompanhe o desempenho financeiro e a posição atual do seu negócio.</p></div>
            <div className="rel-actions rel-no-print">
                <button type="button" className="stock-btn-secondary" onClick={()=>window.print()} disabled={desabilitado}><FileText size={18}/> Exportar PDF</button>
                <button type="button" className="btn-primary" onClick={excel} disabled={desabilitado}><Download size={18}/> Exportar Excel</button>
            </div>
        </section>
        <section className="stock-panel rel-filter rel-no-print">
            <div className="rel-section-head"><h2><CalendarDays size={20}/> Período do relatório</h2>
                <div className="rel-presets">{[['hoje','Hoje'],['mes','Este mês'],['anterior','Mês anterior'],['ano','Este ano']].map(([k,l])=><button type="button" className="stock-btn-secondary" key={k} onClick={()=>rapido(k)}>{l}</button>)}</div>
            </div>
            <form className="rel-filter-form stock-form" onSubmit={e=>{e.preventDefault();aplicar(filtro);}}>
                <label className="stock-label">Data inicial<input type="date" required max={hoje()} value={filtro.inicio} onChange={e=>setFiltro(f=>({...f,inicio:e.target.value}))}/></label>
                <label className="stock-label">Data final<input type="date" required min={filtro.inicio||undefined} max={hoje()} value={filtro.fim} onChange={e=>setFiltro(f=>({...f,fim:e.target.value}))}/></label>
                <button type="submit" className="btn-primary" disabled={q.carregando}>Aplicar filtros</button>
            </form>
        </section>
        <div className="rel-no-print"><Aviso erro={erro||q.erro} aviso={aviso} aoAtualizar={q.erro?q.recarregar:undefined}/></div>
        {!dados?<section className="stock-panel"><Vazio carregando={q.carregando} mensagem="Relatório indisponível. Confira o período e a conexão."/></section>:<>
            <div className="rel-period"><span>Período: <strong>{dataBR(dados.periodo.inicio)} a {dataBR(dados.periodo.fim)}</strong></span><span>Estoque e fiados: posição em <strong>{dataBR(dados.consultado_em)}</strong></span></div>
            <Indicadores itens={[
                {titulo:'Faturamento líquido',valor:real(t.faturamento),descricao:t.vendas+' venda(s) · '+t.cancelamentos+' cancelamento(s)',Icone:TrendingUp},
                {titulo:'Lucro gerencial realizado',valor:real(t.lucro),descricao:'Lucro de vendas recebidas + receitas e despesas operacionais',Icone:Coins,cor:numero(t.lucro)<0?'vermelho':'verde'},
                {titulo:'Saldo ao final do período',valor:real(t.saldo_final),descricao:'Saldo inicial: '+real(t.saldo_inicial),Icone:Wallet,cor:numero(t.saldo_final)<0?'vermelho':'verde'},
                {titulo:'Entradas efetivas de caixa',valor:real(t.entradas),descricao:'Vendas recebidas, receitas e reembolsos de despesas',Icone:ArrowUp,cor:'verde'},
                {titulo:'Saídas efetivas de caixa',valor:real(t.saidas),descricao:'Despesas pagas e valores devolvidos',Icone:ArrowDown,cor:'vermelho'},
                {titulo:'Capital em estoque atual',valor:real(rel.capital),descricao:'Venda potencial: '+real(rel.potencial),Icone:Package},
                {titulo:'Contas a receber atuais',valor:real(rel.aReceber),descricao:dados.dividas.length+' cliente(s) com saldo em aberto',Icone:Users,cor:'amarelo'},
                {titulo:'Fiados atrasados atuais',valor:real(rel.atrasado),descricao:'Saldo com vencimento anterior a hoje',Icone:Clock,cor:'vermelho'},
                {titulo:'Recebimentos líquidos de vendas',valor:real(t.recebimentos),descricao:'Pagamentos menos estornos no período',Icone:Wallet}
            ]}/>
            <section className="stock-panel rel-chart rel-no-print">
                <div className="rel-section-head"><div><h2><BarChart3 size={21}/> Desempenho financeiro</h2><p>Compare entradas, saídas e lucro realizado.</p></div>
                    <label className="rel-group">Agrupar por <select className="com-select" value={agrupamento} onChange={e=>setAgrupamento(e.target.value)}><option value="dia">Dia</option><option value="mes">Mês</option><option value="ano">Ano</option></select></label>
                </div>
                <div className="rel-chart-wrap"><ResponsiveContainer width="100%" height={300}><BarChart data={grafico} margin={telaEstreita?{top:8,right:4,bottom:6,left:0}:{top:8,right:8,bottom:6,left:8}}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e1e6f3"/><XAxis dataKey="rotulo" tick={{fontSize:telaEstreita?10:11}} minTickGap={telaEstreita?28:20}/><YAxis width={telaEstreita?44:70} tick={telaEstreita?{fontSize:10}:undefined} tickFormatter={v=>Number(v).toLocaleString('pt-BR',{notation:'compact'})}/>
                    <Tooltip formatter={v=>real(v)}/><Legend wrapperStyle={telaEstreita?{fontSize:11}:undefined}/><ReferenceLine y={0} stroke="#aab5cb"/>
                    <Bar dataKey="faturamento" name="Faturamento" fill="#3563ed" radius={[3,3,0,0]}/><Bar dataKey="entradas" name="Entradas" fill="#28a6bd" radius={[3,3,0,0]}/><Bar dataKey="saidas" name="Saídas" fill="#e2859b" radius={[3,3,0,0]}/><Bar dataKey="lucro" name="Lucro" fill="#12a377" radius={[3,3,0,0]}/>
                </BarChart></ResponsiveContainer></div>
            </section>
            <Tabela secao={rel.financeiro} extra={<span className="rel-tag">Por {agrupamento==='dia'?'dia':agrupamento==='mes'?'mês':'ano'}</span>}/>
            <Tabela secao={rel.produtos} extra={<span className="rel-tag">Ranking por unidades líquidas</span>}/>
            <Tabela secao={rel.estoque}/>
            <Tabela secao={rel.dividas}/>
            <div className="rel-note">Faturamento inclui vendas a prazo. Os fiados só entram no caixa e no lucro realizado conforme recebidos. Cancelamentos e estornos afetam a data da correção. Margem por produto é comercial, não lucro realizado. Relatório gerencial, não fiscal.</div>
        </>}
    </div>;
}
