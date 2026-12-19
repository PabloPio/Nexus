import {
  LayoutDashboard, TrendingUp, TrendingDown, Package, ShoppingBag, Users,
  Clock, PieChart, History, Target, Settings, LogOut, MessageCircle, Bell, X
} from 'lucide-react';

const menuPrincipal = [
  { nome: 'Dashboard', icone: LayoutDashboard },
  { nome: 'Receitas', icone: TrendingUp },
  { nome: 'Despesas', icone: TrendingDown },
  { nome: 'Estoque', icone: Package },
  { nome: 'Vendas', icone: ShoppingBag },
  { nome: 'Clientes', icone: Users }
];
const menuGestao = [
  { nome: 'Contas a receber', icone: Clock },
  { nome: 'WhatsApp', icone: MessageCircle },
  { nome: 'Relatórios', icone: PieChart },
  { nome: 'Histórico', icone: History },
  { nome: 'Metas', icone: Target },
  { nome: 'Notificações', icone: Bell }
];

export default function Sidebar({ pagina, setPagina, usuario, empresaNome, aoSair, saindo, mobile=false, aoFechar }) {
  function renderMenu(itens) {
    return itens.map(({ nome, icone: Icone }) => (
      <button key={nome} className={`menu-item ${pagina === nome ? 'ativo' : ''}`}
        onClick={() => setPagina(nome)} aria-label={nome} title={nome}
        aria-current={pagina === nome ? 'page' : undefined}>
        <Icone size={21} /><span>{nome}</span>
      </button>
    ));
  }

  return (
    <aside className={'sidebar '+(mobile?'nx-sidebar-mobile':'nx-sidebar-desktop')}>
      <div className="marca">
        <div className="logo">N</div>
        <div><h2>Nexus</h2><p className="cfg-company-label" title={empresaNome||"Finanças & Estoque"}>{empresaNome||"Finanças & Estoque"}</p></div>
        {mobile&&<button type="button" className="nx-drawer-close" aria-label="Fechar menu" onClick={aoFechar}><X size={22}/></button>}
      </div>
      <nav aria-label="Navegação principal">
        <p className="menu-titulo">VISÃO GERAL</p>
        {renderMenu(menuPrincipal)}
        <p className="menu-titulo">CRÉDITO E GESTÃO</p>
        {renderMenu(menuGestao)}
      </nav>
      <div className="sidebar-footer">
        {renderMenu([{ nome: 'Configurações', icone: Settings }])}
        <div className="perfil">
          <div className="avatar">{usuario.nome.charAt(0).toUpperCase()}</div>
          <div className="perfil-info"><strong>{usuario.nome}</strong><p>Administrador</p></div>
        </div>
        <button className="menu-item auth-logout" disabled={saindo} onClick={aoSair}
          aria-label="Sair da conta" title="Sair da conta">
          <LogOut size={20} /><span>{saindo ? 'Saindo...' : 'Sair'}</span>
        </button>
      </div>
    </aside>
  );
}
