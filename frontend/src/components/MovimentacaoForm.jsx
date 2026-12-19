import { useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, X } from 'lucide-react';
import { estoqueApi } from '../services/estoqueApi';
import { mensagemErro } from '../services/api';

export default function MovimentacaoForm({ produto, aoFechar, aoSalvar }) {
  const [tipo, setTipo] = useState('entrada');
  const [quantidade, setQuantidade] = useState('1');
  const [motivo, setMotivo] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState('');
  const posterior = Number(produto.quantidade) + (tipo === 'entrada' ? 1 : -1) * Number(quantidade || 0);
  async function enviar(e) {
    e.preventDefault();
    setErro('');
    if (posterior < 0) { setErro('Estoque insuficiente para esta saída.'); return; }
    setOcupado(true);
    try {
      const resultado = await estoqueApi.movimentar(produto.id, { tipo, quantidade: Number(quantidade), motivo });
      aoSalvar(resultado.mensagem);
    } catch (e) { setErro(mensagemErro(e)); }
    finally { setOcupado(false); }
  }
  return (
    <section className="stock-panel stock-editor">
      <div className="stock-panel-head"><div><h2>Movimentar estoque</h2><p>{produto.nome} · {produto.quantidade} unidade(s) disponíveis</p></div>
        <button className="stock-icon-btn" aria-label="Fechar formulário" type="button" onClick={aoFechar} disabled={ocupado}><X size={21}/></button>
      </div>
      <form className="stock-form" onSubmit={enviar}>
        <fieldset disabled={ocupado}>
          <div className="stock-move-tabs">
            <button type="button" className={tipo === 'entrada' ? 'selected' : ''} onClick={() => setTipo('entrada')} aria-pressed={tipo === 'entrada'}><ArrowDownLeft size={19}/> Entrada</button>
            <button type="button" className={tipo === 'saida' ? 'selected' : ''} onClick={() => setTipo('saida')} aria-pressed={tipo === 'saida'}><ArrowUpRight size={19}/> Saída</button>
          </div>
          <div className="stock-form-grid">
            <label className="stock-label">Quantidade
              <input type="number" min="1" max="999999" step="1" required value={quantidade} onChange={e => setQuantidade(e.target.value)} />
            </label>
            <label className="stock-label">Motivo
              <input type="text" required maxLength={255} value={motivo} onChange={e => setMotivo(e.target.value)} placeholder={tipo === 'entrada' ? 'Ex.: compra de mercadoria' : 'Ex.: ajuste de inventário'} />
            </label>
          </div>
          <div className="stock-move-preview">Quantidade após a movimentação: <strong className={posterior < 0 ? 'stock-negative' : ''}>{posterior}</strong></div>
          <p className="stock-help">Esta movimentação altera apenas o estoque. Não registra uma venda, receita ou despesa.</p>
          {erro && <p className="stock-feedback stock-error" role="alert">{erro}</p>}
          <div className="stock-form-actions">
            <button className="stock-btn-secondary" onClick={aoFechar} type="button">Cancelar</button>
            <button className="btn-primary" type="submit">{ocupado ? 'Registrando...' : 'Registrar movimentação'}</button>
          </div>
        </fieldset>
      </form>
    </section>
  );
}
