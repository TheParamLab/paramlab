import { byId } from "./by-id";
import { create } from "./create";
import { list } from "./list";
import { quote } from "./quote";
import { refreshPayment } from "./refresh-payment";
import { summary } from "./summary";

export const orderRouter = {
  list,
  summary,
  byId,
  create,
  quote,
  refreshPayment,
};
