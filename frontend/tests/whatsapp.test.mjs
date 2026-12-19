import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizarTelefoneBR,telefoneValido,montarLinkWhatsApp,criarMensagem,podeGerar,fiadoPendente,classificacaoVencimento,listarPendente,LIMITE_MENSAGEM} from '../src/services/whatsapp.mjs';
const cliente={id:3,nome:'Ana Maria',telefone:'(21) 99999-9999',email:'privado@example.com',endereco:'Endereço privado'};
const venda={id:1,cliente_id:3,cliente:'Ana Maria',tipo:'fiado',status:'ativa',total:'1300.00',recebido:'500.00',saldo_devedor:'800.00',vencimento:'2026-12-25',custo_total:'850.00',lucro_reconhecido:'173.08'};
const itens=[{nome_produto:'PS4 Slim 1TB',quantidade:1,preco_unitario:'1300.00',custo_unitario:'850.00'}];
const pagamentos=[{id:8,valor:'500.00',forma:'pix',criado_em:'2026-12-19T10:00:00',estorno_id:null,lucro_reconhecido:'173.08'}];
const detalhe={venda,itens,pagamentos};
test('normaliza telefone BR com DDD, +55 e formatos válidos sem duplicar código',()=>{
    for(const t of ['(21) 99999-9999','21999999999','55 21 99999-9999','+55 (21) 99999-9999','5521999999999']){
        assert.equal(normalizarTelefoneBR(t),'5521999999999');
    }
    assert.equal(normalizarTelefoneBR('(55) 99999-9999'),'5555999999999');
    assert.equal(normalizarTelefoneBR('(81) 3333-4444'),'558133334444');
});
test('recusa DDD ausente/inválido, dígito ausente, ramal, prefixo estrangeiro e texto malicioso',()=>{
    for(const t of [null,123,'','99999-9999','(00) 99999-9999','(21) 8888-8888','(21) 89999-9999','+1 212 555 0100','+55 2199999999','(21) 99999-9999 ramal 42','https://evil.test','021999999999','+21999999999']){
        assert.equal(telefoneValido(t),false,String(t));
        assert.throws(()=>normalizarTelefoneBR(t));
    }
});
test('link HTTPS oficial usa destinatário e texto codificado; não permite injeção de parâmetros',()=>{
    const m='Olá Ana! R$ 800,00 &? x=1\nPróxima linha';
    const u=new URL(montarLinkWhatsApp(cliente.telefone,m));
    assert.equal(u.origin,'https://wa.me');
    assert.equal(u.pathname,'/5521999999999');
    assert.equal(u.searchParams.get('text'),m);
    assert.deepEqual([...u.searchParams.keys()],['text']);
    assert.throws(()=>montarLinkWhatsApp(cliente.telefone,' '));
    assert.throws(()=>montarLinkWhatsApp(cliente.telefone,'x'.repeat(LIMITE_MENSAGEM+1)));
});
test('contato genérico não revela dívida, endereço ou email',()=>{
    const m=criarMensagem({tipo:'contato',cliente});
    assert.match(m,/Olá, Ana!/);assert.ok(!m.includes(cliente.email)&&!m.includes(cliente.endereco)&&!m.includes('800'));
});
test('cobrança e lembrete usam saldo líquido e vencimento em vez do total original',()=>{
    for(const tipo of ['cobranca','lembrete']){
        const m=criarMensagem({tipo,cliente,detalhe});
        assert.match(m,/800,00/);assert.match(m,/25\/12\/2026/);assert.match(m,/#1/);
        assert.ok(!m.includes('1.300,00')&&!m.includes('850,00')&&!m.includes('173,08'));
    }
});
test('bloqueia cobrança sem saldo, à vista, cancelada e venda de outro cliente',()=>{
    for(const v of [{...venda,saldo_devedor:0},{...venda,status:'cancelada'},{...venda,tipo:'avista'},{...venda,cliente_id:4}]){
        assert.throws(()=>criarMensagem({tipo:'cobranca',cliente,detalhe:{...detalhe,venda:v}}));
    }
    assert.throws(()=>podeGerar('contato',null));
});
test('resumo inclui itens, total, recebido e saldo; sem dados internos e sem alegação fiscal',()=>{
    const m=criarMensagem({tipo:'venda',cliente,detalhe});
    for(const s of ['PS4 Slim 1TB','1.300,00','500,00','800,00','não é documento fiscal'])assert.ok(m.includes(s),s);
    for(const s of ['850,00','173,08','privado@example.com','Endereço privado'])assert.ok(!m.includes(s),s);
});
test('resumo de venda grande limita itens para respeitar o comprimento',()=>{
    const d={...detalhe,itens:Array.from({length:30},()=>({nome_produto:'A'.repeat(150),quantidade:999999}))};
    const m=criarMensagem({tipo:'venda',cliente,detalhe:d});
    assert.match(m,/Mais 22 item/);assert.ok(m.length<=LIMITE_MENSAGEM);
});
test('mensagem de confirmação usa pagamento selecionado e saldo atual',()=>{
    const m=criarMensagem({tipo:'pagamento',cliente,detalhe,pagamentoId:8});
    for(const s of ['500,00','PIX','19/12/2026','800,00'])assert.ok(m.includes(s),s);
    assert.ok(!m.includes('173,08'));
});
test('bloqueia confirmação de pagamento estornado, inexistente, venda cancelada',()=>{
    assert.throws(()=>criarMensagem({tipo:'pagamento',cliente,detalhe:{...detalhe,pagamentos:[{...pagamentos[0],estorno_id:2}]},pagamentoId:8}),/estornado/);
    assert.throws(()=>criarMensagem({tipo:'pagamento',cliente,detalhe,pagamentoId:99}));
    assert.throws(()=>criarMensagem({tipo:'pagamento',cliente,detalhe:{...detalhe,venda:{...venda,status:'cancelada'}},pagamentoId:8}));
});
test('quitação deixa saldo zero na confirmação e impede cobrança',()=>{
    const d={...detalhe,venda:{...venda,recebido:'1300.00',saldo_devedor:'0.00',situacao:'paga'}};
    assert.equal(fiadoPendente(d.venda),false);
    assert.match(criarMensagem({tipo:'pagamento',cliente,detalhe:d,pagamentoId:8}),/Saldo restante desta venda: R\$\s0,00/);
    assert.throws(()=>criarMensagem({tipo:'lembrete',cliente,detalhe:d}));
});
test('classifica atraso, hoje, sete dias, prazo longo e ausência de data',()=>{
    const h='2026-12-19';
    assert.equal(classificacaoVencimento('2026-12-18',h),'atrasado');
    assert.equal(classificacaoVencimento(h,h),'hoje');
    assert.equal(classificacaoVencimento('2026-12-26',h),'proximos');
    assert.equal(classificacaoVencimento('2026-12-27',h),'futuro');
    assert.equal(classificacaoVencimento(null,h),'sem_data');
    assert.equal(classificacaoVencimento('2027-01-01','2026-12-31'),'proximos');
});
test('central lista exclusivamente fiados ativos com dívida, ordena prazo e une cliente pelo id',()=>{
    const vs=[venda,{...venda,id:2,vencimento:'2026-12-18'},{...venda,id:3,status:'cancelada'},{...venda,id:4,saldo_devedor:'0.00'},{...venda,id:5,tipo:'avista'},{...venda,id:6,cliente_id:4,vencimento:'2026-12-30'}];
    const r=listarPendente(vs,[cliente],'2026-12-19');
    assert.deepEqual(r.map(v=>v.id),[2,1,6]);
    assert.equal(r[1].contato.id,3);assert.equal(r[2].contato,undefined);
    assert.equal(r[0].prazo,'atrasado');
});
