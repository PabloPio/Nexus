import { useEffect, useRef, useState } from 'react';
import {
  Menu, X, LayoutDashboard, TrendingUp, TrendingDown, Package,
  ShoppingBag, Users, Clock, MessageCircle, PieChart, History,
  Target, Bell, Settings, LogOut
} from 'lucide-react';
import '../styles/mobile-navigation.css';

// O menu mobile é independente da Sidebar de desktop para não herdar
// as regras responsivas antigas que escondem seus rótulos.
const grupos = [
  {
    titulo: 'Visão geral',
    itens: [
      ['Dashboard', LayoutDashboard], ['Receitas', TrendingUp],
      ['Despesas', TrendingDown], ['Estoque', Package],
      ['Vendas', ShoppingBag], ['Clientes', Users]
    ]
  },
  {
    titulo: 'Crédito e gestão',
    itens: [
      ['Contas a receber', Clock], ['WhatsApp', MessageCircle],
      ['Relatórios', PieChart], ['Histórico', History],
      ['Metas', Target], ['Notificações', Bell]
    ]
  },
  { titulo: 'Conta', itens: [['Configurações', Settings]] }
];

export default function MobileNavigation({
  pagina, setPagina, usuario, empresaNome, aoSair, saindo
}) {
  const ref = useRef(null);
  const botao = useRef(null);
  const [aberto, setAberto] = useState(false);
  const nome = usuario?.nome || 'Usuário';
  const empresa = empresaNome || 'Finanças & Estoque';

  function fechar() {
    if (ref.current?.open) ref.current.close();
    setAberto(false);
  }

  function abrir() {
    if (!ref.current || ref.current.open) return;
    ref.current.showModal();
    setAberto(true);
  }

  useEffect(() => {
    const media = window.matchMedia('(max-width: 960px)');
    const mudar = () => {
      if (!media.matches) {
        if (ref.current?.open) ref.current.close();
        setAberto(false);
      }
    };
    mudar();
    if (media.addEventListener) media.addEventListener('change', mudar);
    else media.addListener(mudar);
    return () => {
      if (media.removeEventListener) media.removeEventListener('change', mudar);
      else media.removeListener(mudar);
    };
  }, []);

  useEffect(() => {
    if (!aberto) return;
    const html = document.documentElement;
    const body = document.body;
    const htmlOverflow = html.style.overflow;
    const bodyOverflow = body.style.overflow;
    html.style.overflow = 'hidden';
    body.style.overflow = 'hidden';
    return () => {
      html.style.overflow = htmlOverflow;
      body.style.overflow = bodyOverflow;
    };
  }, [aberto]);

  function navegar(destino) {
    fechar();
    setPagina(destino);
  }

  return <>
    <button ref={botao} type="button" className="nx-menu-trigger"
      onClick={abrir} aria-label="Abrir menu" aria-haspopup="dialog"
      aria-controls="nx-menu-mobile" aria-expanded={aberto}>
      <Menu size={25} aria-hidden="true" />
    </button>

    <dialog ref={ref} id="nx-menu-mobile"
      className="nx-mobile-drawer nx-mobile-v2" aria-label="Menu Nexus"
      onClose={() => {
        setAberto(false);
        if (window.matchMedia('(max-width: 960px)').matches) botao.current?.focus();
      }}
      onClick={e => { if (e.target === ref.current) fechar(); }}>
      <div className="nxm-shell">
        <div className="nxm-head">
          <div className="nxm-brand-icon" aria-hidden="true">N</div>
          <div className="nxm-brand-copy">
            <strong>Nexus</strong>
            <small title={empresa}>{empresa}</small>
          </div>
          <button type="button" className="nxm-close" onClick={fechar}
            aria-label="Fechar menu">
            <X size={22} aria-hidden="true" />
          </button>
        </div>

        <div className="nxm-scroll">
          <nav className="nxm-navigation" aria-label="Navegação principal">
            {grupos.map(({ titulo, itens }) => (
              <div className="nxm-group" key={titulo}>
                <p className="nxm-section">{titulo}</p>
                {itens.map(([nomeItem, Icone]) => (
                  <button key={nomeItem} type="button" className="nxm-link"
                    aria-current={pagina === nomeItem ? 'page' : undefined}
                    aria-label={nomeItem}
                    onClick={() => navegar(nomeItem)}>
                    <Icone size={21} aria-hidden="true" />
                    <span className="nxm-text">{nomeItem}</span>
                  </button>
                ))}
              </div>
            ))}
          </nav>
          <div className="nxm-account">
            <div className="nxm-profile">
              <div className="nxm-avatar" aria-hidden="true">{nome.charAt(0).toUpperCase()}</div>
              <div className="nxm-profile-copy">
                <strong>{nome}</strong>
                <small>Administrador</small>
              </div>
            </div>
            <button type="button" className="nxm-link nxm-logout"
              disabled={saindo} aria-label="Sair da conta"
              onClick={() => { fechar(); aoSair(); }}>
              <LogOut size={21} aria-hidden="true" />
              <span className="nxm-text">{saindo ? 'Saindo...' : 'Sair'}</span>
            </button>
          </div>
        </div>
      </div>
    </dialog>
  </>;
}
