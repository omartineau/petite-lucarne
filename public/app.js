// Donne son avis sans recharger la page. Sans JavaScript, le formulaire marche quand même.
document.addEventListener('submit', async (e) => {
  const f = e.target;
  if (f.action.endsWith('/avis') && e.submitter) {
    e.preventDefault();
    const corps = new URLSearchParams(new FormData(f, e.submitter));
    const info = f.querySelector('[role=status]');
    try {
      const r = await fetch('/avis', { method: 'POST', body: corps, headers: { accept: 'application/json' } });
      if (!r.ok) throw 0;
      const { avis } = await r.json();
      for (const b of f.querySelectorAll('button')) b.setAttribute('aria-pressed', String(+b.value === avis));
      info.textContent = avis === 1 ? "C'est noté, vous en verrez d'autres du même genre."
        : avis === -1 ? "C'est noté, il ne vous sera plus proposé." : '';
    } catch { info.textContent = "L'avis n'a pas pu être enregistré. Réessayez dans un instant."; }
  }
});
