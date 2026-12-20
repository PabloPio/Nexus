const { createHmac, timingSafeEqual } = require('node:crypto');
const { centavos } = require('./comercial');
const ddds = new Set('11 12 13 14 15 16 17 18 19 21 22 24 27 28 31 32 33 34 35 37 38 41 42 43 44 45 46 47 48 49 51 53 54 55 61 62 63 64 65 66 67 68 69 71 73 74 75 77 79 81 82 83 84 85 86 87 88 89 91 92 93 94 95 96 97 98 99'.split(' '));
function telefoneBR(v) {
    if(typeof v!=='string'||!/^\+?[0-9()\s-]+$/.test(v.trim())) return null;
    let n=v.replace(/\D/g,'');
    if(v.trim().startsWith('+')||[12,13].includes(n.length)){
        if(!n.startsWith('55')||![12,13].includes(n.length))return null;
        n=n.slice(2);
    }
    return ddds.has(n.slice(0,2))&&/^(?:9\d{8}|[2-5]\d{7})$/.test(n.slice(2))?'55'+n:null;
}
function seguro(a,b){
    if(typeof a!=='string'||typeof b!=='string'||!a||!b)return false;
    const x=Buffer.from(a),y=Buffer.from(b);
    return x.length===y.length&&timingSafeEqual(x,y);
}
function assinatura(raw,header,secret){
    return Buffer.isBuffer(raw)&&typeof secret==='string'&&!!secret&&
        seguro(header,'sha256='+createHmac('sha256',secret).update(raw).digest('hex'));
}
function diaBrasil(now=new Date()){
    return new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
}
function somarDias(dia,n){
    const d=new Date(dia+'T00:00:00Z');
    d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);
}
function horaBrasil(now=new Date()){
    return Number(new Intl.DateTimeFormat('en-GB',{timeZone:'America/Sao_Paulo',hour:'2-digit',hourCycle:'h23'}).format(now));
}
function limpar(s,n=100){
    return String(s??'').replace(/[\u0000-\u001f\u007f\u2028\u2029]/g,' ').replace(/\s+/g,' ').trim().slice(0,n);
}
function moeda(v){
    return (centavos(v)/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
}
function montarParametros(tipo,detalhe,cliente,pagamentoId,dia){
    const v=detalhe?.venda;
    if(!v||v.status!=='ativa'||String(v.cliente_id)!==String(cliente.id))return null;
    const nome=limpar(cliente.nome,60)||'cliente', ref=String(v.id);
    const saldo=centavos(v.saldo_devedor);
    if(tipo==='venda')return [nome,ref,moeda(v.total),moeda(v.saldo_devedor)];
    if(tipo==='pagamento'){
        const p=detalhe.pagamentos.find(p=>String(p.id)===String(pagamentoId));
        return p&&p.estorno_id==null?[nome,ref,moeda(p.valor),moeda(v.saldo_devedor)]:null;
    }
    if(tipo==='lembrete'){
        if(v.tipo!=='fiado'||saldo<=0||![somarDias(dia,3),dia,somarDias(dia,-3)].includes(v.vencimento))return null;
        return [nome,ref,moeda(v.saldo_devedor),v.vencimento.split('-').reverse().join('/')];
    }
    return null;
}
const ordem={processando:0,incerto:0,aceito:1,enviado:2,entregue:3,lido:4,falhou:1};
function proximoEstado(atual,novo){
    if(!Object.hasOwn(ordem,atual)||!Object.hasOwn(ordem,novo))return atual;
    if(novo==='falhou')return ordem[atual]>=3?atual:'falhou';
    if(atual==='falhou'&&ordem[novo]<3)return atual;
    return ordem[novo]>ordem[atual]?novo:atual;
}
function optOut(s){
    return /^(parar|sair|stop|cancelar|descadastrar|n[aã]o quero receber(?: mais)?(?: mensagens)?)[.!\s]*$/i.test(String(s??'').trim());
}
function configuracao(env=process.env){
    const templates={venda:env.WA_TEMPLATE_VENDA||'',pagamento:env.WA_TEMPLATE_PAGAMENTO||'',lembrete:env.WA_TEMPLATE_LEMBRETE||''};
    const pronta=env.WA_ENABLED==='true'&&/^v\d+\.\d+$/.test(env.WA_GRAPH_VERSION||'')&&
        /^\d+$/.test(env.WA_PHONE_NUMBER_ID||'')&&!!env.WA_ACCESS_TOKEN&&
        (env.WA_APP_SECRET||'').length>=16&&(env.WA_VERIFY_TOKEN||'').length>=32&&
        (env.WA_JOB_TOKEN||'').length>=32&&Object.values(templates).some(Boolean)&&
        Object.values(templates).every(v=>!v||/^[a-z0-9_]{1,128}$/.test(v));
    const limite=Number(env.WA_MAX_DIA||25);
    return {pronta:!!pronta,templates,limite:Number.isInteger(limite)&&limite>=1&&limite<=100?limite:25,
        versao:env.WA_GRAPH_VERSION,phoneId:env.WA_PHONE_NUMBER_ID,token:env.WA_ACCESS_TOKEN,
        appSecret:env.WA_APP_SECRET,verifyToken:env.WA_VERIFY_TOKEN,jobToken:env.WA_JOB_TOKEN};
}
module.exports={telefoneBR,seguro,assinatura,diaBrasil,somarDias,horaBrasil,limpar,montarParametros,proximoEstado,optOut,configuracao};
