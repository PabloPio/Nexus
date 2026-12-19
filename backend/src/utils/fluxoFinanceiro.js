// Fonte única dos eventos financeiros. Dashboard e relatórios usam as mesmas regras.
const fluxoSql = `
    SELECT DATE(p.criado_em) dia,'pagamento' tipo,p.valor valor,p.lucro_reconhecido lucro,0 operacional
    FROM pagamentos p
    UNION ALL
    SELECT DATE(e.criado_em),'pagamento',-e.valor,-e.lucro_estornado,0 FROM estornos_pagamentos e
    UNION ALL
    SELECT r.data_receita,'receita',r.valor,
        CASE WHEN COALESCE(r.categoria,'') IN ('Aporte','Saldo inicial') THEN 0 ELSE r.valor END,
        COALESCE(r.categoria,'') NOT IN ('Aporte','Saldo inicial') FROM receitas r
    UNION ALL
    SELECT DATE(e.criado_em),'receita',-e.valor,
        CASE WHEN COALESCE(r.categoria,'') IN ('Aporte','Saldo inicial') THEN 0 ELSE -e.valor END,
        COALESCE(r.categoria,'') NOT IN ('Aporte','Saldo inicial')
        FROM estornos_receitas e JOIN receitas r ON r.id=e.receita_id
    UNION ALL
    SELECT d.data_despesa,'despesa',d.valor,
        CASE WHEN COALESCE(d.categoria,'') IN ('Compra de estoque','Retirada') THEN 0 ELSE -d.valor END,
        COALESCE(d.categoria,'') NOT IN ('Compra de estoque','Retirada') FROM despesas d
    UNION ALL
    SELECT DATE(e.criado_em),'despesa',-e.valor,
        CASE WHEN COALESCE(d.categoria,'') IN ('Compra de estoque','Retirada') THEN 0 ELSE e.valor END,
        COALESCE(d.categoria,'') NOT IN ('Compra de estoque','Retirada')
        FROM estornos_despesas e JOIN despesas d ON d.id=e.despesa_id`;
module.exports={fluxoSql};
