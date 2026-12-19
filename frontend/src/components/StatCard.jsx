
export default function StatCard({
  titulo,
  valor,
  descricao,
  icone: Icone,
  cor
}) {
  return (
    <div className="stat-card">
      <div className="stat-top">
        <h3>{titulo}</h3>

        <div className={`stat-icon ${cor}`}>
          <Icone size={25} />
        </div>
      </div>

      <h2 className="stat-valor">{valor}</h2>

      <div className={`stat-descricao ${cor}`}>
        <span className="indicador"></span>
        {descricao}
      </div>
    </div>
  );
}
