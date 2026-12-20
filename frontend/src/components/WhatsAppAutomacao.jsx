import { useState } from 'react';
import { ShieldCheck, MessageCircle, RefreshCw } from 'lucide-react';
import { whatsappCloudApi as api } from '../services/whatsappCloudApi';
import { mensagemErro } from '../services/api';
import { useConsulta, Aviso, Vazio } from './ComercialUI';
import '../styles/whatsappCloud.css';
const nomes={venda:'Resumo da venda',pagamento:'Recebimento',lembrete:'Lembrete'};
const estados={processando:'Em processamento',incerto:'Resultado incerto — não reenviar',aceito:'Aceito pela Meta',enviado:'Enviado',entregue:'Entregue',lido:'Lido',falhou:'Não enviado / falhou'};
const data=v=>v?new Date(v).toLocaleString('pt-BR'):'Nunca';
export default function WhatsAppAutomacao(){
    const q=useConsulta(api.painel);
    const [ocupado,setOcupado]=useState(false),[erro,setErro]=useState(''),[aviso,setAviso]=useState('');
    const [clienteId,setClienteId]=useState(''),[confirmado,setConfirmado]=useState(false),[ativacao,setAtivacao]=useState(false);
    const d=!q.erro&&!q.carregando?q.dados:null;
    const cliente=d?.contatos.find(c=>String(c.id)===clienteId);
    async function executar(fn){
        setOcupado(true);setErro('');setAviso('');
        try{const r=await fn();setAviso(r.mensagem);setConfirmado(false);setAtivacao(false);}
        catch(e){setErro(mensagemErro(e));}
        finally{setOcupado(false);q.recarregar();}
    }
    return <section className="stock-panel wa-cloud-panel">
        <div className="wa-cloud-head"><div className="wa-heading"><span className="wa-icon"><ShieldCheck size={23}/></span><div><h2>WhatsApp automático</h2><p>API oficial da Meta · separado dos envios manuais</p></div></div>
            <button className="stock-btn-secondary" disabled={ocupado||q.carregando} onClick={q.recarregar}><RefreshCw size={16}/> Atualizar</button></div>
        <Aviso erro={q.erro||erro} aviso={aviso}/>
        {!d?<Vazio carregando={q.carregando} mensagem="Automação indisponível. Os contatos manuais continuam funcionando."/>:<>
          <div className="wa-cloud-state"><span className={'stock-badge '+(d.pronta&&d.ativo?'verde':'amarelo')}>{!d.pronta?'API pendente de configuração':d.ativo?'Automação ativa':'Automação pausada'}</span>
            <span>Última execução: {data(d.ultima_execucao)}</span><span>Limite: {d.limite} tentativas/dia</span></div>
          <p className="wa-note">Mensagens configuradas: {d.tipos.map(t=>nomes[t]).join(', ')||'Nenhuma'}. Resumos e recebimentos recentes; lembretes 3 dias antes, no vencimento e 3 dias depois. Execução entre 9h e 20h (Brasília), sujeita ao agendador. Tarifas da Meta podem ser aplicadas.</p>
          {d.ativo?<button className="stock-btn-secondary" disabled={ocupado} onClick={()=>executar(()=>api.automacao(false,false))}>Pausar novos envios</button>:<>
            <label className="wa-check"><input type="checkbox" disabled={!d.pronta||ocupado} checked={ativacao} onChange={e=>setAtivacao(e.target.checked)}/><span>Autorizo a automação dos modelos configurados, incluindo possíveis custos por mensagem, somente para clientes que consentiram.</span></label>
            <button className="wa-primary" disabled={!d.pronta||!ativacao||ocupado} onClick={()=>executar(()=>api.automacao(true,true))}>Ativar automação</button>
          </>}
          <div className="wa-cloud-section">
            <h3>Autorização por cliente</h3>
            <p className="wa-note">Cadastre somente quem aceitou receber mensagens de vendas e pagamentos pelo WhatsApp. O consentimento vale para o número exibido; o cliente pode responder PARAR para cancelar.</p>
            <label className="stock-label">Cliente<select className="com-select" value={clienteId} disabled={ocupado} onChange={e=>{setClienteId(e.target.value);setConfirmado(false);}}>
                <option value="">Selecione um cliente</option>{d.contatos.map(c=><option key={c.id} value={c.id}>{c.nome} — {c.telefone||'sem telefone'} {c.autorizado?'(autorizado)':''}</option>)}
            </select></label>
            {cliente&&<div className="wa-cloud-consent">
                <strong>{cliente.nome} · {cliente.numero?'+'+cliente.numero:'Telefone inválido'}</strong>
                {cliente.autorizado?<><p>Autorizado desde {data(cliente.autorizado_em)}</p><button className="stock-btn-secondary" disabled={ocupado} onClick={()=>executar(()=>api.consentimento(cliente.id,false))}>Revogar autorização</button></>:<>
                  {cliente.autorizacao_anterior_ativa&&<><p>Existe uma autorização anterior para outro número. Revogue-a ou registre novo consentimento.</p><button className="stock-btn-secondary" disabled={ocupado} onClick={()=>executar(()=>api.consentimento(cliente.id,false))}>Revogar autorização anterior</button></>}
                  <label className="wa-check"><input type="checkbox" checked={confirmado} disabled={!cliente.numero||ocupado} onChange={e=>setConfirmado(e.target.checked)}/><span>O cliente consentiu expressamente em receber confirmações e lembretes neste número.</span></label>
                  <button className="wa-primary" disabled={!confirmado||!cliente.numero||ocupado} onClick={()=>executar(()=>api.consentimento(cliente.id,true,cliente.numero,true))}>Registrar autorização</button>
                </>}
            </div>}
          </div>
          <div className="wa-cloud-section"><h3>Histórico de envios</h3>
            {d.mensagens.length? <div className="wa-cloud-list">{d.mensagens.map(m=><article key={m.chave}><div><strong>{m.nome||'Cliente'} · venda #{m.venda_id}</strong><small>{nomes[m.tipo]} · {data(m.criado_em)}</small></div><div><span className={'stock-badge '+(['entregue','lido'].includes(m.estado)?'verde':['falhou','incerto'].includes(m.estado)?'vermelho':'cinza')}>{estados[m.estado]||m.estado}</span>{m.erro&&<small>{m.erro}</small>}</div></article>)}</div>:<Vazio mensagem="Nenhum envio automático registrado."/>}
          </div>
          <div className="wa-cloud-section"><h3><MessageCircle size={18}/> Mensagens recebidas</h3><p className="wa-note">Últimas 100 mensagens registradas. Para responder, use o WhatsApp cadastrado ou o fluxo manual. Não são baixados anexos.</p>
            {d.entradas.length?<div className="wa-cloud-list">{d.entradas.map(e=><article key={e.wamid}><div><strong>{e.nome||'Contato não cadastrado'} · +{e.telefone}</strong><p>{e.texto}</p><small>{data(Number(e.recebido_epoch)*1000)}</small></div></article>)}</div>:<Vazio mensagem="Nenhuma mensagem recebida pelo webhook."/>}
          </div>
        </>}
    </section>;
}
