const { listarMetas }=require('./metaRepositorio');
const { paginaValida,estadosAtuais,reconciliar,evento }=require('../utils/notificacoes');
const { ErroComercial }=require('../utils/comercial');

const produtosSql=`SELECT id,nome,quantidade,estoque_minimo,ativo
  FROM produtos WHERE ativo=TRUE AND (quantidade=0 OR quantidade<=COALESCE(estoque_minimo,0))`;
const fiadosSql=`WITH pagos AS (
    SELECT p.venda_id,SUM(p.valor-COALESCE(e.valor,0)) recebido
    FROM pagamentos p LEFT JOIN estornos_pagamentos e ON e.pagamento_id=p.id GROUP BY p.venda_id
  )
  SELECT v.id,v.status,v.tipo,c.nome cliente,v.total-COALESCE(p.recebido,0) saldo_devedor,
    DATE_FORMAT(v.vencimento,'%Y-%m-%d') vencimento,DATEDIFF(v.vencimento,CURDATE()) dias
  FROM vendas v LEFT JOIN pagos p ON p.venda_id=v.id LEFT JOIN clientes c ON c.id=v.cliente_id
  WHERE v.status='ativa' AND v.tipo='fiado' AND v.total>COALESCE(p.recebido,0)
    AND v.vencimento<=DATE_ADD(CURDATE(),INTERVAL 7 DAY)`;

// A fila é reconstruída a partir dos registros originais, inclusive quando
// o Nexus ficou fechado. Busca eventos ainda não inseridos, desde a instalação.
const eventosSql=`WITH eventos AS (
  SELECT CONCAT('venda:',v.id) chave,'venda' tipo,v.id referencia_id,
    v.total valor,v.tipo tipo_venda,v.criado_em ocorreu_em FROM vendas v
  UNION ALL
  SELECT CONCAT('pagamento:',p.id),'pagamento',p.venda_id,p.valor,NULL,p.criado_em FROM pagamentos p
  UNION ALL
  SELECT CONCAT('cancelamento:',v.id),'cancelamento',v.id,v.total,NULL,v.cancelado_em FROM vendas v
    WHERE v.status='cancelada' AND v.cancelado_em IS NOT NULL
  UNION ALL
  SELECT CONCAT('estorno:pagamento:',e.id),'estorno_pagamento',p.venda_id,e.valor,NULL,e.criado_em
    FROM estornos_pagamentos e JOIN pagamentos p ON p.id=e.pagamento_id
  UNION ALL
  SELECT CONCAT('estorno:receita:',e.id),'estorno_receita',e.receita_id,e.valor,NULL,e.criado_em FROM estornos_receitas e
  UNION ALL
  SELECT CONCAT('estorno:despesa:',e.id),'estorno_despesa',e.despesa_id,e.valor,NULL,e.criado_em FROM estornos_despesas e
)
SELECT e.* FROM eventos e JOIN notificacoes_config cfg ON cfg.id=1
WHERE e.ocorreu_em>=cfg.instalado_em AND NOT EXISTS (
  SELECT 1 FROM notificacoes_nexus n WHERE n.usuario_id=? AND n.chave=CONVERT(e.chave USING ascii) COLLATE ascii_bin AND n.ciclo=1
)
ORDER BY e.ocorreu_em,e.chave LIMIT 250`;

