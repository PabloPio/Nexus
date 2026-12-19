const { fluxoSql } = require('../utils/fluxoFinanceiro');
const { ErroComercial } = require('../utils/comercial');
const { progresso } = require('../utils/metas');

// Faturamento e unidades pelo dia da venda/cancelamento. Lucro gerencial
// realizado usa a mesma fonte de eventos do Dashboard e dos Relatórios.
function consultaMetas(vigentes=false) {
    return `WITH fluxo AS (${fluxoSql}),
      eventos AS (
        SELECT DATE(v.criado_em) dia,'faturamento' tipo,v.total valor FROM vendas v
        UNION ALL
        SELECT DATE(v.cancelado_em),'faturamento',-v.total FROM vendas v WHERE v.status='cancelada' AND v.cancelado_em IS NOT NULL
        UNION ALL
        SELECT dia,'lucro',lucro FROM fluxo
        UNION ALL
        SELECT DATE(v.criado_em),'unidades',i.quantidade FROM itens_venda i JOIN vendas v ON v.id=i.venda_id
        UNION ALL
        SELECT DATE(v.cancelado_em),'unidades',-i.quantidade FROM itens_venda i JOIN vendas v ON v.id=i.venda_id
          WHERE v.status='cancelada' AND v.cancelado_em IS NOT NULL
      ), diarios AS (
        SELECT dia,tipo,SUM(valor) valor FROM eventos WHERE dia<=CURDATE() GROUP BY dia,tipo
      )
      SELECT m.id,m.titulo,m.tipo,m.valor_meta,DATE_FORMAT(m.data_inicio,'%Y-%m-%d') data_inicio,
        DATE_FORMAT(m.data_fim,'%Y-%m-%d') data_fim,m.arquivada,m.versao,m.criado_em,m.atualizado_em,
        DATE_FORMAT(CURDATE(),'%Y-%m-%d') hoje,COALESCE(SUM(d.valor),0) atual
      FROM metas_nexus m
LEFT JOIN diarios d
ON CAST(d.tipo AS CHAR CHARACTER SET utf8mb4) COLLATE utf8mb4_unicode_ci =
   CAST(m.tipo AS CHAR CHARACTER SET utf8mb4) COLLATE utf8mb4_unicode_ci
AND d.dia BETWEEN m.data_inicio AND LEAST(m.data_fim,CURDATE())
      ${vigentes?"WHERE m.arquivada=FALSE AND CURDATE() BETWEEN m.data_inicio AND m.data_fim":""}
      GROUP BY m.id,m.titulo,m.tipo,m.valor_meta,m.data_inicio,m.data_fim,m.arquivada,m.versao,m.criado_em,m.atualizado_em
      ORDER BY m.arquivada ASC,m.data_inicio DESC,m.id DESC`;
}
async function listarMetas(executor,vigentes=false) {
    const [linhas]=await executor.query(consultaMetas(vigentes));
    return linhas.map(progresso);
}
function criarRepositorioMetas(pool) {
    async function criar(p,usuarioId) {
        const m=p.meta;
        try {
            const [r]=await pool.execute(`INSERT INTO metas_nexus
              (titulo,tipo,valor_meta,data_inicio,data_fim,chave_criacao,hash_criacao,criado_por,atualizado_por)
              VALUES (?,?,?,?,?,?,?,?,?)`,[m.titulo,m.tipo,m.valor_meta,m.data_inicio,m.data_fim,p.chave,p.hash,usuarioId,usuarioId]);
            return {id:r.insertId,repetido:false};
        } catch(e) {
            if(e.code!=='ER_DUP_ENTRY')throw e;
            const [r]=await pool.execute('SELECT id,hash_criacao FROM metas_nexus WHERE chave_criacao=?',[p.chave]);
            if(!r.length||r[0].hash_criacao!==p.hash)throw new ErroComercial('Esta chave já pertence a outra meta. Atualize a página.',409);
            return {id:r[0].id,repetido:true};
        }
    }
    async function conferirAlteracao(id,result) {
        if(result.affectedRows===1)return;
        const [linhas]=await pool.execute('SELECT id FROM metas_nexus WHERE id=?',[id]);
        if(!linhas.length)throw new ErroComercial('Meta não encontrada.',404);
        throw new ErroComercial('A meta foi alterada ou arquivada. Atualize a lista antes de tentar novamente.',409);
    }
    async function editar(id,m,versao,usuarioId) {
        const [r]=await pool.execute(`UPDATE metas_nexus SET titulo=?,tipo=?,valor_meta=?,data_inicio=?,data_fim=?,
          atualizado_por=?,versao=versao+1 WHERE id=? AND versao=? AND arquivada=FALSE`,
          [m.titulo,m.tipo,m.valor_meta,m.data_inicio,m.data_fim,usuarioId,id,versao]);
        await conferirAlteracao(id,r);
    }
    async function arquivar(id,arquivada,versao,usuarioId) {
        const destino=arquivada?1:0;
        const [r]=await pool.execute(`UPDATE metas_nexus SET arquivada=?,atualizado_por=?,versao=versao+1
          WHERE id=? AND versao=? AND arquivada=?`,[destino,usuarioId,id,versao,1-destino]);
        await conferirAlteracao(id,r);
    }
    return {listar:()=>listarMetas(pool),criar,editar,arquivar};
}
module.exports={criarRepositorioMetas,listarMetas,consultaMetas};
