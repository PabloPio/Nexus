// Mantém as mesmas tabelas e valores na tela e nos arquivos exportados.
export const campos = ['faturamento','recebimentos','receitas','despesas','entradas','saidas','lucro_vendas','lucro','movimento_caixa','vendas','cancelamentos'];
export const numero = v => Number(v ?? 0);
export const soma = (lista,campo) => lista.reduce((s,r)=>s+Math.round(numero(r[campo])*100),0)/100;
export const dataBR = s => String(s||'').slice(0,10).split('-').reverse().join('/');
export const real = v => numero(v).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const vazio = () => Object.fromEntries(campos.map(k=>[k,0]));
export function agrupar(dados,agrupamento='mes') {
    const grupos = new Map();
    const dias = new Map(dados.diario.map(d=>[d.dia,d]));
    const inicio=Date.parse(dados.periodo.inicio+'T00:00:00Z');
    const fim=Date.parse(dados.periodo.fim+'T00:00:00Z');
    for(let tempo=inicio;tempo<=fim;tempo+=86400000){
        const dia=new Date(tempo).toISOString().slice(0,10);
        const chave=agrupamento==='dia'?dia:agrupamento==='ano'?dia.slice(0,4):dia.slice(0,7);
        if(!grupos.has(chave)) grupos.set(chave,{periodo:chave,...vazio()});
        const grupo=grupos.get(chave),d=dias.get(dia);
        if(d) for(const campo of campos) grupo[campo]+=Math.round(numero(d[campo])*100);
    }
    return [...grupos.values()].map(g=>Object.fromEntries(Object.entries(g).map(([k,v])=>[k,k==='periodo'?v:v/100])));
}
export const rotuloPeriodo = s => s.length===10?dataBR(s):s.length===7?s.slice(5)+'/'+s.slice(0,4):s;
const coluna=(label,tipo='text')=>({label,tipo});
export function secaoFinanceira(dados,agrupamento) {
    return {
        nome:agrupamento==='dia'?'Por dia':agrupamento==='ano'?'Por ano':'Por mês',
        titulo:'Evolução financeira',
        colunas:[coluna('Período'),coluna('Faturamento','money'),coluna('Receb. de vendas','money'),coluna('Receitas avulsas','money'),coluna('Despesas líquidas','money'),coluna('Entradas de caixa','money'),coluna('Saídas de caixa','money'),coluna('Lucro realizado','money'),coluna('Vendas','number'),coluna('Cancelamentos','number')],
        linhas:agrupar(dados,agrupamento).map(d=>[rotuloPeriodo(d.periodo),d.faturamento,d.recebimentos,d.receitas,d.despesas,d.entradas,d.saidas,d.lucro,d.vendas,d.cancelamentos])
    };
}
export function montarRelatorio(dados,agrupamento='mes') {
    const t=dados.totais, p=dados.periodo;
    const capital=soma(dados.estoque,'capital'),potencial=soma(dados.estoque,'potencial');
    const aReceber=soma(dados.dividas,'saldo'),atrasado=soma(dados.dividas,'atrasado');
    const resumo={
      nome:'Resumo',titulo:'Resumo do período',
      colunas:[coluna('Indicador'),coluna('Valor')],
      linhas:[
        ['De',dataBR(p.inicio)],['Até',dataBR(p.fim)],['Posição atual em',dataBR(dados.consultado_em)],
        ['Saldo anterior ao período (R$)',numero(t.saldo_inicial)],
        ['Faturamento líquido (R$)',numero(t.faturamento)],
        ['Recebimentos líquidos de vendas (R$)',numero(t.recebimentos)],
        ['Receitas avulsas líquidas (R$)',numero(t.receitas)],['Despesas líquidas (R$)',numero(t.despesas)],
        ['Entradas efetivas de caixa (R$)',numero(t.entradas)],['Saídas efetivas de caixa (R$)',numero(t.saidas)],
        ['Lucro bruto realizado de vendas (R$)',numero(t.lucro_vendas)],['Lucro gerencial realizado (R$)',numero(t.lucro)],
        ['Saldo ao final do período (R$)',numero(t.saldo_final)],['Vendas registradas',numero(t.vendas)],['Cancelamentos registrados',numero(t.cancelamentos)],
        ['Capital em estoque atual (R$)',capital],['Valor de venda potencial atual (R$)',potencial],
        ['Contas a receber atuais (R$)',aReceber],['Fiados vencidos atuais (R$)',atrasado]
      ]
    };
    const produtos={nome:'Produtos vendidos',titulo:'Desempenho por produto',descricao:'Valores líquidos de cancelamentos ocorridos no período. Margem comercial calculada com o custo da venda e descontos rateados, incluindo fiados ainda não recebidos.',
      colunas:[coluna('Produto'),coluna('Vendidas','number'),coluna('Canceladas','number'),coluna('Líquidas','number'),coluna('Faturamento','money'),coluna('Custo histórico','money'),coluna('Margem bruta','money'),coluna('Margem %','percent')],
      linhas:dados.produtos.map(p=>[p.nome,numero(p.unidades_vendidas),numero(p.unidades_canceladas),numero(p.unidades_liquidas),numero(p.faturamento),numero(p.custo),numero(p.margem),numero(p.faturamento)>0?numero(p.margem)/numero(p.faturamento):null])};
    const estoque={nome:'Estoque atual',titulo:'Capital em estoque',descricao:'Posição atual, independente das datas selecionadas.',
      colunas:[coluna('Produto'),coluna('Categoria'),coluna('Unidades','number'),coluna('Custo unit.','money'),coluna('Capital investido','money'),coluna('Venda potencial','money'),coluna('Situação')],
      linhas:dados.estoque.map(p=>[p.nome,p.categoria||'Sem categoria',numero(p.quantidade),numero(p.preco_custo),numero(p.capital),numero(p.potencial),p.situacao])};
    const dividas={nome:'Fiados atuais',titulo:'Clientes com saldo devedor',descricao:'Posição atual, independente das datas selecionadas. Em atraso quando o vencimento já passou.',
      colunas:[coluna('Cliente'),coluna('Fiados','number'),coluna('Saldo em aberto','money'),coluna('Em atraso','money'),coluna('Vencimento mais antigo')],
      linhas:dados.dividas.map(c=>[c.nome,numero(c.fiados),numero(c.saldo),numero(c.atrasado),dataBR(c.vencimento)])};
    return {capital,potencial,aReceber,atrasado,resumo,financeiro:secaoFinanceira(dados,agrupamento),produtos,estoque,dividas};
}
