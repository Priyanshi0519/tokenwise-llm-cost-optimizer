import "server-only";
import { createIntakeHandler, readGroqConfig } from "./handler";
import { extractWithGroq } from "./providers/groq";
import { liveIntakeSecurity } from "./security";

const configuration = () => readGroqConfig(process.env);
const security = () => liveIntakeSecurity(process.env);

export const postIntake = createIntakeHandler({ configuration, security, extract: extractWithGroq });

export const liveIntakeAvailable = () => configuration().kind === "configured" && !!security();
