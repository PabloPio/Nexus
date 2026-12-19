
import { Search, Bell } from 'lucide-react';

export default function Header() {
  return (
    <header className="topbar">
      <div className="pesquisa">
        <Search size={22} />

        <input
          type="search"
          placeholder="Pesquisar clientes, produtos, vendas, dívidas..."
          aria-label="Pesquisa global"
        />
      </div>

      <button
        className="notificacao"
        aria-label="Notificações"
      >
        <Bell size={23} />
      </button>
    </header>
  );
}
