import {useState,useSyncExternalStore} from 'react';
import {Download,MonitorSmartphone,CheckCircle,WifiOff} from 'lucide-react';
import {pwa} from './estado';
import './pwa.css';

export default function PwaPainel(){
  const estado=useSyncExternalStore(pwa.subscribe,pwa.getSnapshot);
  const [aviso,setAviso]=useState('');
  async function instalar(){
    // O prompt é acionado no clique, nunca automaticamente.
    const resultado=await pwa.instalar();
    setAviso({
      aceito:'Solicitação aceita. Confira o ícone Nexus na lista de aplicativos.',
      cancelado:'Instalação cancelada. Você também pode instalar pelo menu do navegador.',
      erro:'Não foi possível abrir a instalação. Use o menu do navegador.',
      indisponivel:'A instalação pelo botão não está disponível neste momento.'
    }[resultado]);
  }

  return <section className="cfg-panel nx-pwa-panel" aria-labelledby="nx-pwa-title">
    <div className="cfg-panel-head">
      <span className="cfg-panel-icon"><MonitorSmartphone size={22}/></span>
      <div><h2 id="nx-pwa-title">Instalar o Nexus</h2><p>Acesse seu sistema em uma janela própria, com o mesmo login e os mesmos dados.</p></div>
    </div>
    <div className="nx-pwa-identity">
      <img className="nx-pwa-app-icon" src={import.meta.env.BASE_URL+'nexus-icons/icon-192.png'} alt="" width="64" height="64"/>
      <div><strong>Nexus</strong><p>Finanças &amp; Estoque</p></div>
    </div>
    {estado.standalone?<p className="nx-pwa-feedback nx-pwa-ok" role="status"><CheckCircle size={18}/> Você já está usando o Nexus em uma janela de aplicativo.</p>:
     estado.instalado?<p className="nx-pwa-feedback nx-pwa-ok" role="status"><CheckCircle size={18}/> Instalação concluída. Abra o ícone Nexus no seu dispositivo.</p>:
     !estado.seguro?<p className="cfg-warning nx-pwa-feedback">Para instalar, abra o Nexus em localhost ou em um endereço HTTPS.</p>:
     estado.disponivel||estado.solicitando?<button className="cfg-primary nx-pwa-install" type="button" disabled={estado.solicitando} onClick={instalar}><Download size={18}/>{estado.solicitando?'Aguardando confirmação...':'Instalar Nexus'}</button>:
     <p className="nx-pwa-instructions">Se a instalação não aparecer aqui, use o menu do navegador abaixo. O botão depende do navegador e da disponibilidade da instalação.</p>}
    {aviso&&<p className="nx-pwa-instructions" role="status">{aviso}</p>}
    {!estado.standalone&&!estado.instalado&&<div className="nx-pwa-steps">
      <h3>Instalação pelo navegador</h3>
      <ul>
        <li><strong>Windows (Chrome ou Edge):</strong> procure o ícone de instalação na barra de endereço ou a opção de instalar no menu do navegador.</li>
        <li><strong>Android (Chrome):</strong> abra o menu ⋮ e selecione Instalar app ou Adicionar à tela inicial.</li>
        <li><strong>iPhone (Safari):</strong> use Compartilhar → Adicionar à Tela de Início.</li>
      </ul>
    </div>}
    <div className="cfg-notice nx-pwa-feedback"><WifiOff size={19}/><p>O Nexus requer conexão com o servidor. Por segurança, não salva dados financeiros em cache offline nem envia operações em segundo plano. No endereço localhost, o computador precisa manter os servidores ligados.</p></div>
  </section>;
}
