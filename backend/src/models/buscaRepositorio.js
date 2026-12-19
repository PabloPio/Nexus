const {validarTermo,escaparLike,idVenda,resultados}=require('../utils/busca');
const comparacao=expressao=>"CONVERT("+expressao+" USING utf8mb4) COLLATE utf8mb4_0900_ai_ci LIKE ? ESCAPE '!'";
const produtosSql="SELECT id,nome,quantidade FROM produtos WHERE ativo=TRUE AND "+
  comparacao("CONCAT_WS(' ',nome,categoria,descricao)")+" ORDER BY nome,id LIMIT 12";
const clientesSql="SELECT id,nome FROM clientes WHERE "+
  comparacao("CONCAT_WS(' ',nome,email,telefone,endereco)")+" ORDER BY nome,id LIMIT 12";
const saldo="CASE WHEN v.status='cancelada' THEN 0 ELSE v.total-COALESCE(p.recebido,0) END";
const situacao="CASE WHEN v.status='cancelada' THEN 'cancelada' WHEN COALESCE(p.recebido,0)>=v.total THEN 'paga' WHEN v.vencimento<CURDATE() THEN 'atrasada' WHEN COALESCE(p.recebido,0)>0 THEN 'parcial' ELSE 'aberta' END";
const vendasBase=`SELECT v.id,c.nome AS cliente,v.tipo,v.status,${saldo} saldo_devedor
 FROM vendas v LEFT JOIN clientes c ON c.id=v.cliente_id
 LEFT JOIN (SELECT p.venda_id,SUM(p.valor-COALESCE(e.valor,0)) recebido
   FROM pagamentos p LEFT JOIN estornos_pagamentos e ON e.pagamento_id=p.id GROUP BY p.venda_id) p ON p.venda_id=v.id`;
const vendasSql=vendasBase+" WHERE "+comparacao("CONCAT_WS(' ',CONCAT('#',v.id),c.nome,v.tipo,"+situacao+")")+" ORDER BY v.id DESC LIMIT 12";
const vendaIdSql=vendasBase+" WHERE v.id=? LIMIT 1";
function criarRepositorioBusca(pool){
  return {async buscar(valor){
    const termo=validarTermo(valor),id=idVenda(termo);
    if(id!==null){
      if(id===0)return [];
      const [vendas]=await pool.execute(vendaIdSql,[id]);
      return resultados([],[],vendas);
    }
    const padrao=escaparLike(termo);
    const [[produtos],[clientes],[vendas]]=await Promise.all([
      pool.execute(produtosSql,[padrao]),pool.execute(clientesSql,[padrao]),pool.execute(vendasSql,[padrao])
    ]);
    return resultados(produtos,clientes,vendas);
  }};
}
module.exports={criarRepositorioBusca,produtosSql,clientesSql,vendasSql,vendaIdSql};
