import { useEffect, useMemo, useState, useRef } from 'react';
import { Archive, ArrowLeftRight, History, Package, Pencil, Plus, RotateCcw, Search, Wallet, TrendingUp, AlertTriangle, X } from 'lucide-react';
import ProdutoForm from '../components/ProdutoForm';
import MovimentacaoForm from '../components/MovimentacaoForm';
import HistoricoEstoque from '../components/HistoricoEstoque';
import { estoqueApi, situacao, real } from '../services/estoqueApi';
import { mensagemErro } from '../services/api';
import '../styles/estoque.css';

function FotoProduto({ produto, revisao }) {
  const [erro, setErro] = useState(false);
  return <div className="stock-thumb">{Number(produto.tem_foto) && !erro
    ? <img src={estoqueApi.urlFoto(produto.id, revisao)} alt="" loading="lazy" onError={() => setErro(true)} />
    : <Package size={22} />}</div>;
}
function normalizar(v) {
  return String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

export default function Estoque({buscaInicial=''}) {
  const [produtos, setProdutos] = useState([]);
  const [resumo, setResumo] = useState(null);
  const [busca, setBusca] = useState(buscaInicial);
  const [filtro, setFiltro] = useState('ativos');
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');
  const [painel, setPainel] = useState(null);
  const [revisao, setRevisao] = useState(0);
  const [alterando, setAlterando] = useState(false);
  const geracao = useRef(0);
  const areaEditor = useRef(null);

  async function carregar() {
    const atual = ++geracao.current;
    setCarregando(true);
    setErro('');
    try {
      const dados = await estoqueApi.listar();
      if (atual !== geracao.current) return;
      setProdutos(dados.produtos);
      setResumo(dados.resumo);
      setRevisao(r => r + 1);
    } catch (e) {
      if (atual !== geracao.current) return;
      setErro(mensagemErro(e));
    } finally {
      if (atual === geracao.current) setCarregando(false);
    }
  }

  useEffect(() => {
    carregar();
    return () => { geracao.current++; };
  }, []);
  useEffect(() => {
    if (painel) areaEditor.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [painel]);

  const filtrados = useMemo(() => produtos.filter(p => {
    const ativo = !!Number(p.ativo);
    if (filtro === 'arquivados' ? ativo : !ativo) return false;
    if (filtro === 'zerado' && Number(p.quantidade) !== 0) return false;
    if (filtro === 'baixo' && !(Number(p.quantidade) > 0 && Number(p.quantidade) <= Number(p.estoque_minimo))) return false;
    if (filtro === 'disponivel' && Number(p.quantidade) <= Number(p.estoque_minimo)) return false;
    const termo = normalizar(busca);
    return !termo || normalizar(p.nome + ' ' + (p.categoria || '') + ' ' + (p.descricao || '')).includes(termo);
  }), [produtos, busca, filtro]);

  function abrir(modo, produto = null) { setPainel({ modo, produto }); setAviso(''); }
  function fechar() { setPainel(null); }
  function aoSalvar(mensagem) {
    setPainel(null);
    setAviso(mensagem);
    carregar();
  }
  async function alterarArquivo(produto, restaurar = false) {
    if (!restaurar && !window.confirm('Arquivar "' + produto.nome + '"? O histórico será mantido.')) return;
    setAlterando(true);
    setAviso('');
    setErro('');
    try {
      const r = restaurar ? await estoqueApi.restaurar(produto.id) : await estoqueApi.arquivar(produto.id);
      aoSalvar(r.mensagem);
    } catch (e) { setErro(mensagemErro(e)); }
    finally { setAlterando(false); }
  }
  const alertas = Number(resumo?.sem_estoque || 0) + Number(resumo?.estoque_baixo || 0);
  const valor = (chave, moeda = false) => resumo ? (moeda ? real(resumo[chave]) : Number(resumo[chave]).toLocaleString('pt-BR')) : '—';
  const cards = [
    { titulo: 'Produtos ativos', valor: valor('total_produtos'), desc: valor('total_unidades') + ' unidades no estoque', Icone: Package, cor: 'azul' },
    { titulo: 'Valor em estoque', valor: valor('valor_estoque', true), desc: 'Custo × quantidade', Icone: Wallet, cor: 'azul' },
    { titulo: 'Faturamento potencial', valor: valor('valor_venda_potencial', true), desc: 'Preço de venda × quantidade', Icone: TrendingUp, cor: 'azul' },
    { titulo: 'Lucro bruto potencial', valor: valor('lucro_potencial', true), desc: 'Antes de despesas e taxas', Icone: TrendingUp, cor: Number(resumo?.lucro_potencial) < 0 ? 'vermelho' : 'verde' }
  ];

  return (
    <div className="stock-page">
      <section className="dashboard-header">
        <div><span className="sobretitulo">PRODUTOS</span><h1>Estoque</h1>
          <p className="dashboard-subtitulo">Controle seus produtos, custos e movimentações.</p></div>
        <button className="btn-primary" onClick={() => abrir('novo')} disabled={!!painel || alterando}><Plus size={21}/> Novo produto</button>
      </section>
      <section className="stock-summary" aria-label="Indicadores de estoque">
        {cards.map(({ titulo, valor, desc, Icone, cor }) => <article className="stock-summary-card" key={titulo}>
          <div><h3>{titulo}</h3><span className={'stat-icon ' + cor}><Icone size={22}/></span></div>
          <strong>{valor}</strong><small>{desc}</small>
        </article>)}
      </section>
      {resumo && alertas > 0 && <div className="stock-alert"><AlertTriangle size={20}/><span>{resumo.sem_estoque} produto(s) sem estoque e {resumo.estoque_baixo} com estoque baixo.</span></div>}
      {aviso && <div className="stock-feedback stock-success" role="status">{aviso}<button type="button" onClick={() => setAviso('')} aria-label="Dispensar aviso"><X size={17}/></button></div>}
      {erro && <div className="stock-feedback stock-error" role="alert">{erro} <button type="button" onClick={carregar}>Atualizar lista</button></div>}
      <div ref={areaEditor}>
        {painel && (painel.modo === 'novo' || painel.modo === 'editar') &&
          <ProdutoForm key={painel.produto?.id || 'novo'} produto={painel.produto} revisao={revisao} aoSalvar={aoSalvar} aoFechar={fechar}/>}
        {painel?.modo === 'movimentar' && <MovimentacaoForm key={painel.produto.id} produto={painel.produto} aoSalvar={aoSalvar} aoFechar={fechar}/>}
        {painel?.modo === 'historico' && <HistoricoEstoque key={painel.produto.id} produto={painel.produto} aoFechar={fechar}/>}
      </div>
      <section className="stock-panel">
        <div className="stock-list-header">
          <div><h2>Produtos cadastrados</h2><p>{carregando ? 'Atualizando...' : filtrados.length + ' produto(s)'}</p></div>
          <div className="stock-filtros">
            <div className="stock-search"><Search size={18}/><input aria-label="Pesquisar produtos" value={busca} onChange={e => setBusca(e.target.value)} placeholder="Pesquisar produtos..."/></div>
            <label className="stock-filter"><span className="stock-sr">Filtrar situação</span><select value={filtro} onChange={e => setFiltro(e.target.value)}>
              <option value="ativos">Todos os ativos</option><option value="disponivel">Disponíveis</option><option value="baixo">Estoque baixo</option><option value="zerado">Sem estoque</option><option value="arquivados">Arquivados</option>
            </select></label>
          </div>
        </div>
        {carregando && !resumo ? <div className="stock-empty" role="status">Carregando estoque...</div> :
        !filtrados.length ? <div className="stock-empty"><Package size={42}/><h3>{erro && !resumo ? 'Não foi possível carregar' : 'Nenhum produto encontrado'}</h3>
          <p>{!busca && filtro === 'ativos' && !erro ? 'Cadastre seu primeiro produto para começar.' : 'Confira a pesquisa ou altere o filtro.'}</p>
          {!busca && filtro === 'ativos' && !erro && <button className="btn-primary" onClick={() => abrir('novo')} disabled={!!painel}><Plus size={18}/> Cadastrar produto</button>}
        </div> :
        <div className="stock-table-wrap" tabIndex={0} role="region" aria-label="Registros (tabela ou cartões conforme a tela)"><table className="stock-table nx-responsive-cards" role="table">
          <thead role="rowgroup"><tr role="row"><th role="columnheader" scope="col">Produto</th><th role="columnheader" scope="col">Custo unit.</th><th role="columnheader" scope="col">Venda unit.</th><th role="columnheader" scope="col">Qtd.</th><th role="columnheader" scope="col">Situação</th><th role="columnheader" scope="col">Ações</th></tr></thead>
          <tbody role="rowgroup">{filtrados.map(p => {
            const status = situacao(p);
            return <tr key={p.id} role="row">
              <td data-nx-primary="true" role="cell"><span className="nx-card-label" aria-hidden="true">Produto</span><div className="nx-card-value"><div className="stock-product-cell"><FotoProduto key={p.id + '-' + revisao} produto={p} revisao={revisao}/><div className="stock-product-name"><strong>{p.nome}</strong><small>{p.categoria || 'Sem categoria'}</small></div></div></div></td>
              <td role="cell"><span className="nx-card-label" aria-hidden="true">Custo unit.</span><div className="nx-card-value">{real(p.preco_custo)}</div></td><td role="cell"><span className="nx-card-label" aria-hidden="true">Venda unit.</span><div className="nx-card-value">{real(p.preco_venda)}</div></td><td role="cell"><span className="nx-card-label" aria-hidden="true">Qtd.</span><div className="nx-card-value"><strong>{p.quantidade}</strong></div></td>
              <td role="cell"><span className="nx-card-label" aria-hidden="true">Situação</span><div className="nx-card-value"><span className={'stock-badge ' + status.cor}>{status.nome}</span></div></td>
              <td data-nx-actions="true" role="cell"><span className="nx-card-label" aria-hidden="true">Ações</span><div className="nx-card-value"><div className="stock-actions">
                {Number(p.ativo) ? <>
                  <button onClick={() => abrir('editar', p)} className="stock-icon-btn" title="Editar" aria-label={'Editar ' + p.nome} disabled={!!painel || alterando}><Pencil size={17}/></button>
                  <button onClick={() => abrir('movimentar', p)} className="stock-icon-btn" title="Movimentar" aria-label={'Movimentar ' + p.nome} disabled={!!painel || alterando}><ArrowLeftRight size={17}/></button>
                </> : null}
                <button onClick={() => abrir('historico', p)} className="stock-icon-btn" title="Histórico" aria-label={'Histórico de ' + p.nome} disabled={!!painel || alterando}><History size={17}/></button>
                {Number(p.ativo) ?
                  <button onClick={() => alterarArquivo(p)} className="stock-icon-btn stock-archive" title="Arquivar (somente estoque zero)" aria-label={'Arquivar ' + p.nome} disabled={!!painel || alterando || Number(p.quantidade) > 0}><Archive size={17}/></button> :
                  <button onClick={() => alterarArquivo(p, true)} className="stock-icon-btn" title="Restaurar" aria-label={'Restaurar ' + p.nome} disabled={!!painel || alterando}><RotateCcw size={17}/></button>}
              </div></div></td>
            </tr>;
          })}</tbody>
        </table></div>}
      </section>
    </div>
  );
}
