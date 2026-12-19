import { calculate } from './think.mjs';

let catalog;
self.onmessage = ({ data: { id, payload, cards } }) => {
  if (cards) catalog = cards;
  try {
    self.postMessage({ id, result: calculate(payload, catalog) });
  } catch {
    self.postMessage({ id, failed: true });
  }
};
