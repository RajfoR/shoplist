// Szkielety (skeleton): szare kształty w miejscu treści, zanim przyjdą dane z serwera.
// Strona od razu ma właściwy układ, więc nic nie „skacze”, gdy treść się pojawi,
// a użytkownik widzi, że coś się wczytuje, a nie że aplikacja się zawiesiła.

export function ListsSkeleton() {
  return (
    <ul className="lists" aria-busy="true" aria-label="Wczytuję listy">
      {[70, 55, 80].map((width) => (
        <li key={width} className="lists__row lists__row--skeleton">
          <span className="skeleton" style={{ width: `${width}%` }} />
          <span className="skeleton skeleton--small" />
        </li>
      ))}
    </ul>
  );
}

export function ListSkeleton() {
  return (
    <main className="page page--list" aria-busy="true" aria-label="Wczytuję listę">
      <span className="skeleton skeleton--title" />
      <section className="sheet">
        <ul className="items">
          {[60, 45, 70, 50].map((width) => (
            <li key={width} className="item">
              <span className="item__label">
                <span className="item__box" aria-hidden />
                <span className="skeleton" style={{ width: `${width}%` }} />
              </span>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
