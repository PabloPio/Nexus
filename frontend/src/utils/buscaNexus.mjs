export const normalizar=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
export function buscarNexus(termo,produtos=[],clientes=[],vendas=[]){
  const q=normalizar(termo);
  if(q.length<2)return [];
  const corresponde=valores=>normalizar(valores.join(' ')).includes(q);
  const itens=[];
  for(const p of produtos){
    if(Number(p.ativo)&&corresponde([p.nome,p.categoria,p.descricao]))itens.push({id:'p'+p.id,titulo:p.nome,descricao:'Produto · '+p.quantidade+' un.',pagina:'Estoque',termo:p.nome});
  }
  for(const c of clientes){
    if(corresponde([c.nome,c.email,c.telefone,c.endereco]))itens.push({id:'c'+c.id,titulo:c.nome,descricao:'Cliente',pagina:'Clientes',termo:c.nome});
  }
  for(const v of vendas){
    if(corresponde(['#'+v.id,v.cliente,v.tipo,v.situacao])){
      const fiado=v.tipo==='fiado'&&v.status==='ativa'&&Number(v.saldo_devedor)>0;
      itens.push({id:'v'+v.id,titulo:'Venda #'+v.id+(v.cliente?' · '+v.cliente:''),descricao:fiado?'Fiado em aberto':'Venda',pagina:fiado?'Contas a receber':'Vendas',termo:'#'+v.id});
    }
  }
  return itens.slice(0,12);
}
