import { useEffect, useId, useState } from 'react';
import { MessageCircle, Copy, RefreshCw, ExternalLink, X, ShieldCheck } from 'lucide-react';
import { comercialApi } from '../services/comercialApi';
import { useConsulta, Aviso, Vazio } from './ComercialUI';
import { criarMensagem, montarLinkWhatsApp, normalizarTelefoneBR, tiposMensagem, LIMITE_MENSAGEM } from '../services/whatsapp.mjs';
import '../styles/whatsapp.css';

async function carregar({clienteId,vendaId,tipo,pagamentoId}){
    // Consulta o saldo, estado da venda, estornos e telefone novamente.
    const [clientes,detalhe]=await Promise.all([comercialApi.clientes(),vendaId?comercialApi.detalhe(vendaId):Promise.resolve(null)]);
    const id=detalhe?.venda?.cliente_id??clienteId;
    const cliente=clientes.find(c=>String(c.id)===String(id));
    let mensagem;
    try{mensagem=criarMensagem({cliente,detalhe,tipo,pagamentoId});}
    catch(e){return {problema:e.message,tipo,pagamentoId,mensagem:''};}
    let numero='',telefoneErro='';
    try{numero=normalizarTelefoneBR(cliente.telefone);}catch(e){telefoneErro=e.message;}
    return {cliente,detalhe,mensagem,numero,telefoneErro,tipo,pagamentoId,consultadoEm:new Date().toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})};
}
export default function CompositorWhatsApp({clienteId,vendaId,tipo='contato',pagamentoId,aoFechar}){
    const q=useConsulta(()=>carregar({clienteId,vendaId,tipo,pagamentoId}),[clienteId,vendaId,tipo,pagamentoId]);
    const [mensagem,setMensagem]=useState(''),[aprovado,setAprovado]=useState(false);
    const [erro,setErro]=useState(''),[aviso,setAviso]=useState('');
    const id=useId();
    useEffect(()=>{
        if(q.dados){setMensagem(q.dados.mensagem||'');setAprovado(false);setAviso('');setErro('');}
    },[q.dados]);
    const dados=!q.carregando&&!q.erro&&q.dados?.tipo===tipo&&String(q.dados?.pagamentoId??'')===String(pagamentoId??'')?q.dados:null;
    let link='';
    if(dados?.numero&&aprovado){
        try{link=montarLinkWhatsApp(dados.numero,mensagem);}catch{/* botão continua indisponível */}
    }
    function atualizar(){
        setAprovado(false);setAviso('');setErro('');q.recarregar();
    }
    function resetar(){
        setMensagem(dados.mensagem);setAprovado(false);setAviso('');setErro('');
    }
    async function copiar(){
        setErro('');setAviso('');
        try{
            if(!mensagem.trim())throw new Error('A mensagem está vazia.');
            await navigator.clipboard.writeText(mensagem.trim());
            setAviso('Mensagem copiada. Nenhum envio foi realizado.');
        }catch{setErro('Não foi possível copiar automaticamente. Selecione o texto e copie com Ctrl+C.');}
    }
    return <section className="wa-composer" aria-labelledby={id}>
        <div className="wa-composer-head"><div className="wa-heading"><span className="wa-icon"><MessageCircle size={23}/></span><div><h3 id={id}>{tiposMensagem[tipo]||'WhatsApp'}</h3><p>Prepare uma mensagem individual para revisar e enviar.</p></div></div>
            <button type="button" className="stock-icon-btn" onClick={aoFechar} aria-label="Fechar mensagem"><X size={20}/></button>
        </div>
        <Aviso erro={q.erro||dados?.problema||erro} aviso={aviso} aoAtualizar={q.erro||dados?.problema?atualizar:undefined}/>
        {!dados||dados.problema?<Vazio carregando={q.carregando} mensagem="Não foi possível preparar esta mensagem. Confira o cliente e a situação da venda."/>:<>
            <div className="wa-destino"><div><span>Destinatário cadastrado</span><strong>{dados.cliente.nome}</strong></div><div><span>Telefone</span><strong>{dados.numero?'+'+dados.numero:dados.cliente.telefone||'Não cadastrado'}</strong></div></div>
            {dados.telefoneErro&&<div className="stock-feedback stock-error" role="alert">{dados.telefoneErro} Corrija o telefone na página Clientes. Não tentaremos adivinhar o número.</div>}
            <label className="stock-label wa-label" htmlFor={id+'-msg'}>Mensagem editável<textarea id={id+'-msg'} rows={8} maxLength={LIMITE_MENSAGEM} value={mensagem} onChange={e=>{setMensagem(e.target.value);setAprovado(false);setAviso('');}}/></label>
            <div className="wa-edit-actions"><button type="button" className="stock-btn-secondary" onClick={resetar}>Restaurar texto padrão</button><span>{mensagem.length}/{LIMITE_MENSAGEM}</span></div>
            <div className="wa-confirmacao"><ShieldCheck size={19}/><div><strong>Confira o destinatário</strong><p>Use somente o número autorizado pelo cliente. O link disponibiliza o texto ao WhatsApp ao abrir a conversa; o Nexus não envia automaticamente nem registra entrega.</p></div></div>
            <label className="wa-check"><input type="checkbox" checked={aprovado} disabled={!dados.numero||!mensagem.trim()} onChange={e=>setAprovado(e.target.checked)}/><span>Conferi o número, o conteúdo e a autorização para este contato.</span></label>
            <div className="wa-actions">
                <button type="button" className="stock-btn-secondary" onClick={atualizar} title="Reconsulta os dados e substitui o rascunho"><RefreshCw size={16}/> Atualizar dados</button>
                <button type="button" className="stock-btn-secondary" disabled={!mensagem.trim()} onClick={copiar}><Copy size={16}/> Copiar mensagem</button>
                {link?<a className="wa-primary" href={link} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer"><ExternalLink size={17}/> Abrir WhatsApp</a>:
                  <button type="button" className="wa-primary" disabled><ExternalLink size={17}/> Abrir WhatsApp</button>}
            </div>
            <p className="wa-note">Dados consultados às {dados.consultadoEm}. Se algum valor mudar enquanto estiver revisando, use Atualizar dados antes de abrir a conversa. Confirme o envio no WhatsApp.</p>
        </>}
    </section>;
}
