import { recommendRewardOrder } from "../../lib/challengers-exp-order.mjs";

self.onmessage = ({ data }) => {
  self.postMessage(recommendRewardOrder(data));
};
