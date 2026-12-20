const {randomUUID}=require('node:crypto');
const {telefoneBR,somarDias,proximoEstado}=require('../utils/whatsappCloud');
const {ErroComercial}=require('../utils/comercial');

function criarRepositorio(pool){
    async function rows(sql,p=[]){return (await pool.execute(sql,p))[0];}
    async function controle(){return (await rows('SELECT ativo,ativado_em,ultima_execucao FROM wa_controle WHERE id=1'))[0];}
    async function ativar(ativo){
        // Mantém a data de activation quando o comando é repetido.
        if(ativo)await rows('UPDATE wa_controle SET ativado_em=NOW(),ativo=1 WHERE id=1 AND ativo=0');
        else await rows('UPDATE wa_controle SET ativo=0 WHERE id=1');
    }
    async function consentir(id,numero,ativo,usuario){
        const c=(await rows('SELECT id,telefone FROM clientes WHERE id=?',[id]))[0];
        if(!c)throw new ErroComercial('Cliente não encontrado.',404);
        if(!ativo){await rows('UPDATE wa_consentimentos SET ativo=0,alterado_em=NOW(),usuario_id=? WHERE cliente_id=?',[usuario,id]);return;}
        const tel=telefoneBR(c.telefone);
        if(!tel||tel!==numero)throw new ErroComercial('O telefone mudou ou é inválido. Atualize os dados do cliente.',409);
        // ON DUPLICATE KEY UPDATE não é usado: um número já associado a outro cliente
        // jamais deve transferir consentimento ou alterar outro registro.
        const connection=await pool.getConnection();
        try{
            await connection.beginTransaction();
            const [existentes]=await connection.execute('SELECT cliente_id,telefone,ativo FROM wa_consentimentos WHERE cliente_id=? FOR UPDATE',[id]);
            const existente=existentes[0];
            if(existente){
                if(existente.telefone!==tel||!Number(existente.ativo))
                    await connection.execute('UPDATE wa_consentimentos SET telefone=?,ativo=1,autorizado_em=NOW(),alterado_em=NOW(),usuario_id=? WHERE cliente_id=?',[tel,usuario,id]);
            }else await connection.execute('INSERT INTO wa_consentimentos(cliente_id,telefone,ativo,usuario_id) VALUES(?,?,1,?)',[id,tel,usuario]);
            await connection.commit();
        }catch(e){
            await connection.rollback().catch(()=>{});
            if(e.code==='ER_DUP_ENTRY')throw new ErroComercial('Este número já está vinculado a outro cliente. Revise o cadastro.',409);
            throw e;
        }finally{connection.release();}
    }
    async function contatos(){
        const rs=await rows('SELECT c.id,c.nome,c.telefone,w.telefone AS autorizado,w.ativo,w.autorizado_em FROM clientes c LEFT JOIN wa_consentimentos w ON w.cliente_id=c.id ORDER BY c.nome,c.id');
        return rs.map(c=>({id:c.id,nome:c.nome,telefone:c.telefone,numero:telefoneBR(c.telefone),
            autorizado:!!Number(c.ativo)&&!!c.autorizado&&telefoneBR(c.telefone)===c.autorizado,autorizacao_anterior_ativa:!!Number(c.ativo),autorizado_em:c.autorizado_em}));
    }
    async function historico(){
        return rows('SELECT m.chave,m.tipo,m.venda_id,m.estado,m.erro,m.criado_em,m.atualizado_em,c.nome FROM wa_mensagens m LEFT JOIN clientes c ON c.id=m.cliente_id ORDER BY m.criado_em DESC,m.chave DESC LIMIT 100');
    }
    async function entradas(){
        return rows('SELECT e.wamid,e.telefone,e.texto,e.recebido_epoch,c.nome FROM wa_entrada e LEFT JOIN wa_consentimentos a ON a.telefone=e.telefone LEFT JOIN clientes c ON c.id=a.cliente_id ORDER BY e.recebido_epoch DESC LIMIT 100');
    }
    async function adquirir(){
        const token=randomUUID();
        const r=await rows('UPDATE wa_controle SET lease_token=?,lease_ate=DATE_ADD(NOW(),INTERVAL 5 MINUTE) WHERE id=1 AND ativo=1 AND (lease_ate IS NULL OR lease_ate<NOW())',[token]);
        return r.affectedRows===1?token:null;
    }
    async function liberar(token){
        await rows('UPDATE wa_controle SET lease_token=NULL,lease_ate=NULL,ultima_execucao=NOW() WHERE id=1 AND lease_token=?',[token]);
    }
    async function vigencia(token){
        const r=await rows('SELECT id FROM wa_controle WHERE id=1 AND ativo=1 AND lease_token=? AND lease_ate>NOW()',[token]);
        return !!r.length;
    }
    async function limparAntigos(){
        // Se o processo caiu entre a chamada externa e o registro da resposta,
        // não reenvie. Um webhook posterior pode reconciliar o estado.
        await rows("UPDATE wa_mensagens SET estado='incerto',erro='PROCESSO_INTERROMPIDO',atualizado_em=NOW() WHERE estado='processando' AND criado_em<DATE_SUB(NOW(),INTERVAL 5 MINUTE)");
        await rows('DELETE FROM wa_entrada WHERE criado_em<DATE_SUB(NOW(),INTERVAL 30 DAY)');
    }
    async function candidatos(dia,templates){
        const base=`FROM vendas v JOIN wa_consentimentos a ON a.cliente_id=v.cliente_id AND a.ativo=1
        JOIN wa_controle g ON g.id=1 AND g.ativo=1`;
        const recente=campo=>`${campo}>g.ativado_em AND ${campo}>a.autorizado_em AND ${campo}>=DATE_SUB(NOW(),INTERVAL 48 HOUR)`;
        const semMensagem=key=>`NOT EXISTS(SELECT 1 FROM wa_mensagens m WHERE m.chave=CAST(${key} AS CHAR CHARACTER SET ascii) COLLATE ascii_bin)`;
        const lista=[];
        if(templates.venda){
            const rs=await rows(`SELECT v.id venda_id,v.cliente_id ${base} WHERE v.status='ativa' AND ${recente('v.criado_em')} AND ${semMensagem("CONCAT('venda:',v.id)")} ORDER BY v.id LIMIT 100`);
            lista.push(...rs.map(x=>({...x,tipo:'venda',chave:'venda:'+x.venda_id})));
        }
        if(templates.pagamento){
            const rs=await rows(`SELECT v.id venda_id,v.cliente_id,p.id pagamento_id ${base}
                 JOIN pagamentos p ON p.venda_id=v.id LEFT JOIN estornos_pagamentos e ON e.pagamento_id=p.id
                 WHERE v.status='ativa' AND e.id IS NULL AND ${recente('p.criado_em')} AND ${semMensagem("CONCAT('pagamento:',p.id)")} ORDER BY p.id LIMIT 100`);
            lista.push(...rs.map(x=>({...x,tipo:'pagamento',chave:'pagamento:'+x.pagamento_id})));
        }
        if(templates.lembrete){
            const rs=await rows(`SELECT v.id venda_id,v.cliente_id,DATE_FORMAT(v.vencimento,'%Y-%m-%d') vencimento ${base}
              WHERE v.status='ativa' AND v.tipo='fiado' AND v.vencimento IN (?,?,?)
                AND v.total>COALESCE((SELECT SUM(p.valor-COALESCE(e.valor,0)) FROM pagamentos p
                     LEFT JOIN estornos_pagamentos e ON e.pagamento_id=p.id WHERE p.venda_id=v.id),0)
                AND ${semMensagem("CONCAT('lembrete:',v.id,':',DATE_FORMAT(v.vencimento,'%Y-%m-%d'),':',?)")}
                AND NOT EXISTS(SELECT 1 FROM wa_mensagens m WHERE m.cliente_id=v.cliente_id AND m.dia=? AND m.tipo='lembrete')
                ORDER BY v.vencimento,v.id LIMIT 100`,[somarDias(dia,3),dia,somarDias(dia,-3),dia,dia]);
            lista.push(...rs.map(x=>({...x,tipo:'lembrete',chave:'lembrete:'+x.venda_id+':'+x.vencimento+':'+dia})));
        }
        // Lembretes têm janela de um dia; priorize-os antes das confirmações (48h).
        return lista.sort((a,b)=>Number(b.tipo==='lembrete')-Number(a.tipo==='lembrete'));
    }
    async function clienteAutorizado(id){
        const c=(await rows('SELECT c.id,c.nome,c.telefone,a.telefone AS autorizado FROM clientes c JOIN wa_consentimentos a ON a.cliente_id=c.id AND a.ativo=1 WHERE c.id=?',[id]))[0];
        return c&&telefoneBR(c.telefone)===c.autorizado?{...c,numero:c.autorizado}:null;
    }
    async function reservar(evento,numero,dia,limite,token){
        // Lease serializa lotes. INSERT condicional verifica novamente freio,
        // consentimento, teto diário e limite de lembretes por cliente.
        try{
            const r=await rows(`INSERT INTO wa_mensagens(chave,cliente_id,venda_id,telefone,tipo,dia,estado)
                SELECT ?,?,?,?,?,?,'processando' FROM wa_controle g JOIN wa_consentimentos a ON a.cliente_id=?
                WHERE g.id=1 AND g.ativo=1 AND g.lease_token=? AND g.lease_ate>NOW() AND a.ativo=1 AND a.telefone=?
                AND (SELECT COUNT(*) FROM wa_mensagens WHERE dia=?)<?
                AND (?<>'lembrete' OR NOT EXISTS(SELECT 1 FROM wa_mensagens WHERE cliente_id=? AND dia=? AND tipo='lembrete'))`,
                [evento.chave,evento.cliente_id,evento.venda_id,numero,evento.tipo,dia,evento.cliente_id,token,numero,dia,limite,evento.tipo,evento.cliente_id,dia]);
            return r.affectedRows===1;
        }catch(e){if(e.code==='ER_DUP_ENTRY')return false;throw e;}
    }
    async function registrarResultado(chave,r){
        // Nunca rebaixa estado atualizado por webhook que chegou antes da resposta HTTP.
        await rows(`UPDATE wa_mensagens SET wamid=COALESCE(wamid,?),
          erro=CASE WHEN estado='processando' THEN ? ELSE erro END,
          estado=CASE WHEN estado='processando' THEN ? ELSE estado END,atualizado_em=NOW() WHERE chave=?`,[r.id||null,r.erro||null,r.estado,chave]);
    }
    async function webhookStatus({id,chave,status,telefone,erro}){
        // Webhook autenticado + vinculação ao número e ID retornado pela Meta.
        const mapa={sent:'enviado',delivered:'entregue',read:'lido',failed:'falhou'};
        const novo=mapa[status];if(!novo)return;
        const c=await pool.getConnection();
        try{
            await c.beginTransaction();
            const [rs]=await c.execute('SELECT chave,estado,wamid FROM wa_mensagens WHERE telefone=? AND (wamid=? OR (wamid IS NULL AND chave=?)) FOR UPDATE',[telefone,id,chave||'']);
            for(const r of rs){
                const estado=proximoEstado(r.estado,novo);
                await c.execute('UPDATE wa_mensagens SET wamid=COALESCE(wamid,?),estado=?,erro=CASE WHEN ?=\'falhou\' THEN ? ELSE NULL END,atualizado_em=NOW() WHERE chave=?',[id,estado,estado,erro||null,r.chave]);
            }
            await c.commit();
        }catch(e){await c.rollback().catch(()=>{});throw e;}finally{c.release();}
    }
    async function entrada({id,telefone,texto,epoch,revogar}){
        // Duplicatas (retries do webhook) não podem revogar uma autorização posterior.
        const c=await pool.getConnection();
        try{
            await c.beginTransaction();
            try{await c.execute('INSERT INTO wa_entrada(wamid,telefone,texto,recebido_epoch) VALUES(?,?,?,?)',[id,telefone,texto,epoch]);}
            catch(e){if(e.code==='ER_DUP_ENTRY'){await c.rollback();return;}throw e;}
            if(revogar)await c.execute('UPDATE wa_consentimentos SET ativo=0,alterado_em=NOW(),usuario_id=NULL WHERE telefone=? AND UNIX_TIMESTAMP(autorizado_em)<=?',[telefone,epoch]);
            await c.commit();
        }catch(e){await c.rollback().catch(()=>{});throw e;}finally{c.release();}
    }
    return {controle,ativar,consentir,contatos,historico,entradas,adquirir,liberar,vigencia,limparAntigos,candidatos,clienteAutorizado,reservar,registrarResultado,webhookStatus,entrada};
}
module.exports={criarRepositorio};
