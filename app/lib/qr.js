// Códigos QR como SVG y PNG, sin servicios externos.
import qrcode from '../../vendor/qrcode.mjs';
import { raw } from './dom.js';

const matrix = (text) => { const code = qrcode(0, 'M'); code.addData(text); code.make(); return code; };
const QUIET = 4;
export const qrSVG = (text) => {
  const code = matrix(text); const count = code.getModuleCount(); const size = count + QUIET * 2; let path = '';
  for (let row = 0; row < count; row += 1) for (let column = 0; column < count; column += 1) if (code.isDark(row, column)) path += `M${column + QUIET} ${row + QUIET}h1v1h-1z`;
  return raw(`<svg viewBox="0 0 ${size} ${size}" role="img" aria-label="Código QR" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h${size}v${size}H0z"/><path fill="#1c1b1a" d="${path}"/></svg>`);
};
// Tarjeta lista para enviar por mensaje o imprimir.
export const qrCardPNG = async (text, { title, detail, code }) => {
  const matrixCode = matrix(text); const count = matrixCode.getModuleCount(); const canvas = Object.assign(document.createElement('canvas'), { width: 900, height: 1200 }); const pen = canvas.getContext('2d');
  await Promise.all(['400', '700'].map((weight) => document.fonts.load(`${weight} 56px Raleway`)));
  pen.fillStyle = '#e9e2cc'; pen.fillRect(0, 0, 900, 1200); pen.fillStyle = '#fff'; pen.beginPath(); pen.roundRect(110, 270, 680, 680, 36); pen.fill();
  const unit = Math.floor(600 / count); const offset = 450 - (unit * count) / 2; const top = 610 - (unit * count) / 2; pen.fillStyle = '#1c1b1a';
  for (let row = 0; row < count; row += 1) for (let column = 0; column < count; column += 1) if (matrixCode.isDark(row, column)) pen.fillRect(offset + column * unit, top + row * unit, unit, unit);
  pen.textAlign = 'center'; const fit = (line, y, size, weight) => { let current = size; do { pen.font = `${weight} ${current}px Raleway, sans-serif`; current -= 2; } while (pen.measureText(line).width > 780 && current > 20); pen.fillText(line, 450, y); };
  fit(title, 140, 58, 700); fit(detail, 212, 36, 400); fit(code, 1030, 36, 700); fit('Un solo uso · I+D Balcón', 1100, 30, 400);
  return new Promise((resolve) => { canvas.toBlob(resolve, 'image/png'); });
};
