const test = require('node:test');
const assert = require('node:assert/strict');
const {
    centavos,decimal,data,clienteValido,vendaValida,pagamentoValido,lancamentoValido,
    lucroAcumulado,calcularPagamento,hashOperacao
} = require('../src/utils/comercial');
const { criarRepositorio } = require('../src/models/comercialRepositorio');

const CHAVE='12345678-1234-1234-1234-123456789abc';
const base={tipo:'avista',forma:'pix',itens:[{produto_id:1,quantidade:1,preco_unitario:'1300.00'}],desconto:'0'};
const vendaFiado={...base,tipo:'fiado',cliente_id:3,vencimento:'2026-12-30',entrada:'0'};
test('valores exatos em centavos e limites',()=>{
    assert.equal(centavos('850,05'),85005);
    assert.equal(decimal(85005),'850.05');
    assert.equal(decimal(-125),'-1.25');
    for(const v of ['-2','0.001','1e3','10000000000',''])assert.throws(()=>centavos(v));
});
test('valida datas e clientes',()=>{
    assert.throws(()=>data('2026-02-30','Data'));
    assert.equal(data('2028-02-29','Data'),'2028-02-29');
    assert.throws(()=>clienteValido({nome:'  '}));
    assert.throws(()=>clienteValido({nome:'Ana',email:'invalido'}));
    assert.equal(clienteValido({nome:' Ana '}).nome,'Ana');
});
test('venda à vista recebe total líquido; fiado exige cliente, vencimento e entrada menor',()=>{
    const r=vendaValida({...base,desconto:'50'});
    assert.equal(r.total,125000);assert.equal(r.entrada,125000);
    const f=vendaValida(vendaFiado);
    assert.equal(f.entrada,0);assert.equal(f.forma,null);
    assert.throws(()=>vendaValida({...vendaFiado,cliente_id:null}));
    assert.throws(()=>vendaValida({...vendaFiado,vencimento:''}));
    assert.throws(()=>vendaValida({...vendaFiado,entrada:'1300'}));
    assert.throws(()=>vendaValida({...base,desconto:'1300'}));
    assert.throws(()=>vendaValida({...base,itens:[base.itens[0],base.itens[0]]}));
});
test('arredondamento proporcional fecha lucro exatamente na quitação',()=>{
    const primeira=calcularPagamento(130000,85000,0,50000);
    const segunda=calcularPagamento(130000,85000,50000,80000);
    assert.equal(primeira,17308);assert.equal(segunda,27692);
    assert.equal(primeira+segunda,45000);
    assert.equal(lucroAcumulado(100,150,100),-50);
    assert.equal(calcularPagamento(3,2,0,1)+calcularPagamento(3,2,1,1)+calcularPagamento(3,2,2,1),1);
    assert.throws(()=>calcularPagamento(130000,85000,50000,80001),/saldo/);
});
test('categorias financeiras e pagamentos válidos',()=>{
    assert.equal(lancamentoValido({descricao:'Compra',categoria:'Compra de estoque',valor:'850',data:'2026-12-19'},'despesa').valor,85000);
    assert.throws(()=>lancamentoValido({descricao:'Compra',categoria:'Aporte',valor:'850',data:'2026-12-19'},'despesa'));
    assert.throws(()=>pagamentoValido({valor:0,forma:'pix'}));
    assert.throws(()=>pagamentoValido({valor:10,forma:'invalido'}));
});
function banco({estoque=1,ativo=1,recebido=[],status='ativa',duplicado=null,falharMovimento=false}={}){
    const log=[];
    const c={
        async beginTransaction(){log.push(['begin']);},
        async commit(){log.push(['commit']);},
        async rollback(){log.push(['rollback']);},
        release(){log.push(['release']);},
        async query(sql){log.push([sql]);return [[{hoje:'2026-12-19'}]];},
        async execute(sql,p){
            log.push([sql,p]);
            if(sql.startsWith('INSERT INTO operacoes_nexus')&&duplicado){const e=new Error('duplicate');e.code='ER_DUP_ENTRY';throw e;}
            if(sql.startsWith('SELECT id FROM clientes'))return [[{id:3}]];
            if(sql.startsWith('SELECT id,nome,quantidade'))return [[{id:1,nome:'PS4',quantidade:estoque,preco_custo:'850.00',ativo}]];
            if(sql.startsWith('SELECT id,tipo,status'))return [[{id:7,tipo:'fiado',status,total:'1300.00',custo_total:'850.00'}]];
            if(sql.startsWith('SELECT p.id,p.valor,e.id AS estorno_id'))return [recebido.map((valor,i)=>({id:i+1,valor,estorno_id:null}))];
            if(sql.startsWith('SELECT produto_id,quantidade FROM itens_venda'))return [[{produto_id:1,quantidade:1}]];
            if(sql.includes('INSERT INTO movimentacoes_estoque')&&falharMovimento)throw new Error('Falha simulada no histórico');
            if(sql.includes('INSERT INTO vendas'))return [{insertId:7}];
            if(sql.includes('INSERT INTO pagamentos'))return [{insertId:9}];
            if(sql.includes('INSERT INTO receitas'))return [{insertId:11}];
            return [{affectedRows:1,insertId:3}];
        }
    };
    const pool={getConnection:async()=>c,execute:async(sql,p)=>{log.push([sql,p]);return [[duplicado]];}};
    return {repo:criarRepositorio(pool),log};
}
const encontrou=(log,texto)=>log.find(([sql])=>sql.includes(texto));
test('venda à vista grava baixa, histórico e recebimento na mesma transação',async()=>{
    const {repo,log}=banco();
    const r=await repo.criarVenda(vendaValida(base),CHAVE,2);
    assert.equal(r.id,7);
    assert.deepEqual(encontrou(log,'UPDATE produtos SET quantidade=')[1],[0,1]);
    assert.deepEqual(encontrou(log,'INSERT INTO pagamentos')[1],[7,2,'1300.00','pix','450.00']);
    assert.ok(encontrou(log,'INSERT INTO movimentacoes_estoque'));
    assert.deepEqual(log.slice(-2),[['commit'],['release']]);
});
test('fiado sem entrada baixa estoque sem registrar pagamentos',async()=>{
    const {repo,log}=banco();
    await repo.criarVenda(vendaValida(vendaFiado),CHAVE,2);
    assert.ok(encontrou(log,'UPDATE produtos'));
    assert.equal(encontrou(log,'INSERT INTO pagamentos'),undefined);
});
test('estoque insuficiente impede gravação; erro no histórico reverte transação',async()=>{
    const a=banco({estoque:0});
    await assert.rejects(a.repo.criarVenda(vendaValida(base),CHAVE,2),/insuficiente/);
    assert.equal(encontrou(a.log,'INSERT INTO vendas'),undefined);
    assert.deepEqual(a.log.slice(-2),[['rollback'],['release']]);
    const b=banco({falharMovimento:true});
    await assert.rejects(b.repo.criarVenda(vendaValida(base),CHAVE,2),/simulada/);
    assert.deepEqual(b.log.slice(-2),[['rollback'],['release']]);
    assert.equal(encontrou(b.log,'INSERT INTO pagamentos'),undefined);
});
test('reenvio com a mesma chave e dados não grava outra venda',async()=>{
    const p=vendaValida(base);
    const {repo,log}=banco({duplicado:{tipo:'venda',hash_operacao:hashOperacao(p),entidade_id:7}});
    const r=await repo.criarVenda(p,CHAVE,2);
    assert.deepEqual(r,{id:7,repetido:true});
    assert.equal(encontrou(log,'UPDATE produtos'),undefined);
    const b=banco({duplicado:{tipo:'venda',hash_operacao:'distinto',entidade_id:7}});
    await assert.rejects(b.repo.criarVenda(p,CHAVE,2),/Chave já usada/);
});
test('pagamento parcial registra lucro proporcional e não movimenta estoque',async()=>{
    const {repo,log}=banco();
    await repo.pagar(7,pagamentoValido({valor:'500',forma:'pix'}),CHAVE,2);
    assert.deepEqual(encontrou(log,'INSERT INTO pagamentos')[1],[7,2,'500.00','pix','173.08']);
    assert.equal(encontrou(log,'UPDATE produtos'),undefined);
});
test('pagamento acima do saldo rejeitado após consultar recebimentos',async()=>{
    const {repo,log}=banco({recebido:['500.00']});
    await assert.rejects(repo.pagar(7,pagamentoValido({valor:'801',forma:'pix'}),CHAVE,2),/saldo devedor/);
    assert.equal(encontrou(log,'INSERT INTO pagamentos'),undefined);
    assert.deepEqual(log.slice(-2),[['rollback'],['release']]);
});
test('cancelamento devolve estoque; confirmação de valor desatualizada é bloqueada',async()=>{
    const a=banco({estoque:0,ativo:0});
    await a.repo.cancelar(7,{motivo:'Teste de cancelamento',valor_confirmado:0},2);
    assert.deepEqual(encontrou(a.log,'UPDATE produtos SET quantidade=')[1],[1,1]);
    assert.ok(encontrou(a.log,"UPDATE vendas SET status='cancelada'"));
    const b=banco({recebido:['100.00']});
    await assert.rejects(b.repo.cancelar(7,{motivo:'Teste de cancelamento',valor_confirmado:0},2),/valor recebido mudou/i);
    assert.equal(encontrou(b.log,'UPDATE produtos'),undefined);
});
test('lançamento manual impede data futura e não registra pagamentos de venda',async()=>{
    const p=lancamentoValido({descricao:'Abertura',categoria:'Aporte',valor:'1000',data:'2026-12-19'},'receita');
    const a=banco();
    const r=await a.repo.criarLancamento('receita',p,CHAVE);
    assert.equal(r.id,11);
    assert.equal(encontrou(a.log,'INSERT INTO pagamentos'),undefined);
    const b=banco();
    await assert.rejects(b.repo.criarLancamento('receita',{...p,data:'2026-12-20'},CHAVE),/futura/);
    assert.equal(encontrou(b.log,'INSERT INTO receitas'),undefined);
});
