const BINDINGS = [
  {
    left: ['KeyA'], right: ['KeyD'], up: ['KeyW'], down: ['KeyS'],
    light: ['KeyF'], heavy: ['KeyG'], special: ['KeyH'],
  },
  {
    left: ['ArrowLeft'], right: ['ArrowRight'], up: ['ArrowUp'], down: ['ArrowDown'],
    light: ['KeyK', 'Numpad1'], heavy: ['KeyL', 'Numpad2'], special: ['Semicolon', 'Numpad3'],
  },
];

const ACTIONS = Object.keys(BINDINGS[0]);
const KEY_LOOKUP = new Map();
for (const [player, bindings] of BINDINGS.entries()) {
  for (const [action, codes] of Object.entries(bindings)) {
    for (const code of codes) KEY_LOOKUP.set(code, { player, action });
  }
}

export function createInput(target) {
  const keys = new Set();
  const edges = BINDINGS.map(() => new Set());
  const document = target.document;
  let keyboardReset = 0;

  function held(player, action) {
    return BINDINGS[player][action].some((code) => keys.has(code));
  }

  function keydown(event) {
    const binding = KEY_LOOKUP.get(event.code);
    if (!binding || event.ctrlKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    if (event.repeat || keys.has(event.code) || document?.hidden) return;
    const { player, action } = binding;
    if (!held(player, action)) edges[player].add(action);
    keys.add(event.code);
  }

  function keyup(event) {
    if (!KEY_LOOKUP.has(event.code)) return;
    keys.delete(event.code);
    if (!event.ctrlKey && !event.metaKey && !event.altKey) event.preventDefault();
  }

  function reset() {
    keyboardReset++;
    keys.clear();
    for (const edge of edges) edge.clear();
  }

  target.addEventListener('keydown', keydown);
  target.addEventListener('keyup', keyup);
  target.addEventListener('blur', reset);
  document?.addEventListener('visibilitychange', reset);

  return {
    sample() {
      return edges.map((edge, player) => {
        const snapshot = { held: {}, pressed: {}, keyboardReset };
        for (const action of ACTIONS) {
          snapshot.held[action] = held(player, action);
          snapshot.pressed[action] = edge.has(action);
        }
        edge.clear();
        return snapshot;
      });
    },
    reset,
    dispose() {
      target.removeEventListener('keydown', keydown);
      target.removeEventListener('keyup', keyup);
      target.removeEventListener('blur', reset);
      document?.removeEventListener('visibilitychange', reset);
      reset();
    },
  };
}
