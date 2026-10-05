import { Router } from "express";
import { getProfileHandler, setUpProfileHandler, updateProfileHandler } from "../controllers/profileController";
import { authenticate } from "../middleware/authenticate";
import { validate } from "../middleware/validate";
import { setUpProfileSchema, updateProfileSchema } from "../schemas/profile";
import { createHandler } from "../utils/handler";

const router = Router();

router.get(
  "/",
  authenticate,
  createHandler((req) => ({ requestId: req.requestId, userId: req.user!.id }), getProfileHandler)
);

router.post(
  "/",
  authenticate,
  validate({ body: setUpProfileSchema }),
  createHandler((req) => ({ requestId: req.requestId, userId: req.user!.id, input: req.body }), setUpProfileHandler)
);

router.patch(
  "/",
  authenticate,
  validate({ body: updateProfileSchema }),
  createHandler((req) => ({ requestId: req.requestId, userId: req.user!.id, input: req.body }), updateProfileHandler)
);

export default router;
