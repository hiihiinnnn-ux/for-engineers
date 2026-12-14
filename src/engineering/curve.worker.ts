import { windCurve } from './labs';

self.onmessage = (event: MessageEvent<unknown>) => {
  try {
    self.postMessage(windCurve(event.data));
  } catch {
    self.postMessage([]);
  }
};
