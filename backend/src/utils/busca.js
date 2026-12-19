const {ErroComercial}=require('./comercial');
function validarTermo(valor){
  if(typeof valor!=='string')throw new ErroComercial('Informe um termo de pesquisa.');
  const termo=valor.trim();
  if(termo.length<2||termo.length>80||/[\x00-\x1f\x7f]/.test(termo))throw new ErroComercial('A pesquisa deve ter de 2 a 80 caracteres.');
  return termo;
}
const escaparLike=termo=>'%'+termo.replace(/[!%_]/g,c=>'!'+c)+'%';
function idVenda(termo){
  if(!/^#\d+$/.test(termo))return null;
  const id=Number(termo.slice(1));
  return Number.isSafeInteger(id)&&id>0&&id<=2147483647?id:0;
}
function resultados(produtos,clientes,vendas){
  const grupos=[
    produtos.map(p=>({id:'p'+p.id,titulo:p.nome,descricao:'Produto · '+p.quantidade+' un.',pagina:'Estoque',termo:p.nome})),
    clientes.map(c=>({id:'c'+c.id,titulo:c.nome,descricao:'Cliente',pagina:'Clientes',termo:c.nome})),
    vendas.map(v=>{const fiado=v.tipo==='fiado'&&v.status==='ativa'&&Number(v.saldo_devedor)>0;return {id:'v'+v.id,titulo:'Venda #'+v.id+(v.cliente?' · '+v.cliente:''),descricao:fiado?'Fiado em aberto':'Venda',pagina:fiado?'Contas a receber':'Vendas',termo:'#'+v.id};})
  ];
  const saida=[];
  // Intercala categorias, sem esconder vendas quando há muitos produtos.
  for(let i=0;saida.length<12&&grupos.some(g=>i<g.length);i++){
    for(const g of grupos)if(g[i]&&saida.length<12)saida.push(g[i]);
  }
  return saida;
}
module.exports={validarTermo,escaparLike,idVenda,resultados};
