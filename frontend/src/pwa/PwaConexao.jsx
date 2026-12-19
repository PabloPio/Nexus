import {useSyncExternalStore} from 'react';
import {WifiOff,Wifi,X} from 'lucide-react';
import {pwa} from './estado';
import './pwa.css';

export default function PwaConexao(){
  const estado=useSyncExternalStore(pwa.subscribe,pwa.getSnapshot);
  if(estado.rede==='online') return null;
  if(estado.rede==='offline') return <div className="nx-pwa-network nx-pwa-network-off" role="alert">
    <WifiOff size={19}/><div><strong>Sem conexão de rede</strong><p>Os dados exibidos podem estar desatualizados. Aguarde a conexão antes de registrar operações.</p></div>
  </div>;
  return <div className="nx-pwa-network nx-pwa-network-on" role="status">
    <Wifi size={19}/><div><strong>Conexão restabelecida</strong><p>Confira a conexão com o servidor e atualize os dados antes de registrar novas operações.</p></div>
    <button type="button" aria-label="Dispensar aviso de conexão" onClick={()=>pwa.confirmarReconexao()}><X size={19}/></button>
  </div>;
}
