import { useRef, useState } from 'react';
import { Plus, Trash2, ShoppingBag } from 'lucide-react';
import { comercialApi, centavosTela, hoje, novoId, real, normalizar } from '../services/comercialApi';
import { estoqueApi } from '../services/estoqueApi';
import { mensagemErro } from '../services/api';
import { useConsulta, Editor, Aviso, Formacoes, Busca, Vazio } from './ComercialUI';

export default function VendaForm({aoFechar,aoSalvar}){
  const q=useConsulta(()=>Promise.all([estoqueApi.listar(),comercialApi.clientes()]).then(([p,c])=>({produtos:p.produtos,clientes:c})));
  const [itens,setItens]=useState([]),[selecionado,setSelecionado]=useState(''),[busca,setBusca]=useState('');
  const [cliente,setCliente]=useState(''),[tipo,setTipo]=useState('avista'),[forma,setForma]=useState('pix');
  const [desconto,setDesconto]=useState('0'),[entrada,setEntrada]=useState('0'),[vencimento,setVencimento]=useState(hoje(30)),[observacoes,setObservacoes]=useState('');
  const [ocupado,setOcupado]=useState(false),[erro,setErro]=useState('');
  const chave=useRef(novoId());
  const produtos=(q.dados?.produtos||[]).filter(p=>Number(p.ativo)&&Number(p.quantidade)>0);
  const disponiveis=produtos.filter(p=>!itens.some(i=>i.produto_id===p.id)&&normalizar(p.nome+' '+(p.categoria||'')).includes(normalizar(busca)));
  function adicionar(){
    const p=disponiveis.find(p=>String(p.id)===selecionado);
    if(!p)return;
    setItens(a=>[...a,{produto_id:p.id,nome:p.nome,estoque:Number(p.quantidade),quantidade:'1',preco_unitario:String(p.preco_venda)}]);
    setSelecionado('');setBusca('');
  }
  function mudar(id,campo,valor){setItens(a=>a.map(i=>i.produto_id===id?{...i,[campo]:valor}:i));}
  const subtotal=itens.reduce((s,i)=>s+centavosTela(i.preco_unitario)*Number(i.quantidade||0),0);
  const total=subtotal-centavosTela(desconto);
  const recebido=tipo==='avista'?total:centavosTela(entrada);
  async function enviar(e){
    e.preventDefault();setErro('');
    if(!itens.length){setErro('Adicione pelo menos um produto.');return;}
    if(total<=0){setErro('O total após o desconto deve ser positivo.');return;}
    if(tipo==='fiado'&&recebido>=total){setErro('A entrada deve ser menor que o total.');return;}
    setOcupado(true);
    try{
      const r=await comercialApi.criarVenda({
        chave:chave.current,cliente_id:cliente||null,tipo,forma,
        desconto,entrada:tipo==='fiado'?entrada:undefined,vencimento:tipo==='fiado'?vencimento:undefined,
        observacoes,itens:itens.map(({produto_id,quantidade,preco_unitario})=>({produto_id,quantidade:Number(quantidade),preco_unitario}))
      });
      aoSalvar(r.mensagem);
    }catch(e){setErro(mensagemErro(e));}finally{setOcupado(false);}
  }
  return <Editor titulo="Registrar venda" subtitulo="Adicione os produtos e confirme os valores realmente recebidos." aoFechar={aoFechar} ocupado={ocupado}>
    <Aviso erro={q.erro} aoAtualizar={q.recarregar}/>
    {q.carregando&&!q.dados?<Vazio carregando/>:<form className="stock-form" onSubmit={enviar}><fieldset disabled={ocupado}>
      <div className="com-section"><h3><ShoppingBag size={19}/> Produtos da venda</h3>
        <div className="com-adicionar">
          <Busca valor={busca} onChange={v=>{setBusca(v);setSelecionado('');}} placeholder="Filtrar produtos..."/>
          <select aria-label="Selecionar produto" value={selecionado} onChange={e=>setSelecionado(e.target.value)}>
            <option value="">Selecione um produto</option>
            {disponiveis.map(p=><option key={p.id} value={p.id}>{p.nome} · {p.quantidade} un. · {real(p.preco_venda)}</option>)}
          </select>
          <button type="button" className="stock-btn-secondary" disabled={!selecionado} onClick={adicionar}><Plus size={18}/> Adicionar</button>
        </div>
        {!itens.length?<p className="stock-help">Selecione um produto disponível no estoque.</p>:<div className="stock-table-wrap" tabIndex={0} role="region" aria-label="Registros (tabela ou cartões conforme a tela)"><table className="stock-table com-carrinho nx-responsive-cards" role="table">
          <thead role="rowgroup"><tr role="row"><th role="columnheader" scope="col">Produto</th><th role="columnheader" scope="col">Qtd.</th><th role="columnheader" scope="col">Preço unitário (R$)</th><th role="columnheader" scope="col">Total</th><th aria-label="Ações" role="columnheader" scope="col"/></tr></thead>
          <tbody role="rowgroup">{itens.map(i=><tr key={i.produto_id} role="row"><td data-nx-primary="true" role="cell"><span className="nx-card-label" aria-hidden="true">Produto</span><div className="nx-card-value"><div className="com-nome"><strong>{i.nome}</strong><small>{i.estoque} disponíveis</small></div></div></td>
            <td role="cell"><span className="nx-card-label" aria-hidden="true">Qtd.</span><div className="nx-card-value"><input aria-label={'Quantidade de '+i.nome} type="number" required min="1" max={i.estoque} step="1" value={i.quantidade} onChange={e=>mudar(i.produto_id,'quantidade',e.target.value)}/></div></td>
            <td role="cell"><span className="nx-card-label" aria-hidden="true">Preço unitário (R$)</span><div className="nx-card-value"><input aria-label={'Preço de '+i.nome} type="number" required min="0" max="9999999999.99" step=".01" value={i.preco_unitario} onChange={e=>mudar(i.produto_id,'preco_unitario',e.target.value)}/></div></td>
            <td role="cell"><span className="nx-card-label" aria-hidden="true">Total</span><div className="nx-card-value">{real(centavosTela(i.preco_unitario)*Number(i.quantidade||0)/100)}</div></td>
            <td data-nx-actions="true" role="cell"><span className="nx-card-label" aria-hidden="true">Ações</span><div className="nx-card-value"><button type="button" className="stock-icon-btn stock-archive" aria-label={'Remover '+i.nome} onClick={()=>setItens(a=>a.filter(x=>x.produto_id!==i.produto_id))}><Trash2 size={17}/></button></div></td></tr>)}</tbody>
        </table></div>}
      </div>
      <div className="com-section"><h3>Cliente e pagamento</h3><div className="stock-form-grid">
        <label className="stock-label stock-span">Cliente {tipo==='fiado'?'(obrigatório)':'(opcional)'}
          <select required={tipo==='fiado'} value={cliente} onChange={e=>setCliente(e.target.value)}><option value="">Consumidor não identificado</option>{(q.dados?.clientes||[]).map(c=><option key={c.id} value={c.id}>{c.nome} {c.telefone?'· '+c.telefone:''}</option>)}</select>
        </label>
        <label className="stock-label">Tipo de venda<select value={tipo} onChange={e=>setTipo(e.target.value)}><option value="avista">À vista — valor recebido</option><option value="fiado">Fiado — contas a receber</option></select></label>
        <label className="stock-label">Desconto (R$)<input type="number" min="0" step=".01" required value={desconto} onChange={e=>setDesconto(e.target.value)}/></label>
        {tipo==='fiado'&&<>
          <label className="stock-label">Entrada recebida (R$)<input type="number" min="0" step=".01" required value={entrada} onChange={e=>setEntrada(e.target.value)}/></label>
          <label className="stock-label">Vencimento<input type="date" required value={vencimento} onChange={e=>setVencimento(e.target.value)}/></label>
        </>}
        {(tipo==='avista'||Number(entrada)>0)&&<label className="stock-label">Forma do recebimento<Formacoes valor={forma} onChange={setForma}/></label>}
        <label className="stock-label stock-span">Observações<textarea rows={2} maxLength={500} value={observacoes} onChange={e=>setObservacoes(e.target.value)}/></label>
      </div></div>
      <div className="com-total"><div><span>Subtotal</span><strong>{real(subtotal/100)}</strong></div><div><span>Desconto</span><strong>{real(centavosTela(desconto)/100)}</strong></div>
        <div><span>Total da venda</span><strong>{real(total/100)}</strong></div><div><span>Recebido agora</span><strong>{real(recebido/100)}</strong></div>
        <div><span>Contas a receber</span><strong>{real((total-recebido)/100)}</strong></div></div>
      <p className="stock-help">A venda reduz o estoque. O caixa só aumenta pelo valor realmente recebido. O Nexus não processa pagamentos bancários.</p>
      <Aviso erro={erro}/>
      <div className="stock-form-actions"><button type="button" className="stock-btn-secondary" onClick={aoFechar}>Cancelar</button><button type="submit" className="btn-primary" disabled={!itens.length||!q.dados}>{ocupado?'Registrando...':'Confirmar venda'}</button></div>
    </fieldset></form>}
  </Editor>;
}
