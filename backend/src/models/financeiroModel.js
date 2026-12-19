const { pool } = require('../config/database');

// Cada evento conserva a data original. Um estorno gera um evento inverso na
// data da correção (não altera o caixa ou lucro de um mês já encerrado).
const { fluxoSql } = require('../utils/fluxoFinanceiro');
const { listarMetas } = require('./metaRepositorio');

async function resumo() {
    const c=await pool.getConnection();
    try {
        await c.beginTransaction();
        const [dados]=await c.query(`WITH
        periodo AS (SELECT DATE_FORMAT(CURDATE(),'%Y-%m-01') inicio,CURDATE() hoje),
        fluxo AS (${fluxoSql}),
        calc AS (
            SELECT
                COALESCE(SUM(CASE WHEN x.tipo='pagamento' THEN x.valor ELSE 0 END),0) recebido,
                COALESCE(SUM(CASE WHEN x.tipo='pagamento' AND x.dia>=q.inicio THEN x.valor ELSE 0 END),0) recebido_mes,
                COALESCE(SUM(CASE WHEN x.tipo='pagamento' AND x.dia>=q.inicio THEN x.lucro ELSE 0 END),0) lucro_bruto_mes,
                COALESCE(SUM(CASE WHEN x.tipo='receita' THEN x.valor ELSE 0 END),0) receitas_total,
                COALESCE(SUM(CASE WHEN x.tipo='receita' AND x.dia>=q.inicio THEN x.valor ELSE 0 END),0) receitas_mes,
                COALESCE(SUM(CASE WHEN x.tipo='receita' AND x.operacional AND x.dia>=q.inicio THEN x.valor ELSE 0 END),0) receitas_operacionais_mes,
                COALESCE(SUM(CASE WHEN x.tipo='despesa' THEN x.valor ELSE 0 END),0) despesas_total,
                COALESCE(SUM(CASE WHEN x.tipo='despesa' AND x.dia>=q.inicio THEN x.valor ELSE 0 END),0) despesas_mes,
                COALESCE(SUM(CASE WHEN x.tipo='despesa' AND x.operacional AND x.dia>=q.inicio THEN x.valor ELSE 0 END),0) despesas_operacionais_mes
            FROM fluxo x CROSS JOIN periodo q WHERE x.dia<=q.hoje
        ),
        vendas_mes AS (
            SELECT
                COALESCE(SUM(DATE(v.criado_em) BETWEEN q.inicio AND q.hoje),0) qtd_vendas,
                COALESCE(SUM(v.status='cancelada' AND DATE(v.cancelado_em) BETWEEN q.inicio AND q.hoje),0) qtd_cancelamentos,
                COALESCE(SUM(CASE WHEN DATE(v.criado_em) BETWEEN q.inicio AND q.hoje THEN v.total ELSE 0 END
                    - CASE WHEN v.status='cancelada' AND DATE(v.cancelado_em) BETWEEN q.inicio AND q.hoje THEN v.total ELSE 0 END),0) faturamento_mes
            FROM vendas v CROSS JOIN periodo q
        ),
        saldos AS (
            SELECT v.cliente_id,v.vencimento,v.total-COALESCE(p.recebido,0) saldo
            FROM vendas v LEFT JOIN (
                SELECT p.venda_id,SUM(p.valor-COALESCE(e.valor,0)) recebido FROM pagamentos p
                LEFT JOIN estornos_pagamentos e ON e.pagamento_id=p.id GROUP BY p.venda_id
            ) p ON p.venda_id=v.id WHERE v.status='ativa' AND v.tipo='fiado'
        ),
        dividas AS (
            SELECT COALESCE(SUM(saldo),0) contas_receber,COUNT(*) qtd_fiados,COUNT(DISTINCT cliente_id) clientes_devendo,
                COALESCE(SUM(CASE WHEN vencimento<CURDATE() THEN saldo ELSE 0 END),0) fiados_atrasados,
                COALESCE(SUM(vencimento<CURDATE()),0) qtd_atrasados
            FROM saldos WHERE saldo>0
        )
        SELECT calc.*,vendas_mes.*,dividas.*,
            recebido+receitas_total-despesas_total AS saldo_disponivel,
            lucro_bruto_mes+receitas_operacionais_mes-despesas_operacionais_mes AS lucro_mes
        FROM calc CROSS JOIN vendas_mes CROSS JOIN dividas`);

        const [grafico]=await c.query(`WITH fluxo AS (${fluxoSql}),
            caixa AS (SELECT dia,CASE WHEN tipo='despesa' THEN -valor ELSE valor END valor_caixa,lucro FROM fluxo)
            SELECT DATE_FORMAT(dia,'%Y-%m-%d') dia,
                SUM(GREATEST(valor_caixa,0)) entradas,SUM(GREATEST(-valor_caixa,0)) saidas,SUM(lucro) lucro
            FROM caixa WHERE dia BETWEEN DATE_FORMAT(CURDATE(),'%Y-%m-01') AND CURDATE()
            GROUP BY dia ORDER BY dia`);

        let metas=[],metas_disponiveis=true;
        try { metas=await listarMetas(c,true); }
        catch (e) {
            if(e.code!=='ER_NO_SUCH_TABLE')throw e;
            metas_disponiveis=false;
        }
        await c.commit();
        return {resumo:dados[0],grafico,meta:metas.find(m=>m.tipo==='faturamento')||null,metas,metas_disponiveis};
    } catch(e) {
        await c.rollback().catch(()=>{});
        throw e;
    } finally { c.release(); }
}
module.exports={resumo};
