(() => {
  const grid = document.getElementById('gameGrid');
  const empty = document.getElementById('empty');
  const errorEl = document.getElementById('galleryError');

  function showEmpty() {
    grid.hidden = true;
    empty.hidden = false;
  }

  function showError(message) {
    grid.hidden = true;
    empty.hidden = true;
    errorEl.textContent = message;
    errorEl.hidden = false;
  }

  function makeCover(game) {
    const cover = document.createElement('div');
    cover.className = 'card-cover';
    if (game.cover) {
      const img = document.createElement('img');
      img.src = game.cover;
      img.alt = '';
      img.loading = 'lazy';
      img.onerror = () => {
        img.remove();
        const mark = document.createElement('span');
        mark.className = 'card-mark';
        mark.textContent = 'GBC';
        cover.appendChild(mark);
      };
      cover.appendChild(img);
    } else {
      const mark = document.createElement('span');
      mark.className = 'card-mark';
      mark.textContent = 'GBC';
      cover.appendChild(mark);
    }
    return cover;
  }

  function makeCard(game) {
    const card = document.createElement('a');
    card.className = 'card';
    card.href = 'play.html?game=' + encodeURIComponent(game.slug);
    card.appendChild(makeCover(game));

    const body = document.createElement('div');
    body.className = 'card-body';

    const title = document.createElement('h2');
    title.textContent = game.title || game.slug;
    body.appendChild(title);

    if (game.description) {
      const desc = document.createElement('p');
      desc.textContent = game.description;
      body.appendChild(desc);
    }

    const play = document.createElement('span');
    play.className = 'card-play';
    play.textContent = 'PLAY';
    body.appendChild(play);

    card.appendChild(body);
    return card;
  }

  async function loadGallery() {
    try {
      const res = await fetch('games.json', { cache: 'no-store' });
      if (!res.ok) throw new Error('Gallery request failed.');
      const data = await res.json();
      const games = (Array.isArray(data) ? data : data.games || []).filter(
        (g) => g && g.slug && g.rom
      );
      if (!games.length) {
        showEmpty();
        return;
      }
      for (const game of games) grid.appendChild(makeCard(game));
      grid.hidden = false;
      empty.hidden = true;
    } catch (err) {
      showError('Could not load the gallery.');
    }
  }

  loadGallery();
})();
