import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || (
    import.meta.env.DEV ? 'http://localhost:3000/api' : '/api'
  ),
  withCredentials: true,
  timeout: 10000,
  headers: { 'Content-Type': 'application/json' }
});

export function mensagemErro(erro) {
  if(erro.response?.data?.mensagem)return erro.response.data.mensagem;
  if(erro.code==='ECONNABORTED'||erro.code==='ETIMEDOUT')return 'O servidor demorou para responder. Tente novamente.';
  if(erro.response?.status===429)return 'Muitas consultas. Aguarde alguns instantes e tente novamente.';
  if(erro.response?.status===503)return 'Serviço temporariamente indisponível. Confira o backend.';
  if(erro.response)return 'O servidor retornou um erro. Tente novamente ou confira o terminal.';
  return 'Não foi possível comunicar com o servidor. Verifique se o backend está ligado.';
}

export default api;
