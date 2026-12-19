import { useEffect, useMemo, useRef, useState } from 'react';
import { Clock, Eye, ShoppingBag, Wallet, MessageCircle } from 'lucide-react';
import { comercialApi, dataBR, dataHora, normalizar, real } from '../services/comercialApi';
import { useConsulta, Cabecalho, Aviso, Busca, Situacao, Vazio, Indicadores } from '../components/ComercialUI';
import VendaForm from '../components/VendaForm';
import VendaDetalhe from '../components/VendaDetalhe';
import CompositorWhatsApp from '../components/CompositorWhatsApp';
import '../styles/whatsapp.css';

export default function Vendas({modo='vendas',iniciarNova=false,buscaInicial=''}){
  const q=useConsulta(comercialApi.vendas);
  const [painel,setPainel]=useState(iniciarNova?{tipo:'novo'}:null),[busca,setBusca]=useState(buscaInicial),[filtro,setFiltro]=useState(modo==='fiados'?'pendentes':'todos'),[aviso,setAviso]=useState('');
  const editor=useRef(null);
  useEffect(()=>{if(painel)editor.current?.scrollIntoView({behavior:'smooth',block:'start'});},[painel]);
  const fiados=modo==='fiados',historico=modo==='historico';
  const vendas=q.dados||[];
  const relevantes=useMemo(()=>vendas.filter(v=>!fiados||v.tipo==='fiado'),[vendas,fiados]);
  const lista=useMemo(()=>relevantes.filter(v=>{
    if(filtro==='pendentes'&&!(Number(v.saldo_devedor)>0))return false;
    if(filtro!=='todos'&&filtro!=='pendentes'&&v.situacao!==filtro)return false;
    if(/^#\d+$/.test(busca.trim()))return '#'+v.id===busca.trim();
    return normalizar('#'+v.id+' '+(v.cliente||'Consumidor não identificado')).includes(normalizar(busca));
  }),[relevantes,busca,filtro]);
  const ativos=relevantes.filter(v=>v.status==='ativa');
  function abrir(p){setPainel(p);setAviso('');}
  function salvar(m){setPainel(null);setAviso(m);q.recarregar();}
  const titulo=fiados?'Contas a receber':historico?'Histórico de vendas':'Vendas';
  return <div className="stock-page">
    <Cabecalho titulo={titulo} subtitulo={fiados?'Gerencie fiados, vencimentos e recebimentos.':'Registre e acompanhe as vendas do seu negócio.'} botao={!fiados&&!historico?'Nova venda':null} aoNovo={()=>abrir({tipo:'novo'})} desabilitado={!!painel}/>
    <Indicadores itens={fiados?[
      {titulo:'A receber',valor:q.dados?real(ativos.reduce((s,v)=>s+Number(v.saldo_devedor),0)):'—',Icone:Wallet,cor:'amarelo'},
      {titulo:'Fiados atrasados',valor:q.dados?real(ativos.filter(v=>v.situacao==='atrasada').reduce((s,v)=>s+Number(v.saldo_devedor),0)):'—',Icone:Clock,cor:'vermelho'},
      {titulo:'Fiados em aberto',valor:q.dados?String(ativos.filter(v=>Number(v.saldo_devedor)>0).length):'—',Icone:ShoppingBag}
    ]:[
      {titulo:'Vendas registradas',valor:q.dados?String(ativos.length):'—',Icone:ShoppingBag},
      {titulo:'Total vendido',valor:q.dados?real(ativos.reduce((s,v)=>s+Number(v.total),0)):'—',Icone:Wallet},
      {titulo:'Total recebido líquido',valor:q.dados?real(ativos.reduce((s,v)=>s+Number(v.recebido),0)):'—',Icone:Wallet,cor:'verde'}
    ]}/>
    <Aviso erro={q.erro} aviso={aviso} aoAtualizar={q.recarregar}/>
    <div ref={editor} className="com-editor-anchor">{painel?.tipo==='novo'&&<VendaForm aoFechar={()=>setPainel(null)} aoSalvar={salvar}/>}
    {painel?.tipo==='whatsapp'&&<CompositorWhatsApp key={'cobranca'+painel.id} vendaId={painel.id} tipo="cobranca" aoFechar={()=>{setPainel(null);q.recarregar();}}/>}
    {painel?.tipo==='detalhe'&&<VendaDetalhe key={painel.id} id={painel.id} aoFechar={()=>setPainel(null)} aoAtualizar={q.recarregar}/>}</div>
    <section className="stock-panel"><div className="stock-list-header"><div><h2>{fiados?'Cobranças':'Vendas registradas'}</h2><p>{lista.length} registro(s) · todos os períodos</p></div>
      <div className="stock-filtros"><Busca valor={busca} onChange={setBusca} placeholder="Pesquisar cliente ou venda..."/><select className="com-select" aria-label="Filtrar por situação" value={filtro} onChange={e=>setFiltro(e.target.value)}>
        <option value="todos">Todas as situações</option><option value="pendentes">Com saldo devedor</option><option value="aberta">Em aberto</option><option value="parcial">Parcial</option><option value="atrasada">Atrasado</option><option value="paga">Pago</option><option value="cancelada">Cancelada</option>
      </select></div></div>
      {!lista.length?<Vazio carregando={q.carregando} mensagem={fiados?'Nenhuma cobrança encontrada.':'Nenhuma venda encontrada.'}/>:
      <div className="stock-table-wrap" tabIndex={0} role="region" aria-label="Registros (tabela ou cartões conforme a tela)"><table className="stock-table nx-responsive-cards" role="table"><thead role="rowgroup"><tr role="row"><th role="columnheader" scope="col">Venda / Cliente</th><th role="columnheader" scope="col">Data</th><th role="columnheader" scope="col">Tipo</th><th role="columnheader" scope="col">Total</th><th role="columnheader" scope="col">Recebido líquido</th><th role="columnheader" scope="col">Em aberto</th>{fiados&&<th role="columnheader" scope="col">Vencimento</th>}<th role="columnheader" scope="col">Situação</th><th role="columnheader" scope="col">Ações</th></tr></thead>
        <tbody role="rowgroup">{lista.map(v=><tr key={v.id} role="row"><td data-nx-primary="true" role="cell"><span className="nx-card-label" aria-hidden="true">Venda / Cliente</span><div className="nx-card-value"><div className="com-nome"><strong>#{v.id}</strong><small>{v.cliente||'Não identificado'}</small></div></div></td><td role="cell"><span className="nx-card-label" aria-hidden="true">Data</span><div className="nx-card-value">{dataHora(v.criado_em)}</div></td><td role="cell"><span className="nx-card-label" aria-hidden="true">Tipo</span><div className="nx-card-value">{v.tipo==='avista'?'À vista':'Fiado'}</div></td><td role="cell"><span className="nx-card-label" aria-hidden="true">Total</span><div className="nx-card-value">{real(v.total)}</div></td>
          <td role="cell"><span className="nx-card-label" aria-hidden="true">Recebido líquido</span><div className="nx-card-value">{real(v.recebido)}</div></td><td role="cell"><span className="nx-card-label" aria-hidden="true">Em aberto</span><div className="nx-card-value">{real(v.saldo_devedor)}</div></td>{fiados&&<td role="cell"><span className="nx-card-label" aria-hidden="true">Vencimento</span><div className="nx-card-value">{dataBR(v.vencimento)}</div></td>}<td role="cell"><span className="nx-card-label" aria-hidden="true">Situação</span><div className="nx-card-value"><Situacao valor={v.situacao}/></div></td>
          <td data-nx-actions="true" role="cell"><span className="nx-card-label" aria-hidden="true">Ações</span><div className="nx-card-value"><div className="wa-table-actions"><button type="button" className="stock-btn-secondary com-row-btn" disabled={!!painel} title="Ver detalhes e pagamentos" aria-label={'Detalhes da venda '+v.id} onClick={()=>abrir({tipo:'detalhe',id:v.id})}><Eye size={16}/>{fiados&&Number(v.saldo_devedor)>0?'Receber':'Detalhes'}</button>{fiados&&v.status==='ativa'&&Number(v.saldo_devedor)>0&&v.cliente_id&&<button type="button" className="wa-secondary" disabled={!!painel||q.carregando||!!q.erro} onClick={()=>abrir({tipo:'whatsapp',id:v.id})}><MessageCircle size={15}/> Cobrar</button>}</div></div></td></tr>)}</tbody>
      </table></div>}
    </section>
  </div>;
}
