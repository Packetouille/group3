import cors from "cors";
import express from "express";
import helmet from "helmet";
import { env } from "./config/env";
import { errorHandler } from "./middleware/errorHandler";
import { rateLimiter } from "./middleware/rateLimiter";
import { requestId } from "./middleware/requestId";
import { requestLogger } from "./middleware/requestLogger";
import healthRoutes from "./routes/healthRoutes";
import { HttpException } from "./utils/httpExceptions";

const app = express();

// When deployed behind a hosting proxy, add app.set("trust proxy", 1) so rate limiting
// sees each client's IP instead of the proxy's.

app.use(helmet());
app.use(cors({ origin: env.CORS_ORIGINS }));
app.use(requestId);
app.use(requestLogger);
app.use(rateLimiter);
app.use(express.json());

app.use("/api/health", healthRoutes);

app.use((_req, _res, next) => {
  next(new HttpException(404, "The requested resource was not found"));
});

app.use(errorHandler);

export default app;
