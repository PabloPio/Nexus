import {Package,Clock,Target,ShoppingBag,Wallet,RotateCcw,AlertTriangle,Check,ArrowRight} from 'lucide-react';
import {dataHora} from '../services/comercialApi';
export const categorias={estoque:'Estoque',fiado:'Fiados',meta:'Metas',venda:'Vendas',pagamento:'Pagamentos',cancelamento:'Cancelamentos',estorno:'Estornos'};
const icones={estoque:Package,fiado:Clock,meta:Target,venda:ShoppingBag,pagamento:Wallet,cancelamento:AlertTriangle,estorno:RotateCcw};
export default function NotificacaoItem({item,ocupado,marcar,abrir,compacto=false}){
  const Icone=icones[item.categoria]||AlertTriangle;
  const lida=!!item.lida_em;
  return <article className={'nt-item '+(!lida?'nt-nova':'')}>
    <span className={'nt-icon nt-'+item.nivel}><Icone size={20}/></span>
    <div className="nt-item-body">
      <div className="nt-item-title"><strong>{item.titulo}</strong>{!lida&&<span className="nt-dot" aria-label="Não lida"/>}</div>
      <p>{item.mensagem}</p>
      <small>{dataHora(item.ocorreu_em)} · {categorias[item.categoria]}{item.natureza==='estado'?' · '+(Number(item.ativa)?'Em acompanhamento':'Resolvido') : ''}</small>
      <div className="nt-actions">
        <button type="button" className="nt-link" onClick={()=>abrir(item.destino)}> {compacto?'Abrir':'Abrir '+item.destino} <ArrowRight size={14}/></button>
        {!lida&&<button type="button" className="nt-link nt-read" disabled={ocupado} onClick={()=>marcar(item.id)}><Check size={15}/> Marcar lida</button>}
      </div>
    </div>
  </article>;
}
