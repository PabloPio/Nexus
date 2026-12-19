import { useState } from 'react';
import { ArrowLeft, ArrowRight, Eye, EyeOff, LockKeyhole, Mail, ShieldCheck } from 'lucide-react';
import api, { mensagemErro } from '../services/api';
import '../styles/auth.css';

export default function Login({ aoEntrar, tokenReset, aoLimparToken, avisoInicial = '', erroInicial = '' }) {
  const [modo, setModo] = useState(tokenReset ? 'reset' : 'login');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [confirmacao, setConfirmacao] = useState('');
  const [mostrarSenha, setMostrarSenha] = useState(false);
  const [erro, setErro] = useState(erroInicial);
  const [aviso, setAviso] = useState(avisoInicial);
  const [carregando, setCarregando] = useState(false);

  function trocarModo(novoModo) {
    if (modo === 'reset') aoLimparToken();
    setModo(novoModo);
    setSenha('');
    setConfirmacao('');
    setMostrarSenha(false);
    setErro('');
    setAviso('');
  }

  async function enviar(evento) {
    evento.preventDefault();
    setErro('');
    setAviso('');
    setCarregando(true);

    try {
      if (modo === 'login') {
        const { data } = await api.post('/auth/login', { email, senha });
        aoEntrar(data.usuario);
      } else if (modo === 'recuperar') {
        const { data } = await api.post('/auth/esqueci-senha', { email });
        setAviso(data.mensagem);
      } else {
        if (senha !== confirmacao) {
          setErro('As senhas não coincidem.');
          return;
        }
        if (senha.length < 12 || new TextEncoder().encode(senha).length > 72) {
          setErro('Use pelo menos 12 caracteres e até 72 bytes.');
          return;
        }
        const { data } = await api.post('/auth/redefinir-senha', {
          token: tokenReset, senha, confirmacao
        });
        aoLimparToken(data.mensagem);
      }
    } catch (erro) {
      setErro(mensagemErro(erro));
    } finally {
      setCarregando(false);
    }
  }

  const titulo = modo === 'login' ? 'Bem-vindo ao Nexus'
    : modo === 'recuperar' ? 'Recuperar senha' : 'Crie uma nova senha';
  const descricao = modo === 'login' ? 'Entre para acessar suas finanças e seu estoque.'
    : modo === 'recuperar' ? 'Informe o e-mail da sua conta de administrador.'
    : 'Escolha uma senha nova e confirme abaixo.';
  const textoBotao = modo === 'login' ? 'Entrar'
    : modo === 'recuperar' ? 'Enviar instruções' : 'Salvar nova senha';

  return (
    <div className="auth-page">
      <section className="auth-brand-panel">
        <div className="auth-brand">
          <div className="auth-logo">N</div>
          <div><strong>Nexus</strong><span>Finanças &amp; Estoque</span></div>
        </div>
        <div className="auth-brand-content">
          <h1>Seu negócio,<br />sob controle.</h1>
          <p>Finanças, vendas, estoque e crédito em um único lugar.</p>
          <div className="auth-private"><ShieldCheck size={20} /> Área privada</div>
        </div>
        <div className="auth-brand-footer">Nexus</div>
      </section>
      <main className="auth-main">
        <section className="auth-card" aria-labelledby="auth-titulo">
          <div className="auth-mobile-brand"><div className="auth-logo">N</div><strong>Nexus</strong></div>
          <div className="auth-symbol"><LockKeyhole size={26} /></div>
          <h2 id="auth-titulo">{titulo}</h2>
          <p className="auth-description">{descricao}</p>
          <form className="auth-form" onSubmit={enviar}>
            {modo !== 'reset' && (
              <div className="auth-label">
                <label htmlFor="auth-email">E-mail</label>
                <div className="auth-input-wrap">
                  <Mail size={19} />
                  <input id="auth-email" type="email" value={email}
                    onChange={e => setEmail(e.target.value)} placeholder="seuemail@exemplo.com"
                    maxLength={150} autoComplete="username" required disabled={carregando} />
                </div>
              </div>
            )}
            {modo !== 'recuperar' && (
              <div className="auth-label">
                <label htmlFor="auth-senha">{modo === 'reset' ? 'Nova senha' : 'Senha'}</label>
                <div className="auth-input-wrap">
                  <LockKeyhole size={19} />
                  <input id="auth-senha" type={mostrarSenha ? 'text' : 'password'}
                    value={senha} onChange={e => setSenha(e.target.value)} placeholder="Digite sua senha"
                    autoComplete={modo === 'reset' ? 'new-password' : 'current-password'}
                    minLength={modo === 'reset' ? 12 : undefined}
                    maxLength={72} required disabled={carregando} />
                  <button type="button" className="auth-eye" aria-label={mostrarSenha ? 'Ocultar senha' : 'Mostrar senha'}
                    onClick={() => setMostrarSenha(valor => !valor)}>
                    {mostrarSenha ? <EyeOff size={19} /> : <Eye size={19} />}
                  </button>
                </div>
              </div>
            )}
            {modo === 'reset' && (
              <>
                <div className="auth-label">
                  <label htmlFor="auth-confirmacao">Confirmar nova senha</label>
                  <div className="auth-input-wrap">
                    <LockKeyhole size={19} />
                    <input id="auth-confirmacao" type={mostrarSenha ? 'text' : 'password'}
                      value={confirmacao} onChange={e => setConfirmacao(e.target.value)}
                      autoComplete="new-password" minLength={12} maxLength={72}
                      required disabled={carregando} />
                  </div>
                </div>
                <p className="auth-hint">Use no mínimo 12 caracteres, de preferência uma frase longa e exclusiva.</p>
              </>
            )}
            {modo === 'login' && (
              <button type="button" className="auth-link auth-forgot" disabled={carregando}
                onClick={() => trocarModo('recuperar')}>Esqueceu sua senha?</button>
            )}
            {erro && <p className="auth-feedback auth-error" role="alert">{erro}</p>}
            {aviso && <p className="auth-feedback auth-success" role="status">{aviso}</p>}
            <button className="auth-submit" disabled={carregando} type="submit">
              {carregando ? 'Aguarde...' : textoBotao}
              {!carregando && <ArrowRight size={19} />}
            </button>
            {modo !== 'login' && (
              <button type="button" className="auth-link auth-back" disabled={carregando}
                onClick={() => trocarModo('login')}><ArrowLeft size={17} /> Voltar ao login</button>
            )}
          </form>
        </section>
      </main>
    </div>
  );
}
