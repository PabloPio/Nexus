import { useEffect, useState } from 'react';
import { Camera, Package, X } from 'lucide-react';
import { estoqueApi, real } from '../services/estoqueApi';
import { mensagemErro } from '../services/api';

function FotoPreview({ arquivo, produto, remover, revisao }) {
  const [url, setUrl] = useState('');
  const [falhou, setFalhou] = useState(false);
  useEffect(() => {
    if (!arquivo) return;
    const local = URL.createObjectURL(arquivo);
    setUrl(local);
    return () => URL.revokeObjectURL(local);
  }, [arquivo]);
  const src = arquivo ? url : (!remover && Number(produto?.tem_foto) ? estoqueApi.urlFoto(produto.id, revisao) : '');
  return src && !falhou
    ? <img src={src} alt="Prévia da foto do produto" onError={() => setFalhou(true)} />
    : <Package size={38} />;
}

export default function ProdutoForm({ produto, revisao, aoFechar, aoSalvar }) {
  const [dados, setDados] = useState({
    nome: produto?.nome || '', descricao: produto?.descricao || '', categoria: produto?.categoria || '',
    preco_custo: produto?.preco_custo ?? '', preco_venda: produto?.preco_venda ?? '',
    quantidade: 0, estoque_minimo: produto?.estoque_minimo ?? 1
  });
  const [foto, setFoto] = useState(null);
  const [removerFoto, setRemoverFoto] = useState(false);
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);

  function mudar(e) {
    setDados(anterior => ({ ...anterior, [e.target.name]: e.target.value }));
  }
  function selecionarFoto(e) {
    const arquivo = e.target.files?.[0];
    if (!arquivo) return;
    if (!['image/jpeg','image/png','image/webp'].includes(arquivo.type) || arquivo.size > 2 * 1024 * 1024) {
      setErro('Escolha uma imagem JPG, PNG ou WebP de até 2 MB.');
      e.target.value = '';
      return;
    }
    setErro('');
    setFoto(arquivo);
    setRemoverFoto(false);
  }
  async function enviar(e) {
    e.preventDefault();
    setErro('');
    setOcupado(true);
    try {
      const form = new FormData();
      for (const [campo, valor] of Object.entries(dados)) {
        if (produto && campo === 'quantidade') continue;
        form.append(campo, String(valor));
      }
      if (foto) form.append('foto', foto);
      if (produto && removerFoto) form.append('remover_foto', 'true');
      const resultado = produto
        ? await estoqueApi.editar(produto.id, form)
        : await estoqueApi.criar(form);
      aoSalvar(resultado.mensagem);
    } catch (e) {
      setErro(mensagemErro(e));
    } finally {
      setOcupado(false);
    }
  }

  const lucro = Number(dados.preco_venda || 0) - Number(dados.preco_custo || 0);
  return (
    <section className="stock-panel stock-editor" aria-labelledby="produto-title">
      <div className="stock-panel-head">
        <div><h2 id="produto-title">{produto ? 'Editar produto' : 'Cadastrar produto'}</h2>
          <p>{produto ? 'As quantidades são alteradas em Movimentar.' : 'Adicione um item ao seu estoque.'}</p></div>
        <button type="button" className="stock-icon-btn" onClick={aoFechar} disabled={ocupado} aria-label="Fechar formulário"><X size={21} /></button>
      </div>
      <form onSubmit={enviar} className="stock-form">
        <fieldset disabled={ocupado}>
          <div className="stock-form-body">
            <div className="stock-photo-field">
              <div className="stock-photo-preview">
                <FotoPreview key={(foto?.name || 'sem') + '-' + String(removerFoto)} arquivo={foto} produto={produto} remover={removerFoto} revisao={revisao}/>
              </div>
              <label className="stock-upload-label">
                <Camera size={17} /> Escolher foto
                <input type="file" accept="image/jpeg,image/png,image/webp" onChange={selecionarFoto} />
              </label>
              <small>JPG, PNG ou WebP · até 2 MB</small>
              {(foto || (Number(produto?.tem_foto) && !removerFoto)) &&
                <button className="stock-text-button" type="button" onClick={() => {setFoto(null); setRemoverFoto(true);}}>
                  Remover foto
                </button>}
            </div>
            <div className="stock-form-grid">
              <label className="stock-label stock-span">Nome do produto
                <input name="nome" value={dados.nome} onChange={mudar} required maxLength={150} placeholder="Ex.: PS4 Slim 1 TB" />
              </label>
              <label className="stock-label">Categoria
                <input name="categoria" value={dados.categoria} onChange={mudar} maxLength={100} placeholder="Ex.: Consoles" />
              </label>
              <label className="stock-label">Estoque mínimo
                <input name="estoque_minimo" value={dados.estoque_minimo} onChange={mudar} type="number" min="0" max="999999" step="1" required />
              </label>
              <label className="stock-label">Preço de custo (R$)
                <input name="preco_custo" value={dados.preco_custo} onChange={mudar} type="number" min="0" max="9999999999.99" step="0.01" required placeholder="850,00" />
              </label>
              <label className="stock-label">Preço de venda (R$)
                <input name="preco_venda" value={dados.preco_venda} onChange={mudar} type="number" min="0" max="9999999999.99" step="0.01" required placeholder="1300,00" />
              </label>
              {!produto && <label className="stock-label">Quantidade inicial
                <input name="quantidade" value={dados.quantidade} onChange={mudar} type="number" min="0" max="999999" step="1" required />
              </label>}
              <div className="stock-profit">
                <span>Lucro bruto unitário previsto</span>
                <strong className={lucro < 0 ? 'stock-negative' : 'stock-positive'}>{real(lucro)}</strong>
              </div>
              <label className="stock-label stock-span">Descrição
                <textarea name="descricao" rows="3" maxLength={2000} value={dados.descricao} onChange={mudar} placeholder="Condição, acessórios e observações..." />
              </label>
            </div>
          </div>
          {erro && <p className="stock-feedback stock-error" role="alert">{erro}</p>}
          <div className="stock-form-actions">
            <button className="stock-btn-secondary" type="button" onClick={aoFechar}>Cancelar</button>
            <button className="btn-primary" type="submit">{ocupado ? 'Salvando...' : 'Salvar produto'}</button>
          </div>
        </fieldset>
      </form>
    </section>
  );
}
