import { useRef, useState } from 'react';
import { RotateCcw, MessageCircle, FileText, CalendarDays } from 'lucide-react';
import { comercialApi, dataBR, dataHora, formaNome, novoId, real } from '../services/comercialApi';
import { mensagemErro } from '../services/api';
import { useConsulta, Editor, Aviso, Formacoes, Situacao, Vazio } from './ComercialUI';
import EstornoForm from './EstornoForm';
import CompositorWhatsApp from './CompositorWhatsApp';
import '../styles/whatsapp.css';

export default function VendaDetalhe({id,aoFechar,aoAtualizar}){
  const q=useConsulta(()=>comercialApi.detalhe(id),[id]);
  const [valor,setValor]=useState(''),[forma,setForma]=useState('pix'),[ocupado,setOcupado]=useState(false);
  const [erro,setErro]=useState(''),[aviso,setAviso]=useState(''),[estorno,setEstorno]=useState(null);
  const [whatsapp,setWhatsapp]=useState(null);
  const chave=useRef(novoId());
  const v=q.dados?.venda;
  const bloqueado=ocupado||q.carregando||!!q.erro;
  const podeWhatsApp=v?.status==='ativa'&&!!v.cliente_id;
  async function pagar(e){
    e.preventDefault();setOcupado(true);setErro('');setAviso('');
    try{
      const r=await comercialApi.pagar(id,{chave:chave.current,valor,forma});
      chave.current=novoId();setValor('');setAviso(r.mensagem);q.recarregar();aoAtualizar();
    }catch(e){setErro(mensagemErro(e));}finally{setOcupado(false);}
  }
  async function confirmarEstorno(dados){
    setOcupado(true);setAviso('');setErro('');
    try {
      const r=estorno.tipo==='venda'?await comercialApi.cancelar(id,dados):await comercialApi.estornarPagamento(id,estorno.pagamento.id,dados);
      setEstorno(null);setValor('');setAviso(r.mensagem);q.recarregar();aoAtualizar();
    } finally {setOcupado(false);}
  }
  return <Editor titulo={'Venda #'+id} subtitulo={v?dataHora(v.criado_em)+' · '+(v.cliente||'Consumidor não identificado'):''} aoFechar={aoFechar} ocupado={ocupado}>
    <Aviso erro={q.erro||erro} aviso={aviso} aoAtualizar={q.recarregar}/>
    {!v?<Vazio carregando={q.carregando} mensagem="Detalhes indisponíveis."/>:<>
      <div className="com-detail-head"><Situacao valor={v.situacao}/><span>{v.tipo==='fiado'?'Fiado · vencimento '+dataBR(v.vencimento):'À vista'}</span></div>
      <div className="com-total"><div><span>Total original</span><strong>{real(v.total)}</strong></div><div><span>Recebido líquido</span><strong>{real(v.recebido)}</strong></div><div><span>Estornado</span><strong>{real(v.estornado)}</strong></div><div><span>Saldo devedor</span><strong>{real(v.saldo_devedor)}</strong></div>
        <div><span>Lucro bruto reconhecido líquido</span><strong>{real(v.lucro_reconhecido)}</strong></div></div>
      {podeWhatsApp&&<div className="wa-sale-actions">
        <button type="button" className="wa-secondary" disabled={bloqueado||!!estorno||!!whatsapp} onClick={()=>setWhatsapp({tipo:'venda'})}><FileText size={17}/> Resumo da venda</button>
        {v.tipo==='fiado'&&Number(v.saldo_devedor)>0&&<>
          <button type="button" className="wa-secondary" disabled={bloqueado||!!estorno||!!whatsapp} onClick={()=>setWhatsapp({tipo:'cobranca'})}><MessageCircle size={17}/> Cobrar no WhatsApp</button>
          <button type="button" className="stock-btn-secondary" disabled={bloqueado||!!estorno||!!whatsapp} onClick={()=>setWhatsapp({tipo:'lembrete'})}><CalendarDays size={17}/> Lembrete</button>
        </>}
      </div>}
      {whatsapp&&<CompositorWhatsApp key={whatsapp.tipo+(whatsapp.pagamentoId||id)} vendaId={id} tipo={whatsapp.tipo} pagamentoId={whatsapp.pagamentoId} aoFechar={()=>{setWhatsapp(null);q.recarregar();aoAtualizar();}}/>}
      {v.observacoes&&<p className="stock-help">Observações: {v.observacoes}</p>}
      {v.status==='cancelada'&&<div className="stock-feedback stock-error" role="status">
        Venda cancelada em {dataHora(v.cancelado_em)}. Motivo: {v.motivo_cancelamento||'Cancelamento anterior, sem motivo registrado.'}
        {v.valor_cancelamento!=null?' Valor estornado no cancelamento: '+real(v.valor_cancelamento)+'.':''}
      </div>}
      <div className="com-section"><h3>Itens</h3><div className="stock-table-wrap" tabIndex={0} role="region" aria-label="Registros (tabela ou cartões conforme a tela)"><table className="stock-table nx-responsive-cards" role="table"><thead role="rowgroup"><tr role="row"><th role="columnheader" scope="col">Produto</th><th role="columnheader" scope="col">Qtd.</th><th role="columnheader" scope="col">Venda unit.</th><th role="columnheader" scope="col">Custo unit. na venda</th></tr></thead><tbody role="rowgroup">
        {q.dados.itens.map(i=><tr key={i.produto_id} role="row"><td data-nx-primary="true" role="cell"><span className="nx-card-label" aria-hidden="true">Produto</span><div className="nx-card-value">{i.nome_produto}</div></td><td role="cell"><span className="nx-card-label" aria-hidden="true">Qtd.</span><div className="nx-card-value">{i.quantidade}</div></td><td role="cell"><span className="nx-card-label" aria-hidden="true">Venda unit.</span><div className="nx-card-value">{real(i.preco_unitario)}</div></td><td role="cell"><span className="nx-card-label" aria-hidden="true">Custo unit. na venda</span><div className="nx-card-value">{real(i.custo_unitario)}</div></td></tr>)}</tbody></table></div></div>
      <div className="com-section"><h3>Recebimentos</h3>{!q.dados.pagamentos.length?<p className="stock-help">Nenhum recebimento registrado.</p>:<div className="stock-table-wrap" tabIndex={0} role="region" aria-label="Registros (tabela ou cartões conforme a tela)"><table className="stock-table nx-responsive-cards" role="table"><thead role="rowgroup"><tr role="row"><th role="columnheader" scope="col">Data / forma</th><th role="columnheader" scope="col">Valor original</th><th role="columnheader" scope="col">Lucro bruto original</th><th role="columnheader" scope="col">Situação / estorno</th><th role="columnheader" scope="col">Ações</th></tr></thead><tbody role="rowgroup">
        {q.dados.pagamentos.map(p=><tr key={p.id} role="row"><td data-nx-primary="true" role="cell"><span className="nx-card-label" aria-hidden="true">Data / forma</span><div className="nx-card-value"><div className="com-nome"><strong>{formaNome(p.forma)}</strong><small>{dataHora(p.criado_em)}</small></div></div></td><td className={p.estorno_id?'estorno-muted':''} role="cell"><span className="nx-card-label" aria-hidden="true">Valor original</span><div className="nx-card-value">{real(p.valor)}</div></td><td role="cell"><span className="nx-card-label" aria-hidden="true">Lucro bruto original</span><div className="nx-card-value">{real(p.lucro_reconhecido)}</div></td>
          <td role="cell"><span className="nx-card-label" aria-hidden="true">Situação / estorno</span><div className="nx-card-value">{p.estorno_id?<div className="estorno-record"><span className="stock-badge vermelho">Estornado</span><small>{dataHora(p.estornado_em)} · {real(p.valor_estornado)}</small><small>{p.motivo_estorno}</small><small>Responsável: {p.usuario_estorno||'Usuário removido'}</small></div>:<span className="stock-badge verde">Recebido</span>}</div></td>
          <td data-nx-actions="true" role="cell"><span className="nx-card-label" aria-hidden="true">Ações</span><div className="nx-card-value"><div className="wa-table-actions">{!p.estorno_id&&podeWhatsApp&&<button type="button" className="wa-secondary" disabled={bloqueado||!!estorno||!!whatsapp} onClick={()=>setWhatsapp({tipo:'pagamento',pagamentoId:p.id})}><MessageCircle size={15}/> Mensagem de pagamento</button>}{!p.estorno_id&&v.status==='ativa'&&v.tipo==='fiado'&&<button type="button" className="stock-btn-secondary com-danger com-row-btn" onClick={()=>setEstorno({tipo:'pagamento',pagamento:p})} disabled={bloqueado||!!estorno||!!whatsapp}><RotateCcw size={16}/> Estornar</button>}</div></div></td></tr>)}</tbody></table></div>}</div>
      {estorno&&<EstornoForm key={estorno.tipo+(estorno.pagamento?.id||id)} titulo={estorno.tipo==='venda'?'Cancelar venda e estornar recebimentos':'Estornar pagamento #'+estorno.pagamento.id}
        valor={estorno.tipo==='venda'?v.recebido:estorno.pagamento.valor} tipo={estorno.tipo} ocupado={ocupado} aoConfirmar={confirmarEstorno} aoFechar={()=>setEstorno(null)}/>}
      {!estorno&&!whatsapp&&v.status==='ativa'&&v.tipo==='fiado'&&Number(v.saldo_devedor)>0&&<form className="stock-form com-section" onSubmit={pagar}><fieldset disabled={bloqueado}>
        <h3>Registrar pagamento do fiado</h3><div className="stock-form-grid">
          <label className="stock-label">Valor recebido (R$)<input type="number" min=".01" max={String(v.saldo_devedor)} required step=".01" value={valor} onChange={e=>setValor(e.target.value)}/></label>
          <label className="stock-label">Forma de pagamento<Formacoes valor={forma} onChange={setForma}/></label></div>
        <div className="stock-form-actions"><button className="stock-btn-secondary" type="button" onClick={()=>setValor(String(v.saldo_devedor))}>Preencher saldo total</button>
          <button type="submit" className="btn-primary">{ocupado?'Registrando...':'Confirmar pagamento'}</button></div>
      </fieldset></form>}
      {!estorno&&!whatsapp&&v.status==='ativa'&&<div className="stock-form-actions"><button className="stock-btn-secondary com-danger" type="button" disabled={bloqueado} onClick={()=>setEstorno({tipo:'venda'})}>Cancelar venda {Number(v.recebido)>0?'e estornar recebimentos':''}</button></div>}
    </>}
  </Editor>;
}
