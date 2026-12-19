import { useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { mensagemErro } from '../services/api';
import { real } from '../services/comercialApi';
import { Aviso } from './ComercialUI';
import '../styles/estornos.css';

export default function EstornoForm({titulo,valor,tipo,aoConfirmar,aoFechar,ocupado=false}){
  const [motivo,setMotivo]=useState(''),[confirmado,setConfirmado]=useState(false);
  const [estoqueConfirmado,setEstoqueConfirmado]=useState(false),[erro,setErro]=useState('');
  const cancelamento=tipo==='venda';
  const texto=tipo==='despesa'?'O valor voltará ao caixa.':tipo==='receita'?'O valor será retirado do caixa.':cancelamento?'Todos os recebimentos ainda ativos serão estornados e os itens retornarão ao estoque.':'O valor sairá do caixa e a dívida do cliente será reaberta.';
  async function confirmar(e){
    e.preventDefault();setErro('');
    if(!confirmado||cancelamento&&!estoqueConfirmado){setErro('Confirme todas as condições antes de continuar.');return;}
    if(motivo.trim().length<5){setErro('Informe o motivo da correção.');return;}
    try{
      await aoConfirmar({motivo:motivo.trim(),confirmado, ...(cancelamento?{estoque_confirmado:estoqueConfirmado,valor_confirmado:String(valor)}:{})});
    }catch(e){setErro(mensagemErro(e));}
  }
  return <section className="estorno-box" aria-label={titulo}>
    <div className="estorno-heading"><AlertTriangle size={22}/><div><h3>{titulo}</h3><p>{texto}</p></div></div>
    <div className="estorno-total"><span>Valor da correção financeira</span><strong>{real(valor)}</strong></div>
    <form className="stock-form" onSubmit={confirmar}><fieldset disabled={ocupado}>
      <label className="stock-label">Motivo obrigatório
        <textarea rows={2} minLength={5} maxLength={255} required value={motivo} onChange={e=>setMotivo(e.target.value)} placeholder="Ex.: venda lançada por engano, pagamento corrigido, devolução confirmada..."/>
      </label>
      <label className="estorno-check"><input type="checkbox" checked={confirmado} required onChange={e=>setConfirmado(e.target.checked)}/>
        <span>{Number(valor)>0?'Confirmo que o dinheiro foi efetivamente devolvido/recebido, conforme o caso, ou que o lançamento original foi indevido.':'Confirmo que esta operação deve ser cancelada.'}</span>
      </label>
      {cancelamento&&<label className="estorno-check"><input type="checkbox" checked={estoqueConfirmado} required onChange={e=>setEstoqueConfirmado(e.target.checked)}/><span>Os produtos retornaram ao estoque físico ou a venda nunca ocorreu.</span></label>}
      <p className="stock-help">A operação é somente um registro no Nexus. Nenhum dinheiro será transferido pelo sistema. O histórico será mantido.</p>
      <Aviso erro={erro}/>
      <div className="stock-form-actions"><button type="button" className="stock-btn-secondary" onClick={aoFechar}>Voltar</button>
        <button type="submit" className="estorno-btn" disabled={!confirmado||cancelamento&&!estoqueConfirmado||ocupado}>{ocupado?'Registrando...':'Confirmar '+(cancelamento?'cancelamento':'estorno')}</button></div>
    </fieldset></form>
  </section>;
}
