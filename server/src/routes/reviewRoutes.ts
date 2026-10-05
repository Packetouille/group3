import { Router } from "express";
import { getReviewHandler } from "../controllers/reviewController";
import { authenticate } from "../middleware/authenticate";
import { createHandler } from "../utils/handler";

const router = Router();

router.get(
  "/",
  authenticate,
  createHandler((req) => ({ requestId: req.requestId, userId: req.user!.id }), getReviewHandler)
);

export default router;
