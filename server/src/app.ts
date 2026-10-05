import cors from "cors";
import express from "express";
import helmet from "helmet";
import { env } from "./config/env";
import { errorHandler } from "./middleware/errorHandler";
import { rateLimiter } from "./middleware/rateLimiter";
import { requestId } from "./middleware/requestId";
import { requestLogger } from "./middleware/requestLogger";
import healthRoutes from "./routes/healthRoutes";
import jobRoutes from "./routes/jobRoutes";
import noteRoutes from "./routes/noteRoutes";
import profileRoutes from "./routes/profileRoutes";
import resumeRoutes from "./routes/resumeRoutes";
import reviewRoutes from "./routes/reviewRoutes";
import suggestionRoutes from "./routes/suggestionRoutes";
import { HttpException } from "./utils/httpExceptions";

const app = express();

app.use(helmet());
app.use(cors({ origin: env.CORS_ORIGINS }));
app.use(requestId);
app.use(requestLogger);
app.use(rateLimiter);
app.use(
  express.json({
    limit: "1mb",
    // Postgres can't store NUL or unpaired surrogate characters, so reject them as a bad request rather than fail on save.
    reviver: (_key, value) => {
      if (typeof value === "string" && /\0|\p{Cs}/u.test(value)) throw new SyntaxError("Text contains characters that can't be saved");
      return value;
    },
  })
);

app.use("/api/health", healthRoutes);
app.use("/api/me", profileRoutes);
app.use("/api/resume", resumeRoutes);
app.use("/api/jobs", jobRoutes);
app.use("/api/notes", noteRoutes);
app.use("/api/review", reviewRoutes);
app.use("/api/suggestions", suggestionRoutes);

app.use((_req, _res, next) => {
  next(new HttpException(404, "The requested resource was not found"));
});

app.use(errorHandler);

export default app;
