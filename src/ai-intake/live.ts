import "server-only";
import { createIntakeHandler, readGroqConfig } from "./handler";
import { extractWithGroq } from "./providers/groq";
import { liveIntakeSecurity } from "./security";

const configuration = () => readGroqConfig(process.env);

export const postIntake = createIntakeHandler({ configuration, security: liveIntakeSecurity, extract: extractWithGroq });

export const liveIntakeAvailable = () => !!liveIntakeSecurity() && configuration().kind === "configured";
