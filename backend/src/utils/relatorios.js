const { data, ErroComercial } = require('./comercial');
const campos = ['faturamento','recebimentos','receitas','despesas','entradas','saidas','lucro_vendas','lucro','movimento_caixa'];
function periodoValido(inicio,fim,hoje) {
    inicio=data(inicio,'Data inicial');
    fim=data(fim,'Data final');
    if(inicio>fim) throw new ErroComercial('A data inicial deve ser anterior ou igual à final.');
    if(fim>hoje) throw new ErroComercial('O relatório termina no máximo na data de hoje.');
    if((Date.parse(fim)-Date.parse(inicio))/86400000>=366) throw new ErroComercial('Selecione até 366 dias, incluindo as datas inicial e final.');
    return {inicio,fim};
}
function centavosRelatorio(v) {
    const s=String(v??0);
    if(!/^-?\d+(\.\d{1,2})?$/.test(s)) throw new Error('Valor monetário inesperado');
    const [inteiro,fracao='']=s.replace(/^-/, '').split('.');
    return (s.startsWith('-')?-1n:1n)*(BigInt(inteiro)*100n+BigInt(fracao.padEnd(2,'0')));
}
function valorDecimal(n) {
    const a=n<0n?-n:n;
    return (n<0n?'-':'')+(a/100n)+'.'+String(a%100n).padStart(2,'0');
}
function totalizar(diario,abertura) {
    const totais={vendas:0,cancelamentos:0};
    for(const campo of campos) totais[campo]=valorDecimal(diario.reduce((s,d)=>s+centavosRelatorio(d[campo]),0n));
    totais.vendas=diario.reduce((s,d)=>s+Number(d.vendas),0);
    totais.cancelamentos=diario.reduce((s,d)=>s+Number(d.cancelamentos),0);
    totais.saldo_inicial=valorDecimal(centavosRelatorio(abertura));
    totais.saldo_final=valorDecimal(centavosRelatorio(abertura)+centavosRelatorio(totais.movimento_caixa));
    return totais;
}
module.exports={periodoValido,centavosRelatorio,valorDecimal,totalizar,campos};
