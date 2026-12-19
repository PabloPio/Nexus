import {useEffect, useState} from 'react';

const consulta = '(max-width: 700px)';

export default function useTelaEstreita() {
  const [estreita, setEstreita] = useState(
    () => typeof window !== 'undefined' && window.matchMedia(consulta).matches
  );

  useEffect(() => {
    const media = window.matchMedia(consulta);
    const atualizar = () => setEstreita(media.matches);
    atualizar();
    if (media.addEventListener) media.addEventListener('change', atualizar);
    else media.addListener(atualizar);
    return () => {
      if (media.removeEventListener) media.removeEventListener('change', atualizar);
      else media.removeListener(atualizar);
    };
  }, []);

  return estreita;
}