function criarRepositorioNotificacoes(pool,{consultarMetas=listarMetas}={}){
    async function sincronizar(usuario){
        const c=await pool.getConnection();
        try{
            await c.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');
            await c.beginTransaction();
            // A linha exclusiva do usuário elimina duplicação mesmo entre abas.
            await c.execute('INSERT INTO notificacoes_controle (usuario_id) VALUES (?) ON DUPLICATE KEY UPDATE usuario_id=usuario_id',[usuario]);
            await c.execute('SELECT usuario_id FROM notificacoes_controle WHERE usuario_id=? FOR UPDATE',[usuario]);
            const [produtos]=await c.query(produtosSql);
            const [fiados]=await c.query(fiadosSql);
            const metas=await consultarMetas(c,true);
            const [ativos]=await c.execute("SELECT id,chave,titulo,mensagem,nivel FROM notificacoes_nexus WHERE usuario_id=? AND natureza='estado' AND ativa=TRUE FOR UPDATE",[usuario]);
            const plano=reconciliar(ativos,estadosAtuais(produtos,fiados,metas));
            for(const id of plano.resolver){
                await c.execute('UPDATE notificacoes_nexus SET ativa=FALSE,resolvida_em=NOW(6) WHERE usuario_id=? AND id=?',[usuario,id]);
            }
            for(const a of plano.atualizar){
                // Mudança de quantidade/saldo não apaga a leitura já feita.
                await c.execute('UPDATE notificacoes_nexus SET titulo=?,mensagem=?,nivel=? WHERE usuario_id=? AND id=?',[a.titulo,a.mensagem,a.nivel,usuario,a.id]);
            }
            for(const a of plano.abrir){
                const [[{ciclo}]]=await c.execute('SELECT COALESCE(MAX(ciclo),0)+1 ciclo FROM notificacoes_nexus WHERE usuario_id=? AND chave=?',[usuario,a.chave]);
                await c.execute(`INSERT INTO notificacoes_nexus
                  (usuario_id,chave,ciclo,natureza,categoria,nivel,titulo,mensagem,destino,referencia_id,ativa)
                  VALUES (?,?,?,'estado',?,?,?,?,?,?,TRUE)`,
                  [usuario,a.chave,ciclo,a.categoria,a.nivel,a.titulo,a.mensagem,a.destino,a.referencia_id]);
            }
            const [eventos]=await c.execute(eventosSql,[usuario]);
            for(const registro of eventos){
                const a=evento(registro);
                await c.execute(`INSERT INTO notificacoes_nexus
                  (usuario_id,chave,ciclo,natureza,categoria,nivel,titulo,mensagem,destino,referencia_id,ativa,ocorreu_em)
                  VALUES (?,?,1,'evento',?,?,?,?,?,?,FALSE,?)`,
                  [usuario,a.chave,a.categoria,a.nivel,a.titulo,a.mensagem,a.destino,a.referencia_id,a.ocorreu_em]);
            }
            await c.commit();
            return {novas:plano.abrir.length+eventos.length,resolvidas:plano.resolver.length,pendentes:eventos.length===250};
        }catch(e){await c.rollback().catch(()=>{});throw e;}
        finally{c.release();}
    }
    async function listar(usuario,query={}){
        const p=paginaValida(query);
        const where=['usuario_id=?'],params=[usuario];
        if(p.filtro==='nao_lidas')where.push('lida_em IS NULL');
        if(p.filtro==='ativas')where.push("natureza='estado' AND ativa=TRUE");
        if(p.categoria!=='todas'){where.push('categoria=?');params.push(p.categoria);}
        const c=await pool.getConnection();
        try{
            await c.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');
            await c.query('START TRANSACTION READ ONLY');
            const [[total]] = await c.execute('SELECT COUNT(*) quantidade FROM notificacoes_nexus WHERE '+where.join(' AND '),params);
            const [[contagem]]=await c.execute(`SELECT COALESCE(SUM(lida_em IS NULL),0) nao_lidas,
              COALESCE(SUM(natureza='estado' AND ativa=TRUE),0) ativas,COALESCE(MAX(id),0) max_id
              FROM notificacoes_nexus WHERE usuario_id=?`,[usuario]);
            const [linhas]=await c.execute(`SELECT id,natureza,categoria,nivel,titulo,mensagem,destino,referencia_id,ativa,ocorreu_em,criada_em,lida_em,resolvida_em
              FROM notificacoes_nexus WHERE ${where.join(' AND ')}
              ORDER BY ocorreu_em DESC,id DESC LIMIT ? OFFSET ?`,[...params,p.limite,p.offset]);
            await c.commit();
            return {notificacoes:linhas,total:Number(total.quantidade),nao_lidas:Number(contagem.nao_lidas),ativas:Number(contagem.ativas),max_id:Number(contagem.max_id)};
        }catch(e){await c.rollback().catch(()=>{});throw e;}finally{c.release();}
    }
    async function marcarLida(usuario,id){
        const [r]=await pool.execute('UPDATE notificacoes_nexus SET lida_em=COALESCE(lida_em,NOW(6)) WHERE usuario_id=? AND id=?',[usuario,id]);
        if(!r.affectedRows){
            const [x]=await pool.execute('SELECT id FROM notificacoes_nexus WHERE usuario_id=? AND id=?',[usuario,id]);
            if(!x.length)throw new ErroComercial('Notificação não encontrada.',404);
        }
    }
    async function marcarTodas(usuario,ateId){
        const [r]=await pool.execute('UPDATE notificacoes_nexus SET lida_em=NOW(6) WHERE usuario_id=? AND id<=? AND lida_em IS NULL',[usuario,ateId]);
        return {alteradas:r.affectedRows};
    }
    return {sincronizar,listar,marcarLida,marcarTodas};
}
module.exports={criarRepositorioNotificacoes,produtosSql,fiadosSql,eventosSql};
