const test=require('node:test');
const assert=require('node:assert/strict');
const {estornoValido,lucroParaEstornar}=require('../src/utils/estornos');
const {criarRepositorio}=require('../src/models/comercialRepositorio');
const {pagamentoValido}=require('../src/utils/comercial');
const motivo='Correção de teste';
const CHAVE='12345678-1234-1234-1234-123456789abc';
function banco({tipo='fiado',status='ativa',pagamentos=[],existente=false,realizado=1,erro=false}={}){
    const log=[];
    const c={
        async beginTransaction(){log.push(['begin']);},
        async commit(){log.push(['commit']);},
        async rollback(){log.push(['rollback']);},
        release(){log.push(['release']);},
        async execute(sql,params){
            log.push([sql,params]);
            if(sql.startsWith('SELECT id,tipo,status'))return [[{id:7,tipo,status,total:'1300.00',custo_total:'850.00'}]];
            if(sql.startsWith('SELECT p.id,p.valor,e.id AS estorno_id'))return [pagamentos];
            if(sql.startsWith('SELECT produto_id,quantidade FROM itens_venda'))return [[{produto_id:1,quantidade:1}]];
            if(sql.startsWith('SELECT id,nome,quantidade'))return [[{id:1,nome:'PS4',quantidade:0,ativo:1,preco_custo:'850.00'}]];
            if(sql.startsWith('SELECT id,valor,('))return [[{id:4,valor:'100.00',realizado}]];
            if(sql.startsWith('SELECT id FROM estornos_'))return [existente?[{id:1}]:[]];
            if(sql.startsWith('INSERT INTO estornos_pagamentos')&&erro)throw new Error('Falha simulada');
            return [{insertId:9,affectedRows:1}];
        }
    };
    return {repo:criarRepositorio({getConnection:async()=>c}),log};
}
const buscar=(l,s)=>l.find(([sql])=>sql.startsWith(s));
const todos=(l,s)=>l.filter(([sql])=>sql.startsWith(s));
const pag=(id,valor,estorno_id=null)=>({id,valor,estorno_id});
test('estorno exige motivo e confirmação; cancelamento também confirma estoque e valor',()=>{
    assert.throws(()=>estornoValido({motivo}),/Confirme/);
    assert.throws(()=>estornoValido({motivo:'abc',confirmado:true}),/cinco/);
    assert.throws(()=>estornoValido({motivo,confirmado:true},true),/produtos/);
    assert.throws(()=>estornoValido({motivo,confirmado:true,estoque_confirmado:true},true));
    assert.deepEqual(estornoValido({motivo,confirmado:true,estoque_confirmado:true,valor_confirmado:'500.00'},true),{motivo,valor_confirmado:50000});
});
test('estorno proporcional em centavos, inclusive prejuízo, fecha margem',()=>{
    assert.equal(lucroParaEstornar(130000,85000,50000,50000),17308);
    assert.equal(lucroParaEstornar(130000,85000,130000,50000),17308);
    assert.equal(lucroParaEstornar(100,150,100,100),-50);
    assert.equal(lucroParaEstornar(3,2,3,1)+lucroParaEstornar(3,2,2,1)+lucroParaEstornar(3,2,1,1),1);
    assert.throws(()=>lucroParaEstornar(100,0,30,31),/incompatível/);
});
test('estorno de fiado reabre dívida sem modificar estoque',async()=>{
    const {repo,log}=banco({pagamentos:[pag(8,'500.00')]});
    await repo.estornarPagamento(7,8,{motivo},2);
    assert.deepEqual(buscar(log,'INSERT INTO estornos_pagamentos')[1],[8,2,'500.00','173.08','isolado',motivo]);
    assert.equal(buscar(log,'UPDATE produtos'),undefined);
    assert.deepEqual(log.slice(-2),[['commit'],['release']]);
});
test('estorno duplicado, de venda cancelada ou à vista é rejeitado',async()=>{
    for(const op of [{pagamentos:[pag(8,'500.00',1)]},{status:'cancelada'},{tipo:'avista'}]){
        const {repo,log}=banco(op);
        await assert.rejects(repo.estornarPagamento(7,8,{motivo},2));
        assert.equal(buscar(log,'INSERT INTO estornos_pagamentos'),undefined);
        assert.deepEqual(log.slice(-2),[['rollback'],['release']]);
    }
});
test('novo recebimento considera apenas pagamentos não estornados',async()=>{
    const {repo,log}=banco({pagamentos:[pag(8,'500.00',1)]});
    await repo.pagar(7,pagamentoValido({valor:'1300',forma:'pix'}),CHAVE,2);
    assert.deepEqual(buscar(log,'INSERT INTO pagamentos')[1],[7,2,'1300.00','pix','450.00']);
});
test('cancelamento estorna apenas recebimentos ativos e devolve estoque uma vez',async()=>{
    const {repo,log}=banco({pagamentos:[pag(3,'500.00',1),pag(8,'500.00'),pag(9,'800.00')]});
    await repo.cancelar(7,{motivo,valor_confirmado:130000},2);
    assert.deepEqual(buscar(log,'UPDATE produtos')[1],[1,1]);
    assert.equal(todos(log,'UPDATE produtos').length,1);
    const e=todos(log,'INSERT INTO estornos_pagamentos').map(x=>x[1]);
    assert.deepEqual(e,[[8,2,'500.00','173.08','cancelamento',motivo],[9,2,'800.00','276.92','cancelamento',motivo]]);
    assert.deepEqual(buscar(log,'INSERT INTO cancelamentos_venda')[1],[7,2,'1300.00',motivo]);
    assert.deepEqual(log.slice(-2),[['commit'],['release']]);
});
test('cancelamento repetido ou valor desatualizado não devolve estoque',async()=>{
    for(const op of [{status:'cancelada'},{pagamentos:[pag(8,'500.00')]}]){
        const {repo,log}=banco(op);
        await assert.rejects(repo.cancelar(7,{motivo,valor_confirmado:0},2));
        assert.equal(buscar(log,'UPDATE produtos'),undefined);
    }
});
test('falha no estorno durante cancelamento pede rollback de toda a transação',async()=>{
    const {repo,log}=banco({erro:true,pagamentos:[pag(8,'500.00')]});
    await assert.rejects(repo.cancelar(7,{motivo,valor_confirmado:50000},2),/simulada/);
    assert.ok(buscar(log,'UPDATE produtos'));
    assert.equal(buscar(log,'INSERT INTO cancelamentos_venda'),undefined);
    assert.deepEqual(log.slice(-2),[['rollback'],['release']]);
});
test('receitas e despesas registram estornos integrais independentes',async()=>{
    for(const tipo of ['receita','despesa']){
        const {repo,log}=banco();
        await repo.estornarLancamento(tipo,4,{motivo},2);
        assert.deepEqual(buscar(log,'INSERT INTO estornos_'+tipo+'s')[1],[4,2,'100.00',motivo]);
        assert.deepEqual(log.slice(-2),[['commit'],['release']]);
    }
});
test('lançamento duplicado ou futuro não recebe novo estorno',async()=>{
    for(const op of [{existente:true},{realizado:0}]){
        const {repo,log}=banco(op);
        await assert.rejects(repo.estornarLancamento('receita',4,{motivo},2));
        assert.equal(buscar(log,'INSERT INTO estornos_receitas'),undefined);
        assert.deepEqual(log.slice(-2),[['rollback'],['release']]);
    }
});
