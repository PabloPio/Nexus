import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Wallet, RotateCcw } from 'lucide-react';
import { comercialApi, dataBR, dataHora, hoje, novoId, normalizar, real } from '../services/comercialApi';
import { mensagemErro } from '../services/api';
import { useConsulta, Cabecalho, Editor, Aviso, Busca, Indicadores, Vazio } from '../components/ComercialUI';
import EstornoForm from '../components/EstornoForm';

const categorias = {
  receita:[['Aporte','Aporte / saldo inicial'],['Receita operacional','Receita operacional']],
  despesa:[['Despesa operacional','Despesa operacional'],['Compra de estoque','Compra de mercadoria'],['Retirada','Retirada do proprietário']]
};
function LancamentoForm({tipo,aoFechar,aoSalvar}){
  const [dados,setDados]=useState({descricao:'',categoria:categorias[tipo][0][0],valor:'',data:hoje(),observacoes:''});
  const [erro,setErro]=useState(''),[ocupado,setOcupado]=useState(false);
  const chave=useRef(novoId());
  function mudar(e){setDados(d=>({...d,[e.target.name]:e.target.value}));}
  async function enviar(e){
    e.preventDefault();setOcupado(true);setErro('');
    try{const r=await comercialApi.criarLancamento(tipo,{...dados,chave:chave.current});aoSalvar(r.mensagem);}
    catch(e){setErro(mensagemErro(e));}finally{setOcupado(false);}
  }
  return <Editor titulo={tipo==='receita'?'Nova entrada avulsa':'Nova despesa'} aoFechar={aoFechar} ocupado={ocupado}>
    <form className="stock-form" onSubmit={enviar}><fieldset disabled={ocupado}>
      <div className="stock-form-grid">
        <label className="stock-label stock-span">Descrição<input name="descricao" required maxLength={255} value={dados.descricao} onChange={mudar} placeholder={tipo==='receita'?'Ex.: saldo de abertura':'Ex.: compra de um console'}/></label>
        <label className="stock-label">Categoria<select name="categoria" value={dados.categoria} onChange={mudar}>{categorias[tipo].map(([c,n])=><option key={c} value={c}>{n}</option>)}</select></label>
        <label className="stock-label">Valor (R$)<input name="valor" type="number" min=".01" max="9999999999.99" step=".01" required value={dados.valor} onChange={mudar}/></label>
        <label className="stock-label">Data do recebimento ou pagamento<input name="data" type="date" max={hoje()} required value={dados.data} onChange={mudar}/></label>
        <label className="stock-label stock-span">Observações<textarea name="observacoes" rows="3" maxLength={2000} value={dados.observacoes} onChange={mudar}/></label>
      </div>
      <p className="stock-help">{tipo==='receita'?'Recebimentos de vendas entram automaticamente pelo módulo de vendas. Não registre novamente aqui. Aportes e saldo inicial não entram no lucro.':'Compra de estoque reduz o caixa, mas não o lucro outra vez: o custo da mercadoria será reconhecido na venda. Retiradas também não são despesas operacionais.'}</p>
      <Aviso erro={erro}/>
      <div className="stock-form-actions"><button type="button" className="stock-btn-secondary" onClick={aoFechar}>Cancelar</button><button className="btn-primary" type="submit">{ocupado?'Registrando...':'Registrar lançamento'}</button></div>
    </fieldset></form>
  </Editor>;
}
export default function Lancamentos({tipo}){
  const receita=tipo==='receita';
  const q=useConsulta(()=>Promise.all([comercialApi.lancamentos(tipo),comercialApi.financeiro()]).then(([l,f])=>({lancamentos:l,financeiro:f.resumo})),[tipo]);
  const [painel,setPainel]=useState(false),[busca,setBusca]=useState(''),[aviso,setAviso]=useState('');
  const [estorno,setEstorno]=useState(null),[ocupado,setOcupado]=useState(false);
  const editor=useRef(null);
  useEffect(()=>{if(painel||estorno)editor.current?.scrollIntoView({behavior:'smooth',block:'start'});},[painel,estorno]);
  const linhas=q.dados?.lancamentos||[], r=q.dados?.financeiro;
  const filtrados=useMemo(()=>linhas.filter(l=>normalizar(l.descricao+' '+(l.categoria||'')).includes(normalizar(busca))),[linhas,busca]);
  function salvar(m){setPainel(false);setEstorno(null);setAviso(m);q.recarregar();}
  async function confirmarEstorno(dados){
    setOcupado(true);setAviso('');
    try {const r=await comercialApi.estornarLancamento(tipo,estorno.id,dados);salvar(r.mensagem);}
    finally{setOcupado(false);}
  }
  return <div className="stock-page">
    <Cabecalho titulo={receita?'Receitas':'Despesas'} subtitulo={receita?'Controle entradas avulsas, aportes e recebimentos.':'Registre compras de mercadorias e demais saídas de caixa.'} botao={receita?'Nova entrada':'Nova despesa'} aoNovo={()=>{setPainel(true);setAviso('');}} desabilitado={painel||!!estorno}/>
    <Indicadores itens={receita?[
      {titulo:'Entradas avulsas líquidas do mês',valor:r?real(r.receitas_mes):'—',Icone:ArrowUp,cor:'verde'},
      {titulo:'Recebimentos líquidos de vendas',valor:r?real(r.recebido_mes):'—',Icone:ArrowUp,cor:'verde'},
      {titulo:'Saldo disponível',valor:r?real(r.saldo_disponivel):'—',Icone:Wallet}
    ]:[
      {titulo:'Despesas líquidas do mês',valor:r?real(r.despesas_mes):'—',Icone:ArrowDown,cor:'vermelho'},
      {titulo:'Despesas operacionais líquidas',valor:r?real(r.despesas_operacionais_mes):'—',Icone:ArrowDown,cor:'vermelho'},
      {titulo:'Saldo disponível',valor:r?real(r.saldo_disponivel):'—',Icone:Wallet}
    ]}/>
    <Aviso erro={q.erro} aviso={aviso} aoAtualizar={q.recarregar}/>
    <div ref={editor} className="com-editor-anchor">{painel&&<LancamentoForm tipo={tipo} aoFechar={()=>setPainel(false)} aoSalvar={salvar}/>}
      {estorno&&<Editor titulo={'Correção de '+(receita?'receita':'despesa')+' #'+estorno.id} subtitulo={estorno.descricao} ocupado={ocupado} aoFechar={()=>setEstorno(null)}>
        <EstornoForm titulo="Estornar lançamento" tipo={tipo} valor={estorno.valor} ocupado={ocupado} aoConfirmar={confirmarEstorno} aoFechar={()=>setEstorno(null)}/>
      </Editor>}</div>
    <section className="stock-panel"><div className="stock-list-header"><div><h2>{receita?'Entradas avulsas':'Despesas registradas'}</h2>
      <p>{receita?'Os pagamentos de vendas estão disponíveis em Vendas e Contas a receber.':filtrados.length+' lançamento(s)'}</p></div><Busca valor={busca} onChange={setBusca} placeholder="Pesquisar lançamentos..."/></div>
      {!filtrados.length?<Vazio carregando={q.carregando} mensagem="Nenhum lançamento encontrado."/>:
      <div className="stock-table-wrap" tabIndex={0} role="region" aria-label="Registros (tabela ou cartões conforme a tela)"><table className="stock-table nx-responsive-cards" role="table"><thead role="rowgroup"><tr role="row"><th role="columnheader" scope="col">Data</th><th role="columnheader" scope="col">Descrição</th><th role="columnheader" scope="col">Categoria</th><th role="columnheader" scope="col">Valor original</th><th role="columnheader" scope="col">Situação</th><th role="columnheader" scope="col">Ações</th></tr></thead>
        <tbody role="rowgroup">{filtrados.map(l=><tr key={l.id} role="row"><td role="cell"><span className="nx-card-label" aria-hidden="true">Data</span><div className="nx-card-value">{dataBR(l.data)}</div></td><td className="stock-wrap-text" data-nx-primary="true" role="cell"><span className="nx-card-label" aria-hidden="true">Descrição</span><div className="nx-card-value"><div className="com-nome"><strong>{l.descricao}</strong>{l.observacoes&&<small>{l.observacoes}</small>}</div></div></td><td role="cell"><span className="nx-card-label" aria-hidden="true">Categoria</span><div className="nx-card-value">{l.categoria||'—'}</div></td><td className={l.estorno_id?'estorno-muted':receita?'stock-positive':'stock-negative'} role="cell"><span className="nx-card-label" aria-hidden="true">Valor original</span><div className="nx-card-value">{real(l.valor)}</div></td>
          <td role="cell"><span className="nx-card-label" aria-hidden="true">Situação</span><div className="nx-card-value">{l.estorno_id?<div className="estorno-record"><span className="stock-badge vermelho">Estornado</span><small>{real(l.valor_estornado)} · {dataHora(l.estornado_em)}</small><small>{l.motivo_estorno}</small><small>{l.usuario_estorno||'Usuário removido'}</small></div>:<span className="stock-badge verde">Registrado</span>}</div></td>
          <td data-nx-actions="true" role="cell"><span className="nx-card-label" aria-hidden="true">Ações</span><div className="nx-card-value">{!l.estorno_id&&<button type="button" className="stock-btn-secondary com-danger com-row-btn" disabled={painel||!!estorno||ocupado||q.carregando||!!q.erro} onClick={()=>{setEstorno(l);setAviso('');}}><RotateCcw size={16}/> Estornar</button>}</div></td></tr>)}</tbody>
      </table></div>}
    </section>
  </div>;
}
