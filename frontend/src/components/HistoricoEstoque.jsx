import { useEffect, useState } from 'react';
import { X, History } from 'lucide-react';
import { estoqueApi } from '../services/estoqueApi';
import { mensagemErro } from '../services/api';

const nomes = { inicial: 'Estoque inicial', entrada: 'Entrada', saida: 'Saída' };
export default function HistoricoEstoque({ produto, aoFechar }) {
  const [linhas, setLinhas] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  useEffect(() => {
    let ativo = true;
    estoqueApi.historico(produto.id).then(dados => { if (ativo) setLinhas(dados); })
      .catch(e => { if (ativo) setErro(mensagemErro(e)); })
      .finally(() => { if (ativo) setCarregando(false); });
    return () => { ativo = false; };
  }, [produto.id]);
  return (
    <section className="stock-panel stock-editor">
      <div className="stock-panel-head"><div><h2><History size={21}/> Histórico de estoque</h2><p>{produto.nome} · últimas 100 movimentações</p></div>
        <button className="stock-icon-btn" onClick={aoFechar} type="button" aria-label="Fechar histórico"><X size={21}/></button>
      </div>
      {erro ? <p className="stock-feedback stock-error" role="alert">{erro}</p> : carregando ? <p className="stock-help">Carregando...</p> : !linhas.length ? <p className="stock-help">Nenhuma movimentação registrada.</p> :
      <div className="stock-table-wrap" tabIndex={0} role="region" aria-label="Registros (tabela ou cartões conforme a tela)"><table className="stock-table nx-responsive-cards" role="table"><thead role="rowgroup"><tr role="row">
        <th role="columnheader" scope="col">Data</th><th role="columnheader" scope="col">Movimentação</th><th role="columnheader" scope="col">Motivo</th><th role="columnheader" scope="col">Antes → Depois</th><th role="columnheader" scope="col">Responsável</th>
      </tr></thead><tbody role="rowgroup">{linhas.map(m => <tr key={m.id} role="row">
        <td data-nx-primary="true" role="cell"><span className="nx-card-label" aria-hidden="true">Data</span><div className="nx-card-value">{new Date(m.criado_em).toLocaleString('pt-BR')}</div></td>
        <td role="cell"><span className="nx-card-label" aria-hidden="true">Movimentação</span><div className="nx-card-value"><span className={'stock-badge ' + (m.tipo === 'saida' ? 'vermelho' : 'verde')}>{m.tipo === 'saida' ? '−' : '+'}{m.quantidade} · {nomes[m.tipo]}</span></div></td>
        <td className="stock-wrap-text" role="cell"><span className="nx-card-label" aria-hidden="true">Motivo</span><div className="nx-card-value">{m.motivo}</div></td>
        <td role="cell"><span className="nx-card-label" aria-hidden="true">Antes → Depois</span><div className="nx-card-value">{m.quantidade_anterior} → {m.quantidade_posterior}</div></td>
        <td role="cell"><span className="nx-card-label" aria-hidden="true">Responsável</span><div className="nx-card-value">{m.usuario || 'Usuário removido'}</div></td>
      </tr>)}</tbody></table></div>}
    </section>
  );
}
