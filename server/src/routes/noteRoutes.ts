import { Router } from "express";
import { answerQuestionHandler, createNoteHandler, skipQuestionHandler } from "../controllers/noteController";
import { authenticate } from "../middleware/authenticate";
import { validate } from "../middleware/validate";
import { noteInputSchema } from "../schemas/note";
import { type IdParams, idParamsSchema } from "../schemas/params";
import { createHandler } from "../utils/handler";

const router = Router();

router.post(
  "/",
  authenticate,
  validate({ body: noteInputSchema }),
  createHandler((req) => ({ requestId: req.requestId, userId: req.user!.id, input: req.body }), createNoteHandler)
);

router.post(
  "/:id/answer",
  authenticate,
  validate({ params: idParamsSchema, body: noteInputSchema }),
  createHandler(
    (req) => ({ requestId: req.requestId, userId: req.user!.id, noteId: (req.params as IdParams).id, input: req.body }),
    answerQuestionHandler
  )
);

router.post(
  "/:id/skip",
  authenticate,
  validate({ params: idParamsSchema }),
  createHandler(
    (req) => ({ requestId: req.requestId, userId: req.user!.id, noteId: (req.params as IdParams).id }),
    skipQuestionHandler
  )
);

export default router;
