// Vercel serverless entry: every request is rewritten here (see vercel.json) and handled by the Express app.
import "../src/config/env";
import { app } from "../src/app";

export default app;
