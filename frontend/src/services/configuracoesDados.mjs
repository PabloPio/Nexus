export const paginasIniciais=['Dashboard','Estoque','Vendas','Clientes','Contas a receber'];
export const configPadrao=()=>({
  empresa:{nome:'',razao_social:'',email:'',telefone:'',endereco:'',versao:1},
  preferencias:{pagina_inicial:'Dashboard',densidade:'normal',notificacoes_automaticas:true}
});
export function normalizarConfiguracao(d){
  const padrao=configPadrao();
  const p=d?.preferencias||{};
  return {
    empresa:{...padrao.empresa,...d?.empresa},
    preferencias:{
      pagina_inicial:paginasIniciais.includes(p.pagina_inicial)?p.pagina_inicial:padrao.preferencias.pagina_inicial,
      densidade:p.densidade==='compacta'?'compacta':'normal',
      notificacoes_automaticas:typeof p.notificacoes_automaticas==='boolean'?p.notificacoes_automaticas:true
    }
  };
}
export const nomeEmpresa=empresa=>String(empresa?.nome||'').trim()||String(empresa?.razao_social||'').trim();
export function resumoEmpresa(empresa,resumo){
  const nome=nomeEmpresa(empresa);
  return nome?{...resumo,linhas:[['Empresa',nome],...resumo.linhas]}:resumo;
}
