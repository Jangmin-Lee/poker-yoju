/* The table renders only the hand information entered by the user. */
(() => {
  'use strict';

  const suits = { s: '♠', h: '♥', d: '♦', c: '♣' };
  const suitLetters = { '♠': 's', '♥': 'h', '♦': 'd', '♣': 'c' };
  const money = new Intl.NumberFormat('ko-KR', {maximumFractionDigits: 2});

  function exposedCards(range) {
    const text = String(range ?? '').trim().replace(/10/g, 'T')
      .replace(/[♠♥♦♣]/g, suit => suitLetters[suit]);
    const single = /^([2-9TJQKA][cdhs])(?:\?\??|\*)$/i.exec(text);
    const pair = /^([2-9TJQKA][cdhs])\s*([2-9TJQKA][cdhs])$/i.exec(text);
    const literal = single ? [single[1]] : (pair ? [pair[1], pair[2]] : []);
    const cards = literal.map(c => c[0].toUpperCase() + c[1].toLowerCase());
    return cards.length === 2 && cards[0] === cards[1] ? [] : cards;
  }

  function textCard(card) {
    return card[0].replace('T', '10') + suits[card[1]];
  }
  function elem(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }
  function button(cls, label, handle) {
    const node = elem('button', cls);
    node.type = 'button';
    node.setAttribute('aria-label', label);
    node.title = label;
    node.addEventListener('click', handle);
    return node;
  }
  function cardFace(card, back) {
    if (!card && !back) return elem('span', 'rt-card rt-empty');
    const img = elem('img', card ? 'rt-card' : 'rt-card rt-back');
    img.src = 'assets/cards/' + (card || 'back') + '.png';
    img.alt = card ? textCard(card) : '비공개';
    img.width = 75; img.height = 113;
    img.draggable = false;
    return img;
  }

  // From the bottom, the clockwise seats go up the left rail and down the right.
  // The mobile grid reserves an entire middle row for the public board.
  function seatArea(i, count) {
    const topCount = count % 2 ? 2 : 1;
    const sides = (count - 1 - topCount) / 2;
    const boardRow = 2 + Math.floor(sides / 2);
    if (i === 0) return {col:'4 / 10', row:3 + Math.max(0, sides - 1), narrowCol:'1 / -1', narrowRow:3 + sides};
    const top = i - sides - 1;
    if (top >= 0 && top < topCount) {
      if (topCount === 1) return {col:'4 / 10', row:1, narrowCol:'1 / -1', narrowRow:1};
      return {col:top === 0 ? '2 / 7' : '7 / 12', row:1, narrowCol:top === 0 ? '1 / 7' : '7 / 13', narrowRow:1};
    }
    const leftRail = i <= sides;
    const row = leftRail ? 2 + sides - i : 2 + i - (1 + sides + topCount);
    return {col:leftRail ? '1 / 4' : '10 / 13', row, narrowCol:leftRail ? '1 / 7' : '7 / 13', narrowRow:row < boardRow ? row : row + 1};
  }

  function station(i, state, ids, editCards, editSeat) {
    const seat = state.seats[i];
    const spot = elem('div', 'rt-station');
    const area = seatArea(i, state.seats.length);
    for (const [variable, value] of Object.entries(area)) spot.style.setProperty('--' + variable, value);
    if (!i) spot.classList.add('rt-hero');
    if (seat.status === 'folded') spot.classList.add('rt-folded');
    const cards = i ? exposedCards(seat.range) : state.hero;
    const cardNames = cards.map(textCard).join(' ');
    const cardsLabel = i ? seat.name + ' 공개 패' : '내 패';
    const holes = button('rt-holes', cardsLabel + ' 선택 (' + (cardNames || '비공개') + ')', () => editCards(i || 'hero'));
    holes.dataset.cardsFor = String(i);
    const faces = elem('span', 'rt-faces');
    faces.append(cardFace(cards[0], i !== 0), cardFace(cards[1], i !== 0));
    holes.append(faces);
    if (cards.length) holes.append(elem('span', 'rt-known', cardNames));

    const folded = seat.status === 'folded';
    const allIn = !folded && String(seat.stack).trim() !== '' && Number(seat.stack) === 0;
    const stack = String(seat.stack).trim() === '' ? '—' : money.format(Number(seat.stack)) + '칩';
    const street = Number(seat.street) > 0 ? '베팅 ' + money.format(Number(seat.street)) : '';
    const status = folded ? '폴드' : (allIn ? '올인' : '');
    const chair = button('rt-player', seat.name + ' ' + seat.position + ' 좌석 설정, 잔여 ' + stack + (status ? ', ' + status : ''), () => editSeat(i));
    chair.dataset.seatIndex = String(i);
    const title = elem('span', 'rt-name');
    const ordinal = ids.get(i);
    if (ordinal != null) title.append(elem('span', 'rt-order', String(ordinal)));
    title.append(elem('span', 'rt-id', seat.name));
    const position = elem('span', 'rt-position', seat.position);
    if (state.button === i) {
      const dealer = elem('span', 'rt-dealer', 'D');
      dealer.setAttribute('aria-label', '딜러 버튼');
      dealer.title = '딜러 버튼';
      position.append(dealer);
    }
    const remaining = elem('span', 'rt-seat-detail', '잔여 ' + stack);
    chair.append(title, position, remaining);
    if (street) chair.append(elem('span', 'rt-seat-detail', street + '칩'));
    if (status) chair.append(elem('span', 'rt-seat-state', status));
    spot.append(holes, chair);
    return spot;
  }

  function mount(container, {editCards, editSeat}) {
    const shell = elem('div', 'river-table');
    const surface = elem('div', 'rt-surface');
    surface.setAttribute('role', 'group');
    surface.setAttribute('aria-label', '홀덤 테이블');
    const orderList = elem('div', 'rt-order-list');
    const caption = elem('span', 'rt-key', '행동 순서');
    const sequence = elem('ol');
    sequence.setAttribute('aria-label', '스트리트 기본 행동 순서');
    orderList.append(caption, sequence);
    shell.append(surface, orderList); container.append(shell);
    let previous;
    return {
      update(state) {
        const key = JSON.stringify(state);
        if (key === previous) return;
        previous = key;
        const count = state.seats.length;
        const sideRows = Math.floor((count - 2) / 2);
        surface.dataset.seats = String(count);
        const boardNames = state.board.map(textCard).join(' ');
        const board = button('rt-community', '공개 보드 선택 (' + (boardNames || '프리플롭') + ')', () => editCards('board'));
        board.dataset.board = 'true';
        board.style.setProperty('--board-span', Math.max(1, sideRows));
        board.style.setProperty('--board-narrow-row', 2 + Math.floor(sideRows / 2));
        for (const [caption, start, n] of [['플롭',0,3], ['턴',3,1], ['리버',4,1]]) {
          const group = elem('span', 'rt-group');
          const slots = elem('span', 'rt-slots');
          for (let j = start; j < start + n; j++) slots.append(cardFace(state.board[j], false));
          group.append(slots, elem('span', 'rt-street-label', caption));
          const visible = state.board.slice(start, start + n).map(textCard);
          if (visible.length) group.append(elem('span', 'rt-board-value', visible.join(' ')));
          board.append(group);
        }
        const ids = new Map(state.order.map((index, j) => [index, j + 1]));
        const stations = state.seats.map((s, i) => station(i, state, ids, editCards, editSeat));
        surface.replaceChildren(board, ...stations);
        sequence.replaceChildren(...state.order.map((i, j) => {
          const item = elem('li');
          item.append(elem('span', '', String(j + 1)), document.createTextNode(state.seats[i].position));
          if (i === 0) item.classList.add('is-hero');
          return item;
        }));
        caption.textContent = state.stage + ' 기본 행동 순서';
      },
    };
  }
  globalThis.RiverTable = {mount, exposedCards};
})();
