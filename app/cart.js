// Carrito de la Tienda. Vive en este dispositivo: guarda solo qué piezas y cuántas; precios y existencias se leen siempre de la base.
import { config } from './config.js';

const KEY = `balcon-carrito${config.demo ? '-demo' : ''}`;
export const MAX_PER_PIECE = 20; // el mismo tope que supabase/tienda.sql
const EMPTY = { items: [], delivery: '', paying: '' };

let memory = EMPTY; // por si el navegador no deja guardar
const read = () => { try { return { ...EMPTY, ...JSON.parse(localStorage.getItem(KEY)) }; } catch { return memory; } };
const write = (changes) => { memory = { ...read(), ...changes }; try { localStorage.setItem(KEY, JSON.stringify(memory)); } catch { /* navegación privada */ } dispatchEvent(new Event('carrito')); };

export const cart = {
  get items() { return read().items; },
  get delivery() { return read().delivery; },
  // El pedido que se está pagando fuera de la app. Al confirmarse, el carrito se vacía.
  get paying() { return read().paying; },
  quantityOf: (id) => read().items.find((item) => item.id === id)?.quantity ?? 0,
  set: (id, quantity) => {
    const { items } = read(); const next = Math.min(quantity, MAX_PER_PIECE);
    if (next < 1) write({ items: items.filter((item) => item.id !== id) });
    else write({ items: items.some((item) => item.id === id) ? items.map((item) => (item.id === id ? { id, quantity: next } : item)) : [...items, { id, quantity: next }] });
  },
  choose: (delivery) => write({ delivery }),
  startPaying: (order) => write({ paying: order }),
  clear: () => write(EMPTY),
};
