import { useEffect, useMemo, useRef, useState } from 'react';
import { History, Pencil, Users, Wallet, MessageCircle } from 'lucide-react';
import { comercialApi, dataHora, novoId, normalizar, real } from '../services/comercialApi';
import { mensagemErro } from '../services/api';
import CompositorWhatsApp from '../components/CompositorWhatsApp';
import '../styles/whatsapp.css';
import { useConsulta, Cabecalho, Editor, Aviso, Busca, Indicadores, Situacao, Vazio } from '../components/ComercialUI';

function ClienteForm({cliente,aoFechar,aoSalvar}) {
  const [dados,setDados]=useState({
    nome:cliente?.nome||'',telefone:cliente?.telefone||'',email:cliente?.email||'',
    endereco:cliente?.endereco||'',observacoes:cliente?.observacoes||''
  });
  const [ocupado,setOcupado]=useState(false), [erro,setErro]=useState('');
  const chave=useRef(novoId());
  function mudar(e){setDados(d=>({...d,[e.target.name]:e.target.value}));}
  async function enviar(e){
    e.preventDefault();setOcupado(true);setErro('');
    try{
      const r=cliente?await comercialApi.editarCliente(cliente.id,dados):await comercialApi.criarCliente({...dados,chave:chave.current});
      aoSalvar(r.mensagem);
    }catch(e){setErro(mensagemErro(e));}finally{setOcupado(false);}
  }
  return <Editor titulo={cliente?'Editar cliente':'Novo cliente'} aoFechar={aoFechar} ocupado={ocupado}>
    <form className="stock-form" onSubmit={enviar}><fieldset disabled={ocupado}>
      <div className="stock-form-grid">
        <label className="stock-label stock-span">Nome completo<input name="nome" maxLength={150} required value={dados.nome} onChange={mudar}/></label>
        <label className="stock-label">Telefone<input name="telefone" type="tel" maxLength={20} value={dados.telefone} onChange={mudar} placeholder="(21) 99999-9999"/></label>
        <label className="stock-label">E-mail<input name="email" type="email" maxLength={150} value={dados.email} onChange={mudar}/></label>
        <label className="stock-label stock-span">Endereço<input name="endereco" maxLength={255} value={dados.endereco} onChange={mudar}/></label>
        <label className="stock-label stock-span">Observações<textarea name="observacoes" rows={3} maxLength={2000} value={dados.observacoes} onChange={mudar}/></label>
      </div>
      <Aviso erro={erro}/>
      <div className="stock-form-actions"><button type="button" className="stock-btn-secondary" onClick={aoFechar}>Cancelar</button><button type="submit" className="btn-primary">{ocupado?'Salvando...':'Salvar cliente'}</button></div>
    </fieldset></form>
  </Editor>;
}
function ClienteHistorico({cliente,aoFechar}){
  const q=useConsulta(()=>comercialApi.historicoCliente(cliente.id),[cliente.id]);
  return <Editor titulo={'Histórico de '+cliente.nome} aoFechar={aoFechar}>
    <Aviso erro={q.erro} aoAtualizar={q.recarregar}/>
    {!q.dados?.length?<Vazio carregando={q.carregando} mensagem="Nenhuma compra registrada."/>:
    <div className="stock-table-wrap" tabIndex={0} role="region" aria-label="Registros (tabela ou cartões conforme a tela)"><table className="stock-table nx-responsive-cards" role="table"><thead role="rowgroup"><tr role="row"><th role="columnheader" scope="col">Venda</th><th role="columnheader" scope="col">Data</th><th role="columnheader" scope="col">Total</th><th role="columnheader" scope="col">Recebido</th><th role="columnheader" scope="col">Em aberto</th><th role="columnheader" scope="col">Situação</th></tr></thead>
      <tbody role="rowgroup">{q.dados.map(v=><tr key={v.id} role="row"><td data-nx-primary="true" role="cell"><span className="nx-card-label" aria-hidden="true">Venda</span><div className="nx-card-value">#{v.id}</div></td><td role="cell"><span className="nx-card-label" aria-hidden="true">Data</span><div className="nx-card-value">{dataHora(v.criado_em)}</div></td><td role="cell"><span className="nx-card-label" aria-hidden="true">Total</span><div className="nx-card-value">{real(v.total)}</div></td><td role="cell"><span className="nx-card-label" aria-hidden="true">Recebido</span><div className="nx-card-value">{real(v.recebido)}</div></td><td role="cell"><span className="nx-card-label" aria-hidden="true">Em aberto</span><div className="nx-card-value">{real(v.saldo_devedor)}</div></td><td role="cell"><span className="nx-card-label" aria-hidden="true">Situação</span><div className="nx-card-value"><Situacao valor={v.situacao}/></div></td></tr>)}</tbody>
    </table></div>}
  </Editor>;
}
export default function Clientes({buscaInicial=''}){
  const q=useConsulta(comercialApi.clientes);
  const [busca,setBusca]=useState(buscaInicial),[painel,setPainel]=useState(null),[aviso,setAviso]=useState('');
  const editor=useRef(null);
  useEffect(()=>{if(painel)editor.current?.scrollIntoView({behavior:'smooth',block:'start'});},[painel]);
  const clientes=q.dados||[];
  const lista=useMemo(()=>clientes.filter(c=>normalizar([c.nome,c.telefone,c.email,c.endereco].join(' ')).includes(normalizar(busca))),[clientes,busca]);
  function abrir(modo,cliente=null){setPainel({modo,cliente});setAviso('');}
  function salvar(m){setPainel(null);setAviso(m);q.recarregar();}
  return <div className="stock-page">
    <Cabecalho titulo="Clientes" subtitulo="Cadastre clientes e acompanhe suas compras." botao="Novo cliente" aoNovo={()=>abrir('novo')} desabilitado={!!painel}/>
    <Indicadores itens={[
      {titulo:'Clientes cadastrados',valor:q.dados?String(clientes.length):'—',Icone:Users},
      {titulo:'Clientes devendo',valor:q.dados?String(clientes.filter(c=>Number(c.saldo_devedor)>0).length):'—',Icone:Users,cor:'laranja'},
      {titulo:'Total a receber',valor:q.dados?real(clientes.reduce((s,c)=>s+Number(c.saldo_devedor),0)):'—',Icone:Wallet,cor:'amarelo'}
    ]}/>
    <Aviso erro={q.erro} aviso={aviso} aoAtualizar={q.recarregar}/>
    <div ref={editor} className="com-editor-anchor">{painel?.modo==='whatsapp'?<CompositorWhatsApp key={'whatsapp'+painel.cliente.id} clienteId={painel.cliente.id} tipo="contato" aoFechar={()=>setPainel(null)}/>:painel?.modo==='historico'?<ClienteHistorico key={painel.cliente.id} cliente={painel.cliente} aoFechar={()=>setPainel(null)}/>:
      painel&&<ClienteForm key={painel.cliente?.id||'novo'} cliente={painel.cliente} aoFechar={()=>setPainel(null)} aoSalvar={salvar}/>}</div>
    <section className="stock-panel"><div className="stock-list-header"><div><h2>Clientes cadastrados</h2><p>{lista.length} cliente(s)</p></div><Busca valor={busca} onChange={setBusca} placeholder="Pesquisar cliente..."/></div>
      {!lista.length?<Vazio carregando={q.carregando} mensagem="Nenhum cliente encontrado."/>:
        <div className="stock-table-wrap" tabIndex={0} role="region" aria-label="Registros (tabela ou cartões conforme a tela)"><table className="stock-table nx-responsive-cards" role="table"><thead role="rowgroup"><tr role="row"><th role="columnheader" scope="col">Cliente</th><th role="columnheader" scope="col">Contato</th><th role="columnheader" scope="col">Compras</th><th role="columnheader" scope="col">Saldo devedor</th><th role="columnheader" scope="col">Ações</th></tr></thead>
          <tbody role="rowgroup">{lista.map(c=><tr key={c.id} role="row"><td data-nx-primary="true" role="cell"><span className="nx-card-label" aria-hidden="true">Cliente</span><div className="nx-card-value"><div className="com-nome"><strong>{c.nome}</strong><small>{c.email||'Sem e-mail'}</small></div></div></td><td role="cell"><span className="nx-card-label" aria-hidden="true">Contato</span><div className="nx-card-value">{c.telefone||'—'}</div></td><td role="cell"><span className="nx-card-label" aria-hidden="true">Compras</span><div className="nx-card-value">{c.total_compras}</div></td>
            <td role="cell"><span className="nx-card-label" aria-hidden="true">Saldo devedor</span><div className="nx-card-value"><span className={'stock-badge '+(Number(c.saldo_devedor)>0?'amarelo':'verde')}>{real(c.saldo_devedor)}</span></div></td>
            <td data-nx-actions="true" role="cell"><span className="nx-card-label" aria-hidden="true">Ações</span><div className="nx-card-value"><div className="stock-actions"><button className="stock-icon-btn" title="Editar" aria-label={'Editar '+c.nome} disabled={!!painel} onClick={()=>abrir('editar',c)}><Pencil size={17}/></button><button className="stock-icon-btn" title="Histórico" aria-label={'Histórico de '+c.nome} disabled={!!painel} onClick={()=>abrir('historico',c)}><History size={17}/></button><button className="stock-icon-btn wa-icon-btn" title="WhatsApp" aria-label={'WhatsApp de '+c.nome} disabled={!!painel||q.carregando||!!q.erro} onClick={()=>abrir('whatsapp',c)}><MessageCircle size={17}/></button></div></div></td></tr>)}</tbody>
        </table></div>}
    </section>
  </div>;
}
