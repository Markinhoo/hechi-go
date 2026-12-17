import { POTIONS } from '../data/potions.js';

export const TUBE_CAPACITY = 4;
export const POTION_LIMIT_MS = 60000;

function shuffled(items, random) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export function createPotionBoard(colors, random = Math.random) {
  if (colors.length !== 4 || new Set(colors).size !== 4) throw new Error('Se necesitan cuatro pociones distintas');
  const [a, b, c, d] = colors;
  // Dos parejas mezcladas y dos tubos vacíos: siempre se pueden separar.
  const tubes = [[a, b, a, b], [b, a, b, a], [c, d, c, d], [d, c, d, c], [], []];
  return { colors: shuffled(colors, random), tubes: shuffled(tubes, random), collected: [] };
}

export function startPotionSort(now, random = Math.random) {
  const colors = shuffled(POTIONS.map(potion => potion.id), random);
  return { boards: [colors.slice(0, 4), colors.slice(4)], stage: 0,
    board: createPotionBoard(colors.slice(0, 4), random), moves: 0, completed: 0,
    startedAt: now, endsAt: now + POTION_LIMIT_MS, finishedAt: null };
}

export function isCompleteTube(tube) {
  return tube.length === TUBE_CAPACITY && tube.every(color => color === tube[0]);
}

export function pourPotion(state, from, to) {
  if (state.finishedAt !== null || from === to || !Number.isInteger(from) || !Number.isInteger(to)) return state;
  const source = state.board.tubes[from];
  const target = state.board.tubes[to];
  if (!source?.length || !target || target.length === TUBE_CAPACITY) return state;
  const color = source.at(-1);
  let count = 0;
  for (let i = source.length - 1; i >= 0 && source[i] === color; i--) count++;
  const amount = Math.min(count, TUBE_CAPACITY - target.length);
  if (amount < 1) return state;
  const tubes = state.board.tubes.map((tube, index) =>
    index === from ? tube.slice(0, -amount) : index === to ? [...tube, ...source.slice(-amount)] : tube);
  return { ...state, moves: state.moves + 1, board: { ...state.board, tubes } };
}

export function collectPotion(state, tubeIndex, color, now, random = Math.random) {
  if (state.finishedAt !== null || !state.board.colors.includes(color) || state.board.collected.includes(color)) return state;
  const tube = state.board.tubes[tubeIndex];
  if (!isCompleteTube(tube) || tube[0] !== color) return state;
  const completed = state.completed + 1;
  const collected = [...state.board.collected, color];
  if (collected.length === 4) {
    if (state.stage === state.boards.length - 1) return { ...state, completed, finishedAt: now,
      board: { ...state.board, collected, tubes: state.board.tubes.map((item, index) => index === tubeIndex ? [] : item) } };
    return { ...state, stage: state.stage + 1, completed,
      board: createPotionBoard(state.boards[state.stage + 1], random) };
  }
  return { ...state, completed, board: { ...state.board, collected,
    tubes: state.board.tubes.map((item, index) => index === tubeIndex ? [] : item) } };
}

export function potionScore(state, now) {
  const remaining = Math.max(0, state.endsAt - (state.finishedAt ?? now));
  return state.completed * 50 + (state.finishedAt !== null ? Math.ceil(remaining / 1000) * 5 : 0);
}
