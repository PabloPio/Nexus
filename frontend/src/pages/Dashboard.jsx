import { useEffect, useState } from 'react';
import useTelaEstreita from '../utils/useTelaEstreita';
import {
  Wallet, TrendingUp, Coins, Clock, AlertTriangle, Package, ArrowDown,
  Users, Target, Plus, Info, ChartNoAxesColumnIncreasing
} from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ReferenceLine } from 'recharts';
import StatCard from '../components/StatCard';
import MetaProgresso from '../components/MetaProgresso';
import { estoqueApi } from '../services/estoqueApi';
import { comercialApi, dataBR, real } from '../services/comercialApi';
import { mensagemErro } from '../services/api';
import '../styles/comercial.css';

export default function Dashboard({setPagina}){
  const telaEstreita=useTelaEstreita();
  const [estoque,setEstoque]=useState(null),[financeiro,setFinanceiro]=useState(null),[erroEstoque,setErroEstoque]=useState(''),[erroFin,setErroFin]=useState('');
  const [revisao,setRevisao]=useState(0);
  useEffect(()=>{
    let ativo=true;setErroEstoque('');setErroFin('');
    estoqueApi.resumo().then(x=>{if(ativo)setEstoque(x);}).catch(e=>{if(ativo)setErroEstoque(mensagemErro(e));});
    comercialApi.financeiro().then(x=>{if(ativo)setFinanceiro(x);}).catch(e=>{if(ativo)setErroFin(mensagemErro(e));});
    return ()=>{ativo=false;};
  },[revisao]);
  const f=financeiro?.resumo, metas=financeiro?.metas||[];
  const moeda=c=>f?real(f[c]):'—', texto=c=>f?String(f[c]):'—';
  const indicadores=[
    {titulo:'Saldo disponível',valor:moeda('saldo_disponivel'),descricao:'Recebimentos + entradas − saídas',icone:Wallet,cor:Number(f?.saldo_disponivel)<0?'vermelho':'verde'},
    {titulo:'Faturamento líquido do mês',valor:moeda('faturamento_mes'),descricao:texto('qtd_vendas')+' venda(s) · '+texto('qtd_cancelamentos')+' cancelamento(s)',icone:TrendingUp,cor:'azul'},
    {titulo:'Lucro do mês',valor:moeda('lucro_mes'),descricao:'Lucro realizado líquido de estornos e despesas operacionais',icone:Coins,cor:Number(f?.lucro_mes)<0?'vermelho':'verde'},
    {titulo:'Contas a receber',valor:moeda('contas_receber'),descricao:texto('qtd_fiados')+' fiado(s) em aberto',icone:Clock,cor:'amarelo'},
    {titulo:'Fiados atrasados',valor:moeda('fiados_atrasados'),descricao:texto('qtd_atrasados')+' cobrança(s) vencida(s)',icone:AlertTriangle,cor:'vermelho'},
    {titulo:'Valor em estoque',valor:estoque?real(estoque.valor_estoque):'—',descricao:estoque?estoque.total_unidades+' unidade(s)':'Estoque indisponível ou carregando',icone:Package,cor:'azul'},
    {titulo:'Despesas do mês',valor:moeda('despesas_mes'),descricao:'Despesas líquidas de estornos',icone:ArrowDown,cor:'vermelho'},
    {titulo:'Clientes devendo',valor:texto('clientes_devendo'),descricao:'Pessoas com fiado em aberto',icone:Users,cor:'laranja'}
  ];
  const grafico=(financeiro?.grafico||[]).map(d=>({dia:dataBR(d.dia).slice(0,5),entradas:Number(d.entradas),saidas:Number(d.saidas),lucro:Number(d.lucro)}));
  return <div className="dashboard">
    <section className="dashboard-header">
      <div><span className="sobretitulo">VISÃO GERAL</span><h1>Dashboard</h1><p className="dashboard-subtitulo"><Info size={18}/> Fiado não entra no saldo até o cliente pagar.</p></div>
      <button className="btn-primary" onClick={()=>setPagina('Nova venda')}><Plus size={21}/> Nova venda</button>
    </section>
    {(erroFin||erroEstoque)&&<div className="stock-feedback stock-error" role="alert">{erroFin||erroEstoque}<button type="button" onClick={()=>setRevisao(r=>r+1)}>Atualizar</button></div>}
    <section className="stats-grid">{indicadores.map(i=><StatCard key={i.titulo} {...i}/>)}</section>
    <section className="painel-grid">
      <div className="painel"><h2 className="painel-titulo"><AlertTriangle color="#f97316"/> Alertas inteligentes</h2>
        {!!Number(estoque?.sem_estoque)&&<div className="alerta"><span className="alerta-label">ATENÇÃO</span><p>{estoque.sem_estoque} produto(s) sem estoque.</p></div>}
        {!!Number(estoque?.estoque_baixo)&&<div className="alerta com-alert"><span className="alerta-label">ATENÇÃO</span><p>{estoque.estoque_baixo} produto(s) com estoque baixo.</p></div>}
        {!!Number(f?.qtd_atrasados)&&<div className="alerta com-alert"><span className="alerta-label">ATENÇÃO</span><p>{f.qtd_atrasados} cobrança(s) atrasada(s).</p></div>}
        {estoque&&f&&!Number(estoque.sem_estoque)&&!Number(estoque.estoque_baixo)&&!Number(f.qtd_atrasados)&&<p className="texto-secundario">Nenhum alerta no momento.</p>}
        {(!estoque||!f)&&!erroEstoque&&!erroFin&&<p className="texto-secundario">Carregando alertas...</p>}
        <div className="com-dashboard-actions"><button className="stock-btn-secondary" onClick={()=>setPagina('Estoque')}>Ver estoque</button><button className="stock-btn-secondary" onClick={()=>setPagina('Contas a receber')}>Ver cobranças</button></div>
      </div>
      <div className="painel"><h2 className="painel-titulo"><Target color="#2563eb"/> Metas</h2>
        {erroFin?<p className="texto-secundario">Metas indisponíveis.</p>:!financeiro?<p className="texto-secundario">Carregando metas...</p>:
          financeiro.metas_disponiveis===false?<p className="texto-secundario">Execute database/06_metas.sql para ativar as metas.</p>:
          metas.length?<div className="meta-dashboard-list">{metas.slice(0,3).map(m=><MetaProgresso key={m.id} meta={m} compacto/>)}</div>:
          <p className="texto-secundario">Nenhuma meta vigente. Defina seus objetivos para este período.</p>}
        <div className="com-dashboard-actions"><button className="stock-btn-secondary" onClick={()=>setPagina('Metas')}>{metas.length?'Gerenciar metas'+(metas.length>3?' ('+metas.length+')':''):'Configurar metas'}</button></div>
      </div>
    </section>
    <section className="painel grafico"><h2 className="painel-titulo"><ChartNoAxesColumnIncreasing color="#2563eb"/> Evolução financeira</h2>
      <p className="texto-secundario">Entradas e saídas de caixa, incluindo devoluções, e lucro gerencial por dia neste mês.</p>
      {!grafico.length?<div className="grafico-vazio"><ChartNoAxesColumnIncreasing size={42}/><h3>{financeiro?'Sem movimentações neste mês':'Carregando dados financeiros'}</h3><p>{erroFin?'Confira a conexão do backend.':'Registre recebimentos, receitas ou despesas para visualizar o gráfico.'}</p></div>:
        <div className="com-chart"><ResponsiveContainer width="100%" height={285}>
          <BarChart data={grafico} margin={telaEstreita?{top:12,right:4,bottom:5,left:0}:{top:12,right:8,bottom:5,left:0}}><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e0e6f7"/>
            <XAxis dataKey="dia" tick={{fontSize:telaEstreita?10:12}} minTickGap={telaEstreita?22:5}/><YAxis tickFormatter={n=>n.toLocaleString('pt-BR',{notation:'compact'})} tick={{fontSize:telaEstreita?10:12}} width={telaEstreita?43:50}/>
            <Tooltip formatter={n=>real(n)}/><Legend wrapperStyle={telaEstreita?{fontSize:11}:undefined}/><ReferenceLine y={0} stroke="#a8b5ce"/>
            <Bar dataKey="entradas" name="Entradas" fill="#4776f5" radius={[4,4,0,0]}/>
            <Bar dataKey="saidas" name="Saídas" fill="#e06985" radius={[4,4,0,0]}/>
            <Bar dataKey="lucro" name="Lucro" fill="#10a37f" radius={[4,4,0,0]}/>
          </BarChart>
        </ResponsiveContainer></div>}
    </section>
  </div>;
}
