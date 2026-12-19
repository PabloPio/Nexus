const {
    ErroComercial, MAX_ESTOQUE, centavos, decimal, valorLimitado, produtoValor,
    hashOperacao, calcularPagamento
} = require('../utils/comercial');
const { lucroParaEstornar } = require('../utils/estornos');

function criarRepositorio(pool) {
    async function transacao(fn) {
        const c = await pool.getConnection();
        try {
            await c.beginTransaction();
            const r = await fn(c);
            await c.commit();
            return r;
        } catch (e) {
            await c.rollback().catch(() => {});
            throw e;
        } finally { c.release(); }
    }

    // Uma chave reivindicada dentro da transacao: se algo falhar, nenhum registro
    // parcial fica salvo. Se o cliente repetir a mesma operacao, devolve o ID original.
    async function operacao(chave, tipo, dados, fn) {
        const hash = hashOperacao(dados);
        try {
            const id = await transacao(async c => {
                try {
                    await c.execute('INSERT INTO operacoes_nexus (chave,tipo,hash_operacao) VALUES (?,?,?)',[chave,tipo,hash]);
                } catch (e) {
                    if (e.code === 'ER_DUP_ENTRY') { const repetido = new Error('Operação repetida'); repetido.repetido = true; throw repetido; }
                    throw e;
                }
                const id = await fn(c);
                await c.execute('UPDATE operacoes_nexus SET entidade_id=? WHERE chave=?',[id,chave]);
                return id;
            });
            return { id, repetido:false };
        } catch (e) {
            if (!e.repetido) throw e;
            const [linhas] = await pool.execute('SELECT tipo,hash_operacao,entidade_id FROM operacoes_nexus WHERE chave=?',[chave]);
            const r = linhas[0];
            if (!r || r.tipo !== tipo || r.hash_operacao !== hash || r.entidade_id == null) {
                throw new ErroComercial('Chave já usada para outra operação. Confira a lista antes de enviar novamente.',409);
            }
            return { id:r.entidade_id, repetido:true };
        }
    }

    // Agregados líquidos: o lançamento original permanece e o estorno compensa seu valor.
    const pagamentosLiquidos = `SELECT p.venda_id,SUM(p.valor-COALESCE(e.valor,0)) recebido,
        SUM(p.lucro_reconhecido-COALESCE(e.lucro_estornado,0)) lucro_reconhecido,
        SUM(COALESCE(e.valor,0)) estornado
        FROM pagamentos p LEFT JOIN estornos_pagamentos e ON e.pagamento_id=p.id GROUP BY p.venda_id`;
    const selectVendas = `SELECT v.id,v.cliente_id,c.nome AS cliente,v.tipo,v.status,v.subtotal,v.desconto,v.total,v.custo_total,
        DATE_FORMAT(v.vencimento,'%Y-%m-%d') AS vencimento,v.observacoes,v.criado_em,v.cancelado_em,
        COALESCE(p.recebido,0) AS recebido, COALESCE(p.lucro_reconhecido,0) AS lucro_reconhecido,
        COALESCE(p.estornado,0) AS estornado, cv.motivo AS motivo_cancelamento, cv.valor_estornado AS valor_cancelamento,
        CASE WHEN v.status='cancelada' THEN 0 ELSE v.total-COALESCE(p.recebido,0) END AS saldo_devedor,
        CASE WHEN v.status='cancelada' THEN 'cancelada'
             WHEN COALESCE(p.recebido,0)>=v.total THEN 'paga'
             WHEN v.vencimento<CURDATE() THEN 'atrasada'
             WHEN COALESCE(p.recebido,0)>0 THEN 'parcial'
             ELSE 'aberta' END AS situacao
        FROM vendas v LEFT JOIN clientes c ON c.id=v.cliente_id
        LEFT JOIN (${pagamentosLiquidos}) p ON p.venda_id=v.id
        LEFT JOIN cancelamentos_venda cv ON cv.venda_id=v.id`;

    async function listarClientes() {
        const [linhas] = await pool.query(`SELECT c.id,c.nome,c.telefone,c.email,c.endereco,c.observacoes,c.criado_em,
            COALESCE(t.total_compras,0) AS total_compras, COALESCE(t.saldo_devedor,0) AS saldo_devedor
            FROM clientes c LEFT JOIN (
                SELECT v.cliente_id,COUNT(*) total_compras,SUM(v.total-COALESCE(p.recebido,0)) saldo_devedor
                FROM vendas v LEFT JOIN (${pagamentosLiquidos}) p ON p.venda_id=v.id
                WHERE v.status='ativa' AND v.cliente_id IS NOT NULL GROUP BY v.cliente_id
            ) t ON t.cliente_id=c.id ORDER BY c.nome,c.id`);
        return linhas;
    }
    async function criarCliente(p,chave) {
        return operacao(chave,'cliente',p,async c => {
            const [r] = await c.execute('INSERT INTO clientes (nome,telefone,email,endereco,observacoes) VALUES (?,?,?,?,?)',[p.nome,p.telefone,p.email,p.endereco,p.observacoes]);
            return r.insertId;
        });
    }
    async function editarCliente(id,p) {
        // A leitura confirma existencia mesmo se todos os dados enviados forem iguais.
        return transacao(async c => {
            const [linhas] = await c.execute('SELECT id FROM clientes WHERE id=? FOR UPDATE',[id]);
            if (!linhas.length) throw new ErroComercial('Cliente não encontrado.',404);
            await c.execute('UPDATE clientes SET nome=?,telefone=?,email=?,endereco=?,observacoes=? WHERE id=?',[p.nome,p.telefone,p.email,p.endereco,p.observacoes,id]);
        });
    }
    async function listarVendas(clienteId = null) {
        const where = clienteId == null ? '' : ' WHERE v.cliente_id=?';
        const [linhas] = await pool.execute(selectVendas+where+' ORDER BY v.id DESC',clienteId == null ? [] : [clienteId]);
        return linhas;
    }
    async function historicoCliente(id) {
        const [linhas] = await pool.execute('SELECT id FROM clientes WHERE id=?',[id]);
        if (!linhas.length) throw new ErroComercial('Cliente não encontrado.',404);
        return listarVendas(id);
    }
    async function detalheVenda(id) {
        const [linhas] = await pool.execute(selectVendas+' WHERE v.id=?',[id]);
        if (!linhas.length) throw new ErroComercial('Venda não encontrada.',404);
        const [itens] = await pool.execute('SELECT produto_id,nome_produto,quantidade,preco_unitario,custo_unitario FROM itens_venda WHERE venda_id=? ORDER BY id',[id]);
        const [pagamentos] = await pool.execute(`SELECT p.id,p.valor,p.forma,p.lucro_reconhecido,p.criado_em,
            e.id AS estorno_id,e.valor AS valor_estornado,e.lucro_estornado,e.motivo AS motivo_estorno,
            e.criado_em AS estornado_em,u.nome AS usuario_estorno
            FROM pagamentos p LEFT JOIN estornos_pagamentos e ON e.pagamento_id=p.id
            LEFT JOIN usuarios u ON u.id=e.usuario_id WHERE p.venda_id=? ORDER BY p.id DESC`,[id]);
        return { venda:linhas[0], itens, pagamentos };
    }
    async function bloquearProduto(c,id) {
        const [linhas] = await c.execute('SELECT id,nome,quantidade,preco_custo,ativo FROM produtos WHERE id=? FOR UPDATE',[id]);
        if (!linhas.length) throw new ErroComercial('Produto não encontrado.',404);
        return linhas[0];
    }
    async function movimento(c,produtoId,usuarioId,tipo,q,antes,depois,motivo) {
        await c.execute(`INSERT INTO movimentacoes_estoque
          (produto_id,usuario_id,tipo,quantidade,quantidade_anterior,quantidade_posterior,motivo)
          VALUES (?,?,?,?,?,?,?)`,[produtoId,usuarioId,tipo,q,antes,depois,motivo]);
    }
    async function inserirPagamento(c,vendaId,usuarioId,valor,forma,lucro) {
        const [r] = await c.execute(`INSERT INTO pagamentos (venda_id,usuario_id,valor,forma,lucro_reconhecido)
            VALUES (?,?,?,?,?)`,[vendaId,usuarioId,decimal(valor),forma,decimal(lucro)]);
        return r.insertId;
    }
    async function criarVenda(p,chave,usuarioId) {
        return operacao(chave,'venda',p,async c => {
            if (p.cliente_id) {
                const [clientes] = await c.execute('SELECT id FROM clientes WHERE id=? FOR UPDATE',[p.cliente_id]);
                if (!clientes.length) throw new ErroComercial('Cliente não encontrado.',404);
            }
            const itens = [];
            let custoTotal = 0;
            // Itens vieram ordenados por id para bloquear produtos na mesma ordem.
            for (const item of p.itens) {
                const produto = await bloquearProduto(c,item.produto_id);
                const antes = Number(produto.quantidade);
                if (!Number(produto.ativo) || antes < item.quantidade) throw new ErroComercial('Estoque insuficiente ou produto arquivado: '+produto.nome+'.',409);
                const custo = centavos(produto.preco_custo,'Custo do produto');
                custoTotal = valorLimitado(custoTotal + produtoValor(custo,item.quantidade));
                itens.push({...item,nome:produto.nome,antes,custo});
            }
            const [r] = await c.execute(`INSERT INTO vendas
              (cliente_id,usuario_id,tipo,subtotal,desconto,total,custo_total,vencimento,observacoes)
              VALUES (?,?,?,?,?,?,?,?,?)`,[p.cliente_id,usuarioId,p.tipo,decimal(p.subtotal),decimal(p.desconto),decimal(p.total),decimal(custoTotal),p.vencimento,p.observacoes]);
            const id = r.insertId;
            for (const i of itens) {
                await c.execute(`INSERT INTO itens_venda (venda_id,produto_id,nome_produto,quantidade,preco_unitario,custo_unitario)
                    VALUES (?,?,?,?,?,?)`,[id,i.produto_id,i.nome,i.quantidade,decimal(i.preco),decimal(i.custo)]);
                const depois = i.antes-i.quantidade;
                await c.execute('UPDATE produtos SET quantidade=? WHERE id=?',[depois,i.produto_id]);
                await movimento(c,i.produto_id,usuarioId,'saida',i.quantidade,i.antes,depois,'Venda #'+id);
            }
            if (p.entrada > 0) await inserirPagamento(c,id,usuarioId,p.entrada,p.forma,calcularPagamento(p.total,custoTotal,0,p.entrada));
            return id;
        });
    }
    async function bloquearVenda(c,id) {
        const [linhas] = await c.execute('SELECT id,tipo,status,total,custo_total FROM vendas WHERE id=? FOR UPDATE',[id]);
        if (!linhas.length) throw new ErroComercial('Venda não encontrada.',404);
        return linhas[0];
    }
    // A venda é bloqueada antes de consultar recebimentos, em todas as mutações.
    async function pagamentosAtivos(c,id) {
        const [linhas] = await c.execute(`SELECT p.id,p.valor,e.id AS estorno_id FROM pagamentos p
            LEFT JOIN estornos_pagamentos e ON e.pagamento_id=p.id
            WHERE p.venda_id=? ORDER BY p.id FOR UPDATE`,[id]);
        return linhas.filter(p=>p.estorno_id==null);
    }
    function somarPagamentos(linhas) {
        return linhas.reduce((s,p)=>valorLimitado(s+centavos(p.valor)),0);
    }
    async function valorRecebido(c,id) {
        return somarPagamentos(await pagamentosAtivos(c,id));
    }
    async function inserirEstorno(c,pagamentoId,usuarioId,valor,lucro,origem,motivo) {
        const [r]=await c.execute(`INSERT INTO estornos_pagamentos
            (pagamento_id,usuario_id,valor,lucro_estornado,origem,motivo) VALUES (?,?,?,?,?,?)`,
            [pagamentoId,usuarioId,decimal(valor),decimal(lucro),origem,motivo]);
        return r.insertId;
    }
    async function estornarPagamento(id,pagamentoId,p,usuarioId) {
        return transacao(async c=>{
            const v=await bloquearVenda(c,id);
            if (v.status!=='ativa'||v.tipo!=='fiado') throw new ErroComercial('Estorno isolado só é permitido em fiados ativos. Para venda à vista, use cancelamento integral.',409);
            const ativos=await pagamentosAtivos(c,id);
            const alvo=ativos.find(x=>Number(x.id)===pagamentoId);
            if(!alvo) throw new ErroComercial('Pagamento não pertence à venda ou já foi estornado.',409);
            const recebido=somarPagamentos(ativos),valor=centavos(alvo.valor);
            const lucro=lucroParaEstornar(centavos(v.total),centavos(v.custo_total),recebido,valor);
            return inserirEstorno(c,pagamentoId,usuarioId,valor,lucro,'isolado',p.motivo);
        });
    }
    async function pagar(id,p,chave,usuarioId) {
        return operacao(chave,'pagamento',{venda_id:id,...p},async c => {
            const v = await bloquearVenda(c,id);
            if (v.status!=='ativa' || v.tipo!=='fiado') throw new ErroComercial('Esta venda não aceita recebimentos de fiado.',409);
            const total = centavos(v.total);
            const custo = centavos(v.custo_total);
            const pago = await valorRecebido(c,id);
            const lucro = calcularPagamento(total,custo,pago,p.valor);
            return inserirPagamento(c,id,usuarioId,p.valor,p.forma,lucro);
        });
    }
    async function cancelar(id,p,usuarioId) {
        return transacao(async c => {
            const v = await bloquearVenda(c,id);
            if (v.status==='cancelada') throw new ErroComercial('Venda já cancelada. Nenhum novo movimento foi realizado.',409);
            const ativos=await pagamentosAtivos(c,id);
            let recebido=somarPagamentos(ativos);
            const valorEstornado=recebido;
            if(p.valor_confirmado!==recebido) throw new ErroComercial('O valor recebido mudou. Atualize os detalhes e confirme o novo valor.',409);
            const total=centavos(v.total),custo=centavos(v.custo_total);
            const [itens] = await c.execute('SELECT produto_id,quantidade FROM itens_venda WHERE venda_id=? ORDER BY produto_id FOR UPDATE',[id]);
            if (!itens.length) throw new ErroComercial('Venda sem itens: revise o cadastro antes de cancelar.',409);
            for (const i of itens) {
                const produto=await bloquearProduto(c,i.produto_id);
                const antes=Number(produto.quantidade),q=Number(i.quantidade),depois=antes+q;
                if (depois>MAX_ESTOQUE) throw new ErroComercial('Limite de estoque excedido ao cancelar.',409);
                await c.execute('UPDATE produtos SET quantidade=?,ativo=TRUE WHERE id=?',[depois,i.produto_id]);
                await movimento(c,i.produto_id,usuarioId,'entrada',q,antes,depois,'Cancelamento da venda #'+id);
            }
            for(const pagamento of ativos) {
                const valor=centavos(pagamento.valor);
                const lucro=lucroParaEstornar(total,custo,recebido,valor);
                await inserirEstorno(c,pagamento.id,usuarioId,valor,lucro,'cancelamento',p.motivo);
                recebido-=valor;
            }
            await c.execute('INSERT INTO cancelamentos_venda (venda_id,usuario_id,valor_estornado,motivo) VALUES (?,?,?,?)',[id,usuarioId,decimal(valorEstornado),p.motivo]);
            await c.execute("UPDATE vendas SET status='cancelada',cancelado_em=NOW() WHERE id=?",[id]);
        });
    }

    function tabelaFinanceira(tipo) {
        if (tipo==='receita') return { tabela:'receitas', campoData:'data_receita', estornos:'estornos_receitas', fk:'receita_id' };
        if (tipo==='despesa') return { tabela:'despesas', campoData:'data_despesa', estornos:'estornos_despesas', fk:'despesa_id' };
        throw new ErroComercial('Tipo de lançamento inválido.');
    }
    async function listarLancamentos(tipo) {
        const {tabela,campoData,estornos,fk}=tabelaFinanceira(tipo);
        const [linhas]=await pool.query(`SELECT l.id,l.descricao,l.categoria,l.valor,DATE_FORMAT(l.${campoData},'%Y-%m-%d') AS data,l.observacoes,
            e.id AS estorno_id,e.valor AS valor_estornado,e.motivo AS motivo_estorno,e.criado_em AS estornado_em,u.nome AS usuario_estorno
            FROM ${tabela} l LEFT JOIN ${estornos} e ON e.${fk}=l.id LEFT JOIN usuarios u ON u.id=e.usuario_id
            ORDER BY l.${campoData} DESC,l.id DESC`);
        return linhas;
    }
    async function estornarLancamento(tipo,id,p,usuarioId) {
        const {tabela,campoData,estornos,fk}=tabelaFinanceira(tipo);
        return transacao(async c=>{
            const [linhas]=await c.execute(`SELECT id,valor,(${campoData}<=CURDATE()) AS realizado FROM ${tabela} WHERE id=? FOR UPDATE`,[id]);
            if(!linhas.length) throw new ErroComercial('Lançamento não encontrado.',404);
            if(!Number(linhas[0].realizado)) throw new ErroComercial('Lançamento futuro não pode ser estornado desta forma.',409);
            const [existentes]=await c.execute(`SELECT id FROM ${estornos} WHERE ${fk}=? FOR UPDATE`,[id]);
            if(existentes.length) throw new ErroComercial('Lançamento já estornado.',409);
            const valor=centavos(linhas[0].valor);
            const [r]=await c.execute(`INSERT INTO ${estornos} (${fk},usuario_id,valor,motivo) VALUES (?,?,?,?)`,
                [id,usuarioId,decimal(valor),p.motivo]);
            return r.insertId;
        });
    }
    async function criarLancamento(tipo,p,chave) {
        const {tabela,campoData}=tabelaFinanceira(tipo);
        return operacao(chave,tipo,p,async c => {
            const [h]=await c.query("SELECT DATE_FORMAT(CURDATE(),'%Y-%m-%d') AS hoje");
            if (p.data>h[0].hoje) throw new ErroComercial('Registre apenas dinheiro já recebido ou pago; data futura não permitida.');
            const [r]=await c.execute(`INSERT INTO ${tabela} (descricao,categoria,valor,${campoData},observacoes) VALUES (?,?,?,?,?)`,[p.descricao,p.categoria,decimal(p.valor),p.data,p.observacoes]);
            return r.insertId;
        });
    }
    return { listarClientes,criarCliente,editarCliente,historicoCliente,listarVendas,detalheVenda,criarVenda,pagar,cancelar,estornarPagamento,listarLancamentos,criarLancamento,estornarLancamento };
}
module.exports = { criarRepositorio };
