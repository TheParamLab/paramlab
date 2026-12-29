import { byId } from "./by-id";
import { create } from "./create";
import { deletePart } from "./delete";
import { list } from "./list";
import { requestUpload } from "./request-upload";
import { update } from "./update";

export const partRouter = {
  list,
  byId,
  requestUpload,
  create,
  update,
  // `delete` is a reserved word — aliased from deletePart
  delete: deletePart,
};
