# Development Retrospective

## 1. What was the hardest bug you encountered?

The hardest bug I encountered was getting the AI-assisted workload extraction feature to work reliably with the live Groq API.

The extraction pipeline passed offline tests, but actual API requests returned HTTP 400 errors. Initially, the application did not provide enough diagnostic information to distinguish between an invalid request, a provider-side limitation and a response-validation failure.

Debugging became more complicated because of the security controls I had implemented. When a dispatched request failed without returning usage information, the application conservatively retained the maximum possible token reservation. After two unsuccessful requests, the rolling operational token quota was exhausted.

I considered switching providers but decided to investigate the existing integration instead. I inspected the Redis reservation records, calculated when the retained reservations would expire and improved the sanitized diagnostic logging without exposing API keys, prompts or raw provider responses.

The next controlled request revealed that Groq was rejecting the structured response schema. I changed the provider response format to JSON object mode while retaining strict server-side validation.

The subsequent request reached the model successfully but failed output validation. I improved the prompt by explicitly defining nested object structures, allowed values, missing-field behaviour and source-evidence requirements. I also added a complete synthetic example.

The next live request succeeded in approximately 1.36 seconds and produced an editable workload that matched the supplied description.

This experience taught me to distinguish provider compatibility, application validation and security accounting as separate concerns. It also reinforced the importance of meaningful diagnostics and testing against real external services rather than relying entirely on mocked responses.

## 2. What technical decision did you reverse, and why?

One important decision I reversed was using the maximum possible model token consumption for both monetary budget reservations and operational token-rate admission.

Initially, I treated these two controls similarly because I wanted the application to enforce a strict daily spending limit. The conservative approach was appropriate for monetary protection, but it created an operational problem.

The Groq model supported a much larger context window than the free account's tokens-per-minute allowance. Consequently, reserving the entire possible model context for every request caused even small workload descriptions to be rejected before reaching the provider.

I realised that monetary safety and operational throughput had different requirements.

I redesigned the admission system to maintain two independent reservations. The monetary reservation continued to use a conservative upper bound based on the supported model limits and pricing. The operational reservation instead used an estimate derived from the serialized request size, additional safety padding and the configured maximum generated tokens.

After receiving valid usage information, the application reconciled the reservations against actual consumption. If usage information was unavailable, it retained the conservative reservation.

This allowed normal requests to proceed without weakening the hard daily monetary cap.

The trade-off is that operational token estimation cannot perfectly reproduce the provider's internal accounting. The provider's own limits therefore remain authoritative, and requests may still be rejected.

This decision taught me that applying the most conservative possible bound everywhere is not necessarily good engineering. Different safeguards need different accounting models based on the guarantees they are intended to provide.

## 3. How did your prompts evolve during development?

My initial approach to AI workload extraction was to define a structured JSON schema and rely on the provider's structured-output functionality to produce valid data.

The goal was to convert natural-language workload descriptions into fields such as provider, model, monthly requests, average input and output tokens, task type and quality requirements.

However, I discovered that valid application-side schemas were not necessarily compatible with the provider's structured-output implementation. Groq rejected the request with a schema-related error involving the response format.

After changing to JSON object mode, another problem appeared. The model returned a response, but it failed the application's strict validation. Simply requesting valid JSON was not enough to guarantee that the nested fields, evidence and value types matched the application contract.

One of the descriptions I used during debugging was:

"We use OpenAI GPT-6.2 Sol for a customer support chatbot. We make 10,000 requests per month with 1,000 input tokens and 200 output tokens per request. Good enough quality is fine."

The expected result was straightforward for a human, but the extraction process needed explicit rules for distinguishing user-provided values from inferred or missing information.

I improved the prompt by specifying the exact object structure, permitted values, numeric representation, evidence requirements and handling of missing information. I also included a complete synthetic input-output example.

The revised prompt successfully extracted the workload in a subsequent live request.

I learned that prompt engineering for application integration is closer to designing an interface contract than writing an ordinary conversational instruction. The prompt, provider configuration, validation schema and downstream application logic must agree with each other.

The complete prompt versions and response contracts are documented in PROMPTS.md.

## 4. How did you use AI during development, and what mistake did you catch?

I used ChatGPT and Codex throughout the project for planning, implementation, debugging, test generation, documentation and understanding unfamiliar technologies.

Rather than asking an AI tool to build the entire application in one step, I divided the assignment into smaller milestones. Each implementation prompt included requirements, constraints, expected behaviour and verification criteria.

I reviewed the resulting implementation summaries, ran the application locally, inspected the user interface and tested external integrations. I also maintained a separate learning conversation to understand the architecture and technologies used in the project.

One issue I identified through reviewing the AI-assisted implementation was that passing offline tests did not establish compatibility with the live Groq API. The implementation appeared complete from the test results, but the actual provider rejected its structured-output request.

This prompted me to investigate the provider's behaviour instead of accepting the implementation as finished.

Another important area of review was pricing research. AI-assisted research made it easier to collect information across several providers, but pricing conditions, model availability and caching rules still needed verification against official sources. During the catalogue audit, I identified Gemini caching conditions that required more careful treatment and updated the supporting documentation.

I also deliberately kept AI out of the financial calculation engine. The model extracts information, while deterministic TypeScript code calculates costs and evaluates optimisation strategies.

This separation was important because financial recommendations need to be reproducible and explainable.

My main learning was that AI can accelerate implementation significantly, but it does not remove the responsibility to understand, verify and test the resulting system.

## 5. How would you rate yourself?

These ratings reflect my progress during development rather than an assumption that the application is perfect.

| Area | Rating | Reason |
|---|---|---|
| Discipline | 8/10 | I followed a structured implementation plan, maintained incremental Git commits and prioritised verification, although integration debugging consumed more time than expected. |
| Code quality | 8/10 | I prioritised modular architecture, runtime validation, deterministic calculations, automated testing and security, while recognising that further independent review is valuable. |
| Design | 8/10 | I focused on a clear calculator workflow, understandable recommendations and explicit review steps, while recognising opportunities for further usability and accessibility improvements. |
| Problem-solving | 9/10 | I investigated difficult pricing, optimisation and provider-integration problems without removing important safeguards simply to make the application work. |
| Product thinking | 8/10 | I considered different AI usage patterns observed among developers, incorporated task-specific quality requirements and connected the calculator to a realistic lead-generation funnel. |

My strongest area during this project was breaking complicated problems into smaller, testable components. The optimisation engine, pricing catalogue and API security controls benefited from this approach.

My previous internship experience also gave me exposure to different approaches towards AI usage. Some developers use AI selectively, others rely extensively on agents while carefully reviewing their outputs, and some use AI frequently without consistently selecting models based on task requirements. These observations helped me appreciate the importance of balancing cost, quality and user control.

My biggest improvement area is balancing technical depth with delivery speed. I spent considerable time investigating edge cases and external API behaviour. While this improved reliability, I could have allocated my time more efficiently across implementation, usability testing and business planning.

In a future project, I would validate external API compatibility earlier and incorporate user feedback throughout the development process rather than concentrating on it towards the later stages.

I would also introduce a clearer distinction between essential MVP requirements and improvements that can be completed after initial deployment.

Overall, this project helped me move beyond building conventional full-stack applications. I gained practical exposure to LLM API integration, deterministic financial calculations, distributed rate limiting, database security, transactional emails and product-oriented engineering.