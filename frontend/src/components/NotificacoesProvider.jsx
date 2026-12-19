import {createContext,useCallback,useContext,useEffect,useRef,useState} from 'react';
import {notificacoesApi as api} from '../services/notificacoesApi';
import {mensagemErro} from '../services/api';
import {deveSincronizar} from '../utils/sincronizacao.mjs';
const Contexto=createContext(null);
const vazio={notificacoes:[],total:0,nao_lidas:0,ativas:0,max_id:0};
export function NotificacoesProvider({children,automaticas=true}){
  const [dados,setDados]=useState(vazio),[ocupado,setOcupado]=useState(false),[erro,setErro]=useState(''),[revisao,setRevisao]=useState(0);
  const vivo=useRef(false),trava=useRef(false),ultima=useRef(null);
  const executar=useCallback(async tarefa=>{
    if(trava.current||!vivo.current)return false;
    trava.current=true;setOcupado(true);setErro('');
    try{
      const r=await tarefa();
      if(vivo.current){setDados(r);setRevisao(n=>n+1);}
      return true;
    }catch(e){if(vivo.current)setErro(mensagemErro(e));return false;}
    finally{trava.current=false;if(vivo.current)setOcupado(false);}
  },[]);
  const atualizar=useCallback(()=>{ultima.current=Date.now();return executar(api.sincronizar);},[executar]);
  const marcarLida=useCallback(id=>executar(async()=>{await api.marcarLida(id);return api.listar({limite:30});}),[executar]);
  const marcarTodas=useCallback(ateId=>ateId>0&&executar(async()=>{await api.marcarTodas(ateId);return api.listar({limite:30});}),[executar]);
  const consultar=useCallback(()=>executar(()=>api.listar({limite:30})),[executar]);
  useEffect(()=>{vivo.current=true;return()=>{vivo.current=false;};},[]);
  useEffect(()=>{
    if(!automaticas){consultar();return;}
    function verificar(){
      if(deveSincronizar({automaticas,visivel:document.visibilityState==='visible',
        online:navigator.onLine!==false,agora:Date.now(),ultima:ultima.current}))atualizar();
    }
    verificar();
    const timer=setInterval(verificar,45000);
    window.addEventListener('focus',verificar);
    window.addEventListener('online',verificar);
    document.addEventListener('visibilitychange',verificar);
    return ()=>{clearInterval(timer);window.removeEventListener('focus',verificar);window.removeEventListener('online',verificar);document.removeEventListener('visibilitychange',verificar);};
  },[automaticas,atualizar,consultar]);
  return <Contexto.Provider value={{dados,automaticas,ocupado,erro,revisao,atualizar,marcarLida,marcarTodas}}>{children}</Contexto.Provider>;
}
export const useNotificacoes=()=>useContext(Contexto);
