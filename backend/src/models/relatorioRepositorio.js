const { fluxoSql } = require('../utils/fluxoFinanceiro');
const { periodoValido,totalizar } = require('../utils/relatorios');

// Vendas e cancelamentos pertencem à data de cada evento, e não à data
// em que o relatório é consultado. Pagamentos/estornos seguem o caixa.
const vendasEventos = `
    SELECT DATE(criado_em) dia,total faturamento,1 vendas,0 cancelamentos FROM vendas
    UNION ALL
    SELECT DATE(cancelado_em),-total,0,1 FROM vendas WHERE status='cancelada' AND cancelado_em IS NOT NULL`;
const diarioSql = `WITH fluxo AS (${fluxoSql}),
    vendas_eventos AS (${vendasEventos}),
    eventos AS (
      SELECT dia,0 faturamento,0 vendas,0 cancelamentos,
        CASE WHEN tipo='pagamento' THEN valor ELSE 0 END recebimentos,
        CASE WHEN tipo='receita' THEN valor ELSE 0 END receitas,
        CASE WHEN tipo='despesa' THEN valor ELSE 0 END despesas,
        CASE WHEN tipo='despesa' THEN -valor ELSE valor END movimento_caixa,
        CASE WHEN tipo='pagamento' THEN lucro ELSE 0 END lucro_vendas,lucro
      FROM fluxo
      UNION ALL
      SELECT dia,faturamento,vendas,cancelamentos,0,0,0,0,0,0 FROM vendas_eventos
    )
    SELECT DATE_FORMAT(dia,'%Y-%m-%d') dia,SUM(faturamento) faturamento,
      SUM(vendas) vendas,SUM(cancelamentos) cancelamentos,SUM(recebimentos) recebimentos,
      SUM(receitas) receitas,SUM(despesas) despesas,
      SUM(GREATEST(movimento_caixa,0)) entradas,SUM(GREATEST(-movimento_caixa,0)) saidas,
      SUM(movimento_caixa) movimento_caixa,SUM(lucro_vendas) lucro_vendas,SUM(lucro) lucro
    FROM eventos WHERE dia BETWEEN CAST(? AS DATE) AND CAST(? AS DATE)
    GROUP BY dia ORDER BY dia`;

// Distribui o desconto da venda por valor proporcional acumulado. A diferença
// entre duas parcelas acumuladas arredondadas soma exatamente o total da venda.
// Margem por produto é margem comercial (venda menos custo histórico),
// mesmo se o pagamento ainda não tiver ocorrido.
const produtosSql = `WITH periodo AS (SELECT CAST(? AS DATE) inicio,CAST(? AS DATE) fim),
    sinais AS (
      SELECT v.id,
        (DATE(v.criado_em) BETWEEN q.inicio AND q.fim) vendidos,
        CASE WHEN v.status='cancelada' AND DATE(v.cancelado_em) BETWEEN q.inicio AND q.fim THEN 1 ELSE 0 END devolvidos,
        v.subtotal,v.total
      FROM vendas v CROSS JOIN periodo q
      WHERE DATE(v.criado_em) BETWEEN q.inicio AND q.fim
         OR (v.status='cancelada' AND DATE(v.cancelado_em) BETWEEN q.inicio AND q.fim)
    ), acumulados AS (
      SELECT s.id,s.vendidos,s.devolvidos,s.subtotal,s.total,i.produto_id,i.quantidade,
        i.quantidade*i.custo_unitario custo,i.quantidade*i.preco_unitario linha,
        SUM(i.quantidade*i.preco_unitario) OVER (PARTITION BY s.id ORDER BY i.id ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) acumulado
      FROM sinais s JOIN itens_venda i ON i.venda_id=s.id
    ), valores AS (
      SELECT produto_id,quantidade,vendidos,devolvidos,custo,
        ROUND(acumulado*total/NULLIF(subtotal,0),2)-ROUND((acumulado-linha)*total/NULLIF(subtotal,0),2) receita
      FROM acumulados
    )
    SELECT p.id,p.nome,SUM(x.quantidade*x.vendidos) unidades_vendidas,
      SUM(x.quantidade*x.devolvidos) unidades_canceladas,
      SUM(x.quantidade*(x.vendidos-x.devolvidos)) unidades_liquidas,
      SUM(x.receita*(x.vendidos-x.devolvidos)) faturamento,
      SUM(x.custo*(x.vendidos-x.devolvidos)) custo,
      SUM((x.receita-x.custo)*(x.vendidos-x.devolvidos)) margem
    FROM valores x JOIN produtos p ON p.id=x.produto_id
    GROUP BY p.id,p.nome ORDER BY unidades_liquidas DESC,faturamento DESC,p.id`;
const estoqueSql = `SELECT id,nome,categoria,quantidade,preco_custo,preco_venda,estoque_minimo,
    quantidade*preco_custo capital,quantidade*preco_venda potencial,
    CASE WHEN quantidade=0 THEN 'Sem estoque' WHEN quantidade<=estoque_minimo THEN 'Baixo' ELSE 'Normal' END situacao
    FROM produtos WHERE ativo=TRUE ORDER BY nome,id`;
const dividasSql = `WITH recebidos AS (
    SELECT p.venda_id,SUM(p.valor-COALESCE(e.valor,0)) recebido
    FROM pagamentos p LEFT JOIN estornos_pagamentos e ON e.pagamento_id=p.id GROUP BY p.venda_id
    ), saldos AS (
    SELECT v.cliente_id,v.vencimento,v.total-COALESCE(r.recebido,0) saldo
    FROM vendas v LEFT JOIN recebidos r ON r.venda_id=v.id
    WHERE v.status='ativa' AND v.tipo='fiado'
    )
    SELECT c.id,c.nome,COUNT(*) fiados,
      SUM(s.saldo) saldo,SUM(CASE WHEN s.vencimento<CURDATE() THEN s.saldo ELSE 0 END) atrasado,
      DATE_FORMAT(MIN(s.vencimento),'%Y-%m-%d') vencimento
    FROM saldos s JOIN clientes c ON c.id=s.cliente_id WHERE s.saldo>0
    GROUP BY c.id,c.nome ORDER BY atrasado DESC,saldo DESC,c.id`;

function criarRepositorioRelatorios(pool) {
    async function gerar(inicio,fim) {
        const c=await pool.getConnection();
        try {
            // Todas as consultas veem o mesmo snapshot (InnoDB).
            await c.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');
            await c.query('START TRANSACTION READ ONLY');
            const [[{hoje}]]=await c.query("SELECT DATE_FORMAT(CURDATE(),'%Y-%m-%d') hoje");
            const periodo=periodoValido(inicio,fim,hoje);
            const [[{abertura}]]=await c.execute(`WITH fluxo AS (${fluxoSql}) SELECT
                COALESCE(SUM(CASE WHEN tipo='despesa' THEN -valor ELSE valor END),0) abertura
                FROM fluxo WHERE dia<CAST(? AS DATE)`,[periodo.inicio]);
            const params=[periodo.inicio,periodo.fim];
            const [diario]=await c.execute(diarioSql,params);
            const [produtos]=await c.execute(produtosSql,params);
            const [estoque]=await c.query(estoqueSql);
            const [dividas]=await c.query(dividasSql);
            const totais=totalizar(diario,abertura);
            await c.commit();
            return {periodo,consultado_em:hoje,totais,diario,produtos,estoque,dividas};
        } catch(e) { await c.rollback().catch(()=>{}); throw e; }
        finally { c.release(); }
    }
    return {gerar};
}
module.exports={criarRepositorioRelatorios};
